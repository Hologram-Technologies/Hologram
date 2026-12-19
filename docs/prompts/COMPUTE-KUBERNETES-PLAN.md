# Compute and Kubernetes: completion plan in three phases

Status: plan, 2026-12-07. Nothing here is built or measured. It orders the work of
`docs/prompts/COMPUTE-KUBERNETES-PROMPT.md` (the brief, PR #147) into three phases, each ending in tests that pass
on the real thing. The brief's own phases 0 to 5 map onto them: A is 0 and 1, B is 2 and 3, C is 4 and 5.

The vision, in the owner's words: "Hologram is self-verifying agentic operating system powered by existing internet
infrastructure. Enabling to seamlessly, quickly and securely to run any existing open source software, natively in
browser and without a need for a server, cloud or a VPS. It just works!"

The objective: "fully compatible with the entire existing Linux, CNCF, Kubernetes and OCI ecosystem. users simply
spin up hologram native Linux virtual machine that can power any existing downstream services. all anchored in k
addressing and 100% serverless. delivering: Sovereign Cloud experience for users and agents alike. it just works".

"Serverless", by the owner's rule of 2026-12-07: existing public infrastructure may be relied on (registries, CDNs,
static hosting, DNS, public relays, peers). A server, cloud account or VPS the user must rent or run, and any
Hologram-run service, may not.

## "It just works", as tests

Each is an unmodified workload installed with unmodified `kubectl` and `helm` from unmodified images, by digest:
- a Helm chart: ingress-nginx, serving a real HTTP request to a Service;
- an operator: cert-manager, issuing a self-signed certificate;
- a database with a persistent volume: PostgreSQL, whose data survives its Pod moving to another node;
- an ingress serving real traffic from the person's own browser and from another of their devices.
These join Phase C's exit tests. A workload that fails is listed with its cause; none is dropped from the list.

## Where "serverless" meets what the ecosystem assumes

| Question | What Hologram does | What it refuses, by name |
|---|---|---|
| Inbound traffic to a service on the person's machine | reachable from the page, from the person's own devices over the link, and on loopback in the desktop app. Public reach only through infrastructure the person already has (their own tunnel or domain) | a public address from Hologram; anything while the tab and the app are both closed |
| Images and charts from registries a browser cannot reach | measured: none of seven public registries allows a page's request. Routes, in order: the κ store; the person's peers; a mirror on static hosting published by CI; the desktop app; the person's extension (`docs/OCI-IMAGES-AS-MODELS.md`, section 4) | `noroute`; an unlisted registry; a tag without a digest |
| Durability and availability with only the person's devices | state by κ on each device; cluster state replicated to the person's other devices while they are open; a snapshot as the unit of recovery | availability while every device is closed; durability beyond the devices holding the bytes |

Each feature names the existing infrastructure it leans on and what happens when it is absent; that table is part
of the feature's tests.

## "Sovereign", as properties that are checked

- No request goes to a Hologram-run service: a network test with an allowlist of hosts per feature.
- Keys never leave the device: the vault's tests.
- Every artefact fetched is held to its label before use: the store's rule, tested.
- The person's data and compute stay on hardware they control: machines run in their tab or their app, nowhere else.

Where the full objective cannot hold, the closest thing that can is stated in "What will not work" below and in
the brief's limits: a tab machine is one processor and under 4 GiB; a closed tab runs nothing; the public internet
does not reach a person's machine without infrastructure of their own.

## What must be true before any phase starts

| Needed | Why | Whose |
|---|---|---|
| Disk space on this computer (C: has 1.5 GB free) | no node image can be built or booted | owner: approve deletions, or name another disk. WSL's disk file cannot be compacted (already sparse) |
| PR #147 merged | the brief is the specification | set to merge when green |
| PR #148 merged | it specifies the `profile`, `egress` and `forward` words and decisions L1 to L6 | Linux desktop session, owner |
| `profile` and `egress` registered and proved | PR #148 is documents only: no word is built, and no session owns building them | Phase A builds them, to #148's specification (owner's decision, 2026-12-07) |

## Phase A: one real node, measured on both engines

Delivers: a Debian node image by κ; upstream k3s booting in it, in the tab and under `hologram-hv`; one Pod running;
the decision where the control plane lives, made from numbers.

Work, in order:
1. Measure first (brief Phase 0): an idle control plane's instructions per second against the tab machine's clock,
   memory against the 4 GiB ceiling, and that bridge, veth, overlay and nf_tables load from the disk after boot.
2. Choose control plane placement from those numbers (brief 6.5, decision K2). Record the numbers beside the choice.
3. The node image: a `node` variant of `hosts/web/machine/debian/root.sh`, pinned in `hosts/web/machine/base.json`.
4. `profile` and `egress`, built to PR #148's specification and no wider; a point where the specification is unclear goes back to #148 as a question, not a guess. Then the first `fleet` words (`quota`, `pull`). All stated as theorems and examples before any code, by `tools/kernel-words`.
5. The API server reached from the page through the engine's port forward.
6. Podman in the node image, as the first ecosystem test (see "Compatible with existing Kubernetes tools").

Exit tests:
- Podman runs a container and plays a Pod manifest on both engines, and its generated manifest runs on the cluster;
- unmodified `kubectl get nodes` answers Ready and a Pod reaches Running, in the tab and natively, with the times stated;
- a refused image pull and a machine type over quota each answer their typed refusal by name;
- the measurement file is committed, including any budget missed.

Depends on: disk space; `profile` and `egress` registered and proved (not only specified); nothing from the desktop app (native runs go through `hologram-hv` in WSL2).

If the tab cannot carry the control plane in real time, that is stated as a limit and the tab keeps what works:
resume by κ, worker nodes, and the control plane placed as step 2 chose.

Superseded, 2026-12-07 (owner: "no emulator is the way ahead"): Kubernetes in a browser tab is no longer a target.
Every line of this plan and of the brief that promises a node, a cluster or a control plane "in the tab" is
withdrawn; a machine runs on the device's own hypervisor through Hologram's desktop app, and the node image is
Alpine. What was measured in the tab stays in `docs/COMPUTE-KUBERNETES-PHASE-A.md` as a record.

## Phase B: a cluster that manages its machines, open to agents

Delivers: several nodes on one network; Kubernetes itself adding and removing machines; volumes; upgrades; and the
same through the MCP access Hologram already has.

Work, in order:
1. Engine changes in hologram-compute: raw frames out of the network card and a switch between machines, a second
   disk, and natively several machines in one process. One change request per item, with its test.
2. `hosts/web/cluster.mjs`: the cluster record, joined by the `join` word; a node lost and replaced.
3. Node pools, scaling by the upstream Cluster Autoscaler asking the `scale` word, Spot as never persisted and first
   reclaimed (K6), volumes by the `attach` word, a rolling upgrade.
4. Machine and cluster tools as rows in `hosts/web/agent-tools.mjs`, each with its effect class; what a write grant
   covers for machines stated and proved in the agent kernel's model first.

Exit tests:
- three nodes Ready; one killed; its Pods rescheduled; the times stated;
- a Deployment scaled past capacity makes the autoscaler create a machine, and scaled down removes it;
- a volume's data survives its Pod moving nodes;
- an MCP client paired with a network grant creates a machine, forms a cluster, applies a Deployment and reads its
  Pods running; with a read grant every changing call is refused by name.

Depends on: Phase A; hologram-compute releases; the `forward` word registered and proved, and the forwarding device built in `hologram-hv` (both specified in PR #148, neither built nor owned today); the owner's ruling on what a write grant covers.

## Phase C: the product, with its evidence

Delivers: the console ("Machines" and "Clusters"), the desktop app as a local machine, conformance evidence, and
every budget of the brief's section 9 either met or stated as missed.

Work, in order:
1. The console over the same record and words, in the tab.
2. The desktop app: the `machine` plugin gains several machines, the switch, the second disk and the forwarded port,
   so the person's own `kubectl` and `ssh` work unmodified (K5, worded as PR #148's `forward`).
3. One cluster across the person's devices (K8).
4. The upstream conformance suite run and its report kept by κ; no CNCF submission (K3). Ecosystem tests of the
   brief's 6.15: Helm, a CNI, a CSI driver, an operator, each unmodified.
5. Speed: every row of the brief's budget table measured in CI on both engines.

Exit tests:
- the conformance report, with every failure listed by name and cause;
- a cluster reopened answers `kubectl get nodes` within the brief's budget on each engine, or the miss is stated;
- the threat table's tests pass: another window refused, an unauthenticated service refused a forward, egress off the list refused.

Depends on: Phase B; Tauri Phase 2 steps 2a (bundled shell), 2b (one grant, PR #145) and 2d (the `machine` plugin);
`hologram-hv` on crates.io, which waits on the owner at the `crates-io` gate.

## Compatible with existing Kubernetes tools, apps and plugins

The owner: "make it compatible with all existing Kubernetes tools, apps and plugins; can initially test with
https://podman.io/; all 100% Hologram native".

How it is delivered: nothing of Kubernetes or of the container stack is rewritten. The node is real Debian with the
upstream kernel, the cluster is unmodified upstream k3s, containers are OCI images run by upstream runtimes. A tool
that works against upstream Kubernetes on Linux x86-64 then works here for the same reason it works anywhere, and
Hologram adds no adapter per tool.

**Standards are the interfaces.** The owner: "leverage existing CNCF and OCI standards as much as possible, to
make it interoperable and meet users where they currently are, so that they can continue to use familiar tools".
The rule for every phase: where a CNCF or OCI standard covers an interface, Hologram uses it unchanged and invents
no format, protocol or command of its own beside it. Hologram's own part is underneath (the machine, κ, the words
that decide), where no user tool looks.

| Interface | Standard used unchanged | What the person keeps using |
|---|---|---|
| Container images | OCI Image Format | images they already build, from any builder |
| Registries | OCI Distribution | their registries; `podman`, `docker`, `skopeo`, `crane` push and pull |
| Running containers | OCI Runtime (`runc`, `crun`) through CRI (`containerd`) | their container tooling |
| Cluster API | the Kubernetes API, kubeconfig | `kubectl`, client libraries, dashboards, GitOps tools |
| Packages | Helm charts, Kustomize, OCI artifacts | their charts and overlays |
| Pod networking | CNI | their network plugin |
| Storage | CSI | their storage driver |
| Traffic | Ingress, Gateway API | their routes |
| Machines under the cluster | Cluster API types, Cluster Autoscaler's external provider | their autoscaling and upgrade habits |
| Observability | OpenTelemetry, Prometheus metrics endpoints | their dashboards and alerts |

κ sits beside these, never in place of them: an OCI digest stays the image's name to every tool, and Hologram
records the κ of the same bytes for its own store. `VERIFY` each row in its phase; a row that cannot be met
unchanged is listed with its cause, not papered over with a Hologram-only substitute.

**What LexLean carries.** The owner: "make the most of LexLean to deliver this". LexLean does not re-prove
Kubernetes or the OCI specifications; it proves every decision Hologram makes at their boundary, and keeps the three
kinds of claim apart (the Prism rules, R2):
- *Built* (Lean's kernel proves it): each word's decision. A pull is admitted only for a listed registry and only
  when the bytes' OCI digest is the one asked for; the same bytes have one κ; scaling never passes the quota; a
  forward is admitted only for a service that authenticates its callers; a changing tool call is never admitted
  under a read grant; every refusal is a typed answer with recovery text.
- *Imported* (cited from its authority, never restated as a local theorem): the OCI specifications, the Kubernetes
  API and its conformance definition, CNI, CSI, Cluster API.
- *Open* (measured, never called proved): conformance results, the named tool list's results, every speed.

Each row of the table above is one capability in `model/ids.toml` with its scenario, and each thing that will not
work is a refusal there with a `@rejects` scenario, so `prism-code check` fails when a row loses its test. Tool
schemas for agents and typed clients are generated from the model (`prism-code generate`), not written by hand.
Stated first, as the rules require: the theorem and its examples exist and fail before the code that satisfies them.

"All" cannot be proved, so it is held three ways, each a test:
1. The upstream conformance suite (Phase C). It is what the ecosystem itself means by compatible.
2. A named list run unmodified, each with its pass or its failure and cause stated: `kubectl` and a `kubectl`
   plugin through krew, Helm, Kustomize, a CNI plugin, a CSI driver, an operator, an admission webhook, a Custom
   Resource Definition, and Podman. The list grows; a tool that fails is listed, never dropped.
3. A typed refusal, never a silent failure, for what a machine cannot give (below).

**Podman first (Phase A).** Podman is the earliest and cheapest test, because it needs one machine and no cluster,
and it exercises the same kernel features `kubelet` needs: namespaces, cgroups v2, overlay, netfilter.
- Debian's own `podman` package is added to the node image by `hosts/web/machine/debian/root.sh`; it is not in the
  pinned image today. `VERIFY` its version and that rootful and rootless both start.
- Tests, on both engines: run a container from an OCI image; `podman kube play` a Pod manifest and reach its port;
  `podman generate kube` from a running Pod, and the output applied unchanged to the k3s cluster runs there.
- Podman Desktop on the person's own computer reaches the machine's Podman socket over SSH through the forwarded
  port. That is the desktop app only (a tab cannot listen), and it waits on the `forward` word (Phase B).

What will not work, stated now and tested as refusals:
- images built only for another processor (the machines are x86-64);
- in the tab, anything that needs UDP out, more than one processor or more than 4 GiB in one machine;
- anything that needs a device the machine has no model of (a GPU, a hardware security key);
- a tool that must be reached from the public internet (Services are reached from the page, the person's devices
  and loopback).

Images come through the mirror and the `pull` and `egress` words, so a registry not on the list is refused by name.

## Who holds what

| Session | Holds | This plan needs from it |
|---|---|---|
| Hologram | order of merges, owner's rulings | the three prerequisites above; one owner per word and per tool |
| Linux desktop (PR #148) | `profile`, `egress`, `forward`, the forwarding device, L1 to L6 | those words merged before Phase A's words are written; the display device is not needed here |
| Tauri Phase 2 | steps 2a, 2b, 2d of the desktop app | 2d's plugin shaped for more than one machine from the start; nothing before Phase C |
| Linux kernel in LexLean (PR #149) | the guest kernel's model | notice when the initrd's label moves |

## Owner actions, in the order they block

1. Free disk space on this computer, by approving deletions or naming another disk.
2. Name who builds `forward` and the forwarding device in `hologram-hv` (needed by Phase B; `profile` and `egress` are Phase A's).
3. Approve the `crates-io` publish of `hologram-hv` (blocks the plugin, so Phase C natively).
4. Rule on what a write grant covers for machines (blocks Phase B's agent tools).
5. Read the brief's proposals K9, K12, K13 and K14.

## What would change this plan

- Phase A's numbers show a machine cannot carry the control plane on either engine: the plan stops and is redrawn.
- hologram-compute declines the switch or the second disk: Phase B is single-node only, and that is stated.
- The desktop plugin slips: Phase C ships in the tab and under WSL2 first, and the app follows.
