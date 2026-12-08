# Compute and Kubernetes, Phase C: what is built and what is not

Status: Phase C open, 2026-12-07. One of its five pieces of work is built in part; none of its three exit tests
is met. The plan is `docs/prompts/COMPUTE-KUBERNETES-PLAN.md`; Phase B's record is
`docs/COMPUTE-KUBERNETES-PHASE-B.md`. Nothing here is estimated.

| Exit test of Phase C | Result |
|---|---|
| The conformance report, with every failure listed by name and cause | **not run** |
| A cluster reopened answers `kubectl get nodes` within the budget, or the miss is stated | **not run** |
| The threat table's tests pass: another window refused, an unauthenticated service refused a forward, egress off the list refused | **not run**: there is no forward yet |

## Built: the Machines page

`shell/machines.html` shows a person's machines and their cluster, and offers the acts that change them: form a
cluster, add a node, remove a node. It is the same record and the same words as the agent's tools: every act goes
through `shell/agent-machines.mjs`, so the fleet kernel's `join` word decides here as it does for an agent, and a
refusal is shown by the name the kernel gave it. The page decides nothing. `shell/machines-view.mjs` turns the
tools' answers into rows and holds no rule.

A machine runs on the device's own hypervisor, through Hologram's desktop app. The app is to give the page its
driver as `globalThis.hologramMachines`; the driver's shape is written at the top of `shell/agent-machines.mjs`.
In a browser tab there is none, and the page says so and offers nothing.

Tested: in Chromium, Firefox and WebKit, with no driver, and with a stand-in driver over the real fleet kernel
opened by the page: a cluster of two formed, shown, grown by one and shrunk by one, and the refusal to remove the
server while other nodes remain. No machine runs in that test.

Limits: the page is not linked from the desktop's menu, since nothing it offers works until the app gives a
driver. It shows pools but does not change them. It does not show Pods or apply a manifest; the tools do.

## Built: one image for the desktop and the node

A node is a role a machine takes when asked, not a second image. Three pieces make that so for any Alpine image,
the Linux desktop's included.

- `shell/machine/alpine-node/needs.json`: the one list of what an image must carry to become a node: packages,
  modules, sysctls, OpenRC services, five small files, an 8 GB sparse root disk. A test holds this folder's
  measured build to the list, so the desktop's bake and the node image cannot drift apart.
- `holo-kube start | stop | status`: on an image that carries the needs but not k3s (264 MB), make the machine a
  one-node cluster when a person asks, and not before. It fetches upstream's k3s and its system images by name,
  keeps each only when its SHA-256 is the one the image was baked with, makes the cluster's token once, readable by
  root only, and hands over to `holo-node`. Tested in Linux against a local server: other bytes are refused and
  nothing is kept; a second start fetches nothing. Not run on a real machine.
- The fleet kernel's `size` word (HK-1000): the size a machine is given is chosen from the device. Four sizes
  (1 processor and 1024 MiB, up to 4 and 3072 MiB, the most the engine holds for one machine). Proved: never more than the small size on a device with under
  16 GB, with few processors or short of memory; never more than small for a node; the least for a node on a small
  or pressed device. A fact the host did not read is taken on the small side. `cluster.create` and `cluster.add`
  now ask it for every node. The sizes' numbers are the host's and unproved; the choice among them is the kernel's.

What "any browser" means here, plainly: the Machines page opens and works in Chromium, Firefox and WebKit. A
machine itself runs on the device's own hypervisor through Hologram's desktop app, so in a browser alone the page
says there is no machine here. A browser also tells a page little about the device (memory is hidden or stops at
8 GB), so the size is chosen well only where the app reads the device.

Not measured: k3s on Alpine's own kernel with the nft backend; memory beside a running desktop; whether the sizes
are the right ones on real devices.

## Not done

- **The desktop app's side.** The app's machine plugin does not yet take several machines, the link between them
  or a second disk, and gives the page no driver. It is another session's work. Until it lands the page has
  nothing real behind it.
- **The person's own `kubectl` and `ssh`.** These need the `forward` word and a forwarding device in the engine.
  Neither is built, and who builds them is not named.
- **One cluster across a person's devices.** Not built. The link between machines is a set of sockets on one
  computer.
- **Conformance and the ecosystem tests** (Helm, a CNI, a CSI driver, an operator). Not run. They need a cluster on
  real machines for hours and a volume; the development PC was short of disk on the day.
- **Speed.** No row of the budget table was measured for Phase C.
- **Carried from Phase B:** the autoscaler's run on real machines, volumes, a rolling upgrade, a host that asks
  `sleep` before it keeps a machine, k3s on Alpine's own kernel, and real machines behind the agent's tools.
