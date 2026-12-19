# The native machine: Holo Linux on the computer's own hypervisor

The same machine as the tab's, run by the Hologram desktop app in real QEMU on the operating system's hypervisor (KVM on
Linux and in WSL2, Hypervisor.framework on macOS, the Windows Hypervisor Platform on Windows). The page asks for a
machine as it always has; where the desktop app is there, the machine runs natively, and where it is not, it runs in
the tab's emulator. One face, two engines.

## Measured (2026-12-06, AMD Ryzen AI Max 390, 24 threads, Windows 11; QEMU 10.2.1 with KVM inside WSL2)

The machine is the pinned Debian 13 of `hosts/web/machine/base.json`, built again here by `machine/debian/root.sh`: its
`vmlinuz`, `initrd.img` and `disk.img` have the pinned SHA-256s, byte for byte, and nothing in them was changed.

| | In the tab (emulator, Chromium) | Native (QEMU, KVM, q35, 4 CPUs) | Faster by |
|---|---|---|---|
| Power on to a shell | 39 s (first wake) | 4.35 s | 9x |
| A perl sieve, gzip of perl, find over /usr/share: first run | 127.7 s | 0.588 s | 217x |
| The same, run again | 59.3 s | 0.205 s | 289x |
| SHA-256 of 16 MB | about 55 s | 0.026 s | about 2,000x |
| Write 256 MB to the disk with fsync | over 300 s for 2 GB | 0.535 s | |

The native numbers were taken under nested virtualisation (KVM inside WSL2's own Hyper-V machine), so bare-metal KVM
and Hypervisor.framework should do no worse. The script is `desktop/native/bench.py`.

## What did not work, and why

- **QEMU's `microvm` machine** loses the end of the initrd it loads, on KVM, on WHPX and in TCG alike: Debian's
  initrd then lacks `/usr/sbin/modprobe` (its last entries), cannot load ext4 and stops in the initramfs. The standard
  `q35` machine loads the same files whole. Native runs use `q35`.
- **WHPX in the QEMU installed here** (11.0.50, a development snapshot) is erratic: `q35` ends with "Unexpected VP
  exit code 4" and `microvm` hangs in its firmware. A released QEMU must be measured before WHPX is offered; until
  then, a Windows computer with WSL2 runs the machine on KVM there.
- **mvm** (tinylabscom/mvm, Apache-2.0) runs microVMs on Firecracker and Apple's hypervisor, on Linux and on macOS 26+
  Apple Silicon only. It is not the engine (no Windows), but what it does is taken: a guest agent rather than SSH,
  egress denied by default through the host with names allowed one by one, a root verified at boot, warm standbys.

## The design

1. **One face.** The desktop app's preload gives Hologram's page one bridge, `hologramMachine`, as it gives
   `hologramBrowser`; `startMachine` uses it where it is there and the emulator otherwise. The machine's API
   (wake, sleep, run, type, console, files) is the same for both, so Q, its agents, the Computer tab and the IDE do
   not know which engine runs.
2. **κ throughout.** The kernel, the initrd and the disk are published as objects named by their BLAKE3 labels, as
   the tab's pieces are, and fetched from the same places; the disk is a copy-on-write overlay over the published
   one, so a person's machine costs only what they changed.
3. **Fast wake.** At sleep QEMU writes its state (migration to a file) beside the overlay, both kept by label; at wake
   it is restored, not booted.
4. **A guest agent.** Commands go as the tab's do (`/workspace/.hs-tasks`), over virtio-9p where the host has it
   (Linux, macOS, WSL2) and over a virtio-serial channel where it has not (QEMU on Windows).
5. **Secure by construction.** Hardware isolation; the bridge answers only Hologram's own page (the window navigates
   only within Hologram's origin); the guest's network is QEMU's user network with `restrict=on`, and its way out is
   the app's proxy, which refuses the person's own network as the tab's does.
6. **Proved.** A LexLean word decides which engine runs a machine (native where the app is and the person allowed it,
   the emulator otherwise) and what the page may ask of the bridge; a test holds the app's code to it, as
   `model/foundation/interface/app/src/BrowserViews.lex.tex` holds `desktop/browser-views.cjs`.

## With Tauri (decision T2, 2026-12-06): the machine moves into the Rust core

The owner chose Tauri for the desktop (`docs/prompts/TAURI-GPUI-PROMPT.md`, PR #131). That changes where the native
machine lives, and it removes QEMU.

**What Tauri does not change.** The guest's speed. The numbers above come from the hardware hypervisor, and any host,
Electron or Tauri, hands the guest the same CPU. The shell is not on the guest's path.

**What it changes.**

1. **No QEMU.** A Tauri core is Rust, so it can drive the hypervisor itself, in process, instead of starting QEMU (a
   C program of about two million lines with hundreds of devices). The machine needs five devices: a block disk, a
   console, a network, a vsock channel for the guest agent, and a shared folder. Rust machine monitors built that way
   exist on each OS:
   - Linux (and WSL2): KVM through rust-vmm's crates, as Firecracker and Cloud Hypervisor are built. Firecracker's own
     specification: at most 5 MiB of monitor memory and at most 125 ms to the guest's init.
   - macOS: Apple's Virtualization framework through `objc2-virtualization` (the app is signed with
     `com.apple.security.virtualization`), with virtio-fs and vsock built in.
   - Windows: the Windows Hypervisor Platform through Microsoft's OpenVMM (Rust, x64 and Arm64), or the smaller `whpx`
     bindings. This replaces the QEMU-on-WHPX path that failed here (the development QEMU 11.0.50 crashed on q35).
2. **Leaner.** The installer target in the Tauri brief is under 15 MB. Bundling QEMU would break it (QEMU for Windows
   is hundreds of megabytes installed); an in-process monitor adds a few megabytes. The machine's pieces still come by
   κ label, as the tab's do, so nothing is downloaded twice.
3. **Faster to wake.** Booting the kernel directly (its PVH entry, which the pinned Debian kernel has) with no
   firmware, the initrd not needed (the root's modules loaded by the host-built image), and a restored memory snapshot
   rather than a boot: tens of milliseconds to the guest's own code, against 4.35 s through QEMU's q35 and its BIOS.
   The `microvm` initrd damage found above was QEMU's loader; an own loader does not have it.
4. **More secure.** One memory-safe process, five devices instead of QEMU's surface. Tauri's capabilities name which
   window may call the `machine_*` commands, and the Tauri brief already decides those capabilities by the proved
   `app` words, so the machine's bridge falls under the same proof as every other grant. The guest's network leaves
   only through the host's proxy, which refuses the person's own network.
5. **One engine more.** Where no hypervisor is allowed (a locked-down PC), the core can run hologram-compute's
   emulator natively instead of in a tab: the same Rust, compiled for the CPU rather than WebAssembly, with no
   browser's limits (Firefox's refused executable memory, which crashed the tab's emulator, does not apply).

**What stays the same.** One face: the page asks for a machine, and the host answers natively or the tab emulates it.
The bridge is a Tauri command set instead of Electron's preload; its API (wake, sleep, run, type, console, files) is
unchanged, so Q, its agents, the Computer tab and the IDE do not know which engine runs.

**Open.** OpenVMM and the Virtualization framework are not yet measured here; step one is the same table as above,
per OS, against QEMU's numbers. The Windows choice (in-process WHP, or KVM inside WSL2) is decided by that table.

## Built: the machine in hologram-compute (`hologram-hv`, 2026-12-06)

The plan above is built, without QEMU, as a space beside hologram-compute's emulators: the crate `hologram-hv`,
in hologram-compute PR #193. That crate owns the monitor and the machine's LexLean model. Holospace owns the page's
side: choosing the engine, the face, and the tests that hold the native face to the tab's.

**Why there.** Its κ unit is the tab emulator's own: 4 KiB pages named by BLAKE3, the same manifest encoding, the
same device layout and the same 9P server. So one snapshot label can move between the tab and the native machine
(`docs/hv/snapshot-portability.md` there).

**Measured there** (`docs/hv/MEASURED.md`, same computer, WSL2 with nested KVM, 4 vCPUs, 2 GiB, the pinned Debian):

| | QEMU 10.2.1, q35 | hologram-hv | Target |
|---|---|---|---|
| Cold boot to the first command | 4.42 s (to a console shell) | 0.78 s | under 1 s: met |
| Cold boot to a console login shell | 4.42 s | 3.86 s | under 1 s: missed by 2.9 s (systemd and agetty in the guest) |
| Wake from a κ snapshot to the first command | none | 0.11 s (warm host cache), 0.74 to 0.91 s (cold) | under 200 ms: met warm, missed cold |
| Workload first run, and again | 0.47 s, 0.16 s | 0.35 s, 0.17 s | |
| 256 MB write with fsync | 0.38 s | 1.19 s | missed: 3 times slower (the disk runs on the vCPU thread) |
| Monitor memory (RSS outside guest RAM) | | 3.9 MB cold, 9 to 12 MB after a wake | under 10 MiB: met cold, over after some wakes |
| Binary | tens of MB plus firmware | 1.2 MB | |

**A second implementation, as a check.** A separate prototype in Rust (holospace PR #136's history, branch
`claude/native-machine-kvm`, `desktop/machine`) was built the same day from the same plan and measured with the same
workload. Its figures, five rounds, medians:

| | QEMU | Prototype |
|---|---|---|
| Cold boot to the first command | 4.87 s (to a console shell) | 1.00 s (0.87 s best) |
| Wake to the first command | | 0.11 s (warm cache; cold not measured) |
| New machine from a published snapshot, to the first command | | 0.075 s |
| 256 MB write with fsync | 0.54 s | 1.35 s |
| Monitor memory | 61.8 MiB | 3.7 MiB |

Two monitors written independently land within a few tenths of a second of each other, and both miss on fsync writes for
the same reason. The prototype's code moves into hologram-hv where hologram-hv lacks it:
- a new machine woken from a published snapshot's label, so a first wake is a restore and not a boot;
- `/workspace` kept mounted across a sleep (9P fids replayed into a fresh server at wake);
- Landlock confining the vCPU threads to the machine's own files;
- the Tauri capability generated from the model's window grant.

The two models become one: hologram-hv's (engine, calls per state, lifecycle, egress) with the prototype's window
grant and its theorems that no window but Hologram's own is allowed a call.

**The page's side** (next, once #108's `hosts/web/machine-app.mjs` is on main). The desktop app's machine plugin answers
commands named as the tab machine's face (wake, run, type, console, files, sleep), so a caller cannot tell which engine
runs. `startMachine` uses the plugin when the app is there and the proved engine word says native, and the tab's
emulator otherwise. A contract test holds the plugin's face to the emulator's, call by call and refusal by refusal.
A call to a sleeping machine is answered, never refused, as the tab's face does (`using()` in `hosts/web/agent-machine.mjs`
wakes it first):
- files while asleep are served without waking, from the snapshot's 9P tree or overlay;
- run and type while asleep answer "wake first", and the plugin wakes the machine and then makes the call.

Only two refusals reach the page: a window other than Hologram's own, and a call made while the machine is waking or
sleeping. The merged model proves both: `callGranted` and the window parameter of `callAnswer`, with
`otherWindowRefused`, `grantOwnWindowOnly` and `grantAgreesWithAnswer`.
Only Hologram's own window holds the capability.
