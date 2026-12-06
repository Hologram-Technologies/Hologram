# holo-machine: Hologram's native Linux machine

The tab's machine, run on the computer's own hypervisor inside the desktop app's process, with no QEMU. Same face
(wake, sleep, run, type, console, files), so callers cannot tell which engine runs. Measured against QEMU in
`docs/NATIVE-MACHINE.md`.

| Path | What it is |
| --- | --- |
| `model/` | The LexLean model: `src/Machine.lex.tex` (which engine runs, which page call a window may make in which state, the lifecycle, network egress) and `src/MachineProofs.lex.tex` (33 theorems Lean's kernel proves, written by `gen-proofs.py`). `project.sh` checks, proves and projects it. |
| `policy/holo_machine_policy` | LexLean's certified `rust-core` projection of `HoloMachine.Machine.machineDecide`: `no_std`, `forbid(unsafe_code)`, unedited. CI projects it again and fails if it differs. |
| `vmm/` | The crate `holo-machine`: the monitor (I/O only; every decision is a call to the projected crate, `src/policy.rs`) and the `holo-machine` command line. |
| `agent/` | The guest agent, a static binary in the initrd: commands over vsock, the guest end of the egress proxy. |
| `initrd/mkinit.sh` | The initrd: busybox, the modules the root and devices need (from the disk itself), the agent. |
| `bench/` | The QEMU baseline and the table's script. |

## The API (for the Tauri plugin, step 2d)

```rust
use holo_machine::{Config, Machine, Window, policy};
let mut cfg = Config::new(kernel, Some(initrd), disk, state_dir, workspace_dir);
cfg.store = pieces_dir;                     // the κ store, shared by every machine
cfg.from = Some("blake3:…".into());         // a published snapshot: a new machine's first wake is a restore
cfg.egress = vec!["deb.debian.org".into()]; // hosts the guest may reach; none by default
let m = Machine::new(cfg);                  // asleep
m.wake(Window::Own)?;                       // restores from its own sleep, else `from`, else boots
m.ready(Duration::from_secs(30))?;          // the guest agent answers
let out = m.run(Window::Own, "uname -a", "/workspace", timeout)?;  // Output { stdout, stderr, exit }
m.type_keys(Window::Own, b"ls\n")?;         // the serial console, as the person types
let console = m.console(Window::Own)?;      // .recent(), .listen(Box<dyn Fn(&[u8])>) -> id, .unlisten(id)
let files = m.files(Window::Own)?;          // the shared folder: list, read, write, remove (confined)
let slept = m.sleep(Window::Own)?;          // Slept { label, pieces_labelled, pieces_new, took }
```

Every call first asks the proved word `callAnswer` with the calling window and the machine's state, and is refused by
name (`Error::Refused`: `machine.grant`, `machine.asleep`, `machine.awake`, `machine.busy`, `machine.call`). A plugin
maps a Tauri window to `Window::Own` only for Hologram's own window. `policy::tauri_capability(label)` gives the
plugin's capability file, generated from `callGranted` (`holo-machine capability main`). `policy::engine_for(app,
hypervisor_available(), allowed)` chooses this engine or the tab's emulator.

The console should reach the page over a Tauri channel (`console.listen` gives bytes as the UART writes them).

## Try it (Linux, as root, with /dev/kvm)

```sh
cargo build --release -p holo-machine
cargo build --release -p holo-agent --target x86_64-unknown-linux-musl
bash initrd/mkinit.sh disk.img target/x86_64-unknown-linux-musl/release/holo-agent initrd.img
target/release/holo-machine run --kernel vmlinuz --initrd initrd.img --disk disk.img --state s --workspace w -- uname -a
target/release/holo-machine sleep ...same...      # prints the snapshot's label
target/release/holo-machine bench ...same...      # the table's native rows
```

## Engines

- Linux (and WSL2): KVM, in process (`vmm/src/linux`). Working.
- Windows: the Windows Hypervisor Platform (`vmm/src/windows.rs`). A skeleton: it creates and sets up a WHP partition
  (`holo-machine probe`), then refuses by name. The Linux engine's boot, virtio, block, vsock and 9p code is not
  KVM's and moves to it unchanged; what is KVM's is the vCPU loop, the IRQ chip and the snapshot of CPU state.
- macOS: Virtualization.framework through objc2-virtualization (`vmm/src/macos.rs`). A skeleton.
