# Compute and Kubernetes, Phase B: what was measured and built

Status: 2026-12-08. Its four exit tests are met; the fourth is met over a test's driver of real machines, not
over the desktop app, which gives the tools no driver yet. The plan
is `docs/prompts/COMPUTE-KUBERNETES-PLAN.md`; Phase A's record is `docs/COMPUTE-KUBERNETES-PHASE-A.md`. Every
number here was read from a run on real machines; nothing is estimated.

| Exit test of Phase B | Result |
|---|---|
| Three nodes Ready; one killed; its Pods rescheduled; the times stated | **passed**: three nodes Ready in 25.8 s; a killed node's Pods running on the others 57.5 s later; a replacement node Ready in 11.5 s |
| A Deployment scaled past capacity makes the autoscaler create a machine, and scaled down removes it | **passed** on the second run: scaled from 2 to 5 Pods, the autoscaler asked for one machine and five Pods were running 22.9 s later; scaled back to 2, it emptied a node and its machine was stopped 43.3 s later. The first run added two machines where one would do; that defect is fixed |
| A volume's data survives its Pod moving nodes | **passed**: a file written by a Pod on node 2 was read by its replacement on node 3, 12.1 s after node 2 was killed |
| An MCP client with a network grant creates a machine, forms a cluster, applies a Deployment and reads its Pods; with a read grant every changing call is refused by name | **passed over real machines** through a test's driver: the four changing tools are each refused `effectBeyondGrant` with a read grant, and with a network grant a cluster of two is formed, a Deployment applied and its Pods read. The desktop app offers the tools no driver yet, so no MCP client outside the test can do this |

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

| Measured | First run | Second run, with the fix |
|---|---|---|
| Two Pods running on node 2 | yes | yes |
| Scaled to five Pods: Pods that did not fit | 2 Pending | 2 Pending |
| The autoscaler asks for more nodes, from the scale | 10.3 s | 10.2 s |
| `scale` and `join` say yes; machines started | two (the defect) | one |
| Five Pods running, from the scale | 64.4 s | 22.9 s |
| Scaled back to two Pods: the autoscaler asks to remove an empty node, from the scale | 36.5 s | 43.3 s |
| `scale` says yes (0 workloads on the node); its machine stopped | yes | yes |
| Two Pods still running at the end | yes | yes |

Two runs, one each, on 2026-12-07 and 2026-12-08. **Defect found in the first:** the autoscaler asked for two nodes
where one would hold both waiting Pods, and node 4 stayed with one Pod on it. Cause: the nodes had no provider id,
so `holo-scale` counted none of them and reported the pool's wanted size as 0. Fix: `holo-node` gives each node the
id `hologram://node-<seat>` and `holo-scale` counts a pool's nodes by name. **The second run shows the fix:** the
autoscaler set the pool's size to 2, one machine was started, and three machines ran in all. On the way down it
removed node 2, the older node, once the two remaining Pods were on node 3. The five-Pod time is shorter because
one node had to come up, not two. Times are from the host's clock and one run each; they are not a benchmark.

## Measured: a volume, an upgrade, Alpine's own kernel, the tools (2026-12-08)

One run each, on the development PC (KVM under WSL2), every machine 1024 MiB and 2 processors, woken from a
snapshot of its node image. The runs are `hosts/web/test/real-machines/run.mjs`; they are not in CI, since they need
KVM and the engine built from hologram-compute PR 216 (a volume, and `hv attend`), which is not merged. Two node
images were built for them from `hosts/web/machine/alpine-node/build.sh`: image A, Alpine 3.24 on the Debian 6.12.118
kernel as before, and image B, the same with Alpine's own kernel, `linux-virt` 6.18.67.

**A volume.** The engine gives a machine a second disk, `/dev/vdb`, kept in a file of the owner's and not in the
machine's snapshot. `holo-node` formats it only when it is all zeros and unlabelled, mounts it, and labels the
node; the cluster sees a local PersistentVolume tied to that label.

| Measured | Result |
|---|---|
| A 256 MiB volume attached to node 2; a Pod there writes a file to it | written and read back |
| The kernel asked to attach the same volume to node 1 while node 2 holds it | refused: `fleet.attach` (held) |
| Node 2 killed with no word to its guest; the record frees its seat and its volume; node 3 started with the same file | node 3 Ready 11.7 s after the kill |
| The Pod's replacement on node 3 reads the file | the same bytes, 12.1 s after the kill |
| The file on the host afterwards | ext4, labelled `data` |

**A rolling upgrade**, from image A to image B. The server's state is on a volume, so the server can be replaced.

| Measured | Result |
|---|---|
| Before: both nodes | kernel 6.12.118+deb13-amd64 |
| The agent drained, forgotten and stopped; a machine from image B takes its seat; two Pods running again | 13.5 s |
| The server stopped cleanly; a machine from image B is given its volume at its seat; the API answers | 7.2 s |
| Both nodes Ready on the new image and two Pods running, from the server's stop | 17.0 s |
| After: both nodes | kernel 6.18.67-0-virt |
| The Deployment made before the upgrade | the same object (same uid), two Pods running |

The API is down while the server is replaced; with one server there is no upgrade without that gap.

**k3s on Alpine's own kernel** (image B, two nodes). Alpine's kernel has no `ip_tables` modules; `iptables` there
is the nft one, and kube-proxy and flannel work through it.

| Measured | Result |
|---|---|
| Cold boot to the engine's agent answering | 0.51 s |
| Two nodes Ready, from the node commands | 21 s |
| `iptables` | v1.8.13 (nf_tables); 0 legacy table modules loaded, 3 nft modules, 68 `KUBE-` chains |
| A Service asked from each node until both Pods, one on each node, had answered | both answered, from both nodes |
| The Service's name resolved from a Pod | yes |
| Memory in use on the server | 555 MiB |

**The agent's tools over real machines** (image A, three machines at most).

| Measured | Result |
|---|---|
| With a read grant: `cluster.create`, `cluster.add`, `cluster.remove`, `cluster.apply` | each refused `effectBeyondGrant`; no machine made |
| With a network grant: `cluster.create` of two nodes | machines up in 1.9 s; both nodes Ready 21.8 s from the call |
| `cluster.apply` of a Deployment of two; `cluster.pods` reads them Running | 2.5 s |
| `cluster.apply` of a privileged container | refused: `fleet.workload` (privileged); nothing applied |
| `cluster.add` to node 3 Ready | 11.3 s |
| `cluster.remove` of node 2 to both Pods running elsewhere | 45.3 s |

The driver under the tools is the test's, `hosts/web/test/real-machines/driver.mjs`: each machine is an engine
process on the development PC. It stands where the desktop app's machine plugin will stand, and is not the app.

## Built in this repository

- `hosts/web/machine/alpine-node/`: the node image's build (`build.sh`), k3s as an OpenRC service, and `holo-node`, the
  one command that makes a machine a node: it takes the seat's address on a second interface over the one card,
  and starts k3s as the server or as an agent of it. The build is not byte-reproducible (it installs Alpine's
  packages as they are on the day), so no disk hash is pinned in `hosts/web/machine/base.json`.
- The fleet kernel's seventh word, `join` (HK-997): a machine joins a cluster only when both are the same person's,
  it was started from the pinned node image, and its seat is free; as the server only when the cluster has none,
  and as a node only when it has one.
- Its eighth word, `scale` (HK-998): a pool of nodes changes by one only within the bounds the person set. It grows
  only while the budgets have room. It gives up only a node that is named, is not the server and runs no workload;
  a spot node is also taken back, workloads or not, when the device is short of memory.
- Its ninth word, `sleep` (HK-999): a machine's running state is kept only when the machine is the person's own,
  it is not a spot node, and the storage budget has room. `maySleep` in `hosts/web/cluster.mjs` asks it.
- Its tenth word, `size` (HK-1000): the size a machine is given is chosen from the device, so no person picks
  processors or memory (see Phase C's record).
- Its eleventh word, `attach` (HK-1041): a volume is given to a machine only when both are the same person's, the
  volume is held by no machine, and the machine is a node of the cluster. With the five words the kernel has 87
  of 87 theorems proved and 145 vectors.
- Volumes and upgrades in `hosts/web/cluster.mjs`. `withVolume` names a volume and its size; `attach` asks the word
  first and gives a machine at most one volume; `leave` frees a lost node's volume; `volumeManifest` is the
  PersistentVolume the cluster is given. `reimage` names a new node image; `stale` lists the nodes still on the old
  one, agents first and the server last; `replace` puts a machine from the new image at a node's seat, asking
  `join` with that seat left out.
- `holo-node` takes a volume's name: the server keeps k3s's state on it, an agent mounts it for a Pod. It formats
  a volume only when the disk is all zeros and has no label, and refuses a disk labelled otherwise.
- `build.sh <out> <k3s files> alpine` builds the node image on Alpine's own kernel and puts the kernel beside the
  disk.
- Node pools in `hosts/web/cluster.mjs`: a pool has a name, a smallest and a largest size, and is standard or spot.
  `grow` asks `scale` and then `join`; `shrink` asks `scale` with the node's count of workloads, read from the
  cluster by the caller; a count that was not read is taken as busy. These two are what an autoscaler's requests
  go through. A person removing a lost node still uses `leave`.
- The autoscaler's wiring, in `hosts/web/machine/alpine-node/`. The autoscaler is upstream's Cluster Autoscaler
  v1.37.0, its binary unmodified and admitted by SHA-256 (`SHA256SUMS.autoscaler`); the build adds it only when
  the file is given. It speaks to a provider over gRPC (its `externalgrpc` provider). `holo-scale` is that
  provider: a small Rust program on the server node that knows each pool's bounds, finds a pool's nodes by their
  `hologram.pool` label, keeps the size each pool should have, and writes one line to the console for each change
  the autoscaler asks for. It starts and stops nothing. The host reads the line, calls `grow` or `shrink`, and
  only on the kernel's yes starts or stops a machine. `holo-autoscaler` starts the two; `holo-node` labels a
  node with its pool. No service of Hologram's and no model is in this loop: it is the person's device, upstream's
  autoscaler and the kernel's word.
- `hosts/web/cluster.mjs`: the cluster record, `join` (asks the word first), `leave` (a lost node's seat is free for
  its replacement), and the node's start command. The cluster's token is a secret and is never in the record.
- `hosts/web/agent-machines.mjs`: seven tools as rows with effect classes, offered only where the host can run a
  machine. Reading (`machine.list`, `cluster.status`, `cluster.pods`) is class read. Changing (`cluster.create`,
  `cluster.add`, `cluster.remove`, `cluster.apply`) is class network, so the agent kernel's tool word refuses it
  to a read or a write grant as `effectBeyondGrant`. `cluster.apply` asks the `workload` word of every container
  first and applies only a fixed list of kinds.

## Not done

- **Spot, on real machines.** A spot pool is taken back first under memory pressure (`scale`) and its nodes'
  running state is never kept (`sleep`): both are decisions, proved and tested. No host asks `sleep` before it
  keeps a machine yet, because no host runs these machines yet; until one does, nothing enforces it.
- **The engine's side of a volume is not merged.** It is hologram-compute PR 216: KVM only, off unless asked
  for, and a machine without a volume is as it was. A snapshot taken before it wakes on it; a snapshot wakes with
  a volume only if it slept with one of the same length. Until it is merged and pinned, no released engine has it.
- **A volume has one holder and no copy.** One volume per machine. The engine does not lock the file; the record
  and the `attach` word are what keep it to one machine. A volume's file is on one computer and is not in the κ
  store, so a lost disk is a lost volume.
- **An upgrade with no gap.** One server, so the API is down while it is replaced (7.2 s here). A drain's limits,
  a failed upgrade's way back and an upgrade of k3s itself were not tried: the two images carry the same k3s.
- **Several machines in one process.** Not built and not needed by anything here: each node is a process.
- **The desktop app behind the tools.** The tools run over a driver the host gives. The test's driver gives
  them real machines; the desktop app does not yet, since its machine plugin takes no link, seat or volume. Until
  it does the tools are in no MCP list and no person can use them.
- **What a write grant covers for machines.** Not ruled. Every changing tool is class network until it is.
- **A pinned and reproducible Alpine node image**, and Phase A's Podman and resume-by-κ tests run again on
  Alpine. Alpine's own kernel runs k3s (above) but the image is still built from the day's packages, so no disk
  hash is pinned and the app ships none.
- **`profile`'s tab rule.** The word still names the tab's engine. It is shared with the Linux desktop work and is
  left as it is here.

## Trouble met

- The engine's benchmark waits 80 s for a console login and a Bash workload that the Alpine node image does not
  have. The machine itself is ready in under a second; the snapshot it takes is good.
- BusyBox's `ip` has no brief output; only the test's own printing was affected.
- The first import of image B did not boot: an older build of the engine's guest agent could not load Alpine's
  packed kernel modules. The agent built from the same engine source as `hv` loads them.
- `holo-kube` refused the right k3s on a real machine: a comment line in the baked list of hashes that names k3s
  was read as its hash. Fixed, and the unit test's list now carries such a line. The images used here were baked
  before the fix, so the run put the fixed script on the machine.
- **An engine finding: a store has one writer.** Any number of machines may wake from one store. But each engine
  appends to a store from where the store ended when that engine opened it, so when three machines slept into one
  store, one after another, its index was left naming the wrong bytes. The engine gave no error at sleep: each
  machine printed a snapshot's name. What was lost: those three snapshots (one failed to wake with `the manifest
  is not what its name names`), and then every later snapshot taken in that store, because a later sleep reuses a
  piece the index already names. Those woke with wrong memory and the guest's kernel faulted. Snapshots taken
  before the fault were unharmed, and the pack itself was whole: deleting the index, which the engine rebuilds
  from the pack, made the store good again. The rule: one store for each machine that can sleep. The engine now
  refuses a second writer by name before it writes (hologram-compute PR 216). It still does not check a piece's
  hash when it reads one, which would have named the fault at the first wake.
- The engine's rule that a snapshot wakes with a volume only if it slept with one was written down but not held:
  a snapshot that slept with a volume woke without it. The engine now refuses, by name, each mismatch.
