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
# two-step will not show a theme without the pictures of its password dialog (measured: "loading lock image",
# "can't show splash", and Ubuntu's spinner shown in its place). Hologram's theme has none, the machine never asks
# for a password at boot, so the root's own spinner theme lends its files, unchanged.
for f in lock box bullet entry capslock keyboard keymap-render; do
  [ -e "$root$dir/$f.png" ] || [ ! -e "$root/usr/share/plymouth/themes/spinner/$f.png" ] || cp "$root/usr/share/plymouth/themes/spinner/$f.png" "$root$dir/$f.png"
done
# Which of them this plymouth asks for is its own matter (Ubuntu's spinner has no box.png); the lock is the one it was
# seen to stop at, and whether the theme was shown is held by the build's boot (splash_shown), not guessed here.
[ -e "$root$dir/lock.png" ] || { echo "the theme has no lock.png and the root's spinner theme has none to lend"; exit 65; }
ls "$root$dir" | grep -v '^progress-' | tr '
' ' '; echo
# A theme with no end animation must say its progress frames span the whole boot. Left at plymouth's 0.9, two-step
# divides the boot's progress by it, so the last tenth asks for a frame past the last one: plymouthd then stops on
# an assertion when told to quit, and the desktop waits 30 s for it (measured: desktop at 46 to 50 s, not 16).
grep -q '^ShowAnimationPercent=' "$root$dir/hologram.plymouth" || sed -i 's/^\[two-step\]$/[two-step]
ShowAnimationPercent=1.0/' "$root$dir/hologram.plymouth"
grep -qx 'ShowAnimationPercent=1.0' "$root$dir/hologram.plymouth" || { echo "the theme does not say ShowAnimationPercent=1.0"; exit 65; }
chmod -R u=rwX,go=rX "$root$dir"
mkdir -p "$root/etc/plymouth"
printf "[Daemon]\nTheme=hologram\nShowDelay=0\n" > "$root/etc/plymouth/plymouthd.conf"
install -D -m 644 "$here/holo-splash.service" "$root/etc/systemd/system/holo-splash.service"
chroot "$root" systemctl enable holo-splash.service
chroot "$root" systemctl mask plymouth-quit.service plymouth-quit-wait.service
