// What the Machines and Clusters page shows (docs/COMPUTE-KUBERNETES-PHASE-C.md): the answers of the machine tools
// (agent-machines.mjs) and the cluster record (cluster.mjs), as plain rows. It decides nothing and holds no rule:
// every act is offered, and a refusal comes back from the tool, by the name the kernel gave it. No DOM here, so the
// same rows are tested without a browser.
import { poolSize } from "./cluster.mjs";

const text = (v) => String(v ?? "").slice(0, 200);

/**
 * `machines` is machine.list's answer, `record` the cluster record or null, `reported` what the cluster itself says
 * (cluster.status's `reported`: kubectl's text, or a refusal). Gives { none, message, machines, cluster }.
 */
export function machinesView({ machines = null, record = null, reported = null } = {}) {
  if (machines?.error === "machines.none") return { none: true, message: text(machines.message), machines: [], cluster: null };
  const rows = Array.isArray(machines) ? machines.map((m) => ({ id: text(m.id), state: text(m.state), kind: text(m.kind) })) : [];
  const failed = machines?.error ? `${text(machines.error)}: ${text(machines.message)}` : null;
  if (!record || !Array.isArray(record.nodes) || record.nodes.length === 0) return { none: false, message: failed, machines: rows, cluster: null };
  const pools = (record.pools ?? []).map((p) => ({ name: text(p.name), kind: p.spot ? "spot" : "standard", size: poolSize(record, p.name), min: p.min, max: p.max }));
  const nodes = [...record.nodes].sort((a, b) => a.seat - b.seat).map((n) => ({ seat: n.seat, name: text(n.name), role: text(n.role), address: text(n.address), pool: text(n.pool ?? "default"), machine: text(n.id) }));
  const says = typeof reported === "string" ? reported : reported?.error ? `${text(reported.error)}: ${text(reported.message)}` : null;
  return { none: false, message: failed, machines: rows, cluster: { owner: text(record.owner), image: text(record.image), pools, nodes, reported: says } };
}

/** A tool's answer as one line for the person: what was done, or the refusal by its name. */
export function outcomeLine(name, answer) {
  if (answer?.error) return { state: "bad", text: `${name} refused, ${text(answer.error)}${answer.answer ? ` (${text(answer.answer)})` : ""}: ${text(answer.message)}` };
  if (name === "cluster.create") return { state: "good", text: `Cluster formed: ${answer.nodes.map((n) => n.name).join(", ")}` };
  if (name === "cluster.add") return { state: "good", text: `Added ${text(answer.added)} at seat ${answer.seat}` };
  if (name === "cluster.remove") return { state: "good", text: `Removed ${text(answer.removed)}` };
  return { state: "good", text: `${name} done` };
}
