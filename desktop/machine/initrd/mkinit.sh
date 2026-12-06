#!/bin/bash
# The native machine's initrd: static busybox, the modules the root and the devices need (taken from the root disk
# itself, so the initrd and the disk always agree), and the guest agent. Its init loads the modules in dependency
# order, mounts the root and /workspace, starts the agent with the root open on fd 3, and switches to Debian's own
# systemd. Nothing in the published disk is changed except one empty directory, /workspace, made in the overlay.
#
# Usage: mkinit.sh DISK AGENT OUT    (run as root; needs busybox-static, xz, cpio)
set -euo pipefail
disk=${1:?disk image}
agent=${2:?holo-agent binary}
out=${3:?output initrd}
command -v busybox >/dev/null && busybox --list | grep -q switch_root || DEBIAN_FRONTEND=noninteractive apt-get install -y -qq busybox-static >/dev/null
bb=$(command -v busybox)
mnt=$(mktemp -d)
trap 'umount "$mnt" 2>/dev/null || true; rmdir "$mnt"' EXIT
mount -o loop,ro "$disk" "$mnt"
k=$(ls "$mnt/usr/lib/modules" | head -1)
src="$mnt/usr/lib/modules/$k/kernel"
w=$(mktemp -d)
mkdir -p "$w"/{bin,dev,proc,sys,newroot,mod}
cp "$bb" "$w/bin/busybox"
install -m 0755 "$agent" "$w/holo-agent"
order=""
# Three chains, each in dependency order, loaded side by side (a module's load is CPU work in the guest, and the
# machine has more than one CPU): the root's disk, the agent's vsock, the shared folder's 9p.
chain() {
  local out=""
  for m in "$@"; do
    f="$src/$m.ko.xz"
    if [ -f "$f" ]; then xz -dc "$f" > "$w/mod/$(basename "$m").ko"; out="$out $(basename "$m")"; fi
  done
  echo "$out"
}
root_chain=$(chain lib/crc16 crypto/crc32c_generic fs/mbcache fs/jbd2/jbd2 fs/ext4/ext4 drivers/block/virtio_blk)
vsock_chain=$(chain net/vmw_vsock/vsock net/vmw_vsock/vmw_vsock_virtio_transport_common net/vmw_vsock/vmw_vsock_virtio_transport)
p9_chain=$(chain fs/netfs/netfs net/9p/9pnet net/9p/9pnet_virtio fs/9p/9p)
order="$root_chain |$vsock_chain |$p9_chain"
cat > "$w/init" <<EOF
#!/bin/busybox sh
/bin/busybox --install -s /bin
mount -t proc proc /proc; mount -t sysfs sys /sys; mount -t devtmpfs dev /dev
(for m in$vsock_chain; do insmod /mod/\$m.ko 2>/dev/null; done) &
(for m in$p9_chain; do insmod /mod/\$m.ko 2>/dev/null; done) &
for m in$root_chain; do insmod /mod/\$m.ko 2>/dev/null; done
for i in \$(seq 1 200); do [ -b /dev/vda ] && break; sleep 0.01; done
mount -t ext4 -o rw /dev/vda /newroot || { echo "holo-init: no root"; exec sh; }
mkdir -p /newroot/workspace
wait
mount -t 9p -o trans=virtio,version=9p2000.L,msize=262144 workspace /newroot/workspace || echo "holo-init: no /workspace"
/holo-agent --root-fd 3 3</newroot </dev/null >/dev/null 2>&1 &
echo -1000 > /proc/\$!/oom_score_adj
umount /proc /sys; mount --move /dev /newroot/dev 2>/dev/null || umount /dev
exec switch_root /newroot /sbin/init
EOF
chmod +x "$w/init"
(cd "$w" && find . -mindepth 1 | LC_ALL=C sort | cpio -o -H newc --quiet --reproducible | gzip -n -9) > "$out"
rm -rf "$w"
echo "modules:$order"
ls -la "$out"
