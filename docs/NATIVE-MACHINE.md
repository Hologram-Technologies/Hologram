# The native machine: Holo Linux on the computer's own hypervisor

The same machine as the tab's, run by the Hologram desktop app in real QEMU on the operating system's hypervisor (KVM on
Linux and in WSL2, Hypervisor.framework on macOS, the Windows Hypervisor Platform on Windows). The page asks for a
machine as it always has; where the desktop app is there, the machine runs natively, and where it is not, it runs in
the tab's emulator. One face, two engines.

## Measured (2026-12-06, AMD Ryzen AI Max 390, 24 threads, Windows 11; QEMU 10.2.1 with KVM inside WSL2)

The machine is the pinned Debian 13 of `shell/machine/base.json`, built again here by `machine/debian/root.sh`: its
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
   `ui/app/src/BrowserViews.lex.tex` holds `desktop/browser-views.cjs`.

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

## Built: the machine in Rust, without QEMU (`desktop/machine`, 2026-12-06)

The plan above, done for Linux KVM and measured. The crate `holo-machine` is the monitor the Tauri plugin (step 2d of
`docs/prompts/TAURI-GPUI-PROMPT.md`) wraps; `desktop/machine/README.md` gives its API.

**Decided by a proved model.** `desktop/machine/model/src/Machine.lex.tex` holds every decision as a LexLean word:
which engine runs a machine (`engineFor`), which page call a window may make in which state (`callAnswer`, and
`callGranted` for the Tauri capability), the lifecycle (asleep, waking, awake, sleeping: `lifecycleNext`) and the
guest's egress (`egressV4`, `egressV6`: deny by default, a host must be named, private, loopback, link-local, shared,
multicast and documentation ranges refused whatever the name, ports 80 and 443 only). Lean's kernel proves 33 theorems
about them (`MachineProofs.lex.tex`), among them: native only where the app, a hypervisor and the person's permission
all hold; no window but Hologram's own is ever allowed a call; run, type and sleep only when awake; no address in a
private range is ever reached. `lexlean production build` (0.4.6) projects the root `machineDecide` to certified
`rust-core`: `no_std`, `forbid(unsafe_code)`, with LexLean's certificates relating it to the model. The crate is
committed as projected, and CI projects it again and fails if one byte differs. The monitor decides nothing itself:
`vmm/src/policy.rs` only names the words' numbers. No projection gap was met.

The gate fails when it should. Planted defect: `10.0.0.0/8` dropped from `privateV4`. `lexlean production build`
then stops with `error[LLV7002]: Lean rejected HoloMachine.MachineProofs: omega could not prove the goal`, at the
theorem that refuses 10/8, and nothing is projected. Restored, `model/project.sh --check` says "the committed crate is
the model's projection".

**The monitor.** In process, on rust-vmm's `kvm-ioctls`, `vm-superio`, `vmm-sys-util` and `seccompiler`. vm-memory and
linux-loader were not taken: one 2 GiB mapping and a 150-line ELF loader are smaller, and the snapshot needs to own
the mapping. The kernel boots through its PVH entry with no firmware (the pinned zstd bzImage is unpacked once to its
ELF). The devices are COM1, virtio-blk over a copy-on-write overlay of the published disk (4 KiB blocks), virtio-vsock,
and virtio-9p for `/workspace`, all on PCI with MSI-X. The guest has no network device. Its only way out is an HTTP
proxy on vsock port 3128, decided per connection by the proved egress word, which the guest agent offers on the
guest's 127.0.0.1:3128 (vsock instead of virtio-net: there is no device to bypass the proxy, and no TCP/IP stack in the
monitor). The guest agent (`agent/`, a 550 KB static binary in the initrd) replaces the `/workspace/.hs-tasks` runner:
commands go over vsock and return their stdout, stderr and exit code as they come. Hand-written Rust: 4,710 lines of
code (monitor 4,439, agent 271), against QEMU's two million. The projected policy crate is 1,176 lines.

**κ addressing.** A snapshot is a manifest named by its BLAKE3 label: the CPU and device state, then the label of each
1 MiB piece of memory and of the disk overlay. Pieces are named as the tab's store names them (`labelOf`,
shell/store.mjs) and kept once in a store any number of machines share. A sleep reads and labels only pieces holding
pages written since the wake (from /proc/self/pagemap), and writes only those the store lacks. One `syncfs` makes them
durable before they are named, so a crash never leaves a name without its bytes. A wake maps each held piece
copy-on-write in place, and zero pieces cost nothing. hologram-compute's `PieceTree` was not used for naming: its chaining values depend on a piece's
position, so equal bytes at two offsets get two names, and sharing needs names that depend on the bytes alone. The
gain is the published machine: the pinned Debian booted once, settled and slept is one label, and every new machine's
first wake is a restore of it rather than a boot.

**Secure by construction.** Memory-safe Rust with 31 `unsafe` blocks, each commented with why it holds: guest-memory
copies (all in `mem.rs`, bounds-checked), KVM ioctls, mmap, the plain-data copies of KVM structures in `snap.rs`, and
the agent's fork-time calls. The vCPU threads run under a seccomp allowlist that ends the process on any other system
call. They are started by a thread that first confines itself with Landlock, so neither they nor any thread they
start can open a host file outside the published pieces (read only), the machine's state, the κ store and the shared
folder. The 9p server, which does not itself stop `..`, is confined by that ruleset whatever the guest asks. The
caller's own thread (the Tauri app's) is not confined. The Tauri capability for the `machine_*` commands is generated
from `callGranted` (`holo-machine capability main`), and only Hologram's own window holds it.

### Measured (2026-12-06, same computer, WSL2 Ubuntu, nested KVM, 4 vCPUs and 2 GiB each, 5 rounds, medians)

Load average 1.6 to 2.1 during the run (other sessions working). Same pinned kernel and disk. QEMU boots Debian's own
initrd; the native machine boots its own 2.4 MB initrd (`initrd/mkinit.sh`). "Shell" is the serial login's shell for QEMU
and the guest agent's first answer for the native machine: a command running in Debian's root. Script:
`desktop/machine/bench/run.sh`.

| | QEMU 10.2.1, q35 | Native, cold boot | Native, new machine from the published label | Target |
|---|---|---|---|---|
| Power on to a shell | 4.87 s (3.66 to 8.97) | 1.00 s (0.87 to 1.96) | 0.075 s (0.039 to 0.109) | cold boot under 1 s: at it, not under, at the median; 0.87 s best |
| ... to systemd `running` | 4.91 s | 2.32 s | 0.23 s | |
| Wake from its own sleep, to running vCPUs | none (QEMU's migration was not measured) | 25 ms (19 to 37) | 27 ms | |
| Wake from its own sleep, to a shell | | 53 ms (46 to 144) | (in the column's 0.075 s) | under 200 ms: met |
| Sleep (memory and disk to the κ store) | | 0.67 s (481 pieces labelled, 201 new) | 0.55 s (407 labelled, 146 new) | |
| Workload, first run (perl sieve, gzip, find) | 0.440 s | 0.242 s | 0.641 s (pages fault in from pieces) | |
| Workload, again | 0.236 s | 0.184 s | 0.173 s | |
| SHA-256 of 16 MB | 0.046 s | 0.037 s | 0.047 s | |
| Write 256 MB with fsync | 0.54 s | 1.35 s | 1.17 s | |
| Monitor memory (RSS outside guest RAM) | 61.8 MiB | 3.7 MiB; 6.5 MiB after a wake | 4.7 MiB | under 10 MiB: met |
| Binary | 31.3 MB (`qemu-system-x86_64`, before its shared libraries) | 1.02 MB (`holo-machine`, stripped, with the CLI) | | |

What the table says:
- A first wake from the published label is 65 times faster to a shell than QEMU's boot, and 13 times faster than the
  native cold boot. This is what κ addressing buys.
- The guest's own work runs at the hypervisor's speed under either monitor.
- The monitor is a sixteenth of QEMU's memory and a thirtieth of its size.

**Missed, and by how much.**
- *Writes with fsync are 2.5 times slower than QEMU's* (1.35 s against 0.54 s for 256 MB). The disk's requests are
  served on the vCPU thread that notified them, one at a time, through 4 KiB copy-on-write blocks, and each flush
  rewrites the overlay's block map. The fixes are an I/O thread with ioeventfd, larger overlay blocks, and the map
  flushed only when it changed since the last flush.
- *Cold boot is at the 1 s target, not under it:* 1.00 s median, 0.87 s best, 1.96 s under load. The guest kernel
  takes about 0.4 s before init (nested virtualisation makes each exit dear) and about 0.5 s loading 13 modules (the
  pinned kernel builds ext4, virtio-blk, vsock and 9p as modules), now in three parallel chains. A kernel with those built
  in would cut the second part. The published label makes the cold boot rare: only a machine with no snapshot anywhere
  boots.

**Not done, and open.**
- The Windows engine is a skeleton. `holo-machine probe` on this computer creates and sets up a 4-processor WHP
  partition (the platform answers), and the engine then refuses by name. The vCPU loop, the IRQ chip and the CPU-state
  snapshot are KVM's and must be written for WHP; the boot, virtio, disk, vsock, 9p and κ code moves over unchanged.
- The macOS engine is a skeleton (Virtualization.framework); CI compile-checks both.
- The console is the serial port (an exit per character). For the terminal, a virtio-console would be faster.
- The κ store is local. Fetching pieces from Hologram's places by label (as the tab does), verified with
  `Store::get`, is the next step. The published label above exists only on this computer.
- No measurement on bare-metal KVM or on another computer yet. These numbers are under nested virtualisation, which
  should flatter neither monitor.
