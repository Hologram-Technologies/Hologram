# Compute and Kubernetes, Phase C: what is built and what is not

Status: Phase C open, 2026-12-08. Of its three exit tests one was run and its miss is stated, one is met in
part, and one was not run. The plan is `docs/prompts/COMPUTE-KUBERNETES-PLAN.md`; Phase B's record is
`docs/COMPUTE-KUBERNETES-PHASE-B.md`. Nothing here is estimated.

| Exit test of Phase C | Result |
|---|---|
| The conformance report, with every failure listed by name and cause | **not run**: upstream's suite fetches several GB of test images and runs for hours; it waits on the owner's word |
| A cluster reopened answers `kubectl get nodes` within the budget, or the miss is stated | **run, budget missed**: three nodes asleep were all awake 1.9 s after the wake began, woken from disk; `kubectl get nodes` answered with all three Ready at 8.6 s. The budget is under 1 s warm |
| The threat table's tests pass: another window refused, an unauthenticated service refused a forward, egress off the list refused | **in part**: egress off the list is refused on real machines. Another window's refusal is proved and unit-tested in the engine and was not tried on these machines. There is no forward, so nothing to refuse one |

## Built: the Machines page

`hosts/web/machines.html` shows a person's machines and their cluster, and offers the acts that change them: form a
cluster, add a node, remove a node. It is the same record and the same words as the agent's tools: every act goes
through `hosts/web/agent-machines.mjs`, so the fleet kernel's `join` word decides here as it does for an agent, and a
refusal is shown by the name the kernel gave it. The page decides nothing. `hosts/web/machines-view.mjs` turns the
tools' answers into rows and holds no rule.

A machine runs on the device's own hypervisor, through Hologram's desktop app. The app is to give the page its
driver as `globalThis.hologramMachines`; the driver's shape is written at the top of `hosts/web/agent-machines.mjs`.
In a browser tab there is none, and the page says so and offers nothing.

Tested: in Chromium, Firefox and WebKit, with no driver, and with a stand-in driver over the real fleet kernel
opened by the page: a cluster of two formed, shown, grown by one and shrunk by one, and the refusal to remove the
server while other nodes remain. No machine runs in that test.

Tested over real machines too, in Chromium, with the page's driver the test's driver of engine processes
(2026-12-08, one run): a cluster of two formed from the page in 2.1 s, both nodes then Ready and shown as the
cluster reports them; a node added in 0.7 s; the server's removal refused by name; node 2 removed, and the page
showing node 1 and node 3 Ready. That shows the page working over machines that run. It does not show the app.

Limits: the page is not linked from the desktop's menu, since nothing it offers works until the app gives a
driver. It shows pools but does not change them. It does not show Pods or apply a manifest; the tools do.

## Built: one image for the desktop and the node

A node is a role a machine takes when asked, not a second image. Three pieces make that so for any Alpine image,
the Linux desktop's included.

- `hosts/web/machine/alpine-node/needs.json`: the one list of what an image must carry to become a node: packages,
  modules, sysctls, OpenRC services, five small files, an 8 GB sparse root disk. A test holds this folder's
  measured build to the list, so the desktop's bake and the node image cannot drift apart.
- `holo-kube start | stop | status`: on an image that carries the needs but not k3s (264 MB), make the machine a
  one-node cluster when a person asks, and not before. It fetches upstream's k3s and its system images by name,
  keeps each only when its SHA-256 is the one the image was baked with, makes the cluster's token once, readable by
  root only, and hands over to `holo-node`. Tested in Linux against a local server: other bytes are refused and
  nothing is kept; a second start fetches nothing. Run on a real machine on 2026-12-08, the two files served by
  a second machine on the link that holds them (upstream's release was not contacted): with no k3s, `status` says
  so; a file whose hash is not the baked one is refused and nothing is kept; `start` fetched both files and
  started k3s in 7.1 s and the node was Ready at 17 s; the k3s kept has the baked SHA-256; the token is 48 bytes,
  mode 600; a Pod ran; a second `start`, pointed at an address that does not answer, fetched nothing and took
  1.2 s. That run found a fault, since fixed: a comment line in the baked list was read as k3s's hash, so the
  right file was refused.
- The fleet kernel's `size` word (HK-1000): the size a machine is given is chosen from the device. Four sizes
  (1 processor and 1024 MiB, up to 4 and 3072 MiB, the most the engine holds for one machine). Proved: never more than the small size on a device with under
  16 GB, with few processors or short of memory; never more than small for a node; the least for a node on a small
  or pressed device. A fact the host did not read is taken on the small side. `cluster.create` and `cluster.add`
  now ask it for every node. The sizes' numbers are the host's and unproved; the choice among them is the kernel's.

What "any browser" means here, plainly: the Machines page opens and works in Chromium, Firefox and WebKit. A
machine itself runs on the device's own hypervisor through Hologram's desktop app, so in a browser alone the page
says there is no machine here. A browser also tells a page little about the device (memory is hidden or stops at
8 GB), so the size is chosen well only where the app reads the device.

Measured since: k3s on Alpine's own kernel with the nft backend (Phase B's record). Not measured: memory beside
a running desktop; whether the sizes are the right ones on real devices.

## Measured: a cluster asleep and woken (2026-12-08)

Three nodes of 1024 MiB and 2 processors, each with a κ store of its own, a Deployment of three Pods running.
One run, on the development PC (KVM under WSL2), by `hosts/web/test/real-machines/run.mjs`.

| Measured | Result |
|---|---|
| The three machines put to sleep, agents first and the server last | 25.3 s in all |
| Woken all at once, the host's file cache dropped first: all three awake | 1.9 s (1.3, 1.6 and 1.7 s each) |
| `kubectl get nodes` asked of the server as soon as it was awake: answered | at 8.6 s, all three nodes Ready in that first answer |
| A minute later | three nodes Ready, three Pods running, 0 restarts |

The budget is a three-node cluster woken and Ready in under 1 s, warm. This run was from disk and took 8.6 s to
the first answer, so the budget is missed and the warm case was not measured: the PC had too little free memory
to keep three snapshots in the file cache beside three machines. Most of the 8.6 s is after the machines are
awake; where it goes was not measured. An idle machine wakes in under 0.1 s when its snapshot is in the cache.

Each machine has its own store because a store has one writer (Phase B's record, Trouble met).

## The threat table, as tested (2026-12-08)

| Threat | Tried | Result |
|---|---|---|
| A guest reaches a host it was not allowed | Two real machines, one with no list and one allowed `example.com`; `wget` from inside each | the listed name answered; a public name with no list, an unlisted name, an unlisted address, the host's own network and the host's loopback were each refused |
| An agent with a read grant changes a cluster | The four changing tools called with a read grant, over real machines | each refused `effectBeyondGrant`; no machine made |
| A workload asks for the node | A privileged container applied through `cluster.apply` | refused: `fleet.workload` (privileged) |
| A volume is given to two machines | `attach` asked for a held volume | refused: `fleet.attach` (held) |
| Another window runs a command in a machine | Not tried on these machines | the engine's policy refuses it (`machine.grant`): proved in its model and held by its unit test |
| An unauthenticated service is forwarded | Not possible | there is no forward |

## Not done

- **The desktop app's side.** The app's machine plugin does not yet take several machines, the link between them
  or a second disk, and gives the page no driver. It is another session's work. Until it lands the page has
  nothing real behind it.
- **The person's own `kubectl` and `ssh`.** These need the `forward` word and a forwarding device in the engine.
  Neither is built, and who builds them is not named.
- **One cluster across a person's devices.** Not built. The link between machines is a set of sockets on one
  computer.
- **Conformance and the ecosystem tests** (Helm, a CNI, a CSI driver, an operator). Not run. Conformance fetches
  several GB of test images and runs for hours, so it waits on the owner's word.
- **Speed.** One row was measured, a cluster reopened from disk, and it misses its budget. The warm case and the
  other rows were not measured.
- **Carried from Phase B:** a host that asks `sleep` before it keeps a machine, a pinned node image, and the
  engine's volume (hologram-compute PR 216), which is not merged.
