# Debian with plymouthd's splash

Real plymouthd, Debian's own `plymouth` package, drawing Hologram's theme on the in-tab machine's display while Debian 13's systemd boots, then handing over to the login prompt on tty1.

Why this machine: base.json's `debian` is Debian 13 amd64 with its own 6.12 kernel, an initramfs-tools initrd and systemd. Its emulator gives it a bochs display, which the kernel's `bochs` DRM driver turns into `/dev/dri/card0`, and plymouthd's drm renderer draws there. The riscv64 `holoLinux` has no display device, and the Alpine machines have no plymouth in their boot.

## Build

The root, on Linux as root (mmdebstrap, from Debian's snapshot archive):

    SPLASH=1 sh machine/debian/root.sh <folder>

`SPLASH=1` adds `plymouth` and `plymouth-themes` (Debian ships the two-step plugin there), copies `hosts/web/plymouth/hologram/` (the website splash's own files, unchanged) to `/usr/share/plymouth/themes/hologram`, makes it the default theme, and puts `bochs` in the initrd ([install.sh](install.sh)). `SPLASH_THEME=<folder>` names another theme folder. The theme must say `ModuleName=two-step` and `ImageDir=/usr/share/plymouth/themes/hologram`.

The machine, from `hosts/web/`:

    DEBIAN_ROOT=<folder> node --max-old-space-size=12288 machine/build-x64.mjs --debian-splash --pin

It boots with `splash plymouth.ignore-serial-consoles`, runs until plymouthd has drawn the theme in the middle of the screen, and snapshots there. It then boots that snapshot on to the login prompt, logs in on the serial console and fails unless `/proc/cmdline` says `splash`, the default theme is `hologram` and `plymouth-start.service` succeeded. It writes `machine/dist/debianSplash-splash.png` and `debianSplash-booted.png`, the machine by name in `machine/dist/kappa/`, and its record's label in `machine/dist/machine.json` as `debianSplash.machine`.

## See it

Serve `hosts/web/` (for example `npx http-server shell`) and open `boot.html`. With no `#machine=`, the page boots the machine this checkout built; `#machine=blake3:<label>` boots a published one from `machine/sources.json`'s places. The splash is the first frame; the rest of the boot runs in the tab; at `login:` click the screen and type `root`.

## Publishing

`machine/dist/kappa/` is published like the other machines (machine/release.mjs, filebase-upload.sh), and the label then goes in a link (`boot.html#machine=…`) or a catalog. That needs the publishing credentials and is not done by the build.
