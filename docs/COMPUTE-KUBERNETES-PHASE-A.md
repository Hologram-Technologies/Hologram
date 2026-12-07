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
`ContainerCreating`, retrying the pull of `docker.io/rancher/mirrored-pause:3.10.2`. No Pod has run yet.

Not measured: instructions. WSL2 has no `perf` here, so processor time is what was read.

## What it means for the tab (estimate, to be replaced by a run)

The tab machine's guest clock advances about 52 ns per instruction, so a guest sees about 19 million instructions
per second of its own time whatever the host. The control plane alone used 0.13 processor-seconds per second
natively. At an assumed 1 to 4 billion instructions per processor-second, that is 130 to 520 million instructions
per second of guest time, 7 to 27 times what the tab machine gives. If that holds, an idle control plane cannot keep
up in real time in a tab machine, and the brief's alternatives apply (section 6.5, decision K2). This is an estimate
from one native reading and one assumption; the run in the tab machine is still owed and decides it.

## Built: the fleet kernel

`fleet/`, made by `npx prism-code@latest init`, four words (HK-991 to HK-994): `profile`, `outbound`, `quota`,
`pull`. prism-code 0.11.14: 28 of 28 theorems proved by Lean's kernel, 45 of 45 acceptance vectors, six planted
defects all caught. Pinned in `shell/kernels/kernel.json`. `shell/fleet.mjs` computes the labels (unproved) and asks;
`shell/test/fleet.test.mjs` holds them to a reference written again by hand. Nothing in the shell calls it yet.

`profile` and `outbound` follow `docs/LINUX-DESKTOP-EXPLORATION.md`. `outbound` is that document's `egress`; the
name `egress` is the agent kernel's (HK-23). `profile` answers whether a requested machine type is admitted. It does
not yet answer the default for a device, which stays with holo-linux's `Kernel.Profile`.

## Still owed in Phase A

- A Pod running. It needs container images in the guest, which needs either the upstream air-gap image archive on the
  disk or the image mirror and the `pull` and `outbound` words wired into the machine's network.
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
