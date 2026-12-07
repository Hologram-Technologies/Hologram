// A cluster of one person's own machines (docs/COMPUTE-KUBERNETES-PHASE-B.md): the record of which machines are its
// nodes, and the acts that change it.
//
// The Kubernetes is upstream's (k3s, unmodified) inside the pinned node image; nothing here schedules, heals or
// routes. This module keeps the record, asks the fleet kernel's `join` word before a machine becomes a node, and
// writes the one command the node image runs to join (`holo-node`, shell/machine/alpine-node). It decides nothing:
// a refusal is the kernel's, thrown as `fleet.join` with the answer that names it.
//
// The nodes share one link (hologram-hv's `--link DIR --seat N`): each machine is still a process of its own with
// its own NAT and allow-list, and the link carries only what the engine's model lets onto it. A node's place on the
// link is its seat, 1 to 32; seat n is 10.0.3.n. The record never holds the cluster's token: it is a secret, handed
// to `nodeCommand` at the moment a node is started and kept by whoever keeps the person's secrets.
import { SEATS, joinLabels } from "./fleet.mjs";

const refuse = (code, message, extra = {}) => { throw Object.assign(new Error(message), { code, ...extra }); };
const SHA256 = /^[0-9a-f]{64}$/;
const TOKEN = /^[A-Za-z0-9]{24,128}$/;
const text = (v) => typeof v === "string" && v.length > 0 && v.length <= 256;

/** A new cluster record for `owner`'s machines started from the node image whose disk has `image` (sha256). */
export function clusterOf({ owner, image }) {
  if (!text(owner)) refuse("cluster.owner", "a cluster names the person it belongs to");
  if (!SHA256.test(image ?? "")) refuse("cluster.image", "a cluster names its node image by the sha256 of its disk");
  return Object.freeze({ schema: "holospace/cluster/1", owner, image, nodes: Object.freeze([]) });
}

const nodesOf = (cluster) => (Array.isArray(cluster?.nodes) ? cluster.nodes : refuse("cluster.record", "not a cluster record"));
/** The cluster's server node, or null while it has none. */
export const serverOf = (cluster) => nodesOf(cluster).find((n) => n.role === "server") ?? null;
/** The lowest seat no node holds, or null when the link is full. */
export function freeSeat(cluster) {
  const held = new Set(nodesOf(cluster).map((n) => n.seat));
  for (let s = 1; s <= SEATS; s++) if (!held.has(s)) return s;
  return null;
}

/**
 * The record with `machine` as a node, after the fleet kernel's `join` word says yes. `machine` is { id, owner,
 * image, role, seat? }: the machine's id, its person, the sha256 of the disk it was started from, "server" or
 * "agent", and the seat asked for (the lowest free one when left out). `fleet` is fleetKernel(kernels).
 * Throws `fleet.join` with the kernel's answer (owner, image, seat, role, invalid) when it may not.
 */
export async function join(fleet, cluster, machine) {
  const nodes = nodesOf(cluster);
  if (!text(machine?.id)) refuse("cluster.machine", "a node is a machine named by its id");
  if (nodes.some((n) => n.id === machine.id)) refuse("cluster.machine", `machine ${machine.id} is already a node of this cluster`);
  const seat = machine.seat ?? freeSeat(cluster) ?? SEATS + 1;
  await fleet.demand("join", joinLabels({ ...machine, seat }, { owner: cluster.owner, image: cluster.image, seats: nodes.map((n) => n.seat), server: serverOf(cluster) !== null }));
  const node = Object.freeze({ id: machine.id, seat, role: machine.role, name: `node-${seat}`, address: `10.0.3.${seat}` });
  return Object.freeze({ ...cluster, nodes: Object.freeze([...nodes, node]) });
}

/**
 * The record without the node at `seat`: a node that was lost, or removed. Its seat is free again, so a
 * replacement joins by `join`. The server does not leave while other nodes remain: they would have nothing to join.
 */
export function leave(cluster, seat) {
  const nodes = nodesOf(cluster);
  const node = nodes.find((n) => n.seat === seat) ?? refuse("cluster.node", `no node holds seat ${seat}`);
  if (node.role === "server" && nodes.length > 1) refuse("cluster.server", "the server leaves last");
  return Object.freeze({ ...cluster, nodes: Object.freeze(nodes.filter((n) => n !== node)) });
}

/**
 * What to start a node's machine with and run in it: { link: { seat }, command }. The command is the node image's
 * own `holo-node`, with the cluster's `token` (24 to 128 letters and digits, the person's secret). Every word of it
 * is a number, a fixed word or the token, so nothing in it is read by a shell as anything else.
 */
export function nodeCommand(cluster, seat, token) {
  const node = nodesOf(cluster).find((n) => n.seat === seat) ?? refuse("cluster.node", `no node holds seat ${seat}`);
  if (!TOKEN.test(token ?? "")) refuse("cluster.token", "a cluster's token is 24 to 128 letters and digits");
  const server = serverOf(cluster) ?? refuse("cluster.server", "a cluster has its server before any other node");
  const command = node.role === "server" ? `holo-node ${node.seat} server ${token}` : `holo-node ${node.seat} agent ${server.seat} ${token}`;
  return { link: { seat: node.seat }, command };
}

/** A fresh token for a cluster, from the platform's random source. */
export function newToken(random = (bytes) => globalThis.crypto.getRandomValues(bytes)) {
  return Array.from(random(new Uint8Array(24)), (b) => b.toString(16).padStart(2, "0")).join("");
}
