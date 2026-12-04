#!/bin/sh
# Hologram's plymouth theme in a Debian root, as Debian's own theme packages put theirs: its folder, unchanged, at
# /usr/share/plymouth/themes/hologram, and plymouth-set-default-theme naming it. The initrd gets the bochs DRM driver
# (the machine's display) by name, as root.sh lists every module it holds, so plymouthd's drm renderer has a screen
# from the initrd on. root.sh runs this before it makes the initrd.
#
#   sh machine/debian/splash/install.sh <root> <theme-folder>
set -eu
root=${1:?root}
theme=${2:?theme folder}
dir=/usr/share/plymouth/themes/hologram
# two-step reads its frames from ImageDir; any other folder would be one the root does not have.
grep -qx "ModuleName=two-step" "$theme/hologram.plymouth" || { echo "$theme/hologram.plymouth: ModuleName is not two-step"; exit 65; }
grep -qx "ImageDir=$dir" "$theme/hologram.plymouth" || { echo "$theme/hologram.plymouth: ImageDir is not $dir"; exit 65; }
mkdir -p "$root$dir"
cp -R "$theme/." "$root$dir/"
chmod -R u=rwX,go=rX "$root$dir"
chroot "$root" plymouth-set-default-theme hologram
printf "bochs\n" >> "$root/etc/initramfs-tools/modules"
