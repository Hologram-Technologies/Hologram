#!/bin/sh
# Alpine 3.24 as a Kubernetes node for hologram-hv: Alpine's own userspace (musl, OpenRC), upstream k3s and its
# air-gap images unmodified (each used only with the SHA-256 in SHA256SUMS), Alpine's Podman, and the modules of the
# kernel hologram-hv boots. No desktop.
#
#   sh build.sh <out> <k3s files> <kernel modules root.tar> [kernel release]
#   sh build.sh <out> <k3s files> alpine
#
# With `alpine` in place of the modules, the image carries Alpine's own kernel (its linux-virt package): the kernel
# is written beside the disk as <out>/vmlinuz and its modules are on the disk as Alpine packed them.
# <k3s files> holds `k3s` and `k3s-airgap-images-amd64.tar.zst` from the k3s release named in SHA256SUMS.
# <kernel modules root.tar> is a root tar that carries ./usr/lib/modules/<release> (the pinned Debian's today).
# Needs docker for Alpine's packages. NOT byte-reproducible: Alpine's packages are taken at the release's current
# state, so the package list is written beside the disk (packages.txt) and the disk is named by its own hash.
set -eu
out=$1; files=$2; mods=$3; rel=${4:-6.12.118+deb13-amd64}
here=$(cd "$(dirname "$0")" && pwd)
( cd "$files" && sha256sum -c "$here/SHA256SUMS" )
rm -rf "$out"; mkdir -p "$out/root"
docker rm -f holo-alpine-node >/dev/null 2>&1 || true
kernel_pkg=; [ "$mods" != alpine ] || kernel_pkg=linux-virt
docker run --name holo-alpine-node -e KERNEL_PKG="$kernel_pkg" alpine:3.24 sh -c '
set -e
apk add -q alpine-base openrc kmod busybox-mdev-openrc util-linux e2fsprogs blkid iptables ip6tables conntrack-tools \
  podman crun netavark aardvark-dns catatonit zstd ca-certificates $KERNEL_PKG
for s in devfs dmesg mdev; do rc-update add $s sysinit; done
for s in modules sysctl hostname bootmisc cgroups networking; do rc-update add $s boot; done
for s in mount-ro killprocs; do rc-update add $s shutdown; done
passwd -d root
apk info -v | sort > /packages.txt
'
docker export holo-alpine-node | tar -x -C "$out/root"
docker rm -f holo-alpine-node >/dev/null
r=$out/root
mv "$r/packages.txt" "$out/packages.txt"; rm -f "$r/.dockerenv"
echo holo-node > "$r/etc/hostname"
printf "127.0.0.1 localhost holo-node\n" > "$r/etc/hosts"
printf "/dev/vda / ext4 rw,relatime 0 1\n" > "$r/etc/fstab"
printf "auto lo\niface lo inet loopback\n\nauto eth0\niface eth0 inet dhcp\n" > "$r/etc/network/interfaces"
# cgroup v2 only, as Kubernetes expects.
sed -i 's/^#\?rc_cgroup_mode=.*/rc_cgroup_mode="unified"/' "$r/etc/rc.conf"
grep -q '^rc_cgroup_mode="unified"' "$r/etc/rc.conf" || echo 'rc_cgroup_mode="unified"' >> "$r/etc/rc.conf"
cat "$here/modules" >> "$r/etc/modules"
printf "net.ipv4.ip_forward=1\nnet.bridge.bridge-nf-call-iptables=1\nnet.bridge.bridge-nf-call-ip6tables=1\n" > "$r/etc/sysctl.d/90-k8s.conf"
echo 0123456789abcdef0123456789abcdef > "$r/etc/machine-id"
# k3s, by hash.
install -m 0755 "$files/k3s" "$r/usr/local/bin/k3s"
for l in kubectl crictl ctr; do ln -s k3s "$r/usr/local/bin/$l"; done
mkdir -p "$r/var/lib/rancher/k3s/agent/images" "$r/root/.kube" "$r/etc/rancher/k3s"
install -m 0644 "$files/k3s-airgap-images-amd64.tar.zst" "$r/var/lib/rancher/k3s/agent/images/"
ln -s /etc/rancher/k3s/k3s.yaml "$r/root/.kube/config"
install -m 0755 "$here/k3s.initd" "$r/etc/init.d/k3s"
install -m 0644 "$here/k3s.confd" "$r/etc/conf.d/k3s"
install -m 0755 "$here/holo-node" "$r/usr/local/bin/holo-node"
install -m 0755 "$here/holo-kube" "$r/usr/local/bin/holo-kube"
mkdir -p "$r/usr/local/share/holo-node" && install -m 0644 "$here/SHA256SUMS" "$r/usr/local/share/holo-node/SHA256SUMS"
# The autoscaler, when <k3s files> carries it: upstream's cluster-autoscaler binary (by hash, SHA256SUMS.autoscaler)
# and holo-scale, its provider, built from ./holo-scale (cargo build --release --target x86_64-unknown-linux-musl).
if [ -f "$files/cluster-autoscaler" ] && [ -f "$files/holo-scale" ]; then
  ( cd "$files" && sha256sum -c "$here/SHA256SUMS.autoscaler" )
  install -m 0755 "$files/cluster-autoscaler" "$files/holo-scale" "$here/holo-autoscaler" "$r/usr/local/bin/"
fi
if [ "$mods" = alpine ]; then
  # Alpine's own kernel: its modules are already on the disk, and the engine boots the kernel from beside it.
  rel=$(ls "$r/lib/modules" | head -1)
  cp "$r/boot/vmlinuz-virt" "$out/vmlinuz"; rm -f "$r/boot/initramfs-virt"
  echo "kernel $rel"
else
  # The kernel's modules, without the hardware a virtual machine never has.
  mkdir -p "$r/lib/modules" "$out/mods"
  tar -xf "$mods" -C "$out/mods" "./usr/lib/modules/$rel"
  m=$out/mods/usr/lib/modules/$rel
  ( cd "$m/kernel" && rm -rf sound drivers/net/wireless drivers/net/ethernet drivers/media drivers/infiniband drivers/staging \
    drivers/iio drivers/scsi drivers/usb drivers/bluetooth model/network/networking/bluetooth model/network/networking/mac80211 model/network/networking/wireless drivers/isdn drivers/mtd \
    drivers/hwmon drivers/atm drivers/nfc drivers/platform drivers/comedi drivers/target fs/btrfs fs/xfs fs/ocfs2 fs/ceph \
    fs/nfs fs/nfsd fs/smb fs/gfs2 fs/f2fs fs/bcachefs drivers/gpu drivers/md drivers/net/can drivers/net/wwan \
    drivers/thunderbolt drivers/firewire )
  mv "$m" "$r/lib/modules/"; rm -rf "$out/mods"
  chroot "$r" depmod "$rel"
fi
files_n=$(find "$r" -xdev | wc -l)
mib=$(( $(du -sm "$r" | cut -f1) + 1024 ))
truncate -s $(( (mib + 63) / 64 * 64 ))M "$out/disk.img"
mke2fs -q -F -t ext4 -L root -N $(( files_n * 12 / 10 + 60000 )) -d "$r" "$out/disk.img"
( cd "$out" && sha256sum disk.img packages.txt $([ ! -f vmlinuz ] || echo vmlinuz) > SHA256SUMS )
du -sh "$r"; ls -la "$out"; cat "$out/SHA256SUMS"
echo BUILD-DONE
