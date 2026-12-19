#!/bin/sh
# Debian 13 "trixie" for x86-64 as Debian ships it: its own linux-image-amd64 (6.12), its own initramfs-tools
# initrd, and systemd as PID 1, installed by mmdebstrap into one ext4 disk the machine sees as /dev/vda.
# Nothing of Holospace's is in it; the machine's devices are virtio-mmio, which Debian's kernel drives with
# its own modules, put into the initrd here by name. The initrd holds only those (MODULES=list) and is packed
# with lz4: an emulated kernel unpacks a 40 MB gzip initrd for a minute of its boot, lz4 in a fraction of it.
# The timers that would wake an idle machine to maintain a disk it does not own (apt's, fstrim's, e2scrub's,
# dpkg's backup) are masked: an idle guest then runs nothing, so a visitor's CPU and the hot pack stay small.
#
#   sudo sh machine/debian/root.sh <out-folder>
#   sudo VARIANT=desktop sh machine/debian/root.sh <out-folder>
#
# The desktop variant adds what the Grok box's desktop runs, and no more: Xorg on the machine's bochs display
# (modesetting, no acceleration, no GLX) with libinput for its keyboard and tablet as udev finds them, Xfce's
# window manager, panel and terminal (not its session), and Firefox ESR. root's ~/.xinitrc starts those three, so
# `startx` from root's shell draws the desktop. Firefox's policies (desktop/policies.json) trust the holospace's
# authority and keep names on the machine's own DNS.
#
# HTTPS: the page ends the guest's TLS with certificates from the holospace's own authority (machine-net.mjs, HTTPS.md);
# /usr/local/sbin/holospace-trust (model/network/networking/) trusts it, run by the page at resume, as it sets the clock.
#   sudo SPLASH=1 sh machine/debian/root.sh <out-folder>
#   sudo VARIANT=node K3S_FILES=<folder> sh machine/debian/root.sh <out-folder>
#
# The node variant is the base with what a Kubernetes node and its first tools need, each unmodified: upstream k3s
# and its air-gap images (machine/debian/node/install.sh, which takes them from K3S_FILES and uses each only with
# the SHA-256 pinned in node/SHA256SUMS), and Debian's own Podman with crun and netavark. k3s is installed and not
# started. node/05-containers.network keeps systemd-networkd off the interfaces containers make.
#
# SPLASH=1 adds Debian's plymouth with Hologram's own theme (hosts/web/plymouth/hologram, the files the website's
# splash plays, or the folder SPLASH_THEME names) as its default, and the bochs DRM driver in the initrd, so
# plymouthd draws the theme on the machine's display from the initrd on when the kernel is told `splash`
# (machine/debian/splash/install.sh).
#
# writes <out-folder>/vmlinuz, initrd.img and disk.img, and SHA256SUMS for the three.
#
# The same bytes every time: the archive is Debian's own snapshot at one instant (SNAPSHOT, snapshot.debian.org,
# with its security updates as they stood then), every timestamp is that instant (SOURCE_DATE_EPOCH, which
# mmdebstrap, initramfs-tools and mke2fs honour), and the filesystem's UUID and hash seed are fixed.
set -eu
out=${1:?out folder}
snapshot=${SNAPSHOT:-20261201T000000Z}
export SOURCE_DATE_EPOCH=${SOURCE_DATE_EPOCH:-1796083200}
export E2FSPROGS_FAKE_TIME=$SOURCE_DATE_EPOCH
variant=${VARIANT:-base}
case "$variant" in
  base) size=${DISK_SIZE:-1536M}; extra= ;;
  # The desktop leaves out documentation, manual and info pages and every translation but English (dpkg's
  # path-exclude, as Debian's own slim images do): its disk, its RAM and their named copies must fit the emulator's
  # 4 GiB together when it is suspended by name, and these are a tenth of the root that nothing on the screen reads.
  desktop) size=${DISK_SIZE:-fit}
    slim="--dpkgopt=path-exclude=/usr/share/doc/* --dpkgopt=path-include=/usr/share/doc/*/copyright --dpkgopt=path-exclude=/usr/share/man/* --dpkgopt=path-exclude=/usr/share/info/* --dpkgopt=path-exclude=/usr/share/locale/* --dpkgopt=path-include=/usr/share/locale/en* --dpkgopt=path-include=/usr/share/locale/locale.alias"
    extra=,xserver-xorg-core,xserver-xorg-input-libinput,xinit,x11-xserver-utils,xfwm4,xfce4-panel,xfce4-terminal,dbus-x11,fonts-dejavu-core,adwaita-icon-theme,firefox-esr ;;
  # The node's disk holds k3s (82 MB), its image archive (182 MB) and, once k3s has imported it, the images unpacked:
  # 1.3 GB in use with k3s's optional add-ons off, 1.8 GB with them on (measured). 2040 MiB is the most that every
  # tool here reads (Node reads a file whole only under 2 GiB), and with 1280 MiB of RAM it is under the emulator's
  # 4 GiB. A node that runs k3s's add-ons and workloads of any size takes DISK_SIZE.
  node) size=${DISK_SIZE:-2040M}; extra=,podman,crun,netavark,aardvark-dns,catatonit,nftables,iptables,zstd
    [ -n "${K3S_FILES:-}" ] || { echo "VARIANT=node: K3S_FILES names the folder that holds k3s and its images (node/SHA256SUMS)"; exit 64; } ;;
  *) echo "VARIANT is base, desktop or node"; exit 64 ;;
esac
here=$(cd "$(dirname "$0")" && pwd)
splash=${SPLASH:-}
theme=${SPLASH_THEME:-$here/../../plymouth/hologram}
if [ -n "$splash" ]; then
  [ -f "$theme/hologram.plymouth" ] || { echo "SPLASH=1: no hologram.plymouth in $theme (SPLASH_THEME names the theme's folder)"; exit 66; }
  extra=$extra,plymouth,plymouth-themes
fi
uuid=0f0e0d0c-0b0a-4908-8706-050403020100
root=$(mktemp -d)
mkdir -p "$out"

# The desktop's path-excludes are passed as words, never as globs of this host's own files.
set -f
# shellcheck disable=SC2086
mmdebstrap --variant=minbase --architectures=amd64 ${slim:-} \
  --aptopt='Acquire::Check-Valid-Until "false"' \
  --include=systemd-sysv,udev,lz4,e2fsprogs,libarchive13t64,dbus,linux-image-amd64,initramfs-tools,kmod,login,passwd,iproute2,iputils-ping,procps,less,nano,ca-certificates,netbase,sudo,bash-completion$extra \
  --customize-hook='echo holo-debian > "$1/etc/hostname"' \
  --customize-hook='printf "127.0.0.1 localhost\n127.0.1.1 holo-debian\n" > "$1/etc/hosts"' \
  --customize-hook='printf "UUID='"$uuid"' / ext4 rw,relatime,errors=remount-ro 0 1\n" > "$1/etc/fstab"' \
  --customize-hook='printf "virtio_mmio\nvirtio_blk\nvirtio_net\next4\n9p\n9pnet_virtio\n" >> "$1/etc/initramfs-tools/modules"' \
  --customize-hook='sed -i -e "s/^MODULES=.*/MODULES=list/" -e "s/^COMPRESS=.*/COMPRESS=lz4/" "$1/etc/initramfs-tools/initramfs.conf"' \
  --customize-hook='chroot "$1" systemctl mask apt-daily.timer apt-daily-upgrade.timer fstrim.timer e2scrub_all.timer dpkg-db-backup.timer' \
  --customize-hook='install -m 644 "'"$here"'/model/network/networking/resolv.conf" "$1/etc/resolv.conf" && install -D -m 644 "'"$here"'/model/network/networking/10-holospace.network" "$1/etc/systemd/network/10-holospace.network" && chroot "$1" systemctl enable systemd-networkd.service' \
  --customize-hook='install -D -m 755 "'"$here"'/model/network/networking/holospace-trust" "$1/usr/local/sbin/holospace-trust"' \
  --customize-hook='[ "'"$variant"'" != desktop ] || { install -D -m 644 "'"$here"'/desktop/10-holospace.conf" "$1/etc/X11/xorg.conf.d/10-holospace.conf" && install -m 644 "'"$here"'/desktop/xinitrc" "$1/root/.xinitrc" && install -D -m 644 "'"$here"'/desktop/policies.json" "$1/etc/firefox/policies/policies.json"; }' \
  --customize-hook='[ "'"$variant"'" != node ] || sh "'"$here"'/node/install.sh" "$1" "'"${K3S_FILES:-}"'"'   --customize-hook='chroot "$1" passwd -d root' \
  --customize-hook='rm -f "$1/etc/machine-id" "$1/var/lib/dbus/machine-id" && touch "$1/etc/machine-id"' \
  --customize-hook='[ -z "'"$splash"'" ] || sh "'"$here"'/splash/install.sh" "$1" "'"$theme"'"'   --customize-hook='chroot "$1" update-initramfs -u -k all' \
  --customize-hook='cp "$1"/boot/vmlinuz-* "'"$out"'/vmlinuz" && cp "$1"/boot/initrd.img-* "'"$out"'/initrd.img"' \
  --customize-hook='chroot "$1" dpkg-query -W -f "\${Package} \${Version}\n" > "'"$out"'/packages.txt"' \
  trixie "$root" \
  "deb [check-valid-until=no signed-by=/usr/share/keyrings/debian-archive-keyring.gpg] http://snapshot.debian.org/archive/debian/$snapshot trixie main" \
  "deb [check-valid-until=no signed-by=/usr/share/keyrings/debian-archive-keyring.gpg] http://snapshot.debian.org/archive/debian/$snapshot trixie-updates main" \
  "deb [check-valid-until=no signed-by=/usr/share/keyrings/debian-archive-keyring.gpg] http://snapshot.debian.org/archive/debian-security/$snapshot trixie-security main"
set +f

# The disk from a tarball, not the folder: mke2fs copies a folder's access and change times, which are whenever
# this ran. The tarball has its names sorted, no access or change times, and every modification time set to
# SOURCE_DATE_EPOCH, and trixie's own mke2fs (1.47.2, from the root itself, with libarchive to read tarballs) reads it
# with its times at that instant. Nothing of the host that made it is in it: /etc/resolv.conf is written above (the
# host's is copied in otherwise), and /dev is left empty, as the kernel mounts its own there (an older mmdebstrap
# puts device nodes in it, a newer one does not).
tar --sort=name --mtime="@$SOURCE_DATE_EPOCH" --numeric-owner --format=pax \
  --pax-option=exthdr.name=%d/PaxHeaders/%f,delete=atime,delete=ctime \
  --exclude='./dev/*' -C "$root" -cf "$out/root.tar" .
mkdir -p "$root/run/disk"
mv "$out/root.tar" "$root/run/disk/root.tar"
# A disk of size `fit` holds what is in it, a tenth more, and 192 MiB free, in whole 64 MiB: the machine holds its
# disk in WebAssembly memory beside its RAM, and suspended by name it holds a copy of every block in use as well, all
# under 4 GiB, so a disk no larger than it needs to be is what lets it be suspended at all. Files of one's own belong
# in /workspace, which is the holospace's and takes no room here.
if [ "$size" = fit ]; then
  mib=$(( $(stat -c %s "$root/run/disk/root.tar") / 1048576 * 11 / 10 + 192 ))
  size=$(( (mib + 63) / 64 * 64 ))M
fi
truncate -s "$size" "$root/run/disk/disk.img"
chroot "$root" env E2FSPROGS_FAKE_TIME="$SOURCE_DATE_EPOCH" mke2fs -q -F -t ext4 -L root -U "$uuid" -E "hash_seed=$uuid" \
  -d /run/disk/root.tar /run/disk/disk.img
mv "$root/run/disk/disk.img" "$out/disk.img"
mv "$root/run/disk/root.tar" "$out/root.tar"
rm -rf "$root"
ls -l "$out"
( cd "$out" && sha256sum vmlinuz initrd.img disk.img root.tar > SHA256SUMS && cat SHA256SUMS && grep -E "^linux-image|^systemd |^e2fsprogs " packages.txt )
