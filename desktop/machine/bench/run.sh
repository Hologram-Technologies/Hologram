#!/bin/bash
# The table in docs/NATIVE-MACHINE.md: QEMU's baseline and the native machine, on this computer, now.
# Usage: run.sh MONITOR KERNEL_ELF INITRD DISK [ROUNDS]   (as root; QEMU is given the pinned bzImage beside KERNEL_ELF
# as /srv/holo/vmlinuz and Debian's own initrd, as the baseline was measured)
set -u
mon=${1:?holo-machine binary}; kernel=${2:?kernel ELF}; initrd=${3:?initrd}; disk=${4:?disk}; rounds=${5:-3}
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d /root/holo-bench.XXXX)
echo "{\"host\":\"$(uname -r)\",\"cpus\":$(nproc),\"load\":\"$(cut -d' ' -f1-3 /proc/loadavg)\",\"monitor_bytes\":$(stat -c %s "$mon"),\"qemu_bytes\":$(stat -c %s "$(command -v qemu-system-x86_64)"),\"qemu\":\"$(qemu-system-x86_64 --version | head -1)\"}"
for r in $(seq 1 "$rounds"); do
  echo "{\"round\":$r,\"engine\":\"qemu\"}"
  python3 "$here/qemu.py" /srv/holo/vmlinuz /srv/holo/initrd.img "$disk"
  echo "{\"round\":$r,\"engine\":\"native-cold\"}"
  rm -rf "$work/s" "$work/w"; mkdir -p "$work/s" "$work/w"
  "$mon" bench --kernel "$kernel" --initrd "$initrd" --disk "$disk" --state "$work/s" --workspace "$work/w" --store "$work/pieces"
done
# A published machine: booted once, settled, slept; every new machine wakes from its label.
rm -rf "$work/p" "$work/pw"; mkdir -p "$work/p" "$work/pw"
label=$("$mon" sleep --kernel "$kernel" --initrd "$initrd" --disk "$disk" --state "$work/p" --workspace "$work/pw" --store "$work/pieces" -- 'until s=$(systemctl is-system-running 2>/dev/null) && case $s in running|degraded) true;; *) false;; esac; do sleep 0.05; done' 2>/dev/null | tail -1)
echo "{\"published\":\"$label\"}"
for r in $(seq 1 "$rounds"); do
  echo "{\"round\":$r,\"engine\":\"native-from-published\"}"
  rm -rf "$work/s" "$work/w"; mkdir -p "$work/s" "$work/w"
  "$mon" bench --kernel "$kernel" --initrd "$initrd" --disk "$disk" --state "$work/s" --workspace "$work/w" --store "$work/pieces" --from "$label"
done
rm -rf "$work"
