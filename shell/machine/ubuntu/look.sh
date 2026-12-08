#!/bin/sh
# Hologram's arrangement of Plasma, put into the root at $1: the look-and-feel package (look/), made the default
# for every person, with the wallpaper chosen from what this release of Plasma ships. Also what keeps a first
# start short and an idle machine quiet: no splash screen (it holds the desktop back until its stages have
# passed), and no file indexer.
set -eu
root=${1:?root}
here=$(cd "$(dirname "$0")" && pwd)
dest=$root/usr/share/plasma/look-and-feel/ai.hologram.desktop
mkdir -p "$dest"
cp -r "$here/look/." "$dest/"
# A photograph of mountains or water if this Plasma has one, by name, in this order; else Plasma's own default.
pick=
for name in EveningGlow Altai Mountain Kay Cascade BytheWater ColdRipple IceCold PastelHills Next; do
  [ -d "$root/usr/share/wallpapers/$name" ] && { pick=$name; break; }
done
[ -n "$pick" ] || pick=$(ls "$root/usr/share/wallpapers" | head -n 1)
echo "wallpaper $pick (of: $(ls "$root/usr/share/wallpapers" | tr '\n' ' '))"
sed -i "s|WALLPAPER|file:///usr/share/wallpapers/$pick/|" "$dest/contents/layouts/org.kde.plasma.desktop-layout.js"
mkdir -p "$root/etc/xdg"
cat > "$root/etc/xdg/kdeglobals" <<'CONF'
[General]
ColorScheme=BreezeDark

[Icons]
Theme=breeze-dark

[KDE]
LookAndFeelPackage=ai.hologram.desktop
CONF
printf '[Theme]\nname=breeze-dark\n' > "$root/etc/xdg/plasmarc"
printf '[KSplash]\nEngine=none\nTheme=None\n' > "$root/etc/xdg/ksplashrc"
printf '[Basic Settings]\nIndexing-Enabled=false\n' > "$root/etc/xdg/baloofilerc"
# Applications take their colours from kdeglobals itself, not from the scheme's name: the dark scheme's own colours,
# as Plasma ships them, go in whole, or toolbars stay light under a dark desktop.
sed -e '/^\[General\]/,/^$/d' "$root/usr/share/color-schemes/BreezeDark.colors" >> "$root/etc/xdg/kdeglobals"
