// machines.html's script (docs/COMPUTE-KUBERNETES-PHASE-C.md): the person's machines and their cluster, and the acts
// that change them. Every act goes through the same tools an agent has (agent-machines.mjs), so the fleet kernel's
// words decide here as they do there; this page decides nothing and shows a refusal by the name the kernel gave it.
//
// A machine runs on the device's own hypervisor, through Hologram's desktop app. The app gives this page its driver
// as `globalThis.hologramMachines` (the driver agent-machines.mjs describes). Where there is none, as in a browser
// tab, the page says so and offers nothing.
import { onDemandOf, openKernels } from "./kernel.mjs";
import { ready as hashReady } from "./hash.mjs";
import { fleetKernel } from "./fleet.mjs";
import { machineTools } from "./agent-machines.mjs";
import { machinesView, outcomeLine } from "./machines-view.mjs";

const $ = (id) => document.getElementById(id);
const say = (text, state) => { $("status").textContent = text; $("status").dataset.state = state; };
const item = (list, label, value, button = null) => {
  const li = document.createElement("li");
  const b = document.createElement("b");
  b.textContent = `${label}: `;
  const shown = document.createElement("output");
  shown.textContent = value;
  li.append(b, shown);
  if (button) li.append(" ", button);
  list.append(li);
};
const clear = (id) => { $(id).replaceChildren(); return $(id); };

/** For the person's own inspection and for the tests: whether the page is ready, and the rows it last showed. */
window.machines = { ready: false, view: null, error: null };
let tools = null;

async function open() {
  const base = new URL("./", import.meta.url);
  const bytes = async (path) => { const response = await fetch(new URL(path, base)); if (!response.ok) throw new Error(`${path} answered ${response.status}`); return new Uint8Array(await response.arrayBuffer()); };
  const pinned = JSON.parse(new TextDecoder().decode(await bytes("kernels/kernel.json")));
  await hashReady;
  const kernels = await openKernels({ holoBytes: await bytes(pinned.holo), pin: pinned.blake3, sha256: pinned.sha256, vectors: pinned.vectors, onDemand: onDemandOf(pinned, bytes) });
  return machineTools({ fleet: fleetKernel(kernels), machines: globalThis.hologramMachines ?? null });
}

async function act(name, input) {
  say("Working", "wait");
  const line = outcomeLine(name, await tools.run(name, input));
  $("outcome").textContent = line.text;
  $("outcome").dataset.state = line.state;
  $("outcome").hidden = false;
  await refresh();
}

async function refresh() {
  const machines = await tools.run("machine.list");
  const status = machines?.error === "machines.none" ? null : await tools.run("cluster.status");
  const record = status?.nodes ? { ...(await globalThis.hologramMachines.record()) } : null;
  const view = machinesView({ machines, record, reported: status?.reported ?? null });
  window.machines.view = view;
  for (const id of ["machines", "cluster", "create"]) $(id).hidden = true;
  if (view.none) { say(view.message, "wait"); return; }
  say(view.message ?? "Ready", view.message ? "bad" : "good");
  $("machines").hidden = false;
  const list = clear("machine-list");
  for (const m of view.machines) item(list, m.id, `${m.kind}, ${m.state}`);
  $("machine-none").hidden = view.machines.length > 0;
  $("create").hidden = view.cluster !== null;
  if (!view.cluster) return;
  $("cluster").hidden = false;
  const facts = clear("cluster-facts");
  item(facts, "Belongs to", view.cluster.owner);
  item(facts, "Node image (SHA-256 of its disk)", view.cluster.image);
  const pools = clear("pool-list");
  for (const p of view.cluster.pools) item(pools, p.name, `${p.size} of ${p.min} to ${p.max} nodes, ${p.kind}`);
  const nodes = clear("node-list");
  for (const n of view.cluster.nodes) {
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "Remove";
    remove.addEventListener("click", () => act("cluster.remove", { seat: n.seat }));
    item(nodes, n.name, `${n.role}, seat ${n.seat}, ${n.address}, pool ${n.pool}, machine ${n.machine}`, remove);
  }
  $("reported-box").hidden = view.cluster.reported === null;
  $("reported").textContent = view.cluster.reported ?? "";
}

$("create").addEventListener("submit", (event) => { event.preventDefault(); act("cluster.create", { nodes: Number($("nodes").value) }); });
$("add").addEventListener("click", () => act("cluster.add", {}));

try {
  tools = await open();
  await refresh();
  window.machines.ready = true;
} catch (error) {
  window.machines.error = String(error?.message ?? error);
  say(`The kernels could not be opened: ${error?.message ?? error}`, "bad");
}
