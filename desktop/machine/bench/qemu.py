#!/usr/bin/env python3
"""The QEMU baseline for docs/NATIVE-MACHINE.md: boots the pinned Debian 13 on KVM (q35, 4 CPUs, 2 GiB) as
desktop/native/bench.py does, logs in on the serial console, runs the same workload as `holo-machine bench`, and
reads QEMU's own memory (its RSS less the guest RAM mapping, from /proc/<pid>/smaps). Prints JSON lines."""
import json, os, re, socket, subprocess, sys, time

kernel, initrd, disk = sys.argv[1:4]
sock_path = "/root/qemu-bench-serial.sock"
if os.path.exists(sock_path):
    os.unlink(sock_path)
t0 = time.time()
qemu = subprocess.Popen([
    "qemu-system-x86_64", "-accel", "kvm", "-machine", "q35", "-cpu", "host", "-smp", "4", "-m", "2048",
    "-nodefaults", "-no-user-config", "-nographic", "-display", "none",
    "-kernel", kernel, "-initrd", initrd, "-append", "root=/dev/vda rw console=ttyS0 random.trust_cpu=on quiet",
    "-drive", f"file={disk},format=raw,if=none,id=d0,snapshot=on", "-device", "virtio-blk-pci,drive=d0",
    "-serial", f"unix:{sock_path},server=on,wait=off",
], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
for _ in range(200):
    if os.path.exists(sock_path):
        break
    time.sleep(0.01)
s = socket.socket(socket.AF_UNIX)
s.connect(sock_path)
s.settimeout(0.05)
buf = b""


def until(pattern, limit):
    global buf
    end = time.time() + limit
    while time.time() < end:
        try:
            chunk = s.recv(65536)
            if chunk:
                buf += chunk
        except socket.timeout:
            pass
        if re.search(pattern, buf):
            return True
    return False


def line(k, v):
    print(json.dumps({"measure": k, "value": v}), flush=True)


until(rb"login: ", 120)
line("login_prompt_s", round(time.time() - t0, 3))
s.sendall(b"root\n")
until(rb"# ", 30)
line("shell_s", round(time.time() - t0, 3))


def run(cmd, limit=900):
    mark = len(buf)
    marker = f"DONE-{int(time.time()*1000)}"
    # Typed as DO''NE-..., printed as DONE-...: the terminal's echo of the line never matches.
    full = f"{cmd}; echo DO''{marker[2:]}\n"
    t = time.time()
    for i in range(0, len(full), 64):
        s.sendall(full[i:i + 64].encode())
    until(re.escape(marker.encode()) + rb"\r?\n", limit)
    return time.time() - t


WORKLOAD = ("perl -e 'my @p; N: for my $n (2..30000) { for my $q (@p) { last if $q*$q > $n; next N if $n % $q == 0 } push @p, $n }'; "
            "gzip -c /usr/bin/perl >/dev/null; find /usr/share -xdev | wc -l >/dev/null")
run("until s=$(systemctl is-system-running 2>/dev/null) && case $s in running|degraded) true;; *) false;; esac; do sleep 0.05; done")
line("systemd_settled_s", round(time.time() - t0, 3))
line("workload_first_s", round(run(WORKLOAD), 3))
line("workload_again_s", round(run(WORKLOAD), 3))
line("sha256_16mb_s", round(run("head -c 16777216 /dev/zero | sha256sum >/dev/null"), 3))
line("write_256mb_fsync_s", round(run("dd if=/dev/zero of=/root/w bs=1M count=256 conv=fsync status=none; rm -f /root/w"), 3))

# QEMU's memory: RSS, and RSS outside the guest RAM block (the one 2 GiB anonymous mapping).
total = guest = 0
size = None
with open(f"/proc/{qemu.pid}/smaps") as f:
    for l in f:
        m = re.match(r"^([0-9a-f]+)-([0-9a-f]+) ", l)
        if m:
            size = int(m.group(2), 16) - int(m.group(1), 16)
            continue
        if l.startswith("Rss:"):
            kb = int(l.split()[1])
            total += kb
            if size is not None and size >= 2 * 1024 * 1024 * 1024:
                guest += kb
line("qemu_rss_mib", round(total / 1024, 2))
line("qemu_monitor_rss_mib", round((total - guest) / 1024, 2))
qemu.kill()
