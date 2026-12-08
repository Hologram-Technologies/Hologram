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
import { SEATS, joinLabels, scaleLabels, sleepLabels } from "./fleet.mjs";

const refuse = (code, message, extra = {}) => { throw Object.assign(new Error(message), { code, ...extra }); };
const SHA256 = /^[0-9a-f]{64}$/;
const TOKEN = /^[A-Za-z0-9]{24,128}$/;
const text = (v) => typeof v === "string" && v.length > 0 && v.length <= 256;

/** A new cluster record for `owner`'s machines started from the node image whose disk has `image` (sha256). */
export function clusterOf({ owner, image }) {
  if (!text(owner)) refuse("cluster.owner", "a cluster names the person it belongs to");
  if (!SHA256.test(image ?? "")) refuse("cluster.image", "a cluster names its node image by the sha256 of its disk");
  return Object.freeze({ schema: "holospace/cluster/1", owner, image, pools: Object.freeze([DEFAULT_POOL]), nodes: Object.freeze([]) });
}

const POOL = /^[a-z0-9]([-a-z0-9]{0,30}[a-z0-9])?$/;
/** The pool every cluster has: its server's, and any node's that names no other. */
const DEFAULT_POOL = Object.freeze({ name: "default", min: 1, max: SEATS, spot: false });
const poolsOf = (cluster) => (Array.isArray(cluster?.pools) ? cluster.pools : [DEFAULT_POOL]);
/** The pool named `name`, or a refusal. */
export const poolOf = (cluster, name = "default") => poolsOf(cluster).find((p) => p.name === name) ?? refuse("cluster.pool", `this cluster has no pool named ${String(name).slice(0, 40)}`);
/** How many nodes `name` holds. */
export const poolSize = (cluster, name = "default") => nodesOf(cluster).filter((n) => (n.pool ?? "default") === name).length;

/**
 * The record with a pool added or its bounds changed: { name, min, max, spot }. A pool is a set of nodes the person
 * bounds: no fewer than `min`, no more than `max`. `spot` marks nodes that may be taken back when the device is
 * short of memory; it is fixed when the pool is made. Bounds that the pool's nodes already break are refused.
 */
export function withPool(cluster, { name, min, max, spot = false }) {
  if (!POOL.test(name ?? "")) refuse("cluster.pool", "a pool's name is lower-case letters, digits and hyphens, at most 32");
  if (![min, max].every(Number.isSafeInteger) || min < 0 || max < min || max > SEATS) refuse("cluster.pool", `a pool holds from 0 to ${SEATS} nodes, its smallest size no more than its largest`);
  if (typeof spot !== "boolean") refuse("cluster.pool", "a pool is spot or it is not");
  const was = poolsOf(cluster).find((p) => p.name === name);
  if (was && was.spot !== spot) refuse("cluster.pool", "a pool's kind is fixed when it is made");
  if (name === "default" && min < 1) refuse("cluster.pool", "the default pool holds the server");
  const size = poolSize(cluster, name);
  if (size > max || (was && size > 0 && size < min)) refuse("cluster.pool", `pool ${name} has ${size} nodes, outside those bounds`);
  const pool = Object.freeze({ name, min, max, spot });
  return Object.freeze({ ...cluster, pools: Object.freeze([...poolsOf(cluster).filter((p) => p.name !== name), pool]) });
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
  const pool = poolOf(cluster, machine.pool ?? "default").name;
  if (machine.role === "server" && pool !== "default") refuse("cluster.pool", "the server is of the default pool");
  const node = Object.freeze({ id: machine.id, seat, role: machine.role, name: `node-${seat}`, address: `10.0.3.${seat}`, pool });
  return Object.freeze({ ...cluster, pools: poolsOf(cluster), nodes: Object.freeze([...nodes, node]) });
}

/**
 * The record with one more node in `machine.pool`, after the fleet kernel's `scale` word and then its `join` word
 * say yes. `facts` is { quota }: the quota word's answer for one more machine. Throws `fleet.scale` (bound, quota)
 * or `fleet.join`, by name. This is what an autoscaler's request to grow a pool goes through.
 */
export async function grow(fleet, cluster, machine, facts = {}) {
  const pool = poolOf(cluster, machine?.pool ?? "default");
  await fleet.demand("scale", scaleLabels({ change: "grow", pool: { ...pool, size: poolSize(cluster, pool.name) }, quota: facts.quota, node: null, pressure: false }));
  return join(fleet, cluster, { ...machine, role: "agent" });
}

/**
 * The record without the node at `seat`, after the `scale` word says yes. `facts` is { workloads, pressure }: the
 * count of the node's Pods that no DaemonSet owns, read from the cluster just now (left out, the node is taken as
 * busy), and whether the device is short of memory. Throws `fleet.scale` (bound, node, server, busy), by name.
 * This is what an autoscaler's request to remove a node goes through; a person removing a lost node uses `leave`.
 */
export async function shrink(fleet, cluster, seat, facts = {}) {
  const node = nodesOf(cluster).find((n) => n.seat === seat) ?? null;
  const pool = poolOf(cluster, node?.pool ?? "default");
  await fleet.demand("scale", scaleLabels({ change: "shrink", pool: { ...pool, size: poolSize(cluster, pool.name) }, quota: "admit", node: node && { role: node.role, workloads: facts.workloads }, pressure: facts.pressure }));
  return leave(cluster, seat);
}

/**
 * Asked before a machine's running state is kept so it can wake later: the fleet kernel's `sleep` word. `machine` is
 * { id, owner }; `facts` is { quota }, the quota word's answer for the state's size. A machine that is a node of
 * `cluster` is asked with its pool, so a spot node's state is never kept: it comes back as a new node or not at all.
 * Gives true, or throws `fleet.sleep` (owner, spot, quota), by name. It keeps nothing itself: the host does, on a yes.
 */
export async function maySleep(fleet, cluster, machine, facts = {}) {
  const node = cluster ? nodesOf(cluster).find((n) => n.id === machine?.id) ?? null : null;
  const pool = node ? poolOf(cluster, node.pool ?? "default") : null;
  await fleet.demand("sleep", sleepLabels({ machine, owner: cluster?.owner ?? facts.owner, pool, quota: facts.quota }));
  return true;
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
  // A node of a named pool carries the pool's name (checked when the pool was made), so the autoscaler knows its nodes.
  const pool = (node.pool ?? "default") === "default" ? "" : ` ${poolOf(cluster, node.pool).name}`;
  const command = node.role === "server" ? `holo-node ${node.seat} server ${token}` : `holo-node ${node.seat} agent ${server.seat} ${token}${pool}`;
  return { link: { seat: node.seat }, command };
}

/** A fresh token for a cluster, from the platform's random source. */
export function newToken(random = (bytes) => globalThis.crypto.getRandomValues(bytes)) {
  return Array.from(random(new Uint8Array(24)), (b) => b.toString(16).padStart(2, "0")).join("");
}
