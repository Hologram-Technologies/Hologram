#!/bin/sh
# Debian 13 "trixie" for x86-64 as Debian ships it: its own linux-image-amd64 (6.12), its own initramfs-tools
# initrd, and systemd as PID 1, installed by mmdebstrap into one ext4 disk the machine sees as /dev/vda.
# Nothing of Holospace's is in it; the machine's devices are virtio-mmio, which Debian's kernel drives with
# its own modules, put into the initrd here by name.
#
#   sudo sh machine/debian/root.sh <out-folder>
#
# writes <out-folder>/vmlinuz, initrd.img and disk.img, and SHA256SUMS for the three.
set -eu
out=${1:?out folder}
mirror=${DEBIAN_MIRROR:-http://deb.debian.org/debian}
size=${DISK_SIZE:-1536M}
root=$(mktemp -d)
mkdir -p "$out"

mmdebstrap --variant=minbase --architectures=amd64 \
  --include=systemd-sysv,udev,dbus,linux-image-amd64,initramfs-tools,kmod,login,passwd,iproute2,iputils-ping,procps,less,nano,ca-certificates,netbase,sudo,bash-completion \
  --customize-hook='echo holo-debian > "$1/etc/hostname"' \
  --customize-hook='printf "127.0.0.1 localhost\n127.0.1.1 holo-debian\n" > "$1/etc/hosts"' \
  --customize-hook='printf "/dev/vda / ext4 rw,relatime,errors=remount-ro 0 1\n" > "$1/etc/fstab"' \
  --customize-hook='printf "virtio_mmio\nvirtio_blk\nvirtio_net\next4\n9p\n9pnet_virtio\n" >> "$1/etc/initramfs-tools/modules"' \
  --customize-hook='chroot "$1" passwd -d root' \
  --customize-hook='chroot "$1" update-initramfs -u -k all' \
  --customize-hook='cp "$1"/boot/vmlinuz-* "'"$out"'/vmlinuz" && cp "$1"/boot/initrd.img-* "'"$out"'/initrd.img"' \
  trixie "$root" "$mirror"

truncate -s "$size" "$out/disk.img"
mkfs.ext4 -q -F -L root -d "$root" "$out/disk.img"
rm -rf "$root"
ls -l "$out"
( cd "$out" && sha256sum vmlinuz initrd.img disk.img > SHA256SUMS && cat SHA256SUMS )
