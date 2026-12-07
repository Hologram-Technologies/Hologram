# Compute and Kubernetes, Phase A: what was measured and built

Status: in progress, 2026-12-07. The plan is `docs/prompts/COMPUTE-KUBERNETES-PLAN.md`; the brief is
`docs/prompts/COMPUTE-KUBERNETES-PROMPT.md`. Every number here was read from a run; every estimate is marked.

## Measured: upstream k3s in the pinned Debian, on the native engine

One Windows desktop, WSL2 (kernel 6.6.87.2, 12 processors, 8 GB cap), `hologram-hv` on KVM. The guest is the pinned
Debian 13 disk (`shell/machine/base.json`, kernel 6.12.118+deb13-amd64) with one file added, the unmodified k3s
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

## What it means for the tab (estimate, to be replaced by a run)

The tab machine's guest clock advances about 52 ns per instruction, so a guest sees about 19 million instructions
per second of its own time whatever the host. The control plane alone used 0.13 processor-seconds per second
natively. At an assumed 1 to 4 billion instructions per processor-second, that is 130 to 520 million instructions
per second of guest time, 7 to 27 times what the tab machine gives. If that holds, an idle control plane cannot keep
up in real time in a tab machine, and the brief's alternatives apply (section 6.5, decision K2). This is an estimate
from one native reading and one assumption; the run in the tab machine is still owed and decides it.

## Built: the fleet kernel

`fleet/`, made by `npx prism-code@latest init`, six words (HK-991 to HK-996): `profile`, `outbound`, `quota`,
`pull`, `workload`, `share`. prism-code 0.11.14: 42 of 42 theorems proved by Lean's kernel, 70 of 70 acceptance vectors, ten planted
defects all caught. Pinned in `shell/kernels/kernel.json`. `shell/fleet.mjs` computes the labels (unproved) and asks;
`shell/test/fleet.test.mjs` holds them to a reference written again by hand. Nothing in the shell calls it yet.

`profile` and `outbound` follow `docs/LINUX-DESKTOP-EXPLORATION.md`. `outbound` is that document's `egress`; the
name `egress` is the agent kernel's (HK-23). `profile` answers whether a requested machine type is admitted. It does
not yet answer the default for a device, which stays with holo-linux's `Kernel.Profile`.

`workload` decides what a container may ask of its node: running privileged, mounting the node's disk, joining the
node's namespaces or adding capabilities is refused unless the pinned node image ships that workload or the person
granted it by name. `share` decides who may hold a workload: the person's own devices always; another person only
with approval, and never the memory of a machine a person used. Both answer questions put to the owner in
`docs/OCI-IMAGES-AS-MODELS.md`, where the reasons are.

## Still owed in Phase A

- Images by the proved route: the run above used upstream's archive copied onto the disk by hand. The image mirror
  and the `pull` and `outbound` words wired into the machine's network are still owed.
- The network file above in the node image.
- The same runs in the tab machine, with times.
- The node image as a variant of `shell/machine/debian/root.sh`, pinned, with Podman, in place of a disk edited by hand.
- The API server reached from the page through the engine's port forward.
- The words called by the code that creates a machine.

## Trouble met

WSL2 stopped or restarted four times during these runs. Windows was at 52.6 GB of a 56 GB commit limit, and the
repository owner's `.wslconfig` records that Windows ends the WSL machine when commit runs out. Other sessions were
building in WSL at the same time. A trivial `hv run` and both k3s runs completed once memory was free, so the engine
is not the cause as far as these runs show.

`shell/test/self-edit.browser.test.mjs` failed once locally in WebKit on Windows ("browser has been closed" after
139 s) and passed in Chromium and Firefox. CI runs WebKit in Playwright's Linux image and is the judge.
