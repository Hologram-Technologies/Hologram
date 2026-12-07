# Compute and Kubernetes, Phase B: what was measured and built

Status: Phase B open, 2026-12-07. Two of its four exit tests are met, one in part, and one is not built. The plan
is `docs/prompts/COMPUTE-KUBERNETES-PLAN.md`; Phase A's record is `docs/COMPUTE-KUBERNETES-PHASE-A.md`. Every
number here was read from a run on real machines; nothing is estimated.

| Exit test of Phase B | Result |
|---|---|
| Three nodes Ready; one killed; its Pods rescheduled; the times stated | **passed**: three nodes Ready in 25.8 s; a killed node's Pods running on the others 57.5 s later; a replacement node Ready in 11.5 s |
| A Deployment scaled past capacity makes the autoscaler create a machine, and scaled down removes it | **passed**, with a defect stated: scaled from 2 to 5 Pods, the autoscaler asked for machines and five Pods were running 64.4 s later; scaled back to 2, it drained a node and its machine was stopped 36.5 s later. It added two machines where one would do |
| A volume's data survives its Pod moving nodes | **not built**: the engine has no second disk yet |
| An MCP client with a network grant creates a machine, forms a cluster, applies a Deployment and reads its Pods; with a read grant every changing call is refused by name | **in part**: the tools, their classes and both halves pass over a stand-in driver; no host offers real machines to the tools yet |

Two decisions of the owner changed this phase after the plan was written, both on 2026-12-07.

- **The node image is Alpine.** Hologram's machines boot Alpine, so a node does too: Alpine 3.24, musl, OpenRC.
  Phase A's numbers were measured on Debian 13 and stay labelled so. A workload that needs glibc runs here in a
  container image that carries glibc; nothing here claims such a binary runs unchanged on the node itself.
- **No emulator.** A machine runs on the device's own hypervisor, through Hologram's desktop app. Kubernetes in a
  browser tab is no longer a target, and nothing in this phase was built for or measured in a tab. Phase A's missed
  tab test is superseded, not met.

## Measured: one Alpine node (2026-12-07)

KVM under WSL2 on the development PC, 2 processors and 1024 MiB given to the machine, upstream k3s v1.37.3+k3s1
(the same binary and air-gap images as Phase A, each used only with its SHA-256), Alpine 3.24.4 userspace on the
pinned Debian 6.12.118 kernel (Alpine's own kernel is not built into this image yet).

| Measured | Alpine 3.24 | Debian 13 (Phase A, lean profile, 1024 MB) |
|---|---|---|
| Cold boot to the engine's agent answering | 0.85 and 0.93 s (two boots) | not recorded |
| k3s started to node Ready | 26.0 s | 12.4 s |
| CoreDNS Ready (the last system Pod) | 33.6 s | 19.9 s |
| A Deployment of two Pods Ready | 1.1 s | 1.2 s |
| A Service answers by name from a Pod | yes | yes |
| Memory in use with the cluster, a Deployment and a Service | 481 MiB | 643 MB |
| Root tree before k3s runs | 391 MB | not recorded |
| Sleep of the running cluster | 12.6 s, 1.17 GB written | in Phase A's record |

The Alpine node took longer to Ready in this one run. It was not run again to find out why, so no cause is claimed.
Podman 5.8.11 with crun is in the image; Phase A's Podman test was not run again on it.

## Built: a link between machines (hologram-compute PR 207)

Each machine is a process whose one network card ends in its own NAT, so two machines could not reach each other.
The engine now gives a machine a seat on a link: `hv --link DIR --seat N`. Frames leave the card the machine
already has, and the engine's model decides, frame by frame, whether one goes to the NAT as before, onto the wire,
or nowhere. Three words and six theorems, proved by Lean's kernel and projected to Rust:

- a machine with no seat sends every frame to the NAT and hears nothing;
- a frame goes onto the wire only under the seat's own address, and never when it is for the gateway;
- a machine hears only what is addressed to it, or an ARP question about the link's subnet;
- a link has seats 1 to 32.

The wire is one datagram socket per seat in a directory only the owner can write. A seat fixes its address
(`52:54:00:4c:4b:<seat>`, and `10.0.3.<seat>` by convention), so a frame's destination names where it goes and
nothing is learned. There is no new device and no change to a machine's layout: existing snapshots wake as before.
Limits: Linux and macOS only; the wire is read at most every 2 ms.

## Measured: three nodes, one killed, one replaced (2026-12-07)

Four `hv` processes on one link, each 1024 MiB and 2 processors, all woken from the same snapshot of the Alpine node
image. Node 1 is the k3s server; the others join it with `holo-node`. Flannel routes between nodes with no
encapsulation (host-gw) over the link. The Deployment's Pods tolerate a lost node for 10 s; Kubernetes' own default
is 300 s, which would add 290 s to the reschedule time below.

| Measured | Result |
|---|---|
| Server node Ready, from its start | 13.7 s |
| Three nodes Ready, from the server's start (all three started together) | 25.8 s |
| A Deployment of six Pods Ready, two on each node | 1.7 s |
| A Pod on node 2 reaches a Pod on node 3, and the Service by name | yes |
| Node 3's machine killed (`kill -9`): node NotReady | 47.1 s |
| Six Pods running on nodes 1 and 2, from the kill | 57.5 s |
| The Service answers after the kill | yes |
| A fourth machine started as the replacement: Ready as a node | 11.5 s |
| Scaled to nine Pods | three on each of the three nodes |
| Server node's memory at the end | 646 MiB of 967 |

One run. The 47 s to NotReady is Kubernetes' own node monitor (40 s grace by default), not the link.

## Measured: the autoscaler adds a machine and removes one (2026-12-07)

The owner said yes to autoscaling and node pools for one person's own machines (2026-12-07). `hv` processes on one
link, each 1024 MiB and 2 processors, woken from one snapshot of the Alpine node image with the autoscaler in it.
Node 1 is the server (default pool); node 2 is the one node of pool `work` (1 to 3 nodes). The upstream Cluster
Autoscaler v1.37.0 runs on the server against `holo-scale`. A Deployment's Pods each ask for 600m of a processor
and run only on pool `work`. The host's side is a script that reads the provider's lines from the server's
console, asks the fleet kernel through `grow` and `shrink`, and starts or stops an `hv` process only on a yes.
The autoscaler's timers were shortened: it looks every 10 s, and a node is unneeded after 30 s (upstream's
defaults are 10 s and 10 minutes), so the scale-down time below is this test's, not what a person would see.

| Measured | Result |
|---|---|
| Two Pods running on node 2 | yes |
| Scaled to five Pods: Pods that did not fit | 2 Pending |
| The autoscaler asks for more nodes, from the scale | 10.3 s |
| `scale` and `join` say yes; machines started | two (see the defect) |
| Five Pods running, from the scale | 64.4 s |
| Scaled back to two Pods: the autoscaler drains node 3 and asks to remove it, from the scale | 36.5 s |
| `scale` says yes (0 workloads on the node); its machine stopped | yes |
| Two Pods still running at the end | yes |

One run. **Defect found:** the autoscaler asked for two nodes where one would hold both waiting Pods, and node 4
stayed with one Pod on it. Cause: the nodes had no provider id, so `holo-scale` counted none of them and reported
the pool's wanted size as 0. Fixed in the source: `holo-node` gives each node the id `hologram://node-<seat>` and
`holo-scale` counts a pool's nodes by name. The fix has not been run on real machines.

## Built in this repository

- `shell/machine/alpine-node/`: the node image's build (`build.sh`), k3s as an OpenRC service, and `holo-node`, the
  one command that makes a machine a node: it takes the seat's address on a second interface over the one card,
  and starts k3s as the server or as an agent of it. The build is not byte-reproducible (it installs Alpine's
  packages as they are on the day), so no disk hash is pinned in `shell/machine/base.json`.
- The fleet kernel's seventh word, `join` (HK-997): a machine joins a cluster only when both are the same person's,
  it was started from the pinned node image, and its seat is free; as the server only when the cluster has none,
  and as a node only when it has one.
- Its eighth word, `scale` (HK-998): a pool of nodes changes by one only within the bounds the person set. It grows
  only while the budgets have room. It gives up only a node that is named, is not the server and runs no workload;
  a spot node is also taken back, workloads or not, when the device is short of memory.
- Its ninth word, `sleep` (HK-999): a machine's running state is kept only when the machine is the person's own,
  it is not a spot node, and the storage budget has room. `maySleep` in `shell/cluster.mjs` asks it.
- Its tenth word, `size` (HK-1000): the size a machine is given is chosen from the device, so no person picks
  processors or memory (see Phase C's record). With the four words the kernel has 81 of 81 theorems proved and
  135 vectors.
- Node pools in `shell/cluster.mjs`: a pool has a name, a smallest and a largest size, and is standard or spot.
  `grow` asks `scale` and then `join`; `shrink` asks `scale` with the node's count of workloads, read from the
  cluster by the caller; a count that was not read is taken as busy. These two are what an autoscaler's requests
  go through. A person removing a lost node still uses `leave`.
- The autoscaler's wiring, in `shell/machine/alpine-node/`. The autoscaler is upstream's Cluster Autoscaler
  v1.37.0, its binary unmodified and admitted by SHA-256 (`SHA256SUMS.autoscaler`); the build adds it only when
  the file is given. It speaks to a provider over gRPC (its `externalgrpc` provider). `holo-scale` is that
  provider: a small Rust program on the server node that knows each pool's bounds, finds a pool's nodes by their
  `hologram.pool` label, keeps the size each pool should have, and writes one line to the console for each change
  the autoscaler asks for. It starts and stops nothing. The host reads the line, calls `grow` or `shrink`, and
  only on the kernel's yes starts or stops a machine. `holo-autoscaler` starts the two; `holo-node` labels a
  node with its pool. No service of Hologram's and no model is in this loop: it is the person's device, upstream's
  autoscaler and the kernel's word.
- `shell/cluster.mjs`: the cluster record, `join` (asks the word first), `leave` (a lost node's seat is free for
  its replacement), and the node's start command. The cluster's token is a secret and is never in the record.
- `shell/agent-machines.mjs`: seven tools as rows with effect classes, offered only where the host can run a
  machine. Reading (`machine.list`, `cluster.status`, `cluster.pods`) is class read. Changing (`cluster.create`,
  `cluster.add`, `cluster.remove`, `cluster.apply`) is class network, so the agent kernel's tool word refuses it
  to a read or a write grant as `effectBeyondGrant`. `cluster.apply` asks the `workload` word of every container
  first and applies only a fixed list of kinds.

## Not done

- **The autoscaler's second run.** The first run found a defect (above) and its fix is built into the node image.
  The run that would show the fix was not made: the development PC ran short of disk again. Until it is made,
  the fix is untested on real machines.
- **Spot, on real machines.** A spot pool is taken back first under memory pressure (`scale`) and its nodes'
  running state is never kept (`sleep`): both are decisions, proved and tested. No host asks `sleep` before it
  keeps a machine yet, because no host runs these machines yet; until one does, nothing enforces it.
- **A rolling upgrade.** Not built. The server's state is on its one disk, so the server cannot be replaced by a
  machine from a new image until a cluster's state can live on a volume.
- **Volumes.** The engine has no second disk, so there is no `attach` word and no volume test. It is one engine
  change of its own: a new device slot, which changes a machine's layout and so needs care with existing snapshots.
- **Several machines in one process.** Not built and not needed by anything here: each node is a process.
- **Real machines behind the tools.** The tools run over a driver the host gives. No host gives one yet: the
  desktop app's machine plugin and the Windows backend are open change requests of other sessions. Until they land
  the MCP exit test is met only over a stand-in, and the tools are not in any MCP list.
- **What a write grant covers for machines.** Not ruled. Every changing tool is class network until it is.
- **Alpine's own kernel**, a pinned and reproducible Alpine node image, and Phase A's Podman and resume-by-κ tests
  run again on Alpine.
- **`profile`'s tab rule.** The word still names the tab's engine. It is shared with the Linux desktop work and is
  left as it is here.

## Trouble met

- The engine's benchmark waits 80 s for a console login and a Bash workload that the Alpine node image does not
  have. The machine itself is ready in under a second; the snapshot it takes is good.
- BusyBox's `ip` has no brief output; only the test's own printing was affected.
