# Compute and Kubernetes, Phase A: what was measured and built

Status: Phase A closed, 2026-12-07, with one exit test missed and stated. The plan is
`docs/prompts/COMPUTE-KUBERNETES-PLAN.md`; the brief is `docs/prompts/COMPUTE-KUBERNETES-PROMPT.md`. Every number
here was read from a run; every estimate is marked.

| Exit test of Phase A | Result |
|---|---|
| Podman runs a container and plays a Pod manifest; its generated manifest runs on the cluster | passed natively; not run in the tab's machine |
| `kubectl get nodes` Ready and a Pod Running, natively, with times | passed: node Ready 12 to 14 s, a Pod 1.1 s, a running cluster woken by κ answering in 1.7 s |
| The same in the tab's machine | **missed**: the API had not answered after 2,240 s of guest time; a tab cannot carry the control plane. Superseded 2026-12-07: Kubernetes in a tab is no longer a target (see `docs/COMPUTE-KUBERNETES-PHASE-B.md`) |
| A refused image pull and an over-quota machine answer typed refusals | passed as proved words and tests (`pull`, `quota`); no code creates a machine yet, so nothing calls them |
| The measurement file committed, with any budget missed | this file |

## Measured: upstream k3s in the pinned Debian, on the native engine

One Windows desktop, WSL2 (kernel 6.6.87.2, 12 processors, 8 GB cap), `hologram-hv` on KVM. The guest is the pinned
Debian 13 disk (`hosts/web/machine/base.json`, kernel 6.12.118+deb13-amd64) with one file added, the unmodified k3s
v1.37.3+k3s1 binary (sha256 checked against the release's `sha256sum-amd64.txt`). 2 processors, 1536 MiB, no network.

| Reading | Value |
|---|---|
| Cold boot to a shell | 4.7 s |
| Sleep to a snapshot | 1.6 s, 181 MB written |
| Wake and run a command | under 1 s (not timed more finely) |
| Kernel modules a node needs (`overlay`, `br_netfilter`, `bridge`, `veth`, `nf_tables`, `nf_conntrack`) | all 6 load from the disk's module tree after boot |
| cgroups v2 controllers | `cpuset cpu io memory hugetlb pids rdma misc` |
| Control plane alone (`k3s server --disable-agent`): start to `/readyz` ok | 11.4 s |
| Control plane alone, idle, 121 s window | 0.13 processor-seconds per second; 438 MB resident |
| Full node (`k3s server`): start to `/readyz` ok | 16.1 s |
| Full node: `kubectl get nodes` | `holo-debian Ready control-plane v1.37.3+k3s1` |
| Full node, 120 s window | 0.43 to 0.55 processor-seconds per second; k3s 508 MB and containerd 172 MB resident |

The full node's processor figure is not an idle figure: with no network its six system Pods stay in
`ContainerCreating`, retrying the pull of `docker.io/rancher/mirrored-pause:3.10.2`.

## Measured: Pods, a Deployment and a Service (2026-12-07, native engine)

The node disk grown to 6 GB, with upstream's air-gap image archive (`k3s-airgap-images-amd64.tar.zst`, 182,284,734
bytes, SHA-256 checked against the release's checksum file) placed in `/var/lib/rancher/k3s/agent/images/`. The
machine has 2 processors and 2048 MB and no route to the internet. One run, from a fresh wake:

| What | Result |
|---|---|
| `k3s server` start to `/readyz` ok, importing the images on this first start | 54.7 s |
| CoreDNS Ready | 89.9 s |
| All eight system Pods Running or Completed (CoreDNS, metrics-server, local-path-provisioner, Traefik and its load balancer, three Helm install jobs) | 113.8 s |
| A new Pod (`busybox`) from `kubectl run` to Ready | 1.0 s; it printed `hello from a pod, kernel 6.12.118+deb13-amd64` |
| A Deployment of two replicas, created and rolled out | 1.3 s |
| Its Service's cluster address, asked from the node | answered by one replica |
| The Service by name (`web.default.svc.cluster.local`), asked from another Pod | answered by the other replica: cluster DNS and Service routing work |
| The API Service (`kubernetes.default.svc`) from a Pod, with no token | `401 Unauthorized`: reached, and refused as it should be |
| `kubectl top node` after all of that | 905 millicores (not idle: taken seconds after the rollout), 1195 MiB |
| Resident memory | k3s 820 MB, containerd 191 MB, Traefik 107 MB, metrics-server 70 MB, CoreDNS 63 MB |

So this node needs about 1.2 GB for upstream's default set. 1536 MB was not tried with Pods running.

One defect was found and worked around in the run, not fixed in the image. The pinned Debian's
`/etc/systemd/network/10-holospace.network` matches `Type=ether`, which also matches every Pod's veth interface, so
systemd-networkd took each one off the cluster's bridge. The bridge `cni0` then had no carrier: Pods started, but no
Pod could reach the node, a Service or DNS, and CoreDNS, metrics-server and the Helm jobs restarted for nine minutes
without settling. The run above adds one file before k3s starts, `05-cni.network`, matching `veth* cni* flannel*`
with `Unmanaged=yes`. The node image must carry it, or match its own interface by name.

Not done in this run: ingress traffic from outside the machine, a PersistentVolume, anything installed with Helm
by hand, Podman, an idle window with Pods running, and any of it in the tab machine.

Not measured: instructions. WSL2 has no `perf` here, so processor time is what was read.

## Built: the node image

`hosts/web/machine/debian/root.sh` with `VARIANT=node` (files in `hosts/web/machine/debian/node/`) makes the pinned Debian
with what a node needs, each unmodified: upstream k3s v1.37.3+k3s1 and its air-gap images, used only with the
SHA-256 in `node/SHA256SUMS`; Debian's own Podman 5.4.2 with crun, netavark and catatonit; the network file that
keeps systemd-networkd off containers' interfaces (the defect above, fixed here and not in the base image); the
modules a node loads; and k3s's unit, not enabled, with the lean profile below as its default. The kernel and
initrd are the base image's own bytes. root.sh made the three files twice with the same bytes. They are pinned as
`debianNode` in `hosts/web/machine/base.json`. The disk is 2040 MiB.

Not done: `build-x64.mjs --debian-node --pin` has not been run, so the image has no snapshot record, no catalogue
entry, and no holospace offers it.

## Measured: the built image, natively (2 processors)

Default profile (upstream's full set), 2048 MB, on the image with a 2560 MiB disk, no workaround of any kind:

| What | Result |
|---|---|
| Cold boot to a shell | 3.9 to 4.2 s |
| `systemctl start k3s` to `/readyz` ok | 9.0 s |
| Node Ready | 11.8 s |
| All eight system Pods Running or Completed | 62.9 s (48.3 s and 170.9 s in two other runs; the slow one shared the host with a build) |
| A new Pod Ready | 1.1 s |
| In use after that | about 1.0 GB of memory; 1.8 GB of disk |

Lean profile (`node/k3s.default`: the API server, scheduler, controller manager, kubelet, kube-proxy, flannel with
the host-gw backend, CoreDNS; Traefik and its load balancer, metrics-server, local storage and the Helm, cloud and
network-policy controllers off):

| What | 2048 MB | 1024 MB |
|---|---|---|
| Start to `/readyz` ok | 10.7 s | 10.0 s |
| Node Ready | 14.4 s | 12.4 s |
| CoreDNS Ready (the last system Pod) | 20.8 s | 19.9 s |
| A Deployment of two replicas rolled out | 1.3 s | 1.2 s |
| Idle, 60 s window, with those three Pods | 0.09 processor-seconds per second | 0.15 |
| Memory in use | 655 MB | 643 MB |
| Disk in use | 1.3 GB | 1.3 GB |

Against the default profile that is a third of the time to settle, about two thirds of the memory, and 0.5 GB less
disk. k3s still imports every image in upstream's archive, used or not; that is 0.55 GB of the 1.3 GB.

## Measured: a running cluster resumed by κ

The lean cluster, with its Deployment and Service running, put to sleep; the snapshot is one κ. Then woken:

| What | Snapshot taken as it stood (2048 MB) | Page cache dropped first (1024 MB) |
|---|---|---|
| Sleep | 11.4 s, 1.36 GB written | 5.1 s, 0.49 GB written |
| Wake to the machine's agent answering | 0.25 s, 33.5 MB read | 0.26 to 0.49 s, 32 to 41 MB read (three wakes) |
| Wake to a shell prompt | 0.30 s | 0.43 to 1.14 s |
| `kubectl get pods -A` showing every Pod Running, from the first command after wake | 1.7 s | 11.5 s |
| The Service answering from the node | 2.2 s | 12.2 s |
| A new Pod created and Ready | 2.2 s | 4.0 s |
| Sleeping again after a wake | 0.42 s | not timed |

So a cluster opened by κ answers `kubectl` 1.7 s after it wakes, with no boot, no image import and no Pod start:
against 20.8 s for a lean cold start and 62.9 s for upstream's default set. Waking reads only the pages touched
(34 MB of a 1.36 GB snapshot), so a large snapshot costs storage and not time. Dropping the page cache before sleep
makes the snapshot 2.8 times smaller and the first answer 6.8 times slower, because everything is read from the
disk again. The first is the better default; the store holds each page and block once, by its label.

The guest's clock resumes where it slept. Kubernetes saw no time pass, and no lease expired in these runs. A
cluster asleep for days has not been tried.

This needed one change to the engine's command-line tool, made in a local copy and not sent upstream: `hv run`
powers the machine off after its command, and a `--sleep` option that sleeps it instead and prints the snapshot's
label was added (seven lines in `crates/hologram-hv/src/bin/hv.rs`). The library already has both calls. It is a
change to ask of hologram-compute.

### The pinned image, as shipped (the last run)

The image whose disk is pinned (SHA-256 `073e62c6...9408d2`, built twice with the same bytes, 78 s a build), with
nothing changed inside it: `systemctl start k3s` takes the lean profile from `/etc/default/k3s`. 1024 MB, 2
processors, while another session's machine was running on the same host:

| What | Time |
|---|---|
| Cold boot to a shell | 6.4 s |
| Node Ready after `systemctl start k3s` | 19.6 s |
| CoreDNS Ready | 24.2 s |
| A Pod reaching the Deployment's Service by its DNS name | answered |
| Sleep, the cluster running | 8.1 s, 1.07 GB written |
| Wake to the machine's agent | 0.17 and 0.18 s, 31 MB read |
| `kubectl get pods -A` after wake, every Pod Running | 1.35 s |
| The Service answering after wake | 1.7 s |
| A new Pod Ready after wake | 1.7 s |

The cold figures are slower than the earlier lean runs (12 to 14 s to Ready) and the woken ones faster; the host
was shared, so neither difference is a finding. What a node needs of its kernel, read from this run (the options
`k3s check-config` names, the modules loaded before and after, sysctls), is in the sessions' shared notes as
`kubernetes-node-kernel-needs.md`, for the kernel model.

## Measured: Podman (the first ecosystem test), natively

In the node image, 1024 MB, no route to the internet, images taken from upstream's archive on the disk:

| What | Result |
|---|---|
| `podman pull docker-archive:...` of busybox from the archive | 5.7 s (most of it unpacking the archive) |
| `podman run --rm busybox ...` | 0.8 s; printed `hello from podman, kernel 6.12.118+deb13-amd64` |
| `podman kube play pod.yaml` (a Pod with a web server and a host port) | 0.8 s; the Pod Running; the port answered |
| `podman kube generate` of that Pod | 29 lines of YAML |
| That YAML, unmodified, with `kubectl apply` on the cluster | Ready in 1.8 s; the Pod answered |

The first build lacked `catatonit`, which `podman kube play` needs for a Pod's infra container; it is in the image.

## Measured: the tab's machine (2026-12-07)

The node image, built at 1536 MiB so Node can hold it, on Hologram's own x86-64 core as a page runs it
(`hosts/web/machine/debian/probe.mjs`, the compiler tier on, 1024 MiB, one processor), under Node on Linux:

| What | Instructions | Host time | Guest time |
|---|---|---|---|
| Boot to a login prompt | 11.9 billion | 424 s | about 620 s |
| k3s started, the API not yet answering when the run was stopped | 43 billion more | 3,030 s more | about 2,240 s |

The host ran 16 to 27 million instructions a second, slowing as the run went on. The guest's clock advances about
52 ns per instruction, so the guest sees about 19 million instructions a second of its own time whatever the host.
The run was stopped at 55 billion instructions because Windows ran out of memory to commit; it was not left to its
100 minute limit. So `kubectl get nodes` Ready and a Pod Running in the tab's machine were **not reached**, and this
exit test of Phase A is missed.

Natively the API answers 10 s after start. In the tab's machine it had not answered after 2,240 s of the guest's own
time: more than 220 times slower, and the true figure is not known. The idle control plane alone needs 0.09 to
0.15 processor-seconds a second natively; at an assumed 1 to 4 billion instructions per processor-second (not
measured) that is 5 to 30 times what the tab's machine gives in total. So a tab's machine
cannot carry a Kubernetes control plane in real time, starting or idle. That is a limit of an interpreter at this
speed and not of k3s, and it is stated here as the plan requires.

**Decision K2, from these numbers.** The cluster's control plane runs where there is a hypervisor: the desktop app
on a Linux host today, and a headless host the person owns. A tab does not start a cluster. What a tab keeps is
everything that decides: the six fleet words and the label code run in any page. Whether a tab's machine can run a
single container with Podman, which needs no control plane, was not measured. The owner's rule that every device
boots real Linux is met by the light machine; a node is a second, heavier machine, and in a tab it is refused by
name until the engine is fast enough. Making it fast enough is work inside the emulator, which has no owner.

## The desktop app: agreed with the Tauri session

The native numbers above need a hypervisor, which a tab does not have and the desktop app does. The Tauri session's
step 2d (the `machine` plugin, written up in `docs/LINUX-MACHINE.md`'s joint plan) took these points; none is built:

- Its first commands are wake by a snapshot's label and sleep returning the new label, each with a machine id, over
  one κ store shared by every machine in the process. A node and its Pods then share every page and block they have
  in common.
- The forwarded port is a listener on 127.0.0.1 only, off until asked and gone at sleep. The cluster's API (6443)
  is reached through it. It is a host socket; reaching a guest port with none is not built.
- The six fleet words can be projected to certified Rust as the window judge was (PR #151), so the app's core asks
  the same proved rules as the page and holds no second copy of them.
- The app can be `pull`'s route to a registry, as a core command under the grant. Its tab form is the refusal
  `docs/OCI-IMAGES-AS-MODELS.md` measured: a page cannot read a registry that sends no CORS headers.
- Node images and snapshots come by κ from the shared store, each verified by its label before use.
- On Windows the engine is Windows Hypervisor Platform inside the app's process, not WSL2. That backend is
  compile-checked and has never run, and a lazy wake there needs its own pager. Until then the app on Windows
  answers with the tab's emulator, so these numbers hold for Linux hosts with KVM only. The Tauri session puts
  parity with KVM at one to two months. Running the engine inside WSL2 from the app would be a helper process
  beside the app, which the app's brief rules out; changing that is the owner's decision.
- Projecting a fleet word needs a production target in its model, one entry in the judge matrix and `bind.mjs`,
  which today handles one root with one structure parameter and would be widened for another shape.

## Built: the fleet kernel

`model/network/fleet/`, made by `npx prism-code@latest init`, six words (HK-991 to HK-996): `profile`, `outbound`, `quota`,
`pull`, `workload`, `share`. prism-code 0.11.14: 42 of 42 theorems proved by Lean's kernel, 70 of 70 acceptance vectors, ten planted
defects all caught. Pinned in `hosts/web/kernels/kernel.json`. `hosts/web/fleet.mjs` computes the labels (unproved) and asks;
`hosts/web/test/fleet.test.mjs` holds them to a reference written again by hand. Nothing in the shell calls it yet.

`profile` and `outbound` follow `docs/LINUX-DESKTOP-EXPLORATION.md`. `outbound` is that document's `egress`; the
name `egress` is the agent kernel's (HK-23). `profile` answers whether a requested machine type is admitted. It does
not yet answer the default for a device, which stays with holo-linux's `Kernel.Profile`.

`workload` decides what a container may ask of its node: running privileged, mounting the node's disk, joining the
node's namespaces or adding capabilities is refused unless the pinned node image ships that workload or the person
granted it by name. `share` decides who may hold a workload: the person's own devices always; another person only
with approval, and never the memory of a machine a person used. Both answer questions put to the owner in
`docs/OCI-IMAGES-AS-MODELS.md`, where the reasons are.

## Moved to Phase B, and why

- **Images by the proved route.** Every run above took images from upstream's archive on the node's disk. A pull
  decided by `pull` and carried through `outbound` needs the machine's network to ask the words, and no code
  creates a machine today: machines are only resumed from pinned records. A page cannot read a registry that
  sends no CORS headers (`docs/OCI-IMAGES-AS-MODELS.md`), so the route is the desktop app's core or a mirror.
- **Digests.** Through the pinned prism-code a model cannot compute SHA-256 (0.11.14 does not ship LexLean's
  standard library, and the module copied in fails to build), so every OCI digest is computed by the host and its
  equality is tested, not proved.
- **The API server reached from the page.** The tab's network has no inbound path, and the engine's port forward
  (a listener on 127.0.0.1) is in hologram-compute PR 200, unmerged. It comes with the app's `machine` plugin.
- **The words called by the code that creates a machine.** That code does not exist yet; it is the plugin's.
  Until then the words are proved, pinned and tested, and nothing calls them.
- **`hv run --sleep`.** The change described above is to be asked of hologram-compute.
- **The labels in `hosts/web/fleet.mjs`** are hand-written and unproved. They are this track's next piece to write as
  a model.

Not tried at all: a cluster asleep for days; more than one node; a node on a headless host joining a control
plane on the person's device, which needs a path to a device with no address and is not built.

## Trouble met

WSL2 stopped or restarted four times during these runs. Windows was at 52.6 GB of a 56 GB commit limit, and the
repository owner's `.wslconfig` records that Windows ends the WSL machine when commit runs out. Other sessions were
building in WSL at the same time. A trivial `hv run` and both k3s runs completed once memory was free, so the engine
is not the cause as far as these runs show.

`hosts/web/test/self-edit.browser.test.mjs` failed once locally in WebKit on Windows ("browser has been closed" after
139 s) and passed in Chromium and Firefox. CI runs WebKit in Playwright's Linux image and is the judge.
