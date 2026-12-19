# Hologram as a real Linux machine: exploration and recommendation

2026-12-07. Exploration only; nothing here is built. "Measured" means a number already in a repository, a pull
request, or taken today on the live site (one Windows desktop, Chromium 156, read-only). "Unmeasured" means a target
with no number behind it yet. Code was read at `origin/main` 1d5f8b7e; the engine at hologram-compute 629be88.

## The vision this serves

The owner's words, 2026-12-07:

> Hologram is self-verifying agentic operating system powered by existing internet infrastructure. Enabling to
> seamlessly, quickly and securely to run any existing open source software, natively in browser and without a
> need for a server, cloud or a VPS. It just works!

And the objective beneath it: "fully compatible with the entire existing Linux, CNCF, Kubernetes and OCI
ecosystem ... all anchored in k addressing and 100% serverless. delivering: Sovereign Cloud experience for users
and agents alike."

**What "serverless" means, confirmed by the owner.** The coordinating session asked the owner "Is that reading of
'serverless' right?" and relayed the answer: "Yes, that's right". This session did not hear it directly. The
rule: public infrastructure that already exists (registries, mirrors, content networks, static hosting, DNS,
public relays, peers) may be relied on; a server, cloud account or rented machine the person must run, and any
service Hologram runs, may not.

Still the coordinating session's reading, not confirmed by the owner: "natively in browser" keeps the tab a
first-class path, not a fallback to the app.

**Where this document falls short of the vision, stated first.** The vision says "quickly" and "in browser"
together. The evidence here says a browser tab runs existing Linux software 100 to 500 times slower than the
same computer runs it natively, because a browser gives a page no access to the processor's virtualisation. This
document's answer (decision L1, app first) reaches "quickly" by leaving the browser. That is a real gap between
the vision and the recommendation, and it is the owner's to resolve; see "What existing software costs in the
tab" and open item 7.

## Recommendation

Revised the same day, after the owner showed what they expect: a full Ubuntu GNOME desktop in a window, as Hyper-V
shows it, sharp and responsive, with kernel and SSH access, on the person's own hardware.

That picture is hardware virtualisation, and it is reachable. Deliver it with Hologram's Tauri app and
`hologram-hv`: the Linux desktop is the app's window, at the monitor's own resolution, on the computer's own
processor, resumed by κ (its BLAKE3 label) in about a tenth of a second and never booted. The owner's first picture
says "Graphics: llvmpipe": that desktop is drawn in software and feels local only because the processor is real.
So no GPU pass-through is needed; a real processor and a framebuffer at native resolution are enough.

A browser tab cannot give that picture. A tab has no access to the processor's virtualisation, so the same Linux
runs there on Hologram's emulator, 100 to 500 times slower. gethologram.ai should therefore run the *same machine,
by the same κ* on the best engine present: native where the app is installed, the tab emulator otherwise, with the
tab honest about what it is (a real shell at once, a lighter desktop, and one button that continues the same
machine natively). One machine, one face, two engines, chosen by a proved word.

## What the owner asked for, point by point

| Asked | Answer |
|---|---|
| Looks and feels like a local Linux desktop (the Hyper-V pictures) | Yes in the Tauri app. Not in a tab: see Limits |
| Make the most of κ addressing and hologram-compute | Yes. Both engines already share 4 KiB pieces named by BLAKE3; a native wake from a κ snapshot is 0.11 s measured, a new machine from a published label 0.075 s |
| Highest resolution, sharp | Yes natively, with one missing part: `hologram-hv` has no display device today (verified: no display code in `crates/hologram-hv`). It needs a virtio-gpu 2D device (a plain screen the guest draws to) sized from the real monitor, drawn by the app with wgpu |
| Use Hologram's native Tauri | Yes, it is the right vehicle. `desktop-tauri/` is on main (3.4 MB binary, PR #141); `hologram-hv` is 1.2 MB. Wiring the machine into it is not done (PR #143 is the page's half) |
| Windows, macOS | Linux and WSL2 work today through KVM. On Windows without WSL2 the monitor stops at the first interrupt-controller access; on macOS it only validates its configuration (`docs/hv/MEASURED.md`). Both are real work |
| Serverless | Yes. Pieces come from static hosts and IPFS gateways, each checked against its label |
| Full kernel access | Yes on both engines: an unmodified Debian or Alpine kernel, root, loadable modules, any kernel the person builds |
| SSH access | Natively yes: the monitor forwards a loopback port to the guest's sshd (not built; no forwarding code exists yet). In a tab: `ssh` out needs the router extension; `ssh` in is impossible, because a tab cannot listen. A person's own devices could reach a tab's shell over the relay Hologram already uses for device sync; unbuilt |
| The user's hardware | Natively: every core, real RAM, the real display. Not at first: GPU acceleration in the guest, USB devices |
| LexLean and the Prism SDK | The machine is already a Prism app made with `prism-code` (holo-linux: it answers `holospace.machine` with a label, 49 theorems). The decisions below become words in that model and in `hologram-hv`'s policy model |
| Abstract all complexity | One button: Open. No image to pick, no installer, no boot. The engine, the RAM and the screen size are decided by words, not by the person |

## What exists today (verified)

### The tab machine

| Fact | Evidence |
|---|---|
| Hologram's own x86-64 core (Rust, WebAssembly) runs unmodified Alpine 3.24.4 (kernel 6.18) and Debian 13 (kernel 6.12, systemd), each resumed from a snapshot, never cold-booted | `hosts/web/machine/base.json` (`x64`, `debian`), `docs/ARCHITECTURE.md` |
| Resume "by name" already exists: the machine starts from a manifest and asks for each 4 KiB RAM page and disk block by its BLAKE3 name, taking it only if the bytes match. Pieces ship in a hot pack (fetched before start), a warm pack and cold packs, kept in the Cache API forever | `hosts/web/machine-pieces.mjs`, `hosts/web/machine-app.mjs` |
| Three engine tiers: interpreter, decode-once fast path, and a compiler that turns guest code pages into WebAssembly | hologram-compute `x64_jit.rs`, PR #167 |
| Devices: disk, console, network card, shared folder (9p), keyboard, tablet, a plain framebuffer (default 1024x768; 1920x1080 is refused today). One processor. No GPU, no sound, SSE2 only | hologram-compute `x64.rs`, holo-linux `Kernel.Record`, `Kernel.Cpu` |
| Display: only changed rows cross from the worker; drawn by WebGPU, else a 2D canvas. Idle costs 0 bytes a frame; a blinking cursor 64 KB against 3 MB for a full frame | `hosts/web/machine-display.mjs`, `hosts/web/display-rows.mjs`, PR #71 |
| Network: the guest has TCP only (UDP is DHCP and DNS alone; no ping). The page answers it as HTTP: a mirror of packages named by κ, else the router extension's fetch without the visitor's cookies; private addresses are refused. HTTPS is ended in the page with a per-machine authority whose key cannot be exported | `hosts/web/machine-net.mjs`, `machine-tls.mjs`, `machine-ca.mjs`, `router-extension.mjs`, hologram-compute `net.rs` |
| Files: the guest's `/workspace` and the editor's workspace are kept as one folder | `hosts/web/machine-workspace.mjs` |
| Execution is deterministic: the guest clock is its instruction count (TSC = steps x 128), and a build fails if its snapshot hash differs | hologram-compute `x64.rs` header, PR #167 |
| Graphical images exist: Alpine with Xfce, and Debian with Xfce and Firefox ESR, both published in the catalog of 25 systems | `base.json` (`x64desktop`, `debianDesktop`), holo-linux PR #10 |
| A page whose whole screen is the machine exists in the source but is not published: `boot.html` (Debian drawing Hologram's Plymouth theme). It answers 404 on the live site today | `hosts/web/boot.mjs`; checked live |

What a visitor reaches today: the "System Console" icon opens `console.html`, the kernel console, which has four
Linux buttons under its app opener. There is no machine window on the desktop. Windows are same-site iframes
(`hosts/web/wm.mjs`).

### Numbers

| Measure | Value | Source |
|---|---|---|
| Alpine at its prompt, live site, first visit / second visit | 8.6 s / 1.5 s | measured today |
| First command after resume (`echo`) | 0.3 s | measured today |
| 30,000-iteration shell loop: tab / native | over 30 s today (26.9 s interpreted) / 0.05 s | measured today; hologram-compute `docs/research/x64-idle-and-block-profile.md` |
| Emulator speed, compiled tier | 54 M instructions/s Chromium, 42 M Firefox 161; WebKit unmeasured | hologram-compute PR #182 |
| Same workload, tab against native | 127.7 s against 0.59 s: 217 times slower | `docs/NATIVE-MACHINE.md` |
| Debian console, cold / warm, to a prompt | Chromium 9.0 / 6.6 s, Firefox 70.6 / 7.0 s, WebKit 16.4 / 10.9 s | PR #104 (Phase 0) |
| Debian console, bytes on a first visit | 52 to 59 MB (hot pack 11.7 MB, warm 25.9 MB) | PR #104, PR #43 |
| Debian console, peak memory | Chromium 2.3 GB, Firefox 2.7 GB, WebKit 4.7 GB (budget was 1.5 GB) | PR #104 |
| Debian desktop: first frame; shell | 18.2 s cold, 7.1 s warm (Chromium); the shell never answered in 129 to 151 s; WebKit failed | PR #104 |
| Debian desktop: download; memory | 321 MB; 2.5 GB, 4.6 GB with Firefox ESR open | PR #104 |
| Alpine desktop: first frame; prompt | 11.7 s; 97 s cold, 64 s warm (Chromium) | PR #104 |
| Idle machine at its prompt | about a fifth of a core (Chromium 19 to 21%, Firefox 43 to 52%) | hologram-compute idle study |
| Native machine (hologram-hv, KVM) | cold boot to a command 0.78 s, wake 0.11 s, 3.9 MB monitor | `docs/NATIVE-MACHINE.md` |
| Home page first paint | 2.6 s first visit, 0.5 s repeat | PR #79 |
| Cross-origin isolation on the live site | not served: `crossOriginIsolated` is false, `SharedArrayBuffer` undefined | measured today |
| Any phone, real Safari | never measured | PR #104, PR #108 |

### The desktop the page draws

`hosts/web/home.mjs` boots a splash whose every step is decided by a proved word, then starts the top bar
(`desktop.mjs`), windows (`wm.mjs`), icons (`desk.mjs`), panels, sign-in (`login.mjs`, `account.mjs`: a Prism ID
unlocked by the device's passkey) and Q (`q.mjs`). The icons, folders and Trash are records in the page's own
storage, not files. That is the part that is simulated.

### In flight

PR #136 (merged) records the native machine. PR #143 (open, based on #108, not main) makes `startMachine` use the
desktop app's plugin when it answers `native`, with the same face (wake, run, type, console, files, sleep, stop) and
two refusals (`machine.grant`, `machine.busy`). PR #108 (open) gives Q a computer: tools `machine.run`,
`machine.look`, `machine.input`; its wake takes 39 s cold and 9 to 10 s from sleep.

## The candidates

| | Lean | Fast | Secure | Every visitor |
|---|---|---|---|---|
| 1. Linux as the whole screen (Xfce framebuffer) | No: 150 to 320 MB, 2.3 to 4.6 GB | No: the window manager, panel and every repaint run 100 to 500 times slower than native; first frame 12 to 18 s, shell in minutes | Strong: the guest is pixels only | No: fails on WebKit, untested on phones, 1024x768 fixed |
| 2. Linux as ground truth, the page as compositor | Yes: no X server, window manager or panel in the guest | Yes: moving, resizing and compositing run in the browser at native speed | Good, with a word guarding what a guest window may cover | Yes for the shell; graphical programs on capable devices |
| 3. Resume by κ | Yes | Yes: 1.5 s measured on a return visit | Yes: every piece is checked against its name | Yes |
| 4. Memoised machine steps (below) | Yes | Removes the slow CPU from common paths | Needs a trusted record of steps | Yes |

Candidate 3 is not a proposal; most of it is already shipped. It is the base of everything. The table judges
candidate 1 in a tab. On the native engine candidate 1 is what the owner asked for and it passes all four tests
except "every visitor", which becomes "every visitor who opens the app". Candidate 2 is how the tab stays usable,
and later how Linux windows can sit beside Hologram's own in the app.

## The recommended design

**One machine by κ, two engines.** The default machine is one record: Debian 13 with a GNOME-class desktop, logged
in, snapshotted. Its pieces are the same bytes for everyone, so they are fetched once and deduplicated across all
people and all versions. A person's machine is that record plus the pieces they changed, sealed to their account.
Natively a sleep after the first writes 5.5 to 8.8 MB (`docs/hv/MEASURED.md`).

**Native engine: the picture.** The Tauri window is the Linux screen. `hologram-hv` gains three things it lacks:
a display device with the monitor's resolution and scale; keyboard, pointer and clipboard devices; and a
forwarded loopback port for SSH. The Windows and macOS back ends must be finished, or Windows ships on WSL2 first.
Hologram's own surfaces (editor, Q, account) are entries in the Linux launcher that open as app windows beside it.

**Tab engine: the same machine, honestly.** The tab resumes the same record on the emulator. The shell answers in
about 1.5 s on a return visit (measured live). A graphical desktop in a tab stays lighter (Xfce, 1024x768 today)
and opt-in, because the Debian desktop measured there took 321 MB, 2.5 GB and never answered its shell. "Continue
in the app" hands over the same κ state; RAM and disk names are already shared, processor state is not yet
(`docs/hv/snapshot-portability.md`).

**The page as display server, for the tab.** In a tab the costliest things to emulate are the X server, the window
manager and the panel. Letting `wm.mjs` draw each Linux program's window (a Wayland bridge, as Chrome OS and WSLg
do) removes them from the slow processor. New work; nothing exists.

**Never compute twice.** Execution is deterministic and state is named by κ, so a step is a fact: (machine κ,
command) gives (output, machine κ'). A published record of steps lets `apt install` on the base machine arrive as
pieces by label instead of being run. This matters most in the tab. Honest limits: replayable, not proved; it holds
for disk layers, not yet for arbitrary commands (the network pump is not instruction-exact; #181).

**Asleep by default in a tab.** An idle machine there costs a fifth of a core; it pauses when hidden.

### Second by second

In the app, first run: window at once with the mark; hot pieces download (Debian console's first visit is 52 to 59
MB; a GNOME image will be larger and is unmeasured); the desktop appears already logged in, no boot. Return: about
0.1 s to wake warm, under 1 s cold (measured for the console machine; a desktop image with more RAM is unmeasured).

In a tab, laptop: mark for up to 2.6 s; shell answers at about 2 s on a return visit, 5 to 9 s on a first visit at
20 Mbit/s; a banner offers the app for the full desktop. Phone: no machine at load; files, editor and Q work from
the stored workspace; the terminal wakes a small machine or refuses by name. Phones are unmeasured.

An agent without a screen runs `hologram-agent` on its own computer (`docs/AGENTS-MCP.md`); it cannot reach a
visitor's tab and there is no backend (decision A2). The engine word gives it the native machine where KVM is,
else the emulator. It gets a shell, files, the screen as an image and, natively, SSH. These tools exist for Q in
PR #108 and are not in the MCP catalogue on main.

### Budgets

| | Native (app) | Tab | Basis |
|---|---|---|---|
| First paint | under 1 s | 2.6 s first, 0.5 s repeat | PR #79; app unmeasured |
| Interactive shell | 0.1 s warm, under 1 s cold | 2 s repeat; 9 s first visit | `docs/hv/MEASURED.md`; live 1.5 s and 8.6 s today |
| Graphical desktop ready | 1 s after wake | first frame 12 to 18 s, opt-in | native unmeasured (no display device yet); PR #104 |
| Resolution | the monitor's own, scaled | 1024x768 today, at most about 1280x800 | engine `FB_MAX`, holo-linux `Kernel.Record` |
| Memory | guest RAM plus 10 MB | 1 GB target; Debian peaks at 2.3 GB today | `docs/hv/MEASURED.md`; PR #104 |
| Download, first visit | hot pieces only; GNOME image unmeasured | 30 MB target; Debian is 52 to 59 MB | PR #104 |
| Idle CPU | near 0 (the guest halts on the real processor) | 0 paused; a fifth of a core awake | idle study |

### Security

Natively the guest is confined by the processor's own virtualisation in one memory-safe process with a handful
of devices; the vCPU threads run under seccomp and Landlock (Linux's syscall and file confinement); only
Hologram's own window may call the machine (`otherWindowRefused`, `grantOwnWindowOnly`, proved in `hologram-hv`'s
model); egress is denied by default, listed names only, private ranges refused (`hvEgress4`, `hvEgress6`). SSH
must bind to loopback only and use a key made for that machine. In a tab:

The guest is confined by WebAssembly's memory bounds inside a worker that holds no storage and no sockets. It can
reach only what the page hands it: the mirror by κ, the web through a fetch that carries none of the visitor's
credentials, and `/workspace`. It cannot reach the visitor's own network. Three things to state plainly. The page
reads the guest's HTTPS in the clear, by design, because a tab has no sockets. Guest requests leave from the
visitor's address. And Hologram's own windows share one origin, so the editor and apps are separated by design,
not by the browser (`hosts/web/README.md`); Linux windows are safer than those, being pixels.

A hostile guest can try to exhaust memory, CPU and storage (answer: the profile word, pausing, quota), draw a
window that imitates the top bar or a grant prompt (answer: a word that keeps guest windows below trusted chrome
and marks them), or flood egress (answer: the egress word, deny by default as in hologram-hv). A hostile page or
gateway can serve wrong pieces; each is refused by its label (`machine.altered`). Cross-origin isolation adds
threads and shared memory, and with them precise timers, which is why the browser demands isolation first. It also
forces every embedded resource to opt in, which the editor's separately hosted site must be checked against.
Isolation is not served today; GitHub Pages cannot send the headers, so it needs a service-worker shim or the
Cloudflare front already configured for the repository.

### Today's desktop, item by item

In the app the Linux desktop is the desktop, so each item is the Linux one. In a tab the page keeps drawing them,
backed by the machine's real state.

| Item | Becomes |
|---|---|
| System Console | The Linux terminal on the person's machine. The kernel console moves behind it as a command |
| Projects | A file manager over the machine's home and `/workspace`; works while the machine sleeps |
| Code Editor | Stays a Hologram surface; its files are the machine's, its terminal the machine's |
| Getting Started | A real folder of real files in the home directory |
| Trash | The freedesktop Trash folder in the home directory, so Linux programs and the desktop agree |
| Apps menu | Hologram surfaces plus the guest's installed programs, read from its `.desktop` files |
| Get the app | Stays, with a true promise: the same machine, about 200 times faster |
| Account | Stays Prism ID; it names the Linux user and unseals the person's changed pieces |
| Assistant (Q) | Stays a Hologram surface; gains the machine tools |
| Top bar, windows, wallpaper | In the app: gone, the Linux desktop's own replace them. In a tab: stay, as the frame around the machine |

### Decisions that become kernel words

- `engine`: native, tab, or none, from the app, the hypervisor and consent (hologram-hv's `hvEngine`, extended).
- `profile`: guest RAM and workers from the device (holo-linux's `Kernel.Profile`, moved to where the page asks).
- `session`: what a visit opens on: machine awake, machine asleep, or refused by name.
- `lifecycle`: pause, sleep, wake (HK-05, extended with pause).
- `egress`: which names and ports the guest may reach (hologram-hv's `hvEgress4`, `hvEgress6`, `hvListed`, applied in the tab).
- `surface`: whether a guest window may be mapped, its bounds, and that it never covers trusted chrome.
- `step`: when a recorded machine step may stand in for running it.

### Phases

| Phase | What | Exit test | Leaves out |
|---|---|---|---|
| 0 | Measure. A GNOME-class Debian image under `hologram-hv` on KVM with a throwaway display; the tab machines on one iPhone, one Android phone and real Safari | Wake time, memory and download recorded for the desktop image; no "unmeasured" row for phones or Safari | Everything else |
| 1 | The tab's terminal is Linux. The site resumes the default machine behind the splash; System Console is its shell; Projects is its folder; pause when hidden; `engine`, `profile`, `session` words | In three browsers a first visit answers `uname -a` within budget; a weak device is refused by name; a planted defect in each word fails its gate | Graphical desktop |
| 2 | The picture, on Linux and WSL2. Display, input and clipboard devices in `hologram-hv`; the Tauri window shows the desktop at the monitor's resolution; SSH on loopback | A person opens the app and is in a logged-in desktop within 1 s of wake; `ssh -p <port> localhost` works; a 4K monitor shows 4K | Windows without WSL2, macOS |
| 3 | The machine is yours, everywhere. Changed pieces by κ, sealed to the account; "Continue in the app" from a tab | A file written in the tab is in the app's desktop after hand-over; stored bytes are the changed pieces plus a manifest | Live hand-over of running programs |
| 4 | Windows and macOS back ends | The phase 2 test passes on Windows 11 without WSL2 and on Apple Silicon (through an arm64 image or a stated refusal) | GPU acceleration |
| 5 | Linux windows as page windows in the tab; recorded steps; threads once isolation is served | A GTK program opens as a page window at 0 bytes a frame at rest; `apt install` of a listed package lands from a record | Arbitrary memoised commands |

## Limits

- The pictures are not reachable in a tab. Hyper-V uses the processor's virtualisation; a browser exposes none.
  An emulated processor in a tab is 100 to 500 times slower than the hardware. Only the app closes that gap.
- Apple Silicon has no x86 virtualisation. The same experience there needs an arm64 image of the machine; the
  x86-64 one would run emulated.
- Native display, input, SSH forwarding, and the Windows and macOS back ends do not exist yet.
- "Fully functioning" cannot include: hardware virtualisation, more than TCP (no UDP, no ping, no raw sockets, no
  inbound connections), a GPU, sound, more than one processor (planned; needs isolation), programs built for
  x86-64-v2 or later (the core has SSE2 only), or more than 4 GiB for RAM, disk and snapshot together.
- Network without the extension. A plain visitor's guest reaches the κ mirror and hosts that allow cross-origin
  requests. `git clone` and arbitrary `curl` need the router extension.
- Browsers. Firefox can refuse compiled code and falls back to the interpreter (hologram-compute #192). WebKit
  crashed or failed on the larger machines. No phone has ever run it.
- Is a machine for every visitor wise? Not at load, not on every device. A fifth of a core and one to two
  gigabytes for someone who came to read is the opposite of lean. Hence: every visitor has a machine; it runs when
  needed.

## Decisions

L1 was answered by the owner on 2026-12-07 ("Yes, app first"). L2 to L6 were chosen the same day under the owner's
delegation ("proceed with optimal solutions to below; make sure it aligns with prism and lexlean spec"). They are
recorded in `docs/qortara/governance-actions/linux-desktop-decisions.json` as proposals the owner directed, not as
verified approvals, because `GOVERNANCE.md` leaves the approval process not established.

| | Question | Decision | Why |
|---|---|---|---|
| L1 | Is the pictured experience the app's, with a lighter form in a plain tab? | Yes, app first | A tab cannot reach the processor's virtualisation |
| L2 | May the site talk to an installed helper on loopback? | No. The site offers one link that opens the app on the same machine; the app's window shows the same site | `hologram-hv`'s model proves only Hologram's own window may call the machine (`otherWindowRefused`, `grantOwnWindowOnly`). A loopback door would weaken a proved guarantee to add a second path to what the app already gives. Revisit only with a measured need |
| L3 | Which default image? | One Debian 13 disk for both engines. In the app it opens a GNOME session; in a tab it opens at the shell, with Xfce on request. Ubuntu is not offered until its redistribution rights are confirmed | Debian's image is already built byte for byte from a dated archive (`hosts/web/machine/debian/root.sh`), so its label can be pinned (R6). One disk keeps one κ for hand-over; blocks are fetched only when read, so the tab never downloads GNOME. holo-linux already leaves out systems whose rights are unsettled (its PR #4) |
| L4 | Windows through WSL2 first, or wait? | WSL2 first. Where it is absent the `engine` word answers the emulator, and the app says why by name. The in-process Windows back end follows as its own phase | It is the only native path measured on Windows today (`docs/hv/MEASURED.md`). A named answer of the word is not a stub (R4). To measure: the screen crosses from WSL2 to the app's window over a local socket |
| L5 | Cross-origin isolation: shim or Cloudflare headers? | Headers from Cloudflare, site-wide, `require-corp`. No service-worker shim. The single-threaded path stays the baseline and isolation only accelerates | gethologram.ai is already served through Cloudflare in front of GitHub Pages (checked 2026-12-07: `Server: cloudflare` with GitHub's request id on the root), so a response-header rule there sends the headers. Setting it is the owner's action in Cloudflare. A shim reloads the first visit, fails in Firefox private windows and adds a second code path. `require-corp` because Safari lacks `credentialless`. Keeps D3 and D22 (isolation optional) and the `blocking` word (HK-17), which already prefers Atomics when isolated. Gate before switching on: every embedded frame, the editor's separately hosted site first, loads under the headers in three browsers |
| L6 | Who vouches for recorded machine steps? | Replay is the check; a signature is only evidence that a replay happened. CI attests each replay keylessly, as it attests proofs (Sigstore, Prism's attestation format), and the record travels through kappa-registry. A step is taken only if its record's label is pinned in the model as an acceptance vector, and CI replays it and fails on a different label. Another party's record enters the same way, after replay here. The app may replay a step natively to check it on the person's own computer | This is R2: a claim built and validated here stays distinct from an imported one, and an imported one is reproduced before it is used. It matches the shell's rule that who signed is shown, never required |

### How this follows the Prism and LexLean rules

The rules are `AGENTS.md`'s R1 to R6 and its required workflow.

- One source per decision (R1). Each word lives in one model: `engine`, `lifecycle` and `egress` in `hologram-hv`'s
  policy model (hologram-compute); `profile` and the display mode in holo-linux; `session`, `surface` and `step` in
  this repository's Holospace kernel. The page, the app and the monitor hold no table of their own; tests hold
  their code to the word's answers, as `desktop/browser-views.cjs` is held to its model.
- Registered before built (R3). Each word starts as an ID in `model/ids.toml` and a scenario in `features/suites/`,
  then LexLean definitions, theorems the ID names, and acceptance vectors. `prism-code check`, then `prism-code
  build`. Nothing in this document is registered yet.
- Nothing stubbed (R4). A device that cannot hold a machine, a host with no hypervisor, a guest window that would
  cover trusted chrome, an unlisted step: each is an answer of its word, never a silent fallback or a flag.
- Every refusal registered (R5), with a rejecting scenario and a replayed vector that is refused. Proposed codes:
  `machine.engine`, `machine.profile`, `machine.egress`, `machine.surface`, `machine.step`, beside the existing
  `machine.grant`, `machine.busy`, `machine.altered`.
- Locked inputs (R6). The image, the emulator and each step record are named by label; Debian comes from its
  archive of one date. No floating version reaches a shipped machine.
- A gate counts only after a planted defect fails it. Each phase's exit test names one.

## Better than a local install, and where it cannot be

Added 2026-12-07 after the owner asked for "the same or even faster and better experience as a local Linux", and
after reading the Phase 3 hand-over. A virtual machine cannot beat the same processor running bare; hardware
virtualisation costs a few percent. It can beat a local install on everything around the processor, and that is
where κ addressing pays.

| | Local Linux install | Hologram's machine in the app | Basis |
|---|---|---|---|
| Getting it | Download an ISO, partition, install: tens of minutes | Open. Pieces arrive by label as they are touched | lazy pieces, `hosts/web/machine-pieces.mjs`; same store in `hologram-hv` |
| Start | Boot: 10 to 40 s | Wake: 0.05 to 0.11 s warm, under 1 s cold | `docs/hv/MEASURED.md`; hand-over (53 ms) |
| A second machine | Another install | 0.075 s from a published label | `docs/NATIVE-MACHINE.md` |
| Undo | Reinstall, or a snapshot tool the person sets up | Every sleep is a label; go back to any of them | named snapshots |
| Installing software | Download and unpack each time | A recorded step arrives as pieces; nothing runs | the `step` word; unbuilt |
| Same machine on another device | Not possible | The same label, the person's changed pieces sealed to their account | PR #108's stored pieces |
| Policy | Whatever was configured | Egress, grants and windows decided by proved words, certified Rust in the app | `hologram-hv`'s model; #133 |
| Raw processor speed | 100% | A few percent under, on every core | hardware virtualisation |
| Disk writes with fsync | 100% | 3 times slower today | `docs/hv/MEASURED.md`: 1.19 s against 0.38 s |
| Graphics | The real GPU | Software rendering on real cores: fine for a desktop, not for games or model training | the owner's own picture ("llvmpipe") |

What "making the most of the person's computer" needs in `hologram-hv`, none of it built:

- Every core as a processor of the guest, and RAM sized by the `profile` word, with unused guest memory handed
  back to the host (free page reporting), so an idle desktop costs little.
- The disk on its own thread. This removes the one place the native machine is slower than QEMU.
- A screen at the monitor's own size, scale and refresh rate, presented by the app with wgpu, only changed regions
  crossing. The hand-over's budget is 120 Hz on every surface; the screen path must hold it.
- A person's own folder shared into the guest, by grant.
- Later, and only if measured to matter: the real GPU inside the guest (virtio-gpu's native modes). It is the
  largest single piece of work here and is not needed for the pictured desktop.

## Insights applied from the Phase 3 hand-over

- **Words are generated, not hand-written.** A rule-table word goes spec (`hosts/web/test/specs/<word>.json`), then
  `tools/kernel-words/kgen.py` (model and proofs), `cover_word.py` (vectors), `prism-code build`, pin, and
  `tools/derive.mjs` for derived files. `engine`, `profile`, `session`, `egress`, `surface` and `step` are rule
  tables and take that path. Pinned today: prism-code 0.11.14, LexLean 0.4.3, language 1.2; these words are written
  for that pin and move with it.
- **The window is a projection of its model.** The Tauri session is projecting the desktop core's judges from a UI
  model (`HologramWindow.lex.tex`). The machine's window, its screen size and its input grant belong in that model,
  and the window shows its model and κ, "checked" then "certified", like every other surface.
- **Policy in the app is certified Rust.** #133 turned the `app` words into certified Rust. The monitor's policy
  (`hvEngine`, `hvGrant`, `hvCall`, `hvEgress`) should reach the app the same way, not as a hand-written copy.
- **The app's commands are already named**: `plugin:machine|wake, run, type, console, read_file, write_file, sleep,
  stop`, refusals `machine.*`. The screen and SSH add `look`, `input` and `forward`; each needs its registered
  refusal.
- **Compute once, look up forever is already a pattern here** (the answer memo of #137, CI keyed by κ). The `step`
  record is the same idea applied to a whole machine, attested the same way.
- **The emulator compiled for the processor is not a fast path.** Its fast path runs 50 M instructions a second
  natively against 54 M in Chromium's compiler tier (hologram-compute PR #167, #182). So on Windows the choice is
  hardware virtualisation through WSL2 or nothing better than the tab. This confirms L4.
- **Isolation has a second customer.** Angular's worker pool and the multi-threaded Wasm tier both wait on it, so
  L5 pays twice. The hand-over warns it affects third-party embeds and the router extension; both are in L5's gate.
- **WebGPU is for presenting, not for single calls** (about 3 ms per submit; Wasm SIMD with workers won). The
  tab's screen already uses it only to present, one submit a frame. No guest work should be moved to the GPU.
- **Known costs to carry.** `hologram-hv` must be published to crates.io before the app may depend on it (R6: no
  path or Git dependency); that waits at the owner's `crates-io` gate. Tauri's memory on Windows was not below
  Electron's in the first reading.

## Shared with the Compute and Kubernetes brief (PR #147)

Agreed between the two sessions on 2026-12-07, as proposals the owner may overturn.

**Built since, and two names to read differently (PR #155).** The Compute and Kubernetes session reports
`profile`, `outbound`, `quota` and `pull` built in a new `fleet` kernel (HK-991 to HK-994, 28 theorems, pinned);
this session has not verified it. Wherever this document says `egress` for the guest's network reach, the shell's
word is `outbound`: the agent kernel already holds a word named `egress`, and the shell routes on one flat list.
Its rules follow this document (closed by default, listed names, public addresses, port 443, TCP). `profile`
today answers only whether a requested machine is admitted; it does not yet give the default for a device.
Agreed the same day: the machine track writes a `catalogue` word that names images by κ and the default per
engine and holds no bounds; `fleet` asks `catalogue` for the node image and `profile` for its bounds.

- `profile` owns a machine's bounds: processors, RAM and disk, per engine and device. It answers two questions:
  the default for this device, and whether a requested machine type is admitted. It refuses by name: more
  processors than the engine runs, RAM over the ceiling, a disk over the budget. The Kubernetes brief's `fleet`
  kernel asks it for every machine a node pool would create and holds no bounds of its own.
- `egress` owns a guest's network reach. Other words choose a source and then ask `egress` for the connection.
  The names a cluster needs listed are container registries and their layer hosts, all on port 443.
- One forwarding device in `hologram-hv` serves any guest port: SSH's 22 here, Kubernetes' 6443 there. A `forward`
  word decides each port: off by default, bound to 127.0.0.1 only, turned on only from Hologram's own window. A
  loopback port is reachable by every program on the computer and by web pages that guess it, so only a service
  that authenticates its callers may be forwarded (SSH keys, the Kubernetes API's certificates); anything else is
  refused by name, `machine.forward`.
- L2 forbids the website calling the app over loopback. It does not forbid a guest's service offered to the
  person's own tools.
- One Debian 13 disk, built by `hosts/web/machine/debian/root.sh`; a cluster node is a variant of it with no display.

## The app's machine binary: lean, fast, secure, decided by the model

Agreed with the desktop app (Tauri) session on 2026-12-07, as proposals the owner may overturn. Nothing in this
section is built.

The rule that keeps the binary small and fast: **the model decides, hand-written Rust moves bytes.** A decision is
a short question with a named answer (may this call run, may this address be reached). A hot path is code that
runs per guest instruction, per disk block or per screen row. Rust projected from a LexLean model measured 37
times slower than hand-written Rust on a numeric workload, so it belongs in the first kind only.

- **One judge, already projected.** `hologram-hv` carries its policy as a LexLean model
  (`crates/hologram-hv/model/src/Policy.lex.tex`) that `lexlean production build` projects to the
  `hologram-hv-policy` crate: no standard library, no heap, unsafe code forbidden. Its words cover the engine, the
  grant, each call, the next state and network reach, and its theorems include that a window is granted only its
  own machine. The app links that crate. It does not write a second judge by hand, so the app and the monitor
  cannot disagree.
- **New decisions go into that model, not into the app.** The screen (`look`), keyboard and pointer (`input`),
  port forwarding (`forward`) and the display's size limits are added as words with their refusals proved, then
  projected. The app's commands grow from eight to eleven and each is one call into the judge before it acts.
- **Two projection targets, one reason each.** Per-call judges stay in the no-heap target: they fit in enums and
  fixed-width numbers, add a few kilobytes and cannot allocate or panic on memory. Only the listed-names check for
  `egress` needs strings, so it alone uses the standard-library target.
- **Live edits while developing.** A change to a model re-projects in 4 to 17 ms in process, and the certified
  Rust is swapped in when its label matches. That is a development loop; a shipped app carries only projected,
  pinned code.
- **What stays hand-written, and why.** The KVM loop, the disk and network devices, the page store and the screen
  copy. They are measured instead of proved: boot 0.78 s, wake 0.11 s, monitor 3.9 MB, binary 1.23 MB today.
- **The screen (superseded in part by the next section: WebGPU drawing, not a processor copy).** A native surface
  inside the app's window. The monitor copies only the regions of the
  framebuffer that changed, on the processor first, and that is measured against a 120 Hz display before any
  graphics-card work. Routing frames through the web view would add a copy and an encode per frame.
- **The same face in the tab.** `look` and `input` also get a tab form, backed by the emulator's display, so a
  page sees one display interface on both engines. Every new command is listed in `hosts/desktop/parity.json`
  (PR #152), or that test fails.
- **A machine id on every command.** `look`, `input` and `forward` each name the machine they act on, as the
  other machine commands will; the Kubernetes brief needs more than one machine per window.
- **Permissions generated.** The app's capability file (which window may call which command) will be generated
  from the certified words, the grant word together with the app's own, so only Hologram's own window holds the
  machine commands and the file cannot drift from the proof.
- **A model of its own for the machine surface.** Not the window model: `HologramWindow.lex.tex` judges only the
  top-level web view (navigation, new windows, devices). Screen bounds, input capture and never drawing over
  Hologram's own trusted controls go in a machine-surface model beside the grant word.
- **Twelve rules per word.** LexLean 0.4.3 proves a rule-table judge of at most 12 rules; 13 fail in Lean even
  when `prism-code check` passes (reproduced by the Tauri session in Lean 4.32.2). Each policy word stays at 12
  rules or fewer, or is split.
- **Order.** The app's local page and command bridge first (decided by PR #145's grant), then the machine
  commands. The machine commands are blocked: publishing `hologram-hv` to crates.io failed with HTTP 403, which
  only the owner can fix (still open, item 6).

Size budget proposed for the app with the machine linked: under 6 MB installed, from 3.4 MB today plus the
1.23 MB monitor and the judge. It is a proposal until the linked build is measured.

## The screen: every pixel the display has, with the least delay

The owner's direction on 2026-12-07: use the person's own hardware for the highest resolution and lowest delay,
WebGPU where available, and a picture of 8K, retina quality. Nothing in this section is built or measured unless
it says so.

**What "retina" means here.** Sharpness is not a filter. It is one guest pixel for every physical pixel of the
person's display, so nothing is scaled. The guest's screen is set to the window's size in physical pixels (its
size times the display's pixel ratio), and GNOME is told the matching scale (2 on a retina display) so text and
controls keep their physical size and gain the detail. The ceiling is 7680x4320 (8K). A person sees 8K only on an
8K display; on any other display the best possible picture is that display's own pixels, and that is what they
get.

**What exists today (verified in `hosts/web/machine-display.mjs`).** The tab already draws with WebGPU and falls back
to a 2D canvas when there is no adapter or the device is lost. Only the rows that changed are sent. The canvas is
sized in physical pixels up to 8192 across, and a shader keeps text sharp when the guest's screen is smaller than
the box. What limits the tab's picture is the guest, not the drawing: its screen is 1024x768 by default and
1920x1080 is refused. `hologram-hv` has no display device at all.

**The arithmetic that shapes the design.** One 4K frame is 33 MB and one 8K frame is 133 MB. Sixty whole 8K
frames a second is 8 GB a second, which is about what one processor core can copy. So at these sizes a frame must
never be copied whole and never be drawn by the guest's processor alone.

1. **One WebGPU drawing path on both engines** (corrected with the Tauri session, 2026-12-07). The tab uses the
   browser's WebGPU, as today. In the app there are three shapes, tried in this order and chosen by measurement:
   - *The page draws, unchanged.* On Windows and macOS the app's web view has WebGPU itself, so
     `hosts/web/machine-display.mjs` can draw in the app as it does in the tab, with no second drawing path. Its cost
     is carrying changed rectangles from the monitor to the page. Measure that first.
   - *`wgpu` beneath a transparent web view.* `wgpu` (the Rust implementation of WebGPU) draws on the window
     itself with the same shader, and the page leaves a hole where the screen goes. Hologram's own menus and
     notices can still draw over the machine's screen. It needs web-view transparency: present on Windows and
     macOS, on Linux only with a compositing window manager. Linux needs this path regardless, because its web
     view has no WebGPU.
   - *A child surface at a fixed rectangle,* only where transparency fails. A surface placed above the web view
     cannot be drawn over by the page, so the rule that the page never overlaps it becomes a word in the
     machine-surface model.
   A surface simply placed above the web view, as first written here, is wrong: Hologram's own controls could
   never overlap the screen. Without WebGPU the tab falls back to the 2D canvas, as today, and says so.
2. **No whole-frame copies.** The guest's screen memory is shared with the monitor, not sent. Only changed
   rectangles are uploaded to the graphics card. Typing or moving a window changes a small part of the screen,
   so most frames are kilobytes even at 8K.
3. **The guest draws on the graphics card too.** In phase 0 GNOME drew 1920x1080 on the processor. That will not
   hold at 4K or 8K for moving content. The guest needs a graphics device (virtio-gpu: a virtual graphics card)
   whose drawing commands run on the person's real card. This is the largest piece of new work in the design and
   the one with the least evidence; until it exists, large screens are sharp but motion on them is not smooth.
4. **Delay, part by part.** Keys and pointer moves go to the guest when they happen, not once a frame. The
   pointer is drawn by the host over the picture, so it moves with the hand even when the guest is busy. Frames
   are shown at the display's own rate (60, 120 or 144 Hz) and the newest frame replaces a waiting one instead of
   queuing behind it. In the app nothing passes through the web view.
5. **Resizing.** The guest's screen follows the window, including a move to a display with a different pixel
   ratio. GNOME's own screen-size change is used, so programs redraw at the new size and are not stretched.
6. **Decided by the model.** The size ceiling, the scale and the refusal of a size the device cannot hold are
   words in the machine-surface model, refused by name (`machine.surface`), within the 12-rule limit.

**Budgets proposed, for the owner to confirm, to be met by measurement.** Added delay from guest frame to glass:
under 8 ms in the app, under 16 ms in the tab. Both are measured
between the same two moments, the guest finishing a frame and that frame being presented, as PR #154 does for
page load. Pointer: no added delay (host-drawn). Idle desktop: no frames
sent. Smooth motion: the display's rate at 4K with the guest graphics device; 8K at 60 Hz is a target, not a
promise, until a card is measured doing it.

**Honest limits.** The tab's emulated processor cannot draw a 4K GNOME desktop at speed whatever the drawing
path; the tab's gain is sharper text at the sizes it can hold. Browser WebGPU is absent on some devices (older
phones, some Linux browsers), where the 2D fallback applies. On Windows through WSL2 the guest's graphics device
needs a path to Direct3D that has not been examined. 8K also needs about 400 MB of graphics memory for the
picture alone.

**Order.** (a) A display device in `hologram-hv` with shared screen memory and changed rectangles, drawn by
`wgpu`, at the display's physical pixels: sharp at any size, measured at 1080p, 4K and 8K. (b) Host-drawn pointer
and input at event time, with delay measured by a camera or a photodiode. (c) The guest graphics device for
smooth motion at 4K and above. (d) In the tab, raise the guest's screen to the box's physical pixels as far as
the engine holds 30 frames a second, and no further.

## Phase 0, measured (2026-12-07)

Debian 13 with GNOME Shell 48.7, built by a copy of `hosts/web/machine/debian/root.sh` with one added variant, run
under `hologram-hv` on KVM inside WSL2 on the owner's Windows computer. The guest had 4 processors and 3 GB of
RAM. GNOME ran with no screen attached, drawing a 1920x1080 desktop in software, because `hologram-hv` has no
display device yet. One run each unless stated; WSL itself was limited to 8 GB.

| Measure | GNOME desktop | Console Debian, for comparison (`MEASURED.md`) |
|---|---|---|
| Build the disk from pinned packages | 5 min 12 s, 1002 packages, 2.9 GB | |
| Import into a store | 2.3 s | |
| Cold boot to a command running | 5.5 s (agent 1.16 s, login prompt 4.9 s) | 0.78 s |
| Cold boot to "GNOME Shell started" | about 6 s (guest's own log) | |
| Guest's own boot report | 0.92 s kernel + 2.0 s services | |
| Wake from a named snapshot, warm cache | 0.19 s and 0.23 s to a command | 0.11 s |
| Wake, operating-system cache dropped | 4.6 s | 0.74 to 0.91 s |
| Read before a woken machine answers | 28 MB of pages | |
| Monitor's own memory | 4.1 MB at boot, 18.6 MB after wake | 3.9 MB |
| Guest memory in use, desktop idle | 560 MB of 3 GB; GNOME Shell itself 303 MB | |
| First sleep (whole machine named) | 11.9 s, 975 MB written, manifest 10 MB | |
| Later sleeps (only what changed) | 1.0 to 1.6 s, 45 to 85 MB each | |
| 256 MB write with sync | 1.4 s cold boot; 3.0 to 4.5 s after wake | |

What this shows.

- The pictured desktop boots in about 6 s cold and comes back in a fifth of a second. Closing the window and
  reopening it is faster than a local computer waking from sleep.
- Memory is modest: a 3 GB guest is enough for the idle desktop, so a computer with 8 GB can run it.
- The first sleep is slow (12 s, 975 MB) because every page is hashed once. It should happen once when the image
  is published, not on the person's computer: ship the snapshot, not only the disk.
- The 4.6 s wake with a cold cache is disk reading inside WSL. It is the number a person sees on first open after
  a restart, so the pages needed to answer (28 MB) should be packed together and read first.
- Disk writes with sync are slower after a wake than after a boot. Not explained yet.

What it does not show. No picture was put on a screen, so frame rate, input delay and sharpness are unmeasured.
GNOME logged refusals that a headless start causes (no display manager, no input-method service) and one failed
settings write that needs a look. Nothing was measured on Windows without WSL, on macOS, on a phone or in Safari.
The build scripts and logs are in `/root/phase0` inside WSL on the owner's computer, not in any repository.

## What existing software costs in the tab, and where the app is needed

All tab numbers are measured (this document's "What exists today", the engine's own records, or the live site on
Chromium 156). Native numbers are phase 0's.

| | In a browser tab today | In the app (native) |
|---|---|---|
| How Linux runs | An x86-64 emulator in WebAssembly, one processor, no vector instructions past SSE2 | The computer's own processors through KVM |
| Speed against the same computer | 100 to 500 times slower; 217 times on the measured workload; 54 million instructions a second at best | Native |
| Open a shell | Alpine: 8.6 s on a first visit, 1.5 s on a second; a command echoes in 0.3 s | 0.2 s wake, 5.5 s cold boot |
| A loop of 30,000 shell steps | More than 30 s | Well under a second |
| Screen | 1024x768 by default; 1920x1080 refused | The display's own pixels (designed, not built) |
| Network | TCP only | Full, behind `egress` |
| GNOME desktop | Not usable at this speed | About 6 s to start, 560 MB idle |
| Containers, Kubernetes | Not feasible on one emulated processor | Kernel features all present; not yet run |
| Install needed | None | The app, once |

What follows from it.

- **What the tab does well today:** a real shell and command-line software at once, with nothing installed, on
  any device with a browser, including phones. For light tools (editors, interpreters, version control, small
  builds) it works; it is slow, not broken.
- **What needs the app today:** a graphical desktop, anything heavy on the processor (compilers on large code,
  databases under load), more than one processor, containers and clusters, and screens beyond 1024x768.
- **Why the gap exists:** no browser lets a page use hardware virtualisation, and none has announced it. This is
  a limit of browsers, not of Hologram's engine, and tuning the emulator narrows it by small factors, not by a
  hundred.
- **The one route that makes the tab fast, unexamined here:** run software as WebAssembly directly instead of
  emulating a processor that then runs it. Programs rebuilt for WebAssembly run within a small factor of native
  in every browser. It is a different promise ("open source software rebuilt and verified by label", not
  "unmodified binaries"), it does not cover a kernel or Kubernetes, and how much of the ecosystem rebuilds
  cleanly is unknown. If "natively in browser" and "quickly" must both hold, this is where the work is, and it
  deserves its own exploration.
- **What stays true on both:** the same disk by the same label, the same words deciding, nothing run by Hologram.

## Checked against the owner's objective (2026-12-07)

The objective, in the owner's words: "fully compatible with the entire existing Linux, CNCF, Kubernetes and OCI
ecosystem. users simply spin up hologram native Linux virtual machine that can power any existing downstream
services. all anchored in k addressing and 100% serverless. delivering: Sovereign Cloud experience for users and
agents alike. it just works". So the machine is the foundation, and the desktop is one face of it.

| Point | Where this design stands | Short of the objective |
|---|---|---|
| Unmodified distributions, with containers and Kubernetes on top | Measured on the phase 0 guest (Debian's own 6.12 kernel, unmodified): cgroups v2 with cpu, memory, io and pids; all eight namespaces; overlay mount works; EROFS, bridge, veth, br_netfilter, nf_tables, iptables NAT, conntrack, IPVS, VXLAN, WireGuard, tun, BPF and seccomp all load or are built in. `/dev/kvm` is present inside the guest on this AMD computer, so a machine can run machines. | No container or cluster was actually run. The attempt to install a container runtime failed because the guest's network is closed by default: names resolve but connections are refused. That is the policy working, and it means nothing downloads until `egress` lists the distribution's package hosts and the registries. Only Debian was tried; "any distribution" needs a second one booted from its own published image. The tab engine is not part of this point: it has one processor and cannot carry a cluster. |
| An agent gets the same machine, without a screen | Phase 0 ran exactly that: no display, commands in and out through `hv run`. The app's eleven commands are the same for a person and an agent, each with a machine id. | The screen and the agent's commands are not built in the app. The design must say plainly that a machine with no surface is the normal case and the surface is added on request, not the reverse. Recorded here as the rule. |
| Disk, snapshot and identity are κ-addressed, resumable anywhere the blocks are held | Measured: the base, kernel, disk and every snapshot are BLAKE3 labels; wake needs 28 MB of pages; later snapshots are 45 to 85 MB of new blocks. | Resuming on a second computer was not tried. Snapshots made by `hologram-hv` and by the tab engine are different formats, so a machine does not move between app and tab; only its disk does. A snapshot taken on an AMD processor may not wake on Intel; unexamined. How a person's blocks reach their other devices without a Hologram service is not designed (their own storage, or device to device). |
| Nothing depends on a Hologram-run service | The monitor, store and judge run on the person's computer. Phase 0 used no network at all after the packages were fetched. | First delivery of the image and the app comes from gethologram.ai (GitHub Pages behind Cloudflare); once the blocks are held, nothing more is needed, and any host can serve them because every block is checked by its label. Decision L5 puts required response headers at Cloudflare, which is a dependency for the tab only. Package updates and registries are third parties the person chooses through `egress`. |

**Found since: the image breaks container networks.** The Compute and Kubernetes session ran real k3s on the
native engine and found that `hosts/web/machine/debian/net/10-holospace.network` matches `Type=ether`, which also
matches every container's virtual interface, so the guest's network service pulls them off their bridge and no
container reaches anything. The cause is confirmed in `origin/main`. With containers' interfaces left unmanaged,
it reports all eight k3s system Pods settled in 113.8 s (PR #155; not re-run here). So the first row's "no
cluster was run" is now answered for k3s, by that session, with a workaround. The fix, matching the machine's own
interface by name, changes the disk's label, so the image must be rebuilt and repinned; it is handed to the build
session.

What changes in the design as a result.

- **The machine first, the desktop second.** One image family from one build script: a base with no display
  (agents, services, cluster nodes), and the GNOME desktop as that base plus packages. Phase 0's 2.9 GB disk is
  the desktop; the base should be measured the same way.
- **`egress` gets ready-made lists a person turns on by name**, each within the 12-rule limit: the distribution's
  packages, container registries, and none. Default stays closed.
- **`profile` admits nested virtualisation and the processor count a cluster needs** as named choices, refused by
  name where the computer cannot provide them.
- **`forward` is how a downstream service is reached** from the person's own tools: SSH and the Kubernetes API
  first, as already agreed.
- **Next measurements, in order:** a container run inside the guest with the registry list on; a single-node
  Kubernetes with its conformance subset; a second distribution booted unmodified; a snapshot woken on a second
  computer. The Compute and Kubernetes session owns the middle two; the first and last belong to the machine.

## The route to real Linux as the face

Written 2026-12-07 for the owner's aim, as relayed by the coordinator: every visitor of gethologram.ai gets a real Linux machine and desktop as the face, lean and fast, using the computer's own hardware. This section is a proposal from this session. The Tauri session was sent the same facts and has not yet answered, so its parts are marked.

### What holds today, and what does not

- In the app, the pieces now exist: `hologram-hv` has a screen, a keyboard, a pointer and forwarded ports (hologram-compute PR #200, unmerged). GNOME 48 runs on it at 1920x1080 and 3840x2160, 35–46 frames a second while a window moves, a frame in the host 3 ms (1080p) or 10–11 ms (4K) after the guest finishes it.
- In the tab, the real desktop as the face missed its bars (the build session's measurements on PR #160): 8 s to the pointer's first answer, 0.2–1.0 s settled, 12–14 s to a drawn desktop on WebKit, 2.4–4.9 GB of browser memory.
- So "real Linux as the face for every user" cannot be switched on in the tab today. It can be true in the app soon, and in the tab for devices that pass a bar.
- "As fast as a local Linux" does not hold anywhere yet: the guest draws in software. It needs the guest on the computer's GPU.
- 7680x4320 does not work yet on `hologram-hv`.

### The levers

| Lever | Gain | Owner | Cost |
|---|---|---|---|
| Draw the pointer in the page or app, not in the guest | Pointer answers at the display's rate; measured on `hologram-hv`: pointer motion changes no frame pixel | Tab: build session. App: Tauri (proposed) | Small. The cursor image and position are already reported apart |
| Resume every visitor from one shared κ snapshot of a drawn desktop | Removes boot and session start. On `hologram-hv`: 1.7–2.1 s to a command, 5.7 s to the first frame, against 34–44 s cold. Tab: estimated, not measured | Build session (tab), this session (app) | Medium. The snapshot must hold no secret and no identity; first visit downloads its hot pages |
| A lighter session than GNOME or Xfce in the tab | Estimated: memory and first-draw time down by half or more. Not measured | Build session | Small to try. Looks less like the Linux people know |
| Changed regions only, drawn with WebGPU | Idle and typing cost drop to what changed. GNOME flushes the whole screen each frame, so the host must compare tiles itself | This session (`hologram-hv`), build session (tab) | Medium |
| The guest on the computer's GPU (virtio-gpu Venus) | The only lever that reaches local speed and 4K/8K smoothly | Unowned. App only | Large |
| The emulator's own speed and memory (JIT branch `perf/x64-jit-tailcall`) | Decides whether the tab can carry a desktop at all | **Unowned** | Large |
| Worker threads once the machine's page is isolated | More than one guest processor in the tab | Unowned (needs the emulator); isolation is PR #164's | Large |
| The machine's shape follows the device (cores, memory, GPU) | Nobody is handed a machine their device cannot carry | The face word, below | Small |
| Linux windows as page windows through a display-protocol bridge | Hologram's menus and Linux windows mix freely | Nobody; not needed for the first three phases | Large. Recommend not starting it |

**The emulator's performance has no owning session.** It is the largest unowned item, and it decides the tab.

### The bar: a local Linux desktop, as numbers

The owner's bar, as relayed: as responsive as Linux on the local machine. No local Linux desktop has been measured on this hardware yet (this computer runs Windows; the measurements here are in WSL2). Until one is, the targets below are set from the display, and the local figures are an estimate from general knowledge, not a citation.

| Measure | Local GNOME (estimate, to be measured) | Target | App on `hologram-hv`, measured | Tab, measured |
|---|---|---|---|---|
| Pointer move to moved pointer | 1 frame | 1 frame | not measured end to end; the pointer is drawn by the host, so it needs no guest frame | 8 s first, 0.2–1.0 s settled (drawn in the guest) |
| Key press to changed pixels | 2–3 frames (33–50 ms at 60 Hz) | local + 1 frame | not measured end to end. Parts: delivery inside the call; guest frame to host 2.9 ms (1080p), 10 ms (4K) | not measured |
| Frames while dragging a window | the display's rate, none dropped | the display's rate | 35–46 a second at 1080p, 43 at 4K: short of 60 | not measured |
| Frames while typing | the display's rate when something changes | same | 11–12 a second observed in a text editor (the guest draws only on change; not a ceiling) | not measured |
| Time to open a program | about 1 s for a small one | local + 20% | not measured | not measured |
| Wake to a drawn desktop | — | 3 s return | 5.7 s to the first frame after a wake | 3.5 s (Chromium, Firefox), 12–14 s (WebKit) |

How close each engine can get:

- **The app with `hologram-hv`.** The guest's processors run at the computer's own speed (measured: workload equal to QEMU/KVM). The bar can be met here, and only here. What is short today is drawing: the guest has no GPU. With the guest on the host's GPU, frames at the display's rate at 4K are reachable; without it, about 40 a second is what software drawing gives. Hosts: Linux runs today; Windows (WHP) and macOS (Virtualization.framework) compile and have never run a machine.
- **The tab on the emulator.** It will not equal a local machine. The emulator is 100–500 times slower than the processor and has one of them. With every lever (pointer and text echo drawn by the page, changed regions, WebGPU, a resumed snapshot, a lighter session, the JIT, threads), an estimate, not a measurement: the pointer at the display's rate, a desktop drawn in about 3 s, typing visible in 50–150 ms, a window dragged at 5–15 frames a second, programs opening several times slower than local. Good for a terminal, files and light programs. Not a full desktop at local speed.
- **κ's part.** It buys starting where someone already was: a drawn desktop resumed in seconds, blocks and pages fetched once and shared by every machine and visitor, builds and proofs not repeated. It buys nothing per frame: the time from a key to a pixel is the engine's and the drawing path's.

### Changes inside hologram-compute, with owners

| Change | Owner |
|---|---|
| Screen (virtio-gpu 2D), keyboard and pointer (virtio-input), forwarded ports | This session. Built, PR #200, unmerged |
| 7680x4320; comparing tiles in the host so only changed regions leave it | This session, next |
| The guest on the host's GPU (Venus, virgl or gfxstream) | **No owner** |
| A machine id on every call, several machines in one process | **No owner** (the app asks for it) |
| Pinned processors, block I/O off the vCPU thread | **No owner** |
| Windows (WHP) running, with its own pager | **No owner** |
| arm64 base and the macOS backend running | **No owner** |
| One snapshot format for the emulator and `hologram-hv` | **No owner** |
| The emulator's speed and memory: JIT, threads | **No owner** |
| Input-to-pixel, frame time and wake measured in CI on a runner with KVM | **No owner** |
| Publishing `hologram-hv` to crates.io | The owner's approval; the app pins a git commit meanwhile |

The app's side (the plugin, the display path in the window, the app's measurements) is the Tauri session's; its part of this plan is `tauri-app-side-linux-plan.md` in the sessions' shared notes. Two corrections to it from what PR #200 measured: GNOME flushes the whole screen on every frame, typing included, so sending rectangles to the page over a channel carries whole frames (8 MB or 33 MB each) until tiles are compared in the host; and `forward` is built as a listener on `127.0.0.1`, off until asked, not without a socket.

### Which face a visitor gets: one proved word

`face(engine, cores, memory, gpu, cached)` answers `real` or `drawn`, with a named refusal for each reason: `face.engine` (tab emulator without the bar met on this device class), `face.memory`, `face.cores`, `face.cold` (no cached snapshot and a slow link). A `drawn` answer always leaves Linux one click away.

Proposed bars for `real`, to be confirmed by the owner:

- First visit: desktop drawn within 10 s. Return visit: within 3 s.
- Pointer answers within one display frame. A typed key shows within 100 ms in the tab, 50 ms in the app.
- The tab's memory stays under 1 GB.
- In the app: a frame in the window within 16 ms of the guest finishing it (8 ms is met at 1920x1080 only).

### The app path (Tauri's part is proposed, not agreed)

The machine plugin provides what PR #200 exposes: `look`, `pointer_image`, `input`, `screen`, `forward`. Pixels go from Rust to a wgpu surface beneath the transparent webview, never through webview messages (a 4K frame is 33 MB). Hologram's own menus stay in the webview above it.

Moving between tab and app: the two engines' snapshots are not the same format today, so a running session cannot cross. What can cross now is the disk's changed blocks and `/workspace`, by κ: the person keeps files and installed software and gets a fresh boot. Crossing with programs still open needs one snapshot format for both engines.

### What becomes of the drawn desktop

- Becomes Linux programs: files, terminal, text editing, settings of the machine.
- Stays a Hologram surface beside or above Linux: identity and sign-in, the κ address and verification, sharing, the app catalogue, agents.
- Goes, where `real` is the face: the drawn window manager, dock and wallpaper.
- A native surface placed over the page would hide Hologram's menus (Tauri's finding). Linux is drawn beneath the webview, never above it.

### Phases, each with an exit test

1. **Days. The app shows real Linux; the tab's Linux opens fast.** App: Tauri draws `hologram-hv`'s screen at 1920x1080 with a host-drawn pointer. Tab: the "Linux Desktop" icon resumes a shared snapshot of a drawn, lighter desktop, pointer drawn in the page. Exit: in the app, GNOME is the face within 6 s of a wake and a window drags at 30 frames a second or more; in the tab, the icon shows a desktop within 10 s first and 3 s after, on Chrome on a recent laptop.
2. **The face word decides.** Devices that pass get real Linux as the face in the tab; the rest get the drawn face with Linux a click away. Tile comparison and WebGPU drawing land. Exit: the word is proved and projected, and every refusal is reachable in a test.
3. **Local speed in the app.** The guest draws on the computer's GPU; 3840x2160 meets 16 ms; 7680x4320 works. Exit: a window drags at the display's rate at 3840x2160.
4. **The tab catches up, if someone owns the emulator.** JIT, threads under isolation, one snapshot format so a session crosses between tab and app.

### Only the owner can decide

- Whether "for every user" may mean real Linux as the face in the app and on devices that pass the bar, with the drawn face elsewhere. The measurements allow nothing stronger today.
- Who owns the emulator's performance.
- The bars above.
- A lighter desktop in the tab than GNOME, or the same desktop everywhere and fewer devices passing.
- Whether GPU pass-through for the app is worth its cost now.
- Still open from before: whether the machine documents move to holo-linux, and which kernel the machines boot.

## Still open

1. The licence notice for redistributing Debian's and the kernel's binaries with source offers; this cannot be
   delegated (`hosts/web/README.md` already notes it for the current machines).
2. Ubuntu as a later catalogue entry: needs Canonical's terms read by the owner.
3. Budgets for the GNOME image, set from the phase 0 table: proposed cold boot 8 s, warm wake 0.5 s, idle guest
   memory 700 MB, monitor 25 MB. The owner confirms them.
4. Apple Silicon: an arm64 image of the same machine, or a stated refusal.
5. Cloudflare: the response-header rule for L5, and the token permission the hand-over lists for `/mcp`.
6. Publishing `hologram-hv` to crates.io (tag `publish-hv-0.14.0`): an earlier run failed with HTTP 403; the
   publish now waits at the `crates-io` gate for the owner's approval. The app's native machine cannot start
   before it.
7. The vision against decision L1. "Natively in browser" and "quickly" cannot both be met today for existing
   Linux software: the tab is 100 to 500 times slower. The owner chooses: keep app first with the tab as the
   instant, lighter way in (this document); or commission an exploration of running open source software as
   WebAssembly directly, so the tab is fast for programs while the machine stays in the app.
