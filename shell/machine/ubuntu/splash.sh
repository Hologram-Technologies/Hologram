#!/bin/sh
# Hologram's plymouth theme in the Ubuntu root, as Ubuntu's own theme packages put theirs: its folder at
# /usr/share/plymouth/themes/hologram and named as the default theme, with the unit that starts plymouthd
# (holo-splash.service). Ubuntu's own quit units are masked: the desktop's unit ends the splash, once.
#
#   sh machine/ubuntu/splash.sh <root> <theme-folder>
set -eu
root=${1:?root}
theme=${2:?theme folder}
here=$(cd "$(dirname "$0")" && pwd)
dir=/usr/share/plymouth/themes/hologram
grep -qx "ModuleName=two-step" "$theme/hologram.plymouth" || { echo "$theme/hologram.plymouth: ModuleName is not two-step"; exit 65; }
grep -qx "ImageDir=$dir" "$theme/hologram.plymouth" || { echo "$theme/hologram.plymouth: ImageDir is not $dir"; exit 65; }
# The plugin the theme names must be in the root (Ubuntu ships two-step in plymouth-theme-spinner): without it
# plymouthd falls back to text.
find "$root/usr/lib" -path '*/plymouth/two-step.so' | grep -q . || { echo "this root has no two-step plymouth plugin"; exit 65; }
mkdir -p "$root$dir"
cp -R "$theme/." "$root$dir/"
chmod -R u=rwX,go=rX "$root$dir"
mkdir -p "$root/etc/plymouth"
printf "[Daemon]\nTheme=hologram\nShowDelay=0\n" > "$root/etc/plymouth/plymouthd.conf"
install -D -m 644 "$here/holo-splash.service" "$root/etc/systemd/system/holo-splash.service"
chroot "$root" systemctl enable holo-splash.service
chroot "$root" systemctl mask plymouth-quit.service plymouth-quit-wait.service
