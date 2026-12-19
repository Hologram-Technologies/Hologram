# Prompt: Compute and Kubernetes, native in Hologram: real Linux virtual machines and a real Kubernetes cluster in the tab, with no server

Written 2026-12-07 against `origin/main` at `1d5f8b7e`. The engine was read in the hologram-compute checkout at `629be88`, and holo-linux at `6a25f22`. This brief is for a later session to execute. It is not an implementation.

Terms used here:
- **Machine**: a virtual computer running an unmodified Linux kernel, in the tab (emulated) or on the desktop app (hardware virtualised).
- **Engine**: the code that runs a machine. In the tab it is hologram-compute's x86-64 emulator, compiled to WebAssembly. On the desktop it is `hologram-hv`.
- **Node**: a machine that has joined a Kubernetes cluster and runs `kubelet` (Kubernetes' per-machine agent).
- **Control plane**: the Kubernetes API server, scheduler, controllers and their datastore.
- **κ**: a BLAKE3 content label, `blake3:<hex>`.
- **Word**: one decision of a proved LexLean kernel, pinned by κ in `hosts/web/kernels/kernel.json`.
- **Guest time**: the time the machine's own clock shows. In the tab it advances per instruction, not per wall second (section 4.2).
- `VERIFY` marks a statement this brief could not check. Check it before relying on it.

## 0. The principle

The owner's words: "lexlean is the canonical model from which every Hologram experience is projected."

Two rules follow for this work, and every section serves them.

1. **Kubernetes decides Pods. Hologram's words decide machines.** The scheduler, the controllers, `kubelet` and the container runtime are upstream's, unmodified, and are never re-implemented or second-guessed. Everything the platform owns (which machine sizes exist, how many machines a person may hold, what a node pool may become, which window may ask, where a guest may connect) is a proved word with a named refusal.
2. **Compute once, prove once, look up forever by κ.** A machine, a disk, a container image layer, a booted cluster and a decision are each named by the κ of what they are made from. Nothing is booted, pulled, compiled or decided twice.

## 1. Goal

The owner's words: "my vision is to deliver below experience natively in Hologram. it must run real Linux virtual machine and use real Kubernetes. all natively in browser, blazing fast and secure."

Added while this brief was being written: "make the most of existing hologram capabilities to deliver this; we already have real linux virtual machine; also make the most of k addressing and [hologram-compute] to make it lean, fast and secure."

And: "we should be booting up and running real Kubernetes managing real Linux VMs, all natively in Hologram."

That last sentence sets three bars this brief holds throughout:
- **Booting.** A real kernel boots and a real cluster starts. A published snapshot is that same boot, done once and kept by κ; it is never a substitute for one. A person can always boot a machine from cold and see it (section 6.7).
- **Managing.** Kubernetes itself asks for machines, drains them and gives them up, through upstream's own interfaces (section 6.8). Hologram's words admit or refuse each request.
- **Natively in Hologram.** The machines, the cluster and the console are Hologram's own, in the tab, with no outside service.

Later the same day: "make the most of Hologram native Tauri to deliver local machine like experience", and "make the most of lexlean and prism sdk to deliver this capability; `npx prism-code@latest init`."

So the desktop app is not a fallback. It is where the experience is as fast as a local machine, and the tab is the same thing by the same κ wherever there is only a browser (sections 6.12 and 6.13).

And, on approving the direction: "this will deliver seamless, fast and secure sovereign cloud experience to every Hologram user or agent."

That sentence names what the whole work is for. A sovereign cloud is one whose machines, data and keys are the person's or the agent's own: on their devices, readable by no provider, billed by no one, and not able to be switched off by anyone else. Section 6.14 turns it into tests, and says where it stops.

And: "make sure it [is] fully compatible with CNCF standards and existing Kubernetes ecosystem; make the most of lexlean to deliver this." Section 6.15 is the answer: compatibility is held by running the ecosystem's own software unchanged and its own test suites, and LexLean proves the platform around it.

The experience the owner pasted is Google's Compute Engine with its Kubernetes service:
- Linux virtual machines whose type, processor count, memory and disk a person chooses, regular or Spot (cheaper machines the platform may take back).
- A cluster whose nodes are those machines. Each node carries a Linux system, `kubelet`, a container runtime, network and storage drivers, and monitoring and logging agents.
- Node pools: groups of identical machines that scale and upgrade independently.
- The scheduler places Pods on nodes with free processor and memory. `kubelet` pulls the image and starts the Pod. Pods move when a node dies.
- Autoscaling, isolation by resource limits, rolling updates, cost control.
- The person manages the cluster and its workloads. The platform manages the machines and the control plane.

**The experience in one paragraph.** A person opens a link. They create Linux machines of the sizes they choose and form a real Kubernetes cluster from them. They deploy workloads with unmodified `kubectl` and unmodified manifests, and watch Pods get scheduled, scaled, rolled and rescheduled. All of it runs in their browser tab. No server holds the machines, the cluster or its state. Closing the tab keeps the cluster as a κ; opening the link again brings it back as it was.

This brief takes Compute Engine's concepts, not Google's names, marks or screens. Hologram's console is its own design.

## 2. Non-goals

- A Kubernetes look-alike. No API server written in JavaScript, no simulated scheduler, no mock `kubectl`. If the real thing cannot run, the feature is refused by name.
- Re-deciding in LexLean what Kubernetes decides. No word places a Pod.
- A server. No hosted control plane, no build farm, no proxy that carries a guest's traffic, no account beyond Prism ID. The relay (`hosts/web/relay.mjs`) carries only sealed signalling between a person's own devices, as it does today.
- A new emulator, a second κ store or a second network stack. The machine, the store and the net kernel exist (section 4).
- Running production workloads for other people. A cluster in a tab serves the person in front of it.
- Passing every number in section 9 before the measurements in Phase 0 say which are reachable.

## 3. What cannot be done as asked

These are the honest limits. Section 10 gives each its evidence and what would falsify the plan.

1. **"Blazing fast" does not hold for new work in the tab.** A browser gives a page no hardware virtualisation, so the tab's machine is an emulator. Measured: 25 to 54 million guest instructions a second in Chromium, on one processor, against a native machine that runs the same workload 217 to 289 times faster (section 4.2). A Kubernetes control plane does steady work even when idle. By this brief's estimate, that idle work alone exceeds what one emulated processor delivers, by roughly ten times (section 10, limit 1). The closest things that do hold:
   - **Instant reopening.** A cluster already booted is a κ. Opening it is a resume, not a boot. This can be well under a second (section 6.7).
   - **Hardware speed on the desktop app.** `hologram-hv` runs the same pinned Linux in 0.78 s from cold and 0.11 s from a snapshot, at the processor's own speed.
   - **Correct but slow in the tab**, with the machine's clock following its own work so that no Kubernetes timeout fires only because the engine is slow (section 6.6).
   - **A control plane outside the guests**, running in the tab at the browser's own speed, if it can be built from unmodified source (section 6.5). This is the most promising route to a fast tab and is unproven. The owner allows it under conditions (decision K2).
2. **"Unmodified `kubectl`" on the person's own computer cannot reach a cluster in a tab.** A page cannot listen on a port. Unmodified `kubectl` runs inside a machine or in Hologram's terminal. The desktop app offers a local port, off by default (decision K5).
3. **"Unmodified container images" means `linux/amd64` images built for the baseline x86-64 processor.** The tab's processor advertises the x86-64 baseline only (`VERIFY` the current list in `x64.rs`). An image whose binaries need AVX, or the x86-64-v2 level some distributions now require, stops with an illegal instruction. ARM images do not run.
4. **Pulling from any registry is not possible from a page.** A page's `fetch` obeys CORS (the browser's rule on which sites a page may read). A registry that does not allow the page's origin cannot be read without the router extension or a mirror (section 6.3).
5. **CNCF conformance cannot be shown in the tab at today's speed.** The conformance suite takes one to two hours on hardware (`VERIFY`). It is shown on the native engine, running the same machine bytes, and the tab is held to the native result on a stated subset (section 8, Phase 5).
6. **There is no bill, so "cost control" changes meaning.** What a cluster costs is the device's memory, processor, battery and storage. The console shows those, and quotas are words (section 5).
7. **A cluster stops when its last tab closes.** A closed tab does not run. "Always on" has one serverless form: a device the person leaves open, or the desktop app.
8. **Lean proves the words, not the host.** The code that turns a click into a request for a word stays the stated unproved step, held by exhaustive vectors where the request space is finite.

## 4. Sources, as studied

Everything here was read on 2026-12-07 with `git show origin/main:<path>` in this repository, and from the existing checkouts of hologram-compute and holo-linux. Nothing was built or run.

### 4.1 The machine in the tab (this repository)

- **What boots.** `hosts/web/machine/base.json` pins every machine by SHA-256. Unmodified Alpine 3.24.4 (`x64`) boots from Alpine's official ISO with its own kernel. Unmodified Debian 13 (`debian`) boots its own `linux-image-amd64` 6.12 with systemd as PID 1, built reproducibly by `hosts/web/machine/debian/root.sh` (mmdebstrap, minbase). Debian has 1 GiB of RAM and a 1,536 MiB disk by default.
- **Visitors never boot.** `hosts/web/machine/build-x64.mjs` boots each machine once, snapshots the shell prompt and publishes it (`holospace/machine/2`). A page resumes it by name.
- **Lazy resume by κ.** `hosts/web/machine-pieces.mjs`: RAM pages and disk blocks are 4 KiB pieces named by BLAKE3. The page fetches a hot pack, then a warm pack, then cold packs in the background, and any piece asked for early by a Range request. Packs are kept in the Cache API by their content address.
- **The worker.** `hosts/web/machine-worker.mjs` (540 lines) holds the emulator and the machine's network and nothing else. Whether a start, suspend or resume is allowed is decided first by the lifecycle kernel (`hosts/web/host.mjs`, `hosts/web/holospace.mjs`: `lifecycle.refused`).
- **The network.** `hosts/web/machine-net.mjs` (423 lines). The emulator gives the guest a network card behind a NAT (`10.0.2.15`, gateway `10.0.2.2`). The guest's TCP connections reach the page as frames and are answered as HTTP: port 80 from a κ-named mirror or by fetch; port 443 by ending the guest's TLS in the page (`hosts/web/machine-tls.mjs`, rustls as WebAssembly) with a certificate from the holospace's own authority (`hosts/web/machine-ca.mjs`, a non-exportable WebCrypto key that only that guest trusts); an HTTP proxy on port 3128. Anything else is refused.
- **Reaching past CORS.** `hosts/web/router-extension.mjs`: a browser extension the person may install gives a fetch without CORS, carrying no cookie of theirs.
- **Files.** `hosts/web/machine-workspace.mjs` keeps the guest's `/workspace` (9p) and the holospace's workspace as one folder.
- **Display.** `hosts/web/machine-display.mjs` draws the guest's framebuffer by WebGPU or a 2D canvas.
- **Naming.** `hosts/web/machine-app.mjs`: an app names its machine by answering `holospace.machine` with `machine blake3:<label>`. `hosts/web/machine/catalog.mjs` writes the list of machines offered (`holospace/machines/1`).
- **Refusals in use today** (grep of `hosts/web/*.mjs`): `machine.name`, `machine.record`, `machine.fetch`, `machine.altered`, `machine.arch`, `machine.emulator`, `machine.snapshot`, `machine.size`, `machine.running`, `machine.not…`, `machine.fs`, `machine.request`, `machine.closed`, `machine.holo`.
- **Not found.** No file in `hosts/web/` runs two machines that can reach each other. No file wires a port from the page into the guest, though the engine has one (4.2). `VERIFY` both by grep before building.

### 4.2 The engine (hologram-compute, read at `629be88`)

- **The processor.** `crates/hologram-emulator/src/emulator/x64.rs` (490 KB) runs one processor on one thread, with compiled blocks in `x64_jit.rs` (196 KB). `docs/specs/2026-12-04-x64-smp-and-chromium-plan.md` is a plan for several processors with no code yet: stage A runs them in turn on one thread, stage B runs them in parallel and needs a cross-origin isolated page.
- **Speed, measured.** The same plan: about 25 million guest instructions a second interpreted and 54 with compiled blocks in Chromium, 21 and 42 in a stock Firefox. `docs/research/x64-idle-and-block-profile.md`: a shell loop ran about 500 times slower than native on the interpreter. `docs/NATIVE-MACHINE.md` here: Debian to a shell in 39 s in the tab against 4.35 s under QEMU, and a workload 217 to 289 times slower.
- **Memory.** The emulator is a 32-bit WebAssembly module, so a machine's RAM and everything else the module holds fit under 4 GiB (`base.json`, `debianDesktop.comment`).
- **The clock is guest time.** `x64.rs`: the timestamp counter advances 128 ticks per instruction at a nominal 2.44 GHz (`TSC_PER_STEP`, `TICK_DIV`, `guest_nanos`). One instruction is therefore about 52 ns of guest time: the guest experiences a processor of about 19 million instructions a second, whatever the host's speed. An idle guest jumps to its next timer deadline. This constant decides whether Kubernetes' timeouts hold (section 6.6).
- **The NAT.** `crates/hologram-emulator/src/emulator/net.rs`: a userspace TCP/IP stack with ARP, DHCP, DNS and TCP, 256 connections at most. UDP is handled only for DHCP and DNS. It has port forwarding into the guest (`Ingress`, "CC-21").
- **Devices.** Fixed virtio-mmio windows: one block disk, one 9p folder, one network card, two input devices. There is one disk. `VERIFY` whether a second can be added without a format change.
- **κ building blocks** (also listed in `docs/prompts/TAURI-GPUI-PROMPT.md` 4.6, `VERIFY` line numbers at the current commit):
  - `hologram_space::derive_label(domain, inputs)`: the label of a result from the labels of its inputs.
  - `GraphMemo`: an LRU from input κ to output κ.
  - `PieceTree` and `StreamVerifier`: 1 MiB pieces, each a BLAKE3 subtree, verified as they arrive, with ranges.
  - The OPFS store: bytes kept by κ across reloads.
  - Compiled blocks are already named by BLAKE3: 83% of compiles matched a module made before (`x64-idle-and-block-profile.md`).
- **The native machine**, `crates/hologram-hv` and `docs/hv/MEASURED.md`: KVM on Linux and in WSL2, in process, with no QEMU. Measured with 4 processors and 2 GiB: cold boot to the first command 0.78 s; wake from a κ snapshot 0.11 s warm and 0.74 to 0.91 s cold; a sleep after a wake writes 5.5 to 8.8 MB; monitor memory 3.9 MB; binary 1.23 MB. Windows (WHP) and macOS (`vz.rs`) backends exist as files; WHP does not yet boot to a shell.
- **Its policy is proved.** `crates/hologram-hv/model/src/Policy.lex.tex`, projected unedited into `crates/hologram-hv-policy` (`hv_engine`, `hv_call`, `hv_grant`, `hv_next`, `hv_listed`, `hv_egress4`, `hv_egress6`). Refusals on the page: `machine.grant`, `machine.busy`, `machine.call`, `machine.failed`. Egress leaves only through a proxy: listed names, no private, loopback or link-local address, ports 80 and 443.
- **One snapshot, two engines.** `docs/hv/snapshot-portability.md`: both engines name 4 KiB pages and blocks the same way, so RAM and disk move with no re-fetch. Processor state needs a translator that is not built. Tab to native is feasible. Native to tab works only for a machine booted under a portable profile (the emulator's processor features, no `kvm-clock`).

### 4.3 holo-linux (read at `6a25f22`)

A Prism app whose proved kernel answers `holospace.machine` with the machine's label, and proves rules for guest RAM and page access (17 theorems, 40 vectors). Its README says no emulator lives there: the engine is hologram-compute's and the page is this repository's. It is where a machine's own decisions are modelled.

### 4.4 The rest of Hologram this work stands on

- **Kernels.** `hosts/web/kernels/kernel.json` pins the kernel and its on-demand kernels (`work`, `runtime`, `agent`, `voice`, `net`, and others). `tools/derive.mjs` derives every pinned file from sources.
- **One grant.** `docs/ELECTRON.md` and PR #145 (open): the seven `app` words decide Electron apps, Tauri apps and Hologram's windows, with `denyRoots` and per-window channels.
- **The net kernel.** `hosts/web/net-kernel.mjs`, `docs/NET-KERNEL.md`: `peer`, `carry`, `serve`, `flow`, `reach`. Two of a person's tabs or devices are joined by WebRTC, with every frame held to its label. `reach` refuses any public host by name. `hosts/web/port-share.mjs` carries a port from one device to another as a stream.
- **The store.** `hosts/web/store.mjs` is laid out as a kappa-registry: blobs by κ, large objects as OCI image manifests whose digests are κ labels, and every read hashed again.
- **The page side of the native machine.** PR #143 (open, based on #108's branch, not `main`): `hosts/web/machine-native.mjs` gives the tab machine's face over the desktop app's `machine` plugin (`wake`, `run`, `type`, `console`, `files`, `sleep`, `stop`, `engine`). PR #136 (merged) added `docs/NATIVE-MACHINE.md`. The plugin itself is not on `main`: `hosts/desktop/src-tauri/src/main.rs` names it as step 2d.
- **Cross-origin isolation.** Decision D22 in `docs/CURSOR-PARITY.md` keeps it opt-in per holospace. The session that commissioned this brief reports the owner approved it for gethologram.ai on 2026-12-07. `VERIFY` that a governance action records it before depending on it.
- **The desktop app today.** `desktop-tauri/` on `main` (Tauri 2.13.0, exact versions): one window on gethologram.ai, locked to that origin, with `capabilities: []`, so the page can call nothing in the core. Its README lists as not yet there: the core's commands, the bundled shell served by κ, the Browser pane and the native machine. `docs/TAURI-GPUI.md`: a 3.4 MB binary against Electron's 358 MB runtime; on Windows its memory was not lower in the first reading (313 MB against 244 MB).
- **The Linux desktop exploration.** PR #148 (open, docs only), `docs/LINUX-DESKTOP-EXPLORATION.md`: one machine by κ on two engines, the app first. It found that `hologram-hv` has no display device and no port forwarding yet, and that the live site is not cross-origin isolated. Its decisions L1 to L6 bind this work where they overlap (section 13).
- **The toolchain.** prism-code is pinned at 0.11.14, carrying LexLean 0.4.3, language 1.2 (the Phase 3 hand-over, `VERIFY` in `hosts/web/vendor/prism-code`). `main` has a ruleset requiring the `qualification` check.
- **Node in the tab.** `hosts/web/node/*.mjs`, behind a WebContainers-compatible API (`docs/WEBCONTAINERS-PARITY.md`).

### 4.5 Kubernetes, from this brief's knowledge, not read today

Every line here is `VERIFY`: pin a version and read its documentation before building.

| Distribution | What it is | Smallest stated machine | Datastore | Notes |
|---|---|---|---|---|
| k3s | One binary holding the API server, scheduler, controllers, `kubelet`, containerd, a network plugin (flannel), DNS and a local-disk storage provisioner | server about 2 GB and 2 processors; agent about 512 MB and 1 processor | SQLite through kine by default for one server; etcd for several | CNCF-certified. Has an image bundle for machines with no network. Agents reach the server over one port (6443) |
| k0s | One binary, the same parts, kube-router as the network plugin | controller with worker about 1 GB; worker about 512 MB | etcd by default; SQLite through kine for one controller | CNCF-certified |
| kubeadm | Upstream's installer: each part its own container, etcd, a network plugin added separately | 2 GB and 2 processors, checked before install | etcd | The reference, and the heaviest |
| kind, k3d | Several nodes as containers inside one machine | one machine of several GB | as above | The "several nodes per machine" form |

What upstream assumes of the guest kernel: cgroups v2, namespaces, overlayfs, netfilter (iptables or nftables), bridge, veth, connection tracking, IP forwarding, and no swap by default. Debian's stock kernel ships all of them as built-ins or modules. Alpine's `virt` kernel must be checked.

Default timings that matter here: `kubelet` renews its node lease every 10 s; a node is marked not ready after about 40 to 50 s without one; Pods on it are evicted after a further 300 s by default.

## 5. The mapping: each concept, and its form in Hologram

Status: **exists** (in the code today), **extends** (an existing piece gains something), **new**.

| Concept in the owner's text | Hologram form | Status | Where |
|---|---|---|---|
| Virtual machine | A machine: unmodified Debian 13 on its own kernel, in a worker | exists | `hosts/web/machine-worker.mjs`, `hosts/web/machine/base.json`; engine in hologram-compute |
| Machine type (processors, memory) | A record naming processor count and RAM, admitted by a word. One processor today; more need the engine's SMP plan | extends | new record beside `holospace/machine/2`; `2026-12-04-x64-smp-and-chromium-plan.md` |
| Disk, sized by the person | The published disk by κ under a copy-on-write overlay; size chosen at creation | extends | `hosts/web/machine-pieces.mjs`; `crates/hologram-hv/src/disk.rs` has the overlay natively |
| Regular and Spot machines | Regular: kept by κ at every sleep and restored. Spot: never persisted, and the first taken back under memory pressure, with notice to `kubelet` so Pods drain | new | a `reclaim` word; the lifecycle kernel |
| Node | A machine resumed from a node image with `kubelet` and containerd already started | new | a `root.sh` variant in `hosts/web/machine/debian/`; `build-x64.mjs` |
| Node pool | A record: one node image κ, one machine type, a count, minimum and maximum. Identical nodes share every unchanged page by κ | new | a `pool` word; the console |
| Control plane, managed by the platform | Option A: a machine the person does not see as a node. Option B: upstream's control plane built to WebAssembly, in a worker (section 6.5) | new | decided in Phase 0 |
| Scheduler | Upstream `kube-scheduler`, unmodified | new to Hologram, nothing written | inside the distribution |
| `kubelet`, container runtime | Upstream `kubelet`, containerd and runc, unmodified, in the guest | new to Hologram, nothing written | the node image |
| Pod networking | The distribution's own plugin over a virtual switch between machines | new | engine: raw frames out of the card; `hosts/web/machine-switch.mjs` (new) |
| Network between tabs and devices | The switch's frames carried over the net kernel's session | extends | `hosts/web/net-kernel.mjs`, `hosts/web/port-share.mjs`, `hosts/web/relay.mjs` |
| Storage drivers | First the distribution's local-disk provisioner. Then volumes as κ disks attached to a node | new | engine: more than one disk |
| Container images | Pulled by containerd through the page: a κ-named mirror first, then fetch, then the router extension | extends | `hosts/web/machine-net.mjs`, `hosts/web/router-extension.mjs`, `hosts/web/store.mjs` |
| Monitoring and logging agents | From outside the guest, free: instructions, memory, disk and network per machine, read from the engine. From inside: upstream's metrics server and `kubectl logs` | extends | `machine-worker.mjs` stats; the distribution |
| Autoscaling of Pods | Upstream's HorizontalPodAutoscaler | new to Hologram, nothing written | inside the distribution |
| Autoscaling of nodes | Upstream's Cluster Autoscaler asks for and gives up machines through its external provider interface; the `pool` word admits each request; the host creates or stops the machine | new | section 6.8 |
| Machines as Kubernetes objects | Each machine and pool is also a resource in the cluster's API, so `kubectl get`, `scale` and `delete` manage real machines | new | section 6.8 |
| Isolation by resource limits | Upstream cgroups in the guest; a quota word across machines | extends | the guest kernel; a `quota` word |
| Rolling update of workloads | Upstream Deployments | new to Hologram, nothing written | inside the distribution |
| Rolling upgrade of a node pool | A new node image κ; nodes drained and replaced one at a time, by the `pool` word's surge rule | new | section 6.8 |
| Node failure and rescheduling | Stopping a machine's worker is a real node loss; upstream's controllers move the Pods | new to Hologram, nothing written | a test, Phase 2 |
| Cost control | Budgets in memory, processor share and storage, shown and enforced | new | a `quota` word; `navigator.storage.estimate` |
| The person manages workloads; the platform manages machines and the control plane | The console and `kubectl` for the person; the words and the host for the platform | new | sections 6 and 7 |
| Hardware speed | The same machine on `hologram-hv` in the desktop app | extends | `crates/hologram-hv`; PR #143; Tauri step 2d |

## 6. The design: questions the executing session answers with measurements

Each question names what to measure, where, and what decides it. No answer is accepted as opinion.

### 6.0 Rules the host keeps

1. **One cluster, one κ.** A cluster's state is the labels of its machines' snapshots, its switch's state and its pool records, in one record. The record's label names the cluster.
2. **A decision is a word.** The host gathers facts, asks, and does only what the answer allows. A fact the host cannot gather makes the word answer `invalid`, which is a refusal.
3. **A refusal has a name and a registered sentence**, a rejecting scenario and a refused vector (AGENTS.md R5).
4. **Nothing is stubbed.** A machine type the engine cannot run, a registry the page cannot read, a volume the engine cannot attach: each is refused by name. No field is accepted and ignored.
5. **The engine is named on screen.** Every machine shows `tab` or `native`, and its speed in instructions a second.
6. **The same face on both engines.** A caller cannot tell which engine runs a node, except by rule 5 and by speed.

### 6.1 One machine per node, or several nodes in one machine?

- **A, one machine per node.** A node failure is a real machine stopping. Isolation between nodes is the engine's. Each node pays for its own kernel and `kubelet`.
- **B, several nodes as containers in one machine** (the kind and k3d form). One kernel, less memory, and only one engine thread to share. A "node failure" is a container stopping.

Measure both on the native engine first, where time is cheap: memory per node, instructions per idle guest second per node, and time to three nodes ready. The owner's text describes A. Choose B only if A cannot hold three nodes in a tab, and say so on screen.

### 6.2 How many machines can a tab hold?

Measure in Chromium, Firefox and WebKit, on a named desktop and one named phone: resident memory per machine for RAM of 512 MiB, 1 GiB and 2 GiB; the number of machines before the tab is killed; processor share at rest per machine. Idle machines already cost about a fifth of a core each with idle-aware running (`x64-idle-and-block-profile.md`).

κ makes identical nodes cheap to store and to fetch, not to hold: each worker's WebAssembly memory is its own. Measure what a second node from the same image costs in bytes fetched (expected: near zero) and in resident memory (expected: nearly a whole node). A shared, copy-on-write page table across workers needs shared memory and belongs to the engine; record it as a possible later gain, not a plan.

### 6.3 Where do images come from with no server?

containerd in the guest pulls over HTTPS. The page ends that TLS and fetches. Three sources, in order, each decided by a word before a byte moves:
1. **A κ-named mirror**, as `x64.mirror` in `base.json` does for Alpine's packages: the image's manifest and layers published as static files, each under its label. kappa-registry is OCI-shaped and allows any origin to read (`TAURI-GPUI-PROMPT.md` 6.8, `VERIFY`).
2. **The registry itself by `fetch`**, where it allows the page's origin. Measure each of Docker Hub, `ghcr.io`, `registry.k8s.io` and `quay.io`: the token request, a manifest, a redirected layer.
3. **The router extension**, where the person installed it.

Otherwise the pull is refused by name, and the guest sees an HTTP error that says why. containerd checks every layer's SHA-256 itself, so a mirror cannot substitute bytes.

Make the most of κ:
- A layer is kept in the holospace's store under its label, once, for every node and every cluster. A second node pulling the same image fetches nothing from the network.
- The node image's snapshot carries the distribution's own images already unpacked, so a first Pod needs no pull.
- Measure: bytes fetched and time for a first pull and a second node's pull of the same image.

### 6.4 How do nodes reach each other?

Today each machine sits alone behind its own NAT. A cluster needs the machines on one network.

- **In one tab.** The engine hands the card's raw Ethernet frames to the page (new in hologram-compute; today the NAT ends them inside the module). `hosts/web/machine-switch.mjs` (new) is a learning switch between workers over `MessageChannel`. Each machine keeps a second path, or a gateway on the switch, for egress through `machine-net.mjs`.
- **Across tabs of one browser.** The same frames over a `MessagePort` held by a shared worker.
- **Across a person's devices.** The same frames over the net kernel's WebRTC session, each stream decided by `serve` and `flow`. Measure throughput and added latency against `docs/NET-KERNEL.md`'s figures (5.8 to 23.4 MB/s on loopback).

Measure for each: frames a second, latency for a 1 KB request between two Pods on two nodes, and whether the distribution's default plugin works unchanged. Prefer a plugin mode without encapsulation (flannel's `host-gw`) on a shared switch, since every encapsulated byte is emulated work.

The page reaches the API server through the engine's port forward (`net.rs` `Ingress`), wired into `machine-worker.mjs`. That is how the console reads the cluster.

### 6.5 Where does the control plane run?

- **A, in a machine.** Unmodified binaries. It pays the emulator's price for the busiest part of the cluster.
- **B, outside the guests.** Upstream's API server, scheduler and controller manager are Go programs. Built from unmodified source to WebAssembly (`GOOS=wasip1` or `js`), they would run in a worker at the browser's own speed, roughly a hundred times the emulator's. This matches the owner's text: the platform runs the control plane, the nodes are machines. It is unmodified source, not unmodified binary, and that must be said on screen. Unknown and to be tested: whether they build at all for WebAssembly, their memory under the 4 GiB ceiling, and how they listen (the worker has no sockets, so the page's switch must be their network). `VERIFY` everything about B before planning on it.
- **C, the control plane native, nodes anywhere.** In the desktop app the control plane runs on `hologram-hv`.

Measure A first. If A's idle load exceeds the engine (section 10, limit 1), spike B for two days and record the result either way. Never ship a control plane that is not upstream's code.

Decision K2 allows B only under all of these:
- A was measured and cannot keep its leases in the tab. On the native engine the control plane is always A.
- The source is upstream's at the pinned tag, with no patch. Anything the build must supply (a network, a clock, a file system) is supplied from outside the source tree, and the build is reproducible in CI and pinned by κ and SHA-256.
- The same API tests pass against B as against A on the native engine, and B's results are held equal to A's.
- Nodes are untouched: real kernel, unmodified `kubelet` and containerd.
- The screen says "control plane built from upstream source" wherever a machine would say its engine.

If B does not build or fails those tests, it is recorded as not done, and the tab's cluster is A at the clock rate decision K4 accepts.

**The datastore.** For one control-plane machine, SQLite through kine (k3s's default) is the lightest and snapshots with the machine. etcd is needed only for several control-plane machines, which a tab does not need. Measure both idle loads; do not assume.

### 6.6 Whose clock does the cluster keep?

In the tab a machine's clock is guest time (4.2). Three consequences to measure and decide:

1. **Rate.** At 52 ns of guest time per instruction, the guest has a processor of about 19 million instructions a second. If the cluster's idle work needs more than that per guest second, leases are missed however fast the host is. The rate is an engine constant. Making a guest second cost more instructions gives the guest a faster processor in its own time and a slower cluster in wall time. Measure: the instructions the chosen distribution executes per idle guest second, and per `kubectl apply` to Pod running. Run the emulator natively for this (the same Rust, compiled for the host), since it counts instructions exactly.
2. **Agreement.** Each machine's clock advances with its own work, so a busy node falls behind an idle one. Kubernetes tolerates small skew, not minutes. The switch must keep the machines' clocks together: no machine runs more than a stated bound ahead of the slowest. Measure the skew after ten minutes of uneven load, with and without the bound.
3. **Wall time.** Certificates and registries need the real date. The machine's clock is set at resume today (`base.json` `warm`, `date -s`). A cluster resumed a week later must set every node's clock together, and its certificates and leases must survive the jump. Test it.

On the native engine the clock is the hardware's and none of this applies. A cluster that moves between engines must keep the portable profile (4.2).

### 6.7 Snapshot and instant resume by κ

The target: a cluster reopens in well under a second.

- **A snapshot is a boot, kept.** Every published machine and cluster was booted for real, once, in CI, from pinned inputs, and the build refuses a snapshot that differs. Resuming it is the "look up" of proof-based computation. Booting from cold stays available to a person at any time, on either engine, labelled with its measured time, and is how a machine of a shape nobody has published starts. A cold boot's result is then kept by κ, so the same boot is never paid for twice, by that person or (if published) by anyone.
- **The console first.** The cluster record holds the last known nodes, Pods and events as data. The console draws them from the store before any machine runs, and marks them as of the snapshot.
- **Machines next, lazily.** Each machine resumes from its hot pack. Measure time to the first answer from the API server after a resume, per engine and per browser.
- **Sleep writes only what changed.** Natively a sleep after a wake writes 5.5 to 8.8 MB. Measure the tab's.
- **A new cluster is a lookup.** A cluster of a given distribution version, node image and pool shape, booted once in CI and published, is found by `derive_label("hologram/cluster/1", [κ of each input])`. Creating "a three-node cluster" then resumes a published one and never boots. Only what a person changed afterwards is theirs to store.
- **Nodes joined after the snapshot.** A node image is snapshotted after `kubelet` has started and before it has joined, so that one image serves any cluster. Measure join time from that point.
- **Connections do not survive a snapshot.** Both engines drop them. Measure how long the cluster takes to settle after a resume, in guest time, and whether any Pod restarts.

Hold every snapshot to its label on read, as the store does today. A snapshot that is not its label is refused, `machine.altered`.

### 6.8 The words

**One owner per decision** (the coordinating session's ruling of 2026-12-07; a proposal the owner may overturn when reading). The machine is the foundation and Kubernetes builds on it, so the Linux desktop work (PR #148, `docs/LINUX-DESKTOP-EXPLORATION.md`) owns the machine's vocabulary, and this brief uses it:
- a machine's bounds are `profile`'s. This brief's earlier `shape` is that word;
- a guest's network reach is `egress`'s. This brief's earlier use of `reach` for a guest is that word. The net kernel's existing `reach` (HK-87) keeps its own meaning, between a person's devices;
- the forwarded port in `hologram-hv` is specified once, in PR #148, for any port. Kubernetes needs one thing of it: the API server's port (6443 in the guest) offered on 127.0.0.1, where `expose` asks PR #148's `forward` word and that word decides;
- where both works decided the same thing, PR #148's entry is the record: app first (its L1) and cross-origin isolation with `require-corp` (its L5).

The words this brief adds live in a new on-demand kernel, `fleet` (decision K10): it decides pools and clusters, and nothing about one machine. Each is registered through `tools/kernel-words` with an ID, a scenario, theorems, vectors and a planted defect. The model is the authority once written.

| Word | Decides | Refusals, each by name |
|---|---|---|
| `profile` (PR #148's word) | The bounds of a machine: processors, RAM and disk on this engine and device. `fleet` does not model it again; it asks it for every machine a pool would create | as PR #148 registers them: more processors than the engine runs; RAM over the ceiling; a disk over the budget |
| `quota` | Whether one more machine fits the tab's and the device's budget | memory, storage, machine count |
| `pool` | A node pool's next state: create, resize, upgrade, delete; one node at a time during an upgrade; never below a minimum that would strand Pods | size outside its bounds; a version skew upstream forbids (`kubelet` newer than the API server); an upgrade while another runs |
| `scale` | Whether Kubernetes' request to add or remove a machine in a pool is carried out | outside the pool's bounds; over quota; a removal that would strand Pods upstream did not drain |
| `reclaim` | Which machine is taken back under pressure: Spot before regular, and never the control plane | nothing reclaimable |
| `join` | Whether a machine may join a cluster: its image κ is the pool's, its window holds the grant | a foreign image; a machine from another holospace |
| `attach` | Whether a disk may be attached to a node | a disk in use elsewhere; not the person's |
| `pull` | Where an image may be fetched from: mirror, registry, extension, or refused | an unlisted registry; no route |
| `egress` (PR #148's word) | Where a guest may connect: names and ports. `pull` chooses the source of an image and then asks `egress` for the connection | as PR #148 registers them: an unlisted name; private and loopback ranges |
| `engine` (exists in `hologram-hv`'s model) | Tab or native | native without a hypervisor or the person's leave |
| `expose` | Whether a Service or the API is offered outside the cluster, and to whom | any window but Hologram's own; another device not the person's |

**Kubernetes manages the machines.** The owner's bar is real Kubernetes managing real Linux machines, so the cluster, not a Hologram button, drives a machine's life:
- **Scaling.** Upstream's Cluster Autoscaler runs in the cluster unmodified. It has a provider interface for platforms outside the large clouds (`externalgrpc`, `VERIFY` at the pinned version, including that the page can answer its protocol through the gateway; if it needs HTTP/2, the gateway gains it or a small upstream-supported shim runs in the control plane). Hologram answers that interface: "add a node to pool P" becomes a request to the `scale` and `quota` words and then a machine resumed from the pool's node image.
- **Machines as resources.** A machine and a pool are also objects in the cluster's own API (a custom resource, as upstream's Cluster API project models them; `VERIFY` whether Cluster API's own types can be used unchanged). `kubectl get machines`, `kubectl scale` and `kubectl delete` then act on real machines. The controller that carries them out is Hologram's host, and every act is a word first.
- **Draining and repair.** Upstream cordons and drains. The host stops a machine only after upstream reports it drained, or when `reclaim` says so.
- **Not possible in the tab: Kubernetes running virtual machines inside its nodes** (KubeVirt). That needs hardware virtualisation inside the guest, which no browser gives. It is refused by name. On the native engine it depends on nested virtualisation, which is the owner's later question.

The console's buttons make the same API calls `kubectl` makes. There is no second path.

Where a request space is finite, hold the host's dispatch equal to the words on every request, as `tools/kernel-words/app_specs.py` does for the `app` words.

Machine commands on the desktop stay under the one grant (PR #145) and `hologram-hv`'s `hv_grant`: only Hologram's own window may ask.

### 6.9 What the native machine adds

- Hardware speed, several processors and RAM beyond 4 GiB.
- A local port for the person's own `kubectl` (decision K5).
- The conformance run (Phase 5).
- A cluster that keeps running with the browser closed, while the app is open.

It adds no second design. The node image, the cluster record, the words and the console are the same. Measure the same table on both engines. Section 6.12 says how the app is built to feel like a local machine.

### 6.10 Making the most of κ and hologram-compute

One table, so nothing is built twice. `VERIFY` each API at the commit pinned.

| Need | Existing piece | Use |
|---|---|---|
| A published machine fetched lazily | `machine-pieces.mjs`, 4 KiB κ pieces in packs | every node image and cluster snapshot |
| Identical nodes | the same piece names | a pool of N nodes fetches and stores one image |
| Image layers | `hosts/web/store.mjs` (OCI manifests of κ blobs), `PieceTree`, `StreamVerifier` | layers verified as they stream, stored once, read by range |
| Persistent disks | 4 KiB blocks under an overlay (`hologram-hv` `disk.rs`); OPFS store | a volume is a base κ plus changed blocks |
| Not booting twice | `derive_label`, `GraphMemo` | a cluster of given inputs is a lookup |
| Not compiling twice | compiled blocks named by BLAKE3 | keep them across reloads and across nodes running the same code; measure the gain |
| Not deciding twice | kernel answers kept by κ of guest and request | every word above |
| Moving a cluster | `snapshot-portability.md` | tab to native, by label |
| Several processors | the SMP plan, stages A and B | machine types beyond one processor |
| A fast machine | `hologram-hv` | the native engine |

Engine changes this work needs from hologram-compute, as requests to its owners and not as work done here: raw frames out of the network card; a second disk; the processor count in a machine type; the guest-time rate as a setting of a machine; a bound on clock skew between machines; a portable-profile translator.

### 6.11 Aligned with Prism and LexLean

The owner's words: "make sure it aligns with prism and lexlean specs." This section is binding. It was written from `AGENTS.md`, the Prism skill's `SKILL.md` and its two references (LexLean 1.2 as a Prism app uses it; the template contract), `tools/kernel-words/README.md`, `docs/KERNEL-WORDS.md`, the layout of `model/network/networking/`, and `crates/hologram-hv/model/` in hologram-compute.

**The kernel is a Prism app of its own.**
- `model/network/fleet/` is a template contract 2 workspace, started with `npx prism-code@latest init fleet` (6.13), laid out as `model/network/networking/` is: `prism.toml`, `app/lexlean.toml`, `app/lexlean.lock`, `app/src/*.lex.tex`, `model/ids.toml`, `model/authorities.toml`, `model/ledger.toml`, `features/suites/`, `template.lock`.
- `prism.toml` stays deny by default with an empty capability set. A kernel that only decides needs no grant.
- It is opened on demand and pinned in `hosts/web/kernels/kernel.json` by `node tools/derive.mjs`, never by hand. IDs continue the repository's `HK-` register; take the next free numbers from the registers, not from this brief.
- Use the LexLean project spec the pinned prism-code accepts. Every kernel here is `lexlean/project/1` on LexLean 0.4.3; `hologram-hv`'s model is `lexlean/project/2`. Do not mix them in one workspace, and do not move this repository to project/2 inside this work (decision T4 of the Tauri brief).

**The model is LexLean 1.2 and nothing else.**
- The vocabulary is closed: `Nat`, `Int`, `Bool`, `Bytes`, `Option`, `List`; records; total functions; choices as `Nat` constants. A form that is not on the reference card is refused, so read the card before the first edit.
- Inputs are bounded and matches are total. A guarantee about every request states its bound inside the `breaks…` definition.
- Each guarantee is a `breaks…` definition and a theorem that it is `false`, with `axioms: [Quot.sound, propext]`. Only `linear_arithmetic`, `decide`, `reflexivity` and `simplify` proofs are proved here; any other kind is reported not proved.
- No `sorry`, no undeclared axiom, no placeholder, no flag (R4).

**Two kinds of word, each written the repository's way.**
- **Rule tables**: `quota`, `join`, `attach`, `pull`, `expose`. Each starts as `hosts/web/test/specs/<word>.json` (`holospace/kernel-spec/1`): fields, values, outcomes, ordered rules, the default, and the guarantees. `kgen.py` renders the model and its proofs; `add_word.py` adds the route, vectors, `ids.toml` row and scenario; `cover_word.py` keeps the vectors to a covering set (LexLean reads at most 1,024 nesting levels); `check.py` holds the rendering byte for byte.
- **State machines**: `pool`, `scale`, `reclaim`. Their guarantees are about a sequence of acts, so each is an invariant: one theorem for the initial state and one per action, as `hold` and `budget` are in the agent kernel (`holospace/kernel-machine/1`).
- Test boundaries in every ordered table (zero, the greatest, one either side of a threshold), so an earlier rule never shadows a later one.
- The shell's tests hold the built kernel to a reference written again by hand, over every request where the space is finite.

**Numbers the proofs and projections can carry.**
- Sizes are in MiB and counts are small naturals: 4 GiB is 4096, not 4,294,967,296. A production root with a `Nat` literal of 16,777,216 or more can exhaust memory in certification (LexLean issue 694).
- No `to_int` of a `Nat` in a production root (refused on LexLean 0.5).
- Labels, names and versions reach a word as facts the host computed (equal or not, listed or not, newer or not), never as strings the word parses, as the net kernel's request lines do.

**Claim tiers stay apart (R2).**
- **Built**: what the words guarantee. Each `build` row names its theorems as `Module.name`.
- **Imported** (`some-true`): everything about Kubernetes. Its version-skew policy, its timings, what conformance means. Each is a row in `model/authorities.toml` citing upstream's document at the pinned version, with the IDs that are evidence for it. `pool`'s skew rule proves that the word follows the numbers it was given; that those numbers are upstream's policy is cited, not proved.
- **Open**: every speed, memory and size figure in section 9. Measured, never asserted, never moved to another tier to pass a gate.

**Refusals (R5).** Each refusal in 6.8 and 9.3 is a row with `failure` (the exact answer) and `negative`, a scenario tagged `@rejects`, and an acceptance vector answered with exactly that text. A word whose registered refusal no vector answers is not written.

**One source per decision (R1).**
- `hologram-hv`'s model already decides the engine, the window grant, a call's answer per state and native egress. Those are not modelled again here. The page asks them through the plugin, as PR #143 does.
- Where the tab and the native engine need the same rule (a guest's reach: `egress` in PR #148, `hvEgress4`/`hvEgress6` natively), that agreement is PR #148's to reach with hologram-hv's owners on one model with two projections. Until then, a test holds the two equal on every request and the difference is listed as an open claim.

**Certified projections.** The fleet words are production roots (`executable: true`, `production: {targets: [rust-core]}`), projected by `lexlean production build` and never edited, as `hologram-hv-policy` carries its words and as the `app` words are being re-pinned (PR #144, `native/projections/`). The tab runs the kernel's guest; the desktop core links the certified crate. A differential gate holds the two equal on every vector.

**Machines and clusters are named the Prism way.**
- A node image is named by an app that answers `holospace.machine` with `machine blake3:<label>`, with that answer as an acceptance vector, as holo-linux does. The app's own label then pins the whole machine.
- A published cluster is named the same way by a fixed request answered with its record's label (`holospace/cluster/1`).
- A holo is judged before it runs (`prism-code verify`), and one that is refused is not run.
- Published snapshots carry build provenance signed without a key in CI, as `pages.yml` signs the kernels', and are named by both SHA-256 and BLAKE3.

**The console is model data.** Its surfaces are LexLean modules under `model/foundation/interface/app/src/` drawn by `hosts/web/surface-render.mjs`. No surface holds a rule, and no markup is written by hand.

**The gate.** In `model/network/fleet/`: `prism-code check` after every edit, then `build` (which writes `CONFORMANCE.md`; never edit it), then `verify`, then a planted defect per word in `model/brief.toml` caught by `prism-code defects`. After `init`, use the repository's pinned prism-code (6.13). Say "proved" only for what Lean's kernel proved and "tested" for what vectors and tests cover.

### 6.12 The desktop app: a local machine

The owner's words: "make the most of Hologram native Tauri to deliver local machine like experience." The Linux desktop exploration's first decision is the same: the app first (L1).

**What the app gives that a tab cannot.**

| A local machine has | In the app | State |
|---|---|---|
| The processor's own speed | `hologram-hv` on the computer's hypervisor: cold boot 0.78 s, wake 0.11 s, workloads at QEMU's speed | built for KVM on Linux and in WSL2 |
| Several processors, RAM over 4 GiB | the hypervisor's, chosen in the machine type | built natively; `profile` admits it |
| Real sockets | a guest's pulls leave through the policy proxy: listed names, ports 80 and 443, no private address. No CORS limit, so any listed registry works | built (`hvEgress4`, `hvEgress6`, `hvListed`) |
| Your own tools | the cluster's API and SSH on a loopback port, so the person's own `kubectl`, `ssh` and editors work unmodified (K5) | new: `hologram-hv` has no port forward yet; the device is specified in PR #148 |
| A disk | the κ store on the file system (`hologram-store`), overlays per machine, no browser quota | built |
| It keeps running | the cluster runs while the app is open, with the window closed to the tray | new; a decision (K13) |
| It opens offline | the shell bundled and checked by κ; machines and images from the local store | the bundle is step 2a of the Tauri brief, not yet there |
| Tiny footprint | a 3.4 MB core; 3.9 MB of monitor per machine at cold boot | measured |

**How it is built, with nothing invented twice.**
- **One face.** A cluster is driven through the same `cluster.mjs`, the same record and the same words on both engines. Natively each machine is the `machine` plugin's (`wake`, `run`, `type`, `console`, `files`, `sleep`, `stop`, `engine`), as PR #143 has it. The plugin gains only what a cluster needs: more than one machine at once, a switch between their network cards, a second disk, and a forwarded port.
- **A cluster needs no screen.** Nodes are headless. The display device the Linux desktop work must add to `hologram-hv` is not on this work's path, so the native cluster can land before it.
- **The words run as certified Rust in the core.** The fleet words are `rust-core` crates linked into the Tauri core (`native/projections/`), asked before any effect. Tauri's own capability check is the second lock, and the capability file is generated from the model's grant, never written by hand (the Tauri brief, 6.7).
- **Only Hologram's own window may ask.** `hologram-hv`'s model proves it (`otherWindowRefused`, `grantOwnWindowOnly`). The site does not talk to the app over a loopback door (decision L2 of the Linux desktop exploration). The forwarded API and SSH ports are a different thing: a guest's own service offered to the person's own tools, decided by PR #148's `forward` word, and they carry no machine command. Only Hologram's window may turn one on; once on, any local program can reach it, so the forwarded service must authenticate its callers (K5).
- **Who calls the hypervisor.** Today the app shows a remote page with no IPC. A page that may start machines must be the bundled shell, checked by κ, not whatever the network served. This work depends on that step of the Tauri brief and must not grant IPC to the remote origin to get ahead of it.
- **Windows.** WSL2 first (decision L4): the engine runs on KVM inside WSL2, and the core reaches it over a local socket. Where WSL2 is absent the `engine` word answers the emulator, by name. The owner's own computer is Windows, so this path is the one to measure first.
- **macOS.** Apple Silicon has no x86 virtualisation. The cluster needs an arm64 node image (k3s and most public images have one, `VERIFY`), or a refusal by name. A cluster's architecture is part of its record, and a cluster does not move between architectures.
- **The tab and the app are one cluster.** "Continue in the app" opens the same record by its label. RAM and disk names are already shared; processor state needs the translator (4.2). Until it exists, a hand-over sleeps the cluster in the tab and boots its disks natively, which the person sees as a restart of the nodes, and the brief says so.
- **A kubeconfig is the person's file.** The app writes it only where the person chose in a dialog (`appdialog`, `appfile`), never silently into their home folder.

**Native budgets**, to be measured on the owner's computer through WSL2 and on one Linux computer:

| What | Target |
|---|---|
| App opened to the console showing the last cluster | under 500 ms |
| A three-node cluster woken, to `kubectl get nodes` Ready from the person's own terminal | under 1 s warm |
| The same cluster booted from cold, kernel to Ready | under 30 s |
| `kubectl apply` to Pod running, image in the store | under 3 s |
| `kubectl get pods` from the person's own terminal | under 100 ms |
| App and monitors, apart from guest RAM | under 400 MB on Windows, stated beside Electron's reading |
| Processor at rest, three nodes | under 5% of one core |

**Native first, tab the same.** Each phase's exit test is passed on the native engine first, where a run takes seconds, and then held in the tab by the same test. A phase is not done until both have run and the difference between them is written down.

### 6.13 Making the most of LexLean and the Prism SDK

The owner's words: "make the most of lexlean and prism sdk to deliver this capability; `npx prism-code@latest init`."

**Start the Prism way.** The `fleet` kernel begins with the owner's command, `npx prism-code@latest init fleet`, which writes the canonical template and fetches nothing else. If the template it writes needs a newer prism-code or LexLean than the repository pins (0.11.14 and 0.4.3), stop and list it for the owner: moving the pin is its own PR through `tools/derive.mjs`, and a template is never edited down by hand. After `init`, every `check`, `build` and `verify` uses the repository's pinned version, so CI and the session agree.

**Every SDK command has a job here.** Nothing below is hand-written if a command writes it.

| Need | Prism SDK or LexLean | Use |
|---|---|---|
| The decisions | LexLean 1.2 models, `prism-code check` | the fleet words, proved by Lean's kernel on every edit |
| The app | `prism-code build`, `verify` | the kernel's holo, its `CONFORMANCE.md`, vectors replayed on a fresh instance |
| The grant | `prism-code manifest` | `prism.toml` stays deny by default; the lint passes before anything else |
| Bindings for the shell | `prism-code generate --lang js` | the typed client `cluster.mjs` calls; no hand-written request line |
| Bindings for the Tauri core | `prism-code generate --lang rust` | the trait and typed client the plugin is written against |
| Certified decisions natively | `lexlean production build`, `rust-core` | the words as crates in the core, with certificates Lean checks |
| The same decisions in the tab | the kernel's guest, opened by κ | one model, two projections, held equal by a differential gate |
| Planted defects | `prism-code defects`, `model/brief.toml` | one per word, each caught by name |
| A cluster's history | `prism-code record`, `replay` | every decision a cluster asked is a recording; a new build of the kernel replays it and must not diverge, or the build fails with the `prism/replay/v1` statement |
| Trust in what CI built | `prism-code attest`, `verify-attestation` | keyless statements on the kernel, the node image's app and published cluster records |
| Shipping and fetching | `prism-code push`, `pull` | holos travel as OCI manifests, the same shape kappa-registry and the image mirror use, and are written only after they verify |
| Judging before running | `prism-code verify <holo>`, `inspect` | a node image's app or a shared cluster's app is judged before a machine starts |
| The model, readable | `prism-code publish-model` | the fleet model published beside its holo, so anyone can read why a request was refused |
| Authoring | `prism-code dev`; the LexLean MCP tools where the session has them | the check and replay loop while writing words |
| The console | LexLean surfaces under `model/foundation/interface/app/src/`, the live projection (`hosts/web/projection.mjs`, `VERIFY` it is on `main`) | an edit to a console surface shows in place, as Hologram's other surfaces do |
| Later, faster | LexLean 0.5 `serve`; LexLean writing WebAssembly directly (its PR 654, `VERIFY`) | adopt when a version can be pinned; not a dependency of this work |

**Proof-based computation, applied to a cluster.**
- A decision is asked once: the answer is kept under the κ of the kernel's guest and the request.
- A boot is done once: the snapshot is kept under the κ of its inputs (6.7).
- A step is run once: where execution is deterministic, (machine κ, command) gives (output, machine κ'), and a recorded step may stand in for running it, as the Linux desktop exploration's `step` word decides (its decision L6: replay is the check, CI attests it). Installing the distribution into the node image is the first such step. Use that word; do not model a second one.
- A proof is checked once: prism-code's proof store and the keyless attestations of the Tauri brief (6.8) carry over unchanged.

### 6.14 A sovereign cloud, for every person and every agent

The owner's words: "seamless, fast and secure sovereign cloud experience to every Hologram user or agent."

**Sovereign, as tests.** Each line is checked, not claimed.

| Property | What holds it | Test |
|---|---|---|
| The machines run on the person's own devices | the tab's workers; `hologram-hv` in the app | with the network off after first load, a cluster reopens and schedules a Pod from an image in the store |
| The data never leaves unless the person sends it | the κ store in the browser or on disk; no upload path exists | the page's network log during a full session shows only fetches of public, κ-named objects and what `egress` allowed |
| The keys are the person's | Prism ID; the holospace's certificate authority is a non-exportable key (`hosts/web/machine-ca.mjs`); cluster secrets sit in the person's sealed snapshots | no key or token appears in any request; a published cluster image holds none |
| No one else can switch it off | no account, no licence check, no hosted control plane | the same test with the network off; and the pinned site files served from another origin open the same cluster by its κ |
| It can leave | a cluster is a record of labels in an open layout (OCI manifests of κ blobs); manifests are upstream Kubernetes' own | the cluster's workloads, exported with `kubectl get -o yaml`, apply unchanged to a k3s outside Hologram |
| It can be checked | every decision names its word and κ; every byte is taken only if it is its label; holos verify before they run | a planted altered piece, kernel or image layer is refused by name |
| No one can read the traffic between the person's devices | the net kernel's session; the relay sees only sealed signalling | the relay's log in the two-device test holds no plaintext, as `hosts/web/test/share.browser.test.mjs` already shows |

**Where sovereignty stops, said plainly.**
- The first load comes from a host (GitHub Pages behind Cloudflare today). After it, the pinned files are in the browser, and the desktop app will carry them (the Tauri brief, step 2a).
- The default relay is Hologram's (`relay.gethologram.ai`). It sees sealed text only, the person may name another, or turn it off (`hosts/web/relay.mjs`).
- A public container image comes from its registry or the mirror, which learn that an image was fetched. The store keeps it after that.
- The browser and the operating system are the person's to trust. Hologram cannot check them.
- A cluster on one device is as available as that device. There is no second site unless the person adds a second device (K8).

**Every agent, the same cloud.** An agent is a user with the same rights and the same limits, never a side door.
- **How it arrives: through the MCP access Hologram already has.** The owner: "hologram already has MCP for agent access; we just need to integrate with it", "so that agents can seamlessly spin up and manage real Linux VMs with Kubernetes, all natively in Hologram". It is on `main` and this work adds no endpoint, transport, pairing or signing of its own. Read these first:
  - `hosts/web/agent-tools.mjs`: the one tool table (`TOOLS`, `mcpToolList`), the same tools for the agent in the tab and an agent outside, each with an effect class (read, write, network; anything unlisted is refused), each call decided by the tool word (HK-27).
  - `hosts/web/mcp-serve.mjs`: MCP's methods answered once for every way in. `hosts/web/mcp-core.mjs`: the host of UOR-Foundation/mcp's proved protocol core.
  - `hosts/web/agent-mcp.mjs` with `hosts/web/mcp-bridge/bridge.mjs`: an agent on the person's machine reaches the person's tab over loopback. The person approves the pairing and its effect class; every frame is signed; the bridge word (HK-28) decides, then the tool word. `hosts/web/mcp-peer.mjs` carries the same to another of the person's devices.
  - `hosts/web/mcp-bridge/hologram-agent.mjs`: Hologram run by the agent itself with no tab, over stdio or loopback HTTP.
- **What to add: tools, nothing else.** Machine and cluster tools are new rows in `TOOLS`, so both the agent in the tab and every MCP client get them by the existing list and the existing call path. The order of decision for one call is: bridge word, tool word, then the `fleet` word for what the call asks. A tool the fleet word refuses is an error of the call, with the refusal's text.
- **Effect classes.** A tool that only reads state (list machines, get Pods, read events) is read. A tool that creates, changes, sleeps, wakes or deletes a machine or cluster is at least write. A tool that makes a machine reach outside the person's devices (pull an image, expose a Service, change egress) is network. Today write means "writes the workspace" (Foundry FA-96); a machine is not the workspace. Do not widen that meaning in code alone: state in the agent kernel's model what a write grant covers for machines, prove it, and list it for the owner (section 15).
- **With no tab.** `hologram-agent.mjs` runs in Node. `VERIFY` whether the tab machine runs there (the emulator's Wasm under Node) or whether it should use `hologram-hv` where the host has it. Until one is measured working, the machine tools under `hologram-agent` answer a typed refusal, not a stub.
- **Exit test.** An MCP client paired through the bridge with a network grant creates a machine, forms a cluster, applies a Deployment and reads its Pods running, using only tools from `tools/list`. The same client paired with a read grant is refused each changing call, by name. Add this to Phase 3's exit tests.
- **What it can do.** Everything the console can, as tools over the same API: create a machine, form a cluster, apply a manifest, read Pods and events, scale a pool, sleep and wake. Each tool is a typed request that becomes a question for a word before anything happens. Each tool's schema is generated from the fleet model (`prism-code generate`), not written by hand, then registered in `TOOLS`.
- **Under whose authority.** In its own runtime, the agent's own account and quota. In a person's holospace, only by that person's delegation or their yes, with a scope, an effect class and an expiry, decided by the agent kernel's `delegate`, `tool` and `budget` words (`hosts/web/kernels/kernel.json`). A cluster command is a write and is never covered by a read delegation.
- **What it gets back.** Refusals by name with their registered sentence, so an agent can act on one; every answer with its word and κ; and the same machine-readable state the console draws.
- **Q.** Hologram's own agent uses the same tools, with no private path.
- **Never a credential.** An agent enters no registry password and no token, in a guest or anywhere else (section 11).

**Seamless, as tests.**
- One link opens a cluster; no install, no sign-up, no configuration file.
- The tab and the app show the same cluster by the same κ, and a hand-over is one action.
- A person who knows `kubectl` needs to learn nothing; a person who does not can do everything from the console.
- An agent given the same link, or the same tool call, gets the same cluster.

Exit tests for this section are folded into the phases: the offline test and the planted alterations in Phase 1, the two-device relay test in Phase 2, the export test in Phase 3, and an agent driving the whole of Phase 4's journey through its tools, with one delegated and one refused case.

### 6.15 Compatible with CNCF standards and the Kubernetes ecosystem, with LexLean doing the proving

The owner's words: "fully compatible with CNCF standards and existing Kubernetes ecosystem; make the most of lexlean to deliver this."

**The rule that gives compatibility.** Hologram implements none of these standards itself. It runs the ecosystem's own implementations, unmodified, and stays behind the interfaces they define. Compatibility is then a property of upstream's code, shown by upstream's tests. Every fact in the tables below is from this brief's knowledge and is `VERIFY`: pin each version and read its specification.

| Standard or interface | Who implements it | Hologram's part | Shown by |
|---|---|---|---|
| Kubernetes API and behaviour | upstream, inside k3s | none | the CNCF conformance suite (Phase 5) |
| OCI image and distribution specifications | containerd pulling; registries serving | the page carries bytes; the mirror serves the same layout by digest | an unmodified `crictl pull` from the mirror and from a public registry |
| OCI runtime specification | runc | none | conformance |
| Container Runtime Interface | containerd | none | conformance |
| Container Network Interface | the distribution's plugin (flannel) | a switch that carries Ethernet frames, nothing above them | conformance's network tests; a second plugin installed unchanged |
| Container Storage Interface | first the bundled local-disk provisioner; then a small CSI driver for κ disks | the driver is a normal CSI driver in the cluster; `attach` decides | upstream's CSI sanity tests against the driver |
| Cluster Autoscaler provider interface, Cluster API types | upstream's autoscaler and types | the provider that answers them (6.8) | upstream's own autoscaler scaling a pool |
| kubeconfig, client libraries, `kubectl` and its plugins | upstream | a standard kubeconfig, nothing custom | `kubectl`, a client-go program and one plugin, unmodified |
| Helm, Kustomize | upstream tools | none | a public chart and a kustomization install unchanged |
| Custom resources and operators, admission webhooks, RBAC, service accounts | upstream | none | one public operator installs and reconciles |
| Ingress and Gateway API | the distribution's controller | Services are reached from the page, the person's devices and loopback, not the public internet (limit 5) | an Ingress route answering through the forwarded port |
| Metrics and logs: the Metrics API, Prometheus' format, OpenTelemetry | the bundled metrics server; workloads' own exporters | none | `kubectl top`; a scrape of a workload's `/metrics` |
| Supply chain: in-toto statements, DSSE, Sigstore bundles, OCI referrers | prism-code already speaks all four (`attest`, `verify-attestation`, `push`) | the kernel, node images and cluster records are attested and shipped in those formats | `cosign verify-attestation` passing on a pushed holo, as prism-code's `push` states |
| Policy: Rego | `prism-code check --policy` takes a Rego file | a holo is judged by a Rego policy before it runs | a denying policy refuses a holo |

**Certified Kubernetes.** Decision K3 is sharpened: the conformance run is made in exactly the form the CNCF programme asks for (the suite's own tool and mode, its log and result files, and a product description), so that submitting is one step for the owner and nothing must be re-run. The brief still does not submit, and still says "passes upstream's conformance suite" until the owner has.

**Where "fully" stops.** These are refused by name or stated on screen, never worked around:
- a `LoadBalancer` Service gets no public address; nothing in a tab or behind the app is reachable from the internet;
- `linux/amd64` images for the baseline processor only in the tab; arm64 natively on Apple Silicon only;
- no UDP out of a machine in the tab; no GPU or other device plugins; no virtual machines inside nodes;
- network plugins that need kernel features at a cost the emulator cannot pay (eBPF data planes, service meshes) are untested and expected to be too slow in the tab; they are the native engine's to try;
- conformance itself is shown natively, on the same machine bytes (limit 5 of section 3).

**What LexLean proves, since upstream is not ours to prove.** LexLean is used wherever Hologram decides, and to keep honest account of everything it does not.

1. **The platform's safety, as invariants.** Each is a theorem for the initial state and one per action (6.11):
   - a pool's size is always within its minimum and maximum;
   - during an upgrade, never more nodes are down than the surge rule allows, and no node ever runs a `kubelet` newer than the API server, or older than upstream's skew allows;
   - a machine is never stopped while upstream reports it undrained, unless `reclaim` took it, and `reclaim` never takes a regular machine while a Spot one remains, nor the control plane;
   - a volume that may be mounted by one node is attached to at most one;
   - no machine is on two clusters' switches, and no frame crosses between clusters;
   - the sum of the machines' RAM never exceeds the quota; a refused request changes nothing.
2. **Resource arithmetic.** Kubernetes' quantities (processor in thousandths, memory in MiB) are small naturals. `scale` and `quota` compute with them in `Nat`, and theorems state that what is admitted fits and that the autoscaler's answer is the smallest size that fits within bounds.
3. **The provider's answers.** Each call of the autoscaler's provider interface (which pools exist, a pool's size, grow by n, remove these nodes) is answered by a word. The host only moves bytes. So what Kubernetes is told about its machines is a function of the model.
4. **The standards, kept in their tier.** Each row of the table above is an authority in `model/network/fleet/model/authorities.toml`, citing the specification at its pinned version, with the IDs that are evidence for it. The generated `CONFORMANCE.md` then lists, for each standard, what holds it: upstream's suite, a test here, or nothing yet. Nothing about a standard is restated as a local theorem (R2).
5. **The records.** A machine type, a pool, a cluster record and a published image list are LexLean structures with a validity predicate, so a record the host reads is either valid by the model or refused by name. The request-line codec stays host code, held by vectors.
6. **Certified both ways.** The same words are the kernel's guest in the tab and `rust-core` crates in the app (6.12), equal on every vector.
7. **Policy as proof, as an option for the person.** Kubernetes' own extension point for admission (a validating webhook) can be answered by a LexLean word the person writes, so a cluster's rules are proved before they are enforced. This uses upstream's interface and replaces nothing; it is offered beside the ecosystem's existing policy tools, and is a later step (decision K14).
8. **The guest kernel's facts.** No model states that a kernel image has what `kubelet` needs (section 13). Keep it as an imported claim citing upstream's requirements, held by a test that runs in the node image. A later option, the owner's call: a small word in holo-linux's model that reads the pinned image's kernel configuration (`/boot/config-*`) and answers whether the required options are set.

What LexLean does not do here: it does not prove Kubernetes, containerd, the Linux kernel or the engine. Those are imported, tested and named as such.

Exit tests for this section: the ecosystem tests in the table are added to Phase 3 (Helm, Kustomize, an operator, a client-go program, a second network plugin, the CSI tests) and Phase 5 (conformance in the programme's form). The invariants are theorems in `model/network/fleet/`, each with a planted defect.

## 7. Architecture

```
                         one tab (any browser engine)
 +--------------------------------------------------------------------------+
 | console (surfaces from LexLean models)      terminal: kubectl in a machine|
 |        |  asks                                     |                      |
 |  fleet kernel (words: quota pool scale reclaim join attach pull expose)   |
 |  machine words (profile egress engine lifecycle)   net kernel   app grant |
 |        |  allows                                                          |
 |  host: cluster record (κ) -- store (OPFS, κ) -- image mirror / fetch      |
 |        |                                                                  |
 |  switch (frames) ---------+----------------+----------------+             |
 |        |                  |                |                |             |
 |  control plane        node worker      node worker      node worker       |
 |  (machine, or         Debian kernel    Debian kernel    Debian kernel     |
 |   Wasm worker)        kubelet          kubelet          kubelet           |
 |                       containerd       containerd       containerd        |
 |                       Pods             Pods             Pods              |
 +--------------------------------------------------------------------------+
        | frames over the net kernel's session (WebRTC), sealed signalling by the relay
        v
   another tab or device of the same person: more nodes of the same cluster

   desktop app (Tauri): the same record, words and console; machines on hologram-hv
```

Every arrow carries bytes. Every decision is a word. Upstream Kubernetes is inside the machines and is not touched.

## 8. Phases

Each phase is a few PRs, merged only when every check is green. Each states what it proves and what it leaves out. A phase's exit test is passed first on the native engine (the desktop app, or the `hv` binary until the app's `machine` plugin lands), then on the tab engine in Chromium, Firefox and WebKit, unless it says otherwise (6.12).

### Phase 0: measure, and choose

Nothing changes behaviour.
- Files: `bench/compute/` (new), `docs/COMPUTE-KUBERNETES.md` (new, the results).
- Do, on the native engine and on the emulator compiled natively:
  - boot k3s, k0s and kubeadm, each pinned by version and SHA-256, on the pinned Debian;
  - record for each: RAM at rest for a server and for an agent; instructions per idle guest second; instructions from `kubectl apply` of a one-Pod manifest to Pod running; disk used; kernel modules loaded;
  - record what the Debian root lacks and its size once added.
- Do, in the three browsers: the measurements in 6.2, the registry checks in 6.3, and resume time by name for the `debian` machine (not recorded anywhere today).
- Answer 6.1, 6.5 and 6.6 with those numbers.
- **Exit test:** a committed table with medians of at least five runs per cell, raw runs as JSON, the machine named, and a written choice of distribution, control-plane placement and clock rate. The falsifiers in section 10 are each marked met or not.
- **Proves:** whether the plan can hold in the tab, and at what speed.
- **Leaves out:** every feature.

Decision K1: k3s, because it is one binary with the smallest stated agent, keeps its state in SQLite, joins agents over one port and ships an image bundle for machines with no network. k0s is the second candidate. kubeadm is the reference to compare against, not the one to ship. If Phase 0 falsifies k3s, k0s takes its place and the reason is recorded.

### Phase 1: one node, one Pod

- Files: `hosts/web/machine/debian/root.sh` (a `node` variant), `hosts/web/machine/build-x64.mjs`, `hosts/web/machine/base.json`, `hosts/web/machine-worker.mjs` (port forward), `hosts/web/cluster.mjs` (new: the cluster record), the first words (`quota`, `pull`, with PR #148's `profile` and `egress`), tests.
- One machine runs the control plane and `kubelet`. It is booted once in CI and published by κ.
- The build's log of that boot (kernel messages, the distribution starting, the node becoming Ready) is published beside the snapshot, so anyone can read the real boot that the resume stands for.
- **Exit test:** on the native engine, the cluster boots from cold in front of the test, kernel to node Ready, with nothing resumed. In the tab, the same cold boot completes, however long it takes, and its time is recorded. Then: a fresh browser opens a link, resumes the cluster, and `kubectl apply -f` of an unmodified manifest (a Deployment of one replica of a small public image, and a Service) brings the Pod to Running; `kubectl logs` and `kubectl exec` answer; a request to the Service through the port forward returns the container's page. The image is pulled through the page, not pre-seeded, in one run and from the κ store in the next. Closing and reopening restores the same Pods from the snapshot. Planted defects: a registry the `pull` word does not list is refused by name; a snapshot with one altered piece is refused.
- **Proves:** real kernel, real `kubelet`, real containerd, an unmodified image and manifest, κ resume, the first words.
- **Leaves out:** more than one node, pools, the console beyond a status line.

### Phase 2: a cluster, and a node lost

- Files: `hosts/web/machine-switch.mjs` (new), the engine's raw-frame mode (hologram-compute), `hosts/web/cluster.mjs`, the `join` word, the clock bound of 6.6, tests.
- One control plane and two worker nodes in one tab, from one node image.
- **Exit test:** a Deployment of three replicas spreads over both workers; a Pod on one node reaches a Pod on the other by its Service name; stopping one worker's machine marks the node not ready and its Pods run again on the other, with upstream's own timings in guest time (a manifest may shorten its tolerations, as any user may); the second node's start fetches no image bytes from the network. Then the same cluster with the second worker in another tab, and recorded once across two devices.
- **Proves:** a real multi-node cluster, real rescheduling, κ sharing between nodes, the network between machines.
- **Leaves out:** pools, autoscaling, upgrades, volumes beyond the node's own disk.

### Phase 3: node pools, autoscaling, upgrades, Spot, disks

- Files: the `pool`, `scale`, `reclaim` and `attach` words; `hosts/web/pool.mjs` (new); the engine's second disk; tests.
- **Exit test:**
  - a pool resized from one to three nodes and back, with Pods drained before a node leaves;
  - a Deployment whose replicas do not fit makes upstream's Cluster Autoscaler ask for a node, which `scale` admits and the host starts; removing the load removes it; `kubectl scale` on a pool's resource does the same by hand;
  - an upstream HorizontalPodAutoscaler scales a Deployment on load, using the distribution's metrics server;
  - a rolling update of a Deployment's image with no failed request to its Service;
  - a pool upgraded to a new node image κ, one node at a time, with a forbidden version skew refused by name;
  - a Spot node taken back under a simulated memory limit, with notice, before any regular node;
  - a volume written by a Pod, read by its replacement on another node;
  - the ecosystem, unchanged (6.15): a public Helm chart and a kustomization install; one public operator reconciles; a client-go program lists Pods; a second network plugin works; upstream's CSI tests pass against the κ disk driver;
  - one planted defect per word and per invariant.
- **Proves:** everything in the owner's text about pools, scaling and updates.
- **Leaves out:** the full console, conformance.

### Phase 4: the console

- Files: `model/foundation/interface/app/src/*Surface.lex.tex` (new surfaces: machines, a machine, clusters, a cluster, a pool, workloads), their hosts, tests. Surfaces are LexLean data drawn by `hosts/web/surface-render.mjs`, as Hologram's others are.
- The console shows machines, their type, engine and speed; clusters, pools and nodes; workloads and events read from the real API; budgets used and left; and for every refusal, its name and sentence. It offers a terminal with `kubectl` beside it. Everything the console does, `kubectl` or a word can do without it.
- **Exit test:** an agent, through its tools alone, makes the same journey, with one command allowed by a delegation and one refused by name for lack of it (6.14). A person with no prior knowledge creates a machine, a three-node cluster and a workload from the console alone, in each browser; every action in the console is the same request a test makes; the accessibility tree is checked; a keyboard-only run passes.
- **Proves:** the experience in section 1, end to end.
- **Leaves out:** conformance, clusters across people.

### Phase 5: conformance evidence, and speed

- Run the CNCF conformance suite, unmodified, with the programme's own tool and mode, against the cluster on the native engine, built from the same node image κ as the tab's. Commit its files in the layout the programme asks for (6.15).
- Run a stated subset in the tab, chosen for time, and hold its results equal to the native run's on the same tests.
- Move a cluster from the tab to the desktop app by its label, if the translator of 4.2 exists by then.
- **Exit test:** the native run passes with upstream's own tooling and the logs are committed; the tab subset matches; every number in section 9 is filled.
- **Proves:** that the Kubernetes in Hologram is the real one, by upstream's own measure.
- **Leaves out:** a submission to CNCF (decision K3).

## 9. Fast and secure, as numbers and tests

### 9.1 Budgets

Targets are this brief's proposals. Phase 0 replaces any guess with a baseline, and the target becomes that baseline or better. Tab numbers are per browser engine; report all three.

| What | Tab target | Native target | How measured |
|---|---|---|---|
| Console showing the last known cluster | under 300 ms from navigation | the same | navigation start to the surface's first paint, from the store, no machine running |
| A machine resumed from a published snapshot, to its first command | under 2 s Chromium, under 5 s Firefox and WebKit | under 200 ms warm (measured 0.11 s) | the worker's timers; `hv wake` |
| A machine booted from cold, to its first command | Phase 0 baseline (39 s to a Debian shell was measured in Chromium); offered and labelled, then kept by κ | under 1 s (measured 0.78 s) | the worker's timers; `hv bench` |
| A cluster booted from cold: kernel, control plane, one node Ready | Phase 0 baseline, in guest and wall time | under 30 s | power on to the node's Ready condition |
| A cluster of three nodes reopened, to `kubectl get nodes` answering Ready | under 5 s | under 1 s | navigation start to the API's answer through the port forward |
| A new node joining from the node image | Phase 0 baseline; state it in guest and wall seconds | under 5 s | resume to the node's Ready condition |
| First Pod running, image already in the store | Phase 0 baseline | under 3 s | `kubectl apply` to the Pod's Running condition |
| `kubectl get pods` round trip | Phase 0 baseline | under 100 ms | 20 calls, median and p95 |
| A second node's pull of an image the store holds | zero bytes from the network | the same | the page's network log |
| Sleep of a cluster after a wake | under 30 MB written | under 30 MB written | the store's counters |
| Machines held at once, desktop browser | at least four of 1 GiB | bounded by the computer | until the tab is killed, minus one |
| Processor at rest, three nodes | under one core | under 5% of one core | the browser's task manager; `top` |

Every tab figure is reported twice: in wall time and in guest time, with the engine's instructions a second beside it.

How measurement is done: Playwright's Chromium, Firefox and WebKit, as the existing `*.browser.test.mjs` tests do; a fresh profile per run; at least five runs for anything over ten seconds and twenty otherwise; median and p95; the machine named; raw runs committed as JSON. Note that Playwright's Firefox compiles WebAssembly with its baseline compiler only, so also record one run in a stock Firefox.

### 9.2 The isolation model

- **The tab is the outer wall.** A guest is bytes in a worker's WebAssembly memory. It has no file, socket or device of the person's.
- **No ambient network.** A guest's only way out is the page, which answers HTTP and nothing else. Each connection is decided by `egress`, and each image source by `pull`. Private, loopback and link-local addresses are never reached.
- **One grant.** Only Hologram's own window may create or command machines (`hv_grant`, the `app` words). Deny scopes take precedence, as in PR #145.
- **Cross-origin isolation.** With it, the page gets shared memory and worker threads, and is cut off from cross-origin windows. It is required for parallel processors and is otherwise optional. Without it, everything in Phases 1 to 4 must still work on one thread.
- **κ on every read.** Every piece, pack, layer, snapshot and kernel is taken only if it is its label.
- **Between nodes.** Machines of one cluster share a switch and nothing else. Machines of different clusters, or different holospaces, share no switch.
- **Secrets.** A cluster's keys and tokens live in its machines' disks, so they are in its snapshots. A cluster record is the person's own and is sealed at rest as Prism ID's data is (`docs/PRISM-ID-SEALED-AT-REST.md`, `VERIFY` it covers the store's blobs). A published cluster image holds no person's secret: the build refuses one that does.

### 9.3 Threats, each with its refusal

Names follow decision K10 and are final once registered in `model/network/fleet/model/ids.toml`.

| Threat | What stops it | Refusal |
|---|---|---|
| A snapshot, pack or layer altered in storage or in flight | re-hash on read; containerd's own digest check | `machine.altered` (exists) |
| A page other than Hologram's commanding machines | the grant | `machine.grant` (exists) |
| A guest reaching the person's own network | `egress`; the NAT answers only what the page allows | PR #148's refusal for `egress` |
| A guest pulling from an unlisted registry, or sending the person's cookies | `pull`; fetch without credentials (`router-extension.mjs`) | `fleet.pull` |
| A machine type that exhausts the tab | `profile`, `quota` | PR #148's refusal for `profile`; `fleet.quota` |
| A node joining a cluster it does not belong to | `join` | `fleet.join` |
| A foreign machine on a cluster's switch | the switch admits only machines the cluster record names | `fleet.switch` |
| A peer device that is not the person's | the net kernel's `peer` | `net.peer` (exists) |
| A Service exposed beyond the person | `expose` | `fleet.expose` |
| A pool upgrade that breaks version skew | `pool` | `fleet.pool` |
| A published cluster image carrying a secret | the build's check | the build fails |
| The page reading a guest's registry password, since TLS ends in the page | stated on screen; the page stores none; the agent never enters one | none: an honest limit |
| A container escaping to the node | upstream's namespaces, cgroups and seccomp; then the machine; then the tab | none needed at the platform |
| A word's host asking the wrong question | exhaustive vectors on finite spaces; a planted defect per gate | the gate fails |
| A supply-chain swap of the distribution's binary | pinned by SHA-256 in `base.json`, as every machine input is | the build refuses |

## 10. Limits and risks, with what would falsify the plan

1. **Emulated processor speed.** Evidence: 25 to 54 million instructions a second in Chromium; 217 to 500 times slower than native (4.2). This brief's estimate, not a measurement: an idle k3s server uses a few percent of a modern core, which is a few hundred million instructions a second, about ten times the emulator's whole output. **Falsifier:** Phase 0 shows the chosen distribution's idle work per guest second exceeds the engine's instructions per guest second at every clock rate the owner accepts. Then control-plane option A is out in the tab, and the plan stands or falls on option B or on the native engine.
2. **One processor.** A machine type with several processors needs the engine's SMP work, and parallel processors need cross-origin isolation and are first offered on x86 hosts only (the SMP plan). **Falsifier:** none for the plan; until then, `profile` refuses more than one processor in the tab by name.
3. **Memory per tab.** 4 GiB per machine at most, and a browser's own limit per tab below what several machines want. k3s states about 2 GB for a server (`VERIFY`). **Falsifier:** fewer than three machines of the smallest working size fit in a desktop tab in two of the three browsers. Then nodes spread across tabs or devices, or 6.1's option B is taken, and the console says so.
4. **No hardware virtualisation in a browser.** There is no route around it. The native engine is the answer where speed matters.
5. **No raw sockets.** A guest's traffic is HTTP through the page. No UDP leaves a machine, and no inbound connection arrives from the internet. Services are reached from the page, from the person's other devices over the net kernel, and not from the public internet. **Falsifier:** the chosen network plugin needs a protocol the switch cannot carry.
6. **Registries and CORS.** Unknown until measured (6.3). **Falsifier:** no public registry can be read from a page. Then images come only from the κ mirror or the extension, and that is stated on screen.
7. **Image sizes.** Common images are tens to hundreds of megabytes; unpacking is emulated work. Budget a first pull in minutes in the tab, and measure it.
8. **What upstream assumes of the kernel.** cgroups v2, overlayfs, netfilter, bridge, veth, connection tracking. Debian's stock kernel has them; each loaded module and each `iptables` rule is emulated work at start. **Falsifier:** a required feature is missing from the unmodified kernel. Then choose another unmodified distribution kernel; never patch one.
9. **Processor features.** Baseline x86-64 only. Go binaries built with defaults run. Images needing newer instructions fail at run time, and cannot be detected before they run.
10. **Clock.** Section 6.6. **Falsifier:** leases or certificates fail after a resume a week later, and no setting of the clock at resume fixes it without restarting Pods.
11. **Determinism.** Published machines are byte-reproducible because one processor runs deterministically. A booted cluster has many timers and random names. **Falsifier:** two CI builds of the same cluster give different snapshots. Then the published cluster's label is pinned from one build and not re-derived, and the brief's "a new cluster is a lookup" holds only for that pinned build.
12. **The Windows native engine.** WHP does not boot to a shell yet; Windows uses KVM inside WSL2 (`MEASURED.md`). The owner's own computer is Windows.
13. **Battery and heat.** Three emulated machines at rest cost most of a core. Phones are out of scope until measured.

## 11. Repository rules (binding)

- Read `AGENTS.md`, `GOVERNANCE.md`, `SECURITY.md` and `ARCHITECTURE_INDEX.md` first. Run the Qortara checks they name before protected work. Do not edit `.qortara/` by hand, and do not claim owner approval. Record any NOT_ESTABLISHED policy as an open owner action and continue only work that does not depend on it.
- R1 to R6 apply in full. The model is the single source. A capability begins as a registered ID and a scenario. Nothing is stubbed or hidden behind a flag. Every refusal is registered with a rejecting scenario and a refused vector. Shipped outputs use only locked production dependencies.
- **Merge only when every check is green.** Re-run a flaky check; never merge past a red one. `main` requires the `qualification` check.
- **Derived files only through `node tools/derive.mjs`**: kernel holos, their pins in `hosts/web/kernels/kernel.json`, `CONFORMANCE.md`, `hosts/web/kernel-modules.json` and the committed bundles. In a stopped merge, `--resolve`.
- **Kernel words only through `tools/kernel-words`** (`kgen.py`, `add_word.py`, `check.py`). Read its README first. No decision in a JavaScript table.
- **Tests hold behaviour to the real thing.** A test of Kubernetes runs real Kubernetes. A test of the native face is a contract against the tab's, as `hosts/web/test/machine-native.test.mjs` is. Every gate is evidence only after a planted defect shows it can fail; record the defect, the failing command, the diagnostic and the restored result.
- **Every machine input is pinned** by SHA-256 in `hosts/web/machine/base.json` and used only with that hash, as today. The distribution's binary and every image baked into a node image are inputs.
- **Never enter credentials.** No registry login, no token, no password, in a guest, a page or a workflow. Where a step needs one, stop and list it for the owner.
- **Engine changes are requests.** hologram-compute and holo-linux have their own owners and sessions. Open an issue or a PR there; do not vendor a patched engine here (R6).
- **CI cost** (`docs/CI.md`): open PRs as drafts, stack on the branch below, and do not merge `main` in only to stay current.
- Branch first; never commit to `main`. End every commit and PR with the attribution lines the session is given.
- Owner decisions are listed as questions (section 12), never assumed.

## 12. Decisions

On 2026-12-07 the owner was given ten questions and answered: "proceed with optimal [answers] to below; make sure it aligns with prism and lexlean specs." The answers below are therefore delegated choices, made by the session that wrote this brief, with the reason for each. The executing session records them through Qortara's governance actions (`docs/qortara/governance-actions/`), quoting those words. This brief is not itself the approval, and the owner may overturn any of them.

| ID | Question | Decided (delegated, 2026-12-07) | Why |
|---|---|---|---|
| K1 | Which distribution | **k3s**, pinned by version and SHA-256, if Phase 0 confirms it; k0s if not | One binary, the smallest stated agent, SQLite for one server, one port to join, an image bundle for machines with no network. Fewest instructions to emulate |
| K2 | May the control plane run outside the machines, built from upstream source? | **Yes, only if a machine cannot carry it in the tab**, and only under the conditions in 6.5 | It is the one route to a fast tab. Unmodified source keeps it real; the conditions keep it honest |
| K3 | A conformance run, or a CNCF submission? | **The run, made in the exact form the CNCF programme asks for, with its files committed, so that submitting is one step for the owner. No submission by the session** | The run is the evidence. A submission binds the owner to CNCF's terms and marks, which only the owner can sign. Say "passes upstream's conformance suite", never "Certified Kubernetes", until then |
| K4 | Is correct but slower than wall time acceptable in the tab? | **Yes**, with the engine and its speed always on screen, and every figure given in guest and wall time | Correctness is the bar a real cluster cannot give up; speed has the native engine |
| K5 | A local port for the person's own `kubectl` in the desktop app? | **Yes: off by default, bound to 127.0.0.1 only, turned on only from Hologram's own window. `expose` asks PR #148's `forward` word, which decides** | It is what makes unmodified `kubectl` on the person's computer true. Once on, the port is reachable by every local program and by any web page that guesses it, so only a service that authenticates its callers may be forwarded: the Kubernetes API by its certificates, SSH by keys. Anything else is refused, `machine.forward` |
| K6 | What Spot means with no bill | **A machine never persisted, first reclaimed under pressure, given upstream's shutdown notice so Pods drain, and counted as nothing against the storage budget** | It keeps Spot's real trade: cheaper, and it can vanish |
| K7 | Who publishes the image mirror, and what it carries | **Hologram's CI, to this repository's own κ store, mirrored into kappa-registry. It carries the distribution's own system images and a few small demonstration images, each pinned by digest with its licence and source recorded.** Everything else is pulled direct or through the extension | No credential, no new host, and licences that allow redistribution are kept, as `machine/catalog.mjs` already requires a source and a licence |
| K8 | May one cluster span the person's devices? | **Yes, the same Prism ID only**, as the last step of Phase 2 | The net kernel already joins a person's devices; another person's device is a different trust question |
| K10 | The name | **"Machines" and "Clusters"** as the two things a person sees in Hologram; the kernel is **`fleet`**; refusals are `fleet.*`. The word "compute" stays hologram-compute's | Plain names for what they are, and no collision with the engine's repository. Cheap to change before Phase 1 registers its IDs |
| K11 | Cross-origin isolation for gethologram.ai | **As PR #148 decided it (its L5):** headers from Cloudflare, `require-corp`, the single-threaded path kept. Nothing in Phases 1 to 4 here may require it | One record for one decision; this brief adds only that its first four phases must not depend on it |

Still proposals, not among the ten:

| ID | Decision | Proposed |
|---|---|---|
| K9 | Clusters shared between people | Not in this work |
| K14 | Offer admission policy written in LexLean, through upstream's webhook interface | Yes, as a later, optional step after Phase 5 |
| K13 | May a cluster keep running in the desktop app with its window closed, and may the app start with the computer? | Running in the tray: yes, shown in the tray. Starting with the computer: no, unless the person turns it on |
| K12 | Always portable machines (movable both ways between engines, slower natively), or portable only when asked | Portable only when asked |

## 13. Coordination

Messages were sent to the first three on 2026-12-07 with what this brief assumes of each. Their replies, if any, are not in this brief; ask again before relying on an assumption.

- **"Linux desktop"** (PR #148, `docs/LINUX-DESKTOP-EXPLORATION.md`). The two works share one machine and must not model it twice:
  - its `engine`, `profile`, `lifecycle`, `egress` and `step` words own what they decide (the ruling in 6.8). `fleet` adds only pools and clusters;
  - its decisions apply here: app first (L1); no loopback door from the site (L2); one Debian 13 disk, of which the node image is a variant built by the same `root.sh` (L3); WSL2 first on Windows (L4); isolation by Cloudflare headers with `require-corp` (L5, the same as K11); recorded steps checked by replay (L6);
  - the forwarded port is its device to specify; this brief relies on it for the API server's port;
  - it needs a display device and this work does not, so neither blocks the other.
- **"Linux kernel in LexLean"** (session name `kernel-lexlean`; its brief is PR #149, `docs/prompts/LINUX-KERNEL-LEXLEAN-PROMPT.md`, no model built). Asked and answered on 2026-12-07:
  - It states none of cgroups v2, namespaces, overlayfs, netfilter, bridge, veth, connection tracking or IP forwarding as a checked fact, and its phases do not reach them. So `join` rests on a test and an imported claim (section 6.13, item 8).
  - It leaves Debian's `vmlinuz` and root disk byte-identical. When executed it would swap modules through the initrd Hologram builds, so the initrd's label and any snapshot taken after boot may change. A node image must not assume those two labels are fixed; pin them and re-derive when they move.
  - The native command line has `pci=off` and the initrd loads 17 modules (ext4, virtio, 9p, vsock, net). Bridge, veth, overlay and nf_tables must be loaded from the disk's module tree after boot. `VERIFY` that this works on both engines in Phase 0; that session did not test it.
- **"Hologram"**, the coordinating session. It holds the owner's decisions across these works, the rename, and the order in which PRs #143, #144, #145, #147 and #148 land.
- **The LexLean coordinator.** Its notes (`lexlean-rust-facts-for-vmm.md` in the shared notes folder) say: decision words with enums and fixed-width fields fit `rust-core`; anything with strings or lists needs `rust-std`; avoid large `Nat` literals (issue 694); pin 0.4.6 only with the project/2 migration. Ask it before any pin move.
- **hologram-compute.** The engine changes listed at the end of 6.10, and natively: several machines in one process, a switch between their cards, a forwarded port, a second disk. The `crates-io` publish of `hologram-hv` waits on the owner.
- **holo-linux.** Where a machine's own decisions are modelled. Ask whether the node image's record belongs there or here.
- **The Tauri sessions.** The `machine` plugin is step 2d of `docs/prompts/TAURI-GPUI-PROMPT.md`, and the bundled shell is step 2a. PR #143 is the page's side and is based on #108's branch.
- **The one-grant work** (PR #145). The machine and cluster commands take their grant from it.
- **The net kernel's owners.** Frames between devices use `serve` and `flow`. Ask before adding a stream kind.
- **The repository rename.** Use relative paths and let `gh` follow the redirect.

## 14. Done

The work is done when:
- a person opens a link and, in the tab, creates machines, forms a real Kubernetes cluster from them, deploys with unmodified `kubectl` and manifests, and sees Pods scheduled, scaled, rolled and rescheduled;
- the cluster reopens from its κ within the budget;
- every platform decision is a proved word with a named refusal, and no decision lives in JavaScript;
- every test of sovereignty in 6.14 passes, and an agent can do all of it through its tools under the same grant;
- the same cluster runs on the native engine at hardware speed and passes upstream's conformance suite there;
- every number in section 9 is filled for three browsers and the native engine, and every limit in section 10 is marked with what was found.

## 15. Not verified by this brief

- Every standard and interface named in 6.15, its current version, and what the CNCF conformance programme requires of a submission.
- Every Kubernetes fact in 4.5: sizes, defaults, timings, what each distribution bundles, and the conformance programme's terms.
- The idle processor use of any distribution. Limit 1's arithmetic is an estimate.
- Whether upstream's control plane builds for WebAssembly at all (6.5, option B).
- Which registries allow a page's origin, and whether kappa-registry serves the OCI pull protocol as containerd speaks it.
- The emulator's current processor feature list, whether SSE3 has landed, and whether a second disk fits the device layout.
- That nothing in `hosts/web/` already joins two machines or forwards a port into a guest; this was a grep, not a reading of every file.
- hologram-compute beyond commit `629be88` of the local checkout, which was not fetched today.
- Resume time by name for the Debian machine in any browser.
- Memory limits per tab in each browser, and any figure on a phone.
- The macOS backend of `hologram-hv`.
- That the owner's approval of cross-origin isolation is recorded in the repository.
- PR #108's content. Only #136, #143 and #145 were read.
- The next free `HK-` numbers, and whether `kgen.py` can render every rule-table word proposed here without change.
- That LexLean issue 694 and the 0.5 `to_int` rule still stand at the LexLean the repository pins when this is executed.
- That Cluster Autoscaler's external provider and Cluster API's types can be used unchanged.
- The MCP access is on `main` (files read, not run). Not verified: that no machine tool is in `TOOLS` yet (none seen), whether PR #148 adds any (if so, one owner per tool, as for words), what a write grant should cover for machines, and whether the machine runs under `hologram-agent` in Node.
- That the pinned site files open a cluster when served from another origin.
- What `npx prism-code@latest init` writes today, and whether the repository's pinned prism-code reads it. It was not run: this session was told not to install or build.
- The native budgets in 6.12. None is measured for a cluster; the machine figures are `hologram-hv`'s own.
- That an arm64 node image is feasible for macOS, and how the Tauri core reaches an engine inside WSL2.
- The Phase 3 hand-over's figures (a 53 ms wake, prism-code 0.11.14) where this brief repeats them; `docs/hv/MEASURED.md` says 0.11 s.
