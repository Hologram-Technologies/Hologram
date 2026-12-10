#!/bin/sh
# Ubuntu 26.04 "resolute" for x86-64 as Canonical ships it, for hologram-hv (the app's machine on the computer's own
# hypervisor): Canonical's own kernel (linux-image-virtual, the generic kernel without firmware), systemd as PID 1,
# apt and snapd, and KDE Plasma on Wayland, installed by mmdebstrap into one bare ext4 disk the machine sees as
# /dev/vda. Every package is Canonical's, unmodified; what is Hologram's is listed below and is configuration only.
#
#   sudo sh machine/ubuntu/root.sh <out-folder>
#
# What hologram-hv needs of the disk, and why each line below is here:
# - No initrd of Ubuntu's and no boot loader. hologram-hv enters the kernel at its PVH entry and brings its own
#   initrd (its agent and the modules it names, read from this disk's own module tree), so neither is installed.
#   The kernel must therefore have CONFIG_PVH=y and be able to unpack its own modules; both are read from the
#   kernel's own /boot/config here, and the build stops if either is missing.
# - A bare ext4 file system, no partition table: the agent mounts /dev/vda itself.
# - The kernel is held. It comes from the machine's base record, not from this disk, so an `apt upgrade` that
#   replaced it would remove the modules the running kernel loads.
# - The desktop is started by one unit on tty1 for the user `holo` (no display manager: one process tree fewer and
#   nothing to log in to), drawn by Mesa's software renderer, since the machine's screen has no 3D.
# - A first start does no work the build already did: /etc/.updated and /var/.updated say the library cache, the
#   users and the hardware database are current (systemd would rebuild each at the first boot, 2.5 s for the
#   library cache alone, measured); snapd starts when first asked for, on its socket, not at boot; and Plasma's
#   look (look.sh) has no splash screen.
# - Plasma's own parts do the work Hologram would otherwise write: KWin takes a new screen size when the app's
#   window changes (no rule of ours), scales by any factor so a dense display is sharp (holo-scale names the
#   factor, kscreen applies it), and Discover with its snap backend is the place to install software.
# - The wait for the desktop shows Hologram's mark, drawn by Ubuntu's own plymouthd with Hologram's theme
#   (splash.sh, holo-splash.service), from the moment the screen's driver loads until KWin draws.
# - The timers that would wake an idle machine to maintain a disk it does not own are masked, as for Debian.
# - On a phone-shaped screen the session is KDE's Plasma Mobile, on any other Plasma's desktop (holo-session picks
#   at the start, /etc/holo/shell lets a person name one). Plasma Mobile is Canonical's own package from universe,
#   the same Plasma release as the desktop, so the two share every library and the image grows only by its shell.
#   Its network panel (plasma-nm) brings NetworkManager, which is masked: systemd-networkd keeps the machine's link.
# - WAYDROID=1 adds Waydroid, Android in a container on this kernel (Canonical's kernel has binder as the module
#   binder_linux, with binderfs). Waydroid is not in Ubuntu's archive: it comes from its project's own repository,
#   repo.waydro.id, its key checked against the fingerprint below. Off by default: what it brings and the Android
#   system it downloads at `waydroid init` (LineageOS, from the project's own servers) are the owner's to allow.
#
# writes <out-folder>/vmlinuz, disk.img, root.tar, modules/<release>/ (the kernel's modules and modules.dep, for
# `hv import --modules`), kernel-config.txt, packages.txt and SHA256SUMS.
#
# The same inputs every time: the archive is Canonical's own snapshot at one instant (SNAPSHOT,
# snapshot.ubuntu.com), every timestamp is SOURCE_DATE_EPOCH, and the file system's UUID and hash seed are fixed.
# That two runs give the same bytes is NOT checked here yet (Debian's workflow makes its root twice; this one
# does not).
set -eu
out=${1:?out folder}
snapshot=${SNAPSHOT:-20261201T000000Z}
export SOURCE_DATE_EPOCH=${SOURCE_DATE_EPOCH:-1796083200}
export E2FSPROGS_FAKE_TIME=$SOURCE_DATE_EPOCH
here=$(cd "$(dirname "$0")" && pwd)
net=$here/../debian/net
uuid=0f0e0d0c-0b0a-4908-8706-0504030201a0
keyring=/usr/share/keyrings/ubuntu-archive-keyring.gpg
waydroid=${WAYDROID:-}
# The key repo.waydro.id signs with (its Release file's SignWith), as https://repo.waydro.id/waydroid.gpg serves it.
waydroid_key=7CE0331F71E0A238
mirror=https://snapshot.ubuntu.com/ubuntu/$snapshot
# Hologram's plymouth theme: the folder SPLASH_THEME names (frames made for a screen by plymouth/build.mjs --size),
# or the website's own files.
theme=${SPLASH_THEME:-$here/../../plymouth/hologram}
[ -f "$theme/hologram.plymouth" ] || { echo "no hologram.plymouth in $theme (SPLASH_THEME names the theme's folder)"; exit 66; }
root=$(mktemp -d)
mkdir -p "$out"
extra=
if [ -n "$waydroid" ]; then
  # Waydroid's own repository, as its install script adds it, with its key checked before anything is read from it.
  wkey=$(mktemp)
  curl -fsSL --retry 5 https://repo.waydro.id/waydroid.gpg -o "$wkey"
  gpg --show-keys --with-colons "$wkey" | grep -q "^fpr:.*$waydroid_key:" || { echo "repo.waydro.id's key is not $waydroid_key"; exit 66; }
  extra="deb [signed-by=$wkey] https://repo.waydro.id resolute main"
  mobile=$mobile,waydroid
fi

# apt is named: mmdebstrap's smallest variant of resolute does not bring it (measured: the first root had none).
base=apt,systemd-sysv,udev,dbus,dbus-user-session,libpam-systemd,polkitd,e2fsprogs,libarchive13t64,kmod,login,passwd,iproute2,procps,less,nano,ca-certificates,netbase,sudo,zstd,linux-image-virtual,snapd,apparmor
# Plasma Mobile's shell, its tweaks, and plasma-keyboard, the on-screen keyboard Plasma Mobile's own settings name
# for KWin (Ubuntu's package still recommends the older maliit-keyboard, a Qt 5 one, which is left out).
mobile=plasma-mobile,plasma-mobile-tweaks,plasma-keyboard
desktop=plasma-desktop,plasma-workspace,kwin-wayland,xwayland,libgl1-mesa-dri,libegl1,konsole,dolphin,kate,systemsettings,plasma-systemmonitor,breeze,breeze-icon-theme,plasma-workspace-wallpapers,kscreen,xdg-desktop-portal-kde,plasma-discover,plasma-discover-backend-snap,wl-clipboard,fonts-noto-core,plymouth,plymouth-label,plymouth-theme-spinner

# Documentation, manual pages and translations other than English are left out, as Debian's own slim images do.
set -f
mmdebstrap --variant=minbase --architectures=amd64 --keyring="$keyring" \
  --dpkgopt='path-exclude=/usr/share/doc/*' --dpkgopt='path-include=/usr/share/doc/*/copyright' \
  --dpkgopt='path-exclude=/usr/share/man/*' --dpkgopt='path-exclude=/usr/share/info/*' \
  --dpkgopt='path-exclude=/usr/share/locale/*' --dpkgopt='path-include=/usr/share/locale/en*' \
  --dpkgopt='path-include=/usr/share/locale/locale.alias' \
  --aptopt='Acquire::Check-Valid-Until "false"' \
  --aptopt='Acquire::Retries "8"' --aptopt='Acquire::https::Timeout "60"' \
  --include="$base,$desktop,$mobile" \
  --customize-hook='echo holo-ubuntu > "$1/etc/hostname"' \
  --customize-hook='printf "127.0.0.1 localhost\n127.0.1.1 holo-ubuntu\n" > "$1/etc/hosts"' \
  --customize-hook='printf "UUID='"$uuid"' / ext4 rw,relatime,errors=remount-ro 0 1\n" > "$1/etc/fstab"' \
  --customize-hook='rm -f "$1/etc/resolv.conf" && install -m 644 "'"$net"'/resolv.conf" "$1/etc/resolv.conf" && install -D -m 644 "'"$net"'/10-holospace.network" "$1/etc/systemd/network/10-holospace.network" && chroot "$1" systemctl enable systemd-networkd.service' \
  --customize-hook='chroot "$1" systemctl mask apt-daily.timer apt-daily-upgrade.timer fstrim.timer e2scrub_all.timer dpkg-db-backup.timer systemd-networkd-wait-online.service' \
  --customize-hook='chroot "$1" useradd -m -s /bin/bash -G sudo holo && chroot "$1" passwd -d holo && chroot "$1" passwd -d root' \
  --customize-hook='printf "holo ALL=(ALL) NOPASSWD:ALL\n" > "$1/etc/sudoers.d/holo" && chmod 440 "$1/etc/sudoers.d/holo"' \
  --customize-hook='install -D -m 644 "'"$here"'/holo-desktop.service" "$1/etc/systemd/system/holo-desktop.service" && chroot "$1" systemctl enable holo-desktop.service && chroot "$1" systemctl set-default graphical.target && chroot "$1" systemctl mask getty@tty1.service' \
  --customize-hook='install -D -m 644 "'"$here"'/kscreenlockerrc" "$1/etc/xdg/kscreenlockerrc" && printf "LANG=C.UTF-8
" > "$1/etc/default/locale"' \
  --customize-hook='sh "'"$here"'/look.sh" "$1"' \
  --customize-hook='install -D -m 755 "'"$here"'/holo-session" "$1/usr/local/bin/holo-session"' \
  --customize-hook='! [ -e "$1/usr/lib/systemd/system/NetworkManager.service" ] || chroot "$1" systemctl mask NetworkManager.service NetworkManager-wait-online.service' \
  --customize-hook='if [ -n "'"$waydroid"'" ]; then echo binder_linux > "$1/etc/modules-load.d/waydroid.conf"; install -D -m 644 "'"${wkey:-}"'" "$1/usr/share/keyrings/waydroid.gpg"; fi' \
  --customize-hook='install -D -m 755 "'"$here"'/holo-scale" "$1/usr/local/bin/holo-scale" && install -D -m 755 "'"$here"'/holo-shape" "$1/usr/local/bin/holo-shape" && install -D -m 644 "'"$here"'/holo-shape.rules" "$1/etc/udev/rules.d/90-holo-shape.rules" && install -D -m 644 "'"$here"'/holo-scale.desktop" "$1/etc/xdg/autostart/holo-scale.desktop"' \
  --customize-hook='sh "'"$here"'/splash.sh" "$1" "'"$theme"'"'   --customize-hook='chroot "$1" systemctl mask systemd-binfmt.service snapd.seeded.service && chroot "$1" systemctl disable snapd.service && touch "$1/etc/.updated" "$1/var/.updated"' \
  --customize-hook='rel=$(ls "$1/usr/lib/modules" | head -n 1) && printf "%s hold
" linux-image-virtual "linux-image-$rel" "linux-modules-$rel" | chroot "$1" dpkg --set-selections && echo "$rel" > "'"$out"'/kernel-release.txt"' \
  --customize-hook='rm -f "$1/etc/machine-id" "$1/var/lib/dbus/machine-id" && touch "$1/etc/machine-id"' \
  --customize-hook='cp "$1"/boot/vmlinuz-* "'"$out"'/vmlinuz" && grep -E "^CONFIG_(PVH|KERNEL_ZSTD|KERNEL_GZIP|MODULE_COMPRESS_ZSTD|MODULE_COMPRESS_ALL|MODULE_DECOMPRESS|VIRTIO_MMIO|VIRTIO_BLK|VIRTIO_NET|EXT4_FS|9P_FS|NET_9P_VIRTIO|VIRTIO_VSOCKETS|DRM_VIRTIO_GPU|VIRTIO_INPUT|VIRTIO_BALLOON|PAGE_REPORTING|SND_VIRTIO|SQUASHFS|BLK_DEV_LOOP|HYPERV_TIMER|LSM|ANDROID_BINDER_IPC|ANDROID_BINDERFS|PSI|MEMFD_CREATE)=" "$1"/boot/config-* > "'"$out"'/kernel-config.txt"' \
  --customize-hook='mkdir -p "'"$out"'/modules" && cp -a "$1"/usr/lib/modules/* "'"$out"'/modules/"' \
  --customize-hook='chroot "$1" dpkg-query -W -f "\${Package} \${Version}\n" > "'"$out"'/packages.txt"' \
  resolute "$root" \
  "deb [check-valid-until=no signed-by=$keyring] $mirror resolute main universe" \
  "deb [check-valid-until=no signed-by=$keyring] $mirror resolute-updates main universe" \
  "deb [check-valid-until=no signed-by=$keyring] $mirror resolute-security main universe" \
  ${extra:+"$extra"}
set +f

cat "$out/kernel-config.txt"
# hologram-hv's two requirements of the kernel, held here so a kernel that lacks one stops the build, not the boot.
grep -q '^CONFIG_PVH=y$' "$out/kernel-config.txt" || { echo "this kernel has no PVH entry (CONFIG_PVH=y): hologram-hv cannot enter it"; exit 65; }
grep -q '^CONFIG_MODULE_DECOMPRESS=y$' "$out/kernel-config.txt" || { echo "this kernel cannot unpack its own modules (CONFIG_MODULE_DECOMPRESS=y)"; exit 65; }

# The installed system reads Canonical's live archive, not the snapshot the build used.
cat > "$root/etc/apt/sources.list" <<'LIST'
deb http://archive.ubuntu.com/ubuntu resolute main universe
deb http://archive.ubuntu.com/ubuntu resolute-updates main universe
deb http://security.ubuntu.com/ubuntu resolute-security main universe
LIST
rm -f "$root"/etc/apt/sources.list.d/*
[ -z "$waydroid" ] || echo "deb [signed-by=/usr/share/keyrings/waydroid.gpg] https://repo.waydro.id resolute main" > "$root/etc/apt/sources.list.d/waydroid.list"

# The disk from a tarball with sorted names and one time, by the root's own mke2fs (see debian/root.sh for why).
tar --sort=name --mtime="@$SOURCE_DATE_EPOCH" --numeric-owner --format=pax \
  --pax-option=exthdr.name=%d/PaxHeaders/%f,delete=atime,delete=ctime \
  --exclude='./dev/*' -C "$root" -cf "$out/root.tar" .
mkdir -p "$root/run/disk"
mv "$out/root.tar" "$root/run/disk/root.tar"
# What is in it, a tenth more, and 2 GiB free for what a person installs, in whole 64 MiB. The disk is sparse on
# the computer and under hologram-hv's copy-on-write layer, so free room costs nothing until it is written.
mib=$(( $(stat -c %s "$root/run/disk/root.tar") / 1048576 * 11 / 10 + 2048 ))
size=$(( (mib + 63) / 64 * 64 ))M
truncate -s "$size" "$root/run/disk/disk.img"
chroot "$root" env E2FSPROGS_FAKE_TIME="$SOURCE_DATE_EPOCH" mke2fs -q -F -t ext4 -L root -U "$uuid" -E "hash_seed=$uuid" \
  -d /run/disk/root.tar /run/disk/disk.img
mv "$root/run/disk/disk.img" "$out/disk.img"
mv "$root/run/disk/root.tar" "$out/root.tar"
rm -rf "$root"
ls -l "$out"
( cd "$out" && sha256sum vmlinuz disk.img root.tar > SHA256SUMS && cat SHA256SUMS && cat kernel-release.txt && grep -E "^linux-image|^systemd |^snapd |^plasma-desktop |^kwin-wayland |^plasma-mobile |^waydroid |^libgl1-mesa-dri" packages.txt )
