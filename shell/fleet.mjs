// The fleet kernel's words, as machines and clusters ask them (docs/prompts/COMPUTE-KUBERNETES-PROMPT.md, 6.8).
//
// Each word is one request line: the word's fields in order, each one of the values the kernel admits. The labels
// here are the host's: this module computes each from numbers, addresses and image references, in JavaScript,
// unproved, and reads the kernel's one-word answer. It decides nothing. A fact that is missing or malformed is not
// guessed: its label is "?", the kernel answers `invalid`, and every caller here treats that as a refusal. A kernel
// that cannot be asked is a refusal too.
//
// `profile` and `outbound` are specified in docs/LINUX-DESKTOP-EXPLORATION.md ("Shared with the Compute and
// Kubernetes brief"); `outbound` is that document's `egress`, named apart from the agent kernel's egress (HK-23).

import { kappa } from "./hash.mjs";

export const FIELDS = Object.freeze({
  profile: ["engine", "processors", "memory", "disk"],
  outbound: ["name", "address", "port", "transport"],
  quota: ["machines", "memory", "storage"],
  pull: ["registry", "digest", "mirror", "route"],
  workload: ["privileged", "host", "capabilities", "grant"],
  share: ["to", "holds", "origin", "grant"],
  join: ["owner", "image", "seat", "role", "cluster"],
  scale: ["change", "bound", "quota", "node", "pool", "pressure"],
  sleep: ["holder", "pool", "storage"],
  size: ["memory", "processors", "use", "pressure"],
  attach: ["holder", "use", "place"],
  cores: ["size", "processors", "engine"],
  container: ["device", "specification", "admission", "checks", "user", "reach", "room"],
});

/** What each word answers when the act may go ahead. Anything else is a refusal named by the answer. */
export const GO = Object.freeze({ profile: ["admit"], outbound: ["connect"], quota: ["admit"], pull: ["mirror", "registry", "extension"], workload: ["admit"], share: ["share"], join: ["join"], scale: ["scale"], sleep: ["sleep"], size: ["tiny", "small", "medium", "large"], attach: ["attach"], cores: ["one", "two", "four", "eight", "twelve"], container: ["start"] });

const WORD = /^[a-z]+$/;
const refuse = (code, message, extra = {}) => { throw Object.assign(new Error(message), { code, ...extra }); };
const count = (n) => Number.isSafeInteger(n) && n >= 0;

/** The request line for `word` from `labels` ({ field: value }). */
export function lineOf(word, labels) {
  const fields = FIELDS[word] ?? refuse("fleet.word", `${JSON.stringify(word)} is not a word of the fleet kernel`);
  return fields.map((name) => (typeof labels?.[name] === "string" && WORD.test(labels[name]) ? labels[name] : "?")).join(" ");
}

/**
 * profile's labels. `want` is the machine asked for ({ engine, processors, memoryMiB, diskMiB }); `bounds` is what
 * this device and engine give ({ processors, memoryMiB, diskMiB }): the device's processors, the engine's memory
 * ceiling here, and the storage budget for one disk.
 */
export function profileLabels(want, bounds) {
  const ok = count(want?.processors) && want.processors >= 1 && count(bounds?.processors) && bounds.processors >= 1;
  return {
    engine: want?.engine === "tab" || want?.engine === "native" ? want.engine : "?",
    processors: !ok ? "?" : want.processors > bounds.processors ? "over" : want.processors === 1 ? "one" : "more",
    memory: count(want?.memoryMiB) && want.memoryMiB >= 1 && count(bounds?.memoryMiB) ? (want.memoryMiB <= bounds.memoryMiB ? "within" : "over") : "?",
    disk: count(want?.diskMiB) && want.diskMiB >= 1 && count(bounds?.diskMiB) ? (want.diskMiB <= bounds.diskMiB ? "within" : "over") : "?",
  };
}

const v4 = (text) => {
  const parts = typeof text === "string" ? text.split(".") : [];
  if (parts.length !== 4 || !parts.every((p) => /^(0|[1-9]\d{0,2})$/.test(p) && Number(p) <= 255)) return null;
  return parts.map(Number);
};

/**
 * The class of an address a name resolved to: "public", "private", "loopback", "link", or "?" for anything that is
 * not an address this reads. IPv4 in full. IPv6: loopback (::1), link-local (fe80::/10), unique local (fc00::/7) and
 * IPv4-mapped (::ffff:a.b.c.d, classed as its IPv4) are read; the unspecified address, multicast and anything
 * malformed are "?", which the kernel refuses.
 */
export function addressClass(text) {
  const a = v4(text);
  if (a) {
    if (a[0] === 127) return "loopback";
    if (a[0] === 169 && a[1] === 254) return "link";
    if (a[0] === 10 || (a[0] === 172 && a[1] >= 16 && a[1] <= 31) || (a[0] === 192 && a[1] === 168) || (a[0] === 100 && a[1] >= 64 && a[1] <= 127)) return "private";
    if (a[0] === 0 || a[0] >= 224) return "?";
    return "public";
  }
  if (typeof text !== "string" || !/^[0-9a-f:.]+$/i.test(text) || !text.includes(":")) return "?";
  const lower = text.toLowerCase();
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(lower);
  if (mapped) return addressClass(mapped[1]);
  if (lower.includes(".") || (lower.match(/::/g) ?? []).length > 1) return "?";
  const [head, tail = null] = lower.split("::");
  const left = head ? head.split(":") : [];
  const right = tail === null ? [] : tail ? tail.split(":") : [];
  const groups = tail === null ? left : [...left, ...Array(8 - left.length - right.length).fill("0"), ...right];
  if (groups.length !== 8 || left.length + right.length > (tail === null ? 8 : 7) || !groups.every((g) => /^[0-9a-f]{1,4}$/.test(g))) return "?";
  const n = groups.map((g) => parseInt(g, 16));
  if (n.every((g) => g === 0)) return "?";
  if (n.slice(0, 7).every((g) => g === 0) && n[7] === 1) return "loopback";
  if ((n[0] & 0xffc0) === 0xfe80) return "link";
  if ((n[0] & 0xfe00) === 0xfc00) return "private";
  if ((n[0] & 0xff00) === 0xff00) return "?";
  return "public";
}

/** outbound's labels. `to` is { name, address, port, transport }; `listed` is the machine's list of names, compared whole and lower-cased. */
export function outboundLabels(to, listed) {
  const name = typeof to?.name === "string" ? to.name.toLowerCase().replace(/\.$/, "") : null;
  const list = listed instanceof Set ? listed : new Set(Array.isArray(listed) ? listed : []);
  return {
    name: name && /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/.test(name) ? (list.has(name) ? "listed" : "unlisted") : "?",
    address: addressClass(to?.address),
    port: count(to?.port) && to.port >= 1 && to.port <= 65535 ? (to.port === 443 ? "https" : "other") : "?",
    transport: to?.transport === "tcp" || to?.transport === "udp" ? to.transport : "?",
  };
}

/** quota's labels. `after` is what there would be with one more machine; `budget` is what the engine and device allow. */
export function quotaLabels(after, budget) {
  const room = (a, b) => (count(a) && count(b) ? (a <= b ? "room" : "full") : "?");
  return { machines: room(after?.machines, budget?.machines), memory: room(after?.memoryMiB, budget?.memoryMiB), storage: room(after?.storageMiB, budget?.storageMiB) };
}

/**
 * An OCI image reference, read as upstream writes it: [registry/]repository[:tag][@sha256:<64 hex>]. A first segment
 * is a registry when it has a dot or a colon or is "localhost"; with none, the registry is docker.io and a
 * single-segment repository is under library/, as upstream's clients resolve it. Gives { registry, repository, tag,
 * digest } or null for anything that is not a reference.
 */
export function imageReference(text) {
  if (typeof text !== "string" || !text || /\s/.test(text) || text.length > 512) return null;
  const at = text.indexOf("@");
  const digest = at < 0 ? null : text.slice(at + 1);
  if (digest !== null && !/^sha256:[0-9a-f]{64}$/.test(digest)) return null;
  let rest = at < 0 ? text : text.slice(0, at);
  const slash = rest.lastIndexOf("/");
  const colon = rest.lastIndexOf(":");
  let tag = null;
  if (colon > slash) { tag = rest.slice(colon + 1); rest = rest.slice(0, colon); if (!/^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$/.test(tag)) return null; }
  const parts = rest.split("/");
  let registry = "docker.io";
  if (parts.length > 1 && (parts[0].includes(".") || parts[0].includes(":") || parts[0] === "localhost")) registry = parts.shift().toLowerCase();
  else if (parts.length === 1) parts.unshift("library");
  if (!parts.length || !parts.every((p) => /^[a-z0-9]+((\.|_|__|-+)[a-z0-9]+)*$/.test(p))) return null;
  return { registry, repository: parts.join("/"), tag, digest };
}

/**
 * pull's labels. `ref` is an image reference's text; `registries` the cluster's list; `mirrorHas(digest)` whether
 * the mirror holds those bytes; `route(registry)` gives "direct", "extension" or "none".
 */
export function pullLabels(ref, { registries, mirrorHas, route }) {
  const image = imageReference(ref);
  const list = registries instanceof Set ? registries : new Set(Array.isArray(registries) ? registries : []);
  if (!image) return { registry: "?", digest: "?", mirror: "?", route: "?" };
  const how = typeof route === "function" ? route(image.registry) : null;
  return {
    registry: list.has(image.registry) ? "listed" : "unlisted",
    digest: image.digest ? "pinned" : "floating",
    mirror: image.digest && typeof mirrorHas === "function" && mirrorHas(image.digest) === true ? "has" : "lacks",
    route: how === "direct" || how === "extension" || how === "none" ? how : "?",
  };
}

/** The capabilities containerd gives a container by default (its `defaultUnixCaps`); asking for any other is "added". */
export const DEFAULT_CAPABILITIES = Object.freeze(["CHOWN", "DAC_OVERRIDE", "FSETID", "FOWNER", "MKNOD", "NET_RAW", "SETGID", "SETUID", "SETFCAP", "SETPCAP", "NET_BIND_SERVICE", "SYS_CHROOT", "KILL", "AUDIT_WRITE"]);

/**
 * workload's labels, for one container of a Pod. `pod` is the Pod's spec as the Kubernetes API gives it and
 * `container` one entry of its containers, initContainers or ephemeralContainers; `grant` is "none", "system" (the
 * pinned node image ships this workload) or "person" (the person granted it by name). Read, in the Pod's own
 * fields: securityContext.privileged; hostNetwork, hostPID, hostIPC and hostPort; a hostPath volume the container
 * mounts; securityContext.capabilities.add. A spec that is not an object, or a field of the wrong type, is "?".
 */
export function workloadLabels(pod, container, grant) {
  const object = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
  const flag = (v) => v === undefined || v === null || typeof v === "boolean";
  const list = (v) => v === undefined || v === null || Array.isArray(v);
  const bad = { privileged: "?", host: "?", capabilities: "?", grant: "?" };
  if (!object(pod) || !object(container)) return bad;
  const sc = container.securityContext ?? {};
  const caps = sc.capabilities ?? {};
  if (!object(sc) || !object(caps) || !flag(sc.privileged) || !list(caps.add) || !list(pod.volumes) || !list(container.volumeMounts) || !list(container.ports)) return bad;
  if (![pod.hostNetwork, pod.hostPID, pod.hostIPC].every(flag)) return bad;
  const add = caps.add ?? [];
  if (!add.every((c) => typeof c === "string")) return bad;
  const volumes = pod.volumes ?? [];
  const mounts = container.volumeMounts ?? [];
  const ports = container.ports ?? [];
  if (![...volumes, ...mounts, ...ports].every(object)) return bad;
  const hostPaths = new Set(volumes.filter((v) => v.hostPath !== undefined && v.hostPath !== null).map((v) => v.name));
  const namespace = pod.hostNetwork === true || pod.hostPID === true || pod.hostIPC === true || ports.some((p) => p.hostPort !== undefined && p.hostPort !== null && p.hostPort !== 0);
  const plain = (c) => c.toUpperCase().replace(/^CAP_/, "");
  return {
    privileged: sc.privileged === true ? "yes" : "no",
    host: namespace ? "namespace" : mounts.some((m) => hostPaths.has(m.name)) ? "path" : "none",
    capabilities: add.every((c) => DEFAULT_CAPABILITIES.includes(plain(c))) ? "default" : "added",
    grant: grant === "none" || grant === "system" || grant === "person" ? grant : "?",
  };
}

/**
 * share's labels. `what` is { to: "self" | "other", holds: "recipe" | "memory", origin: "clean" | "used", approved }.
 * `origin` is "clean" only when the caller recorded, at the snapshot, that the machine was built unattended from
 * public images with no Secret and no input from a person; a missing or unknown origin is "used", the safe side.
 */
export function shareLabels(what) {
  return {
    to: what?.to === "self" || what?.to === "other" ? what.to : "?",
    holds: what?.holds === "recipe" || what?.holds === "memory" ? what.holds : "?",
    origin: what?.origin === "clean" ? "clean" : "used",
    grant: what?.approved === true ? "yes" : "no",
  };
}

/** The places a cluster's link has: hologram-hv's seats, 1 to 32 (its model's `hvLinkSeat`). */
export const SEATS = 32;

/**
 * join's labels. `machine` is { owner, image, seat, role }: the person it belongs to, the sha256 of the disk it was
 * started from, the place asked for and "server" or "agent". `cluster` is { owner, image, seats, server }: its
 * person, the pinned node image's sha256, the places held (an array of numbers) and whether it has its server.
 * An owner or an image that is missing on either side is "?", never a match.
 */
export function joinLabels(machine, cluster) {
  const text = (v) => typeof v === "string" && v.length > 0;
  const seats = Array.isArray(cluster?.seats) && cluster.seats.every(Number.isSafeInteger) ? cluster.seats : null;
  const seat = machine?.seat;
  return {
    owner: text(machine?.owner) && text(cluster?.owner) ? (machine.owner === cluster.owner ? "same" : "other") : "?",
    image: /^[0-9a-f]{64}$/.test(cluster?.image ?? "") && text(machine?.image) ? (machine.image === cluster.image ? "node" : "other") : "?",
    seat: !seats || !Number.isSafeInteger(seat) ? "?" : seat < 1 || seat > SEATS ? "none" : seats.includes(seat) ? "taken" : "free",
    role: machine?.role === "server" || machine?.role === "agent" ? machine.role : "?",
    cluster: typeof cluster?.server === "boolean" ? (cluster.server ? "formed" : "new") : "?",
  };
}

/**
 * What each size the `size` word names gives a machine. The numbers are the host's; the choice among them is the
 * kernel's. The engine holds up to 32 GiB (hologram-hv layout::MAX_RAM, since hologram-compute ba4de9b7): the first
 * 3 GiB below the device window (layout::LOW_RAM), the rest from 4 GiB up (layout::HIGH_RAM). So medium and large ask
 * for more than 3072 MiB, which an engine older than that commit gives as 3072 without saying so. The size word gives
 * medium only from a device with 16 GB and large only from 32 GB, so no size is more than a quarter of the device's
 * memory. A machine that slept wakes with the memory it slept with (the sleep's record says it), so a larger size
 * reaches only a machine started fresh. The processors here are the most each size is given: how many of them a machine gets on a device is the
 * kernel's `cores` word's answer (`sizeFor`), from the device's own processors and what the engine holds.
 */
export const SIZES = Object.freeze({
  tiny: Object.freeze({ processors: 1, memoryMiB: 1024 }),
  small: Object.freeze({ processors: 2, memoryMiB: 2048 }),
  medium: Object.freeze({ processors: 4, memoryMiB: 4096 }),
  large: Object.freeze({ processors: 4, memoryMiB: 8192 }),
});

/**
 * size's labels, from the device a machine would run on. `what` is { memoryGiB, processors, use, pressure }: the
 * device's memory and processors as the host read them, what the machine is for ("desktop", "node" or "both"), and
 * whether the device is short of memory now. A fact that was not read is taken on the small side: memory not known
 * is "low" and processors not known are "few", so a device that tells nothing is never given a large machine.
 * A browser tells little: where it gives memory at all it stops at 8 GB, so a tab reads at most "mid".
 */
export function sizeLabels(what) {
  const g = what?.memoryGiB, n = what?.processors;
  const known = (v) => typeof v === "number" && Number.isFinite(v) && v > 0;
  return {
    memory: !known(g) || g < 8 ? "low" : g < 16 ? "mid" : g < 32 ? "high" : "top",
    processors: !known(n) || n <= 2 ? "few" : n < 8 ? "some" : "many",
    use: what?.use === "desktop" || what?.use === "node" || what?.use === "both" ? what.use : "?",
    pressure: what?.pressure === true ? "memory" : "none",
  };
}

/**
 * attach's labels, for a volume that would be given to a machine as its second disk. `what` is { volume: { held },
 * machine: { owner }, owner, node }: whether a machine holds the volume now; the machine and the person the volume's
 * cluster belongs to; and whether the machine is a node of that cluster. A fact not given is taken as the refusal's
 * side: a volume not known to be free is held, and a machine not known to be a node is outside.
 */
export function attachLabels(what) {
  const same = typeof what?.owner === "string" && what.owner.length > 0 && what?.machine?.owner === what.owner;
  return { holder: same ? "same" : "other", use: what?.volume?.held === false ? "free" : "held", place: what?.node === true ? "node" : "outside" };
}

/**
 * sleep's labels, for a machine whose running state would be kept. `what` is { machine: { owner }, owner, pool,
 * quota }: the machine and the person asking; the pool of the machine's node as { spot }, or null when it is no node;
 * and the quota word's answer for the state's size ("admit" is room; anything else, or none given, is full).
 */
export function sleepLabels(what) {
  const same = typeof what?.owner === "string" && what.owner.length > 0 && what?.machine?.owner === what.owner;
  const pool = what?.pool;
  return {
    holder: same ? "same" : "other",
    pool: pool === null || pool === undefined ? "none" : typeof pool.spot === "boolean" ? (pool.spot ? "spot" : "standard") : "?",
    storage: what?.quota === "admit" ? "room" : "full",
  };
}

/**
 * scale's labels, for a pool changing by one node. `what` is { change: "grow" | "shrink", pool: { min, max, spot,
 * size }, quota, node, pressure }: the pool's bounds, kind and size now; the quota word's answer for one more
 * machine ("admit" is room; anything else, or none given, is full, the safe side); the node that would go, as
 * { role, workloads } with `workloads` the count of its Pods that no DaemonSet owns, or null when none is named;
 * and whether the device is short of memory now (anything but false is taken as short only for `true`).
 * A count that was not read is never idle: a node whose workloads are unknown is "busy".
 */
export function scaleLabels(what) {
  const p = what?.pool;
  const sized = count(p?.min) && count(p?.max) && count(p?.size) && p.min <= p.max;
  const change = what?.change === "grow" || what?.change === "shrink" ? what.change : "?";
  const after = change === "grow" ? p?.size + 1 : p?.size - 1;
  const node = what?.node;
  return {
    change,
    bound: !sized || change === "?" ? "?" : after >= p.min && after <= p.max ? "within" : "over",
    quota: what?.quota === "admit" ? "room" : "full",
    node: node === null || node === undefined ? "none" : node.role === "server" ? "server" : node.role !== "agent" ? "?" : node.workloads === 0 ? "idle" : "busy",
    pool: typeof p?.spot === "boolean" ? (p.spot ? "spot" : "standard") : "?",
    pressure: what?.pressure === true ? "memory" : "none",
  };
}

/**
 * An asker over the opened kernels (`kernels.profile.decide(line)` and the like). Gives:
 *   ask(word, labels)     the kernel's answer word, "invalid" included; "invalid" when the kernel cannot be asked
 *   demand(word, labels)  the answer when it is one of GO[word]; otherwise throws `fleet.<word>` with `answer` (the
 *                         refusal's name) and `line`
 */
/**
 * The size a machine is given on this device: { name, processors, memoryMiB }, chosen by the fleet kernel's `size`
 * word from `device` ({ memoryGiB, processors, pressure }) and `use`, with its processors from the `cores` word (the
 * device's, its hypervisor's measured limit, and the size it gives when not short of memory). No person picks either. The
 * answer is still put to `profile` and `quota` by whoever makes the machine. Throws `fleet.size` when the word
 * cannot answer.
 */
export async function sizeFor(fleet, device, use) {
  const name = await fleet.demand("size", sizeLabels({ ...device, use }));
  // Being short of memory now makes the machine smaller in memory; it is no reason to give it fewer processors, which
  // cost the device nothing while they rest. So `cores` is asked with the size this device gives when it is not short.
  const roomy = device?.pressure === true ? await fleet.demand("size", sizeLabels({ ...device, pressure: false, use })) : name;
  const given = await fleet.demand("cores", coresLabels({ size: roomy, processors: device?.processors, engine: engineHolds(device) }));
  return Object.freeze({ name, ...SIZES[name], processors: CORES[given] });
}

/** The number each answer of the `cores` word names. */
export const CORES = Object.freeze({ one: 1, two: 2, four: 4, eight: 8, twelve: 12 });

/**
 * The most processors the engine is measured to hold for one machine, by the hypervisor it runs on, as the `cores`
 * word's label. A fact of the engine, not a choice. Windows' hypervisor (WHP), read on a 24-processor computer,
 * 2026-12-09: machines of 8 and of 12 processors each booted cold, slept and woke twice with every processor back,
 * and 12 threads did 2.58 times the work of 4 (8 threads: 1.74). Above four is not yet read on KVM or on macOS, nor
 * on a phone, so every other host reads "four".
 */
export const ENGINE_HOLDS = Object.freeze({ whp: "twelve" });

/**
 * What the engine holds on this device. The app's own word for its hypervisor (`device.hypervisor`) when it gives
 * one; else Windows is read from the browser's name for the system, since the app's engine there runs on WHP alone.
 * Anything not known reads "four".
 */
export function engineHolds(device, nav = globalThis.navigator) {
  const told = typeof device?.hypervisor === "string" ? device.hypervisor.toLowerCase() : null;
  const on = told ?? (/Windows/i.test(`${nav?.userAgentData?.platform ?? ""} ${nav?.userAgent ?? ""}`) ? "whp" : null);
  return Object.hasOwn(ENGINE_HOLDS, on ?? "") ? ENGINE_HOLDS[on] : "four";
}

/**
 * cores' labels. `what` is { size, processors, engine }: the size word's answer, the device's logical processors as
 * the host read them, and what the engine holds. A count that was not read, or is no whole number, is "few", and an
 * engine fact that is not one the word knows is "four": what was not read is taken on the small side.
 */
export function coresLabels(what) {
  const n = what?.processors;
  const known = Number.isSafeInteger(n) && n > 0;
  return {
    size: GO.size.includes(what?.size) ? what.size : "?",
    processors: !known || n <= 3 ? "few" : n < 8 ? "some" : n < 16 ? "many" : n < 24 ? "more" : "most",
    engine: what?.engine === "eight" || what?.engine === "twelve" ? what.engine : "four",
  };
}

/**
 * The words whose answer admits an app with a container, each with its go answers. This table is the only thing that
 * makes an answer an admission: a caller cannot say what counts. It is empty: the word that admits an app whose
 * record names a container specification is not registered yet, so until it is, nothing is admitted and no
 * container starts through `containerAsk`.
 */
export const ADMITS = Object.freeze({});

/**
 * container's labels: the pure labelling. Callers that start a container do not use this; they use `containerAsk`,
 * which computes every fact here itself. `what` is { device, held, verified, admission, workload, pull, rootMapped,
 * reach, room }:
 * - `device`: where Hologram runs, "computer", "tab" or "phone";
 * - `held`, `verified`: whether the host holds the specification's bytes, and whether they hash to the address in
 *   the app's record;
 * - `admission`: { word, answer }, the answer of a word in `ADMITS`, asked on exactly that address. Nothing the host
 *   keeps on its own stands in for it, and an agent's call cannot give it;
 * - `workload`, `pull`: those two words' answers, judged by this module's `GO`;
 * - `rootMapped`: whether root inside the container is an ordinary user's range in the apps machine;
 * - `reach`: one boolean per name the specification asks to reach, true when that name is on the person's own list
 *   of named hosts as the outbound word judges it. Never the specification's own list, which would always agree;
 * - `room`: whether the apps machine's budget has room.
 * What was not read is taken on the safe side: not held, not admitted, not asked, root, no room. A device or a reach
 * that is not one the word knows is "?".
 */
export function containerLabels(what) {
  const reach = what?.reach;
  const adm = what?.admission;
  const went = (word, answer) => typeof answer === "string" && GO[word].includes(answer);
  const asked = (answer) => typeof answer === "string" && WORD.test(answer);
  const admits = typeof adm?.word === "string" && Object.hasOwn(ADMITS, adm.word) ? ADMITS[adm.word] : [];
  return {
    device: what?.device === "computer" || what?.device === "tab" || what?.device === "phone" ? what.device : "?",
    specification: what?.held !== true ? "absent" : what?.verified === true ? "held" : "unverified",
    admission: typeof adm?.answer === "string" && admits.includes(adm.answer) ? "admitted" : "none",
    checks: !asked(what?.workload) || !asked(what?.pull) ? "unasked" : went("workload", what.workload) && went("pull", what.pull) ? "went" : "refused",
    user: what?.rootMapped === true ? "mapped" : "root",
    reach: !Array.isArray(reach) || !reach.every((r) => typeof r === "boolean") ? "?" : reach.length === 0 ? "none" : reach.every(Boolean) ? "listed" : "unlisted",
    room: what?.room === true ? "fits" : "full",
  };
}

const LABEL = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;
const ENV = /^[A-Za-z_][A-Za-z0-9_]*$/;
/** A name a container may ask to reach: a host name in lowercase ASCII letters, digits, hyphens and dots, at most 253 long. */
const HOSTNAME = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/;
/** The most entries a specification may have in each of command, args, env, ports and outbound. */
const MOST = 64;

/**
 * The Pod description of an app's container, from its specification (schema `hologram/container/1`): { schema, name,
 * image, command, args, env, ports, memoryMiB, outbound }. The image is named by its digest. This is the only thing
 * the host hands the apps machine for the app (`podman kube play` and k3s read the same description), and it is a
 * function of the specification alone: the same bytes give the same description, and nothing an app's page sends at
 * run time is in it. It writes no field the workload word refuses: never privileged, no host path, port or
 * namespace, no added capability; every capability dropped, no privilege gained, a read-only root, root inside not
 * the machine's (`hostUsers: false`), a memory limit always. A specification with an unknown field, or a field of
 * the wrong type, gives null: it is not started. Each of command, args, env, ports and outbound holds at most 64
 * entries; an outbound entry is a host name in lowercase ASCII, so the card can show no look-alike and no line of
 * text. `memoryMiB` has no upper bound here: whether it fits is the `room` fact's. A value in `env` is not secret: the specification is plain text
 * stored under its address and travels wherever it does, so it must not hold a password or a key. There is no
 * reference form for a secret of the vault, so a container has no governed way to receive one.
 */
export function containerPod(spec) {
  const object = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
  const strings = (v) => v === undefined || (Array.isArray(v) && v.length <= MOST && v.every((x) => typeof x === "string" && x.length <= 4096));
  const names = (v) => v === undefined || (Array.isArray(v) && v.length <= MOST && v.every((x) => typeof x === "string" && x.length <= 253 && HOSTNAME.test(x)) && new Set(v).size === v.length);
  if (!object(spec) || spec.schema !== "hologram/container/1") return null;
  const known = ["schema", "name", "image", "command", "args", "env", "ports", "memoryMiB", "outbound"];
  if (!Object.keys(spec).every((k) => known.includes(k))) return null;
  if (typeof spec.name !== "string" || !LABEL.test(spec.name)) return null;
  const ref = imageReference(spec.image);
  if (!ref || !ref.digest) return null;
  if (!strings(spec.command) || !strings(spec.args) || !names(spec.outbound)) return null;
  const env = spec.env ?? {};
  if (!object(env) || Object.keys(env).length > MOST || !Object.entries(env).every(([k, v]) => ENV.test(k) && typeof v === "string" && v.length <= 4096)) return null;
  const ports = spec.ports ?? [];
  if (!Array.isArray(ports) || ports.length > MOST || !ports.every((p) => Number.isSafeInteger(p) && p >= 1 && p <= 65535) || new Set(ports).size !== ports.length) return null;
  if (!Number.isSafeInteger(spec.memoryMiB) || spec.memoryMiB < 1) return null;
  const container = { name: spec.name, image: spec.image };
  if (spec.command) container.command = [...spec.command];
  if (spec.args) container.args = [...spec.args];
  container.env = Object.keys(env).sort().map((name) => ({ name, value: env[name] }));
  container.ports = [...ports].sort((a, b) => a - b).map((containerPort) => ({ containerPort }));
  container.resources = { limits: { memory: `${spec.memoryMiB}Mi` } };
  container.securityContext = { privileged: false, allowPrivilegeEscalation: false, readOnlyRootFilesystem: true, capabilities: { drop: ["ALL"] } };
  return {
    apiVersion: "v1",
    kind: "Pod",
    metadata: { name: spec.name },
    spec: { hostUsers: false, automountServiceAccountToken: false, enableServiceLinks: false, restartPolicy: "Never", containers: [container] },
  };
}

/**
 * What a person must be shown before admitting an app with this specification: the image, the command, every
 * environment name (never a value: a value is the specification's own text, and nothing in a specification can name
 * a secret of the vault), the command and its arguments kept apart as the specification wrote them, the ports, the memory and the names it asks to reach. Null for a specification
 * `containerPod` would not start.
 */
export function containerCard(spec) {
  if (!containerPod(spec)) return null;
  return {
    name: spec.name,
    image: spec.image,
    command: [...(spec.command ?? [])],
    args: [...(spec.args ?? [])],
    env: Object.keys(spec.env ?? {}).sort(),
    envSecret: false, // the card says so: values are stored in plain text with the specification, never a password or key
    ports: [...(spec.ports ?? [])].sort((x, y) => x - y),
    memoryMiB: spec.memoryMiB,
    outbound: [...(spec.outbound ?? [])].sort(),
  };
}

/**
 * The only way to the container word for a caller that starts a container. It takes the facts a caller cannot
 * compute for it and computes the rest itself, so no answer obtained for another description, and no reach narrower
 * than the specification's, can be supplied. `fleet` is `fleetKernel(...)`; `what` is:
 * - `device`: "computer", "tab" or "phone";
 * - `bytes`: the specification's bytes as the host holds them (a Uint8Array), or nothing when it holds none;
 * - `address`: the specification's address in the app's record (`blake3:<hex>`). The bytes are hashed here;
 * - `admission`: { word, answer }, a word in `ADMITS` and its answer on that address;
 * - `registries`, `mirrorHas`, `route`: what `pullLabels` takes; `listed`: the person's own list of named hosts;
 * - `rootMapped`, `room`: read from the apps machine.
 * Here: the specification is read from the bytes only when they verify; `containerPod` gives the description; the
 * workload word is asked on that description with no grant, and the pull word on its image; each name in the
 * specification's `outbound` is judged against `listed` as the outbound word's name label judges it. Bytes that
 * verify and are not a specification `containerPod` reads are labelled unverified. Gives { answer: "start", pod,
 * line } or throws the refusal, as `demand` does.
 */
export async function containerAsk(fleet, what) {
  const bytes = what?.bytes instanceof Uint8Array ? what.bytes : null;
  let spec = null, pod = null;
  if (bytes && typeof what?.address === "string" && kappa(bytes) === what.address) {
    try { spec = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)); } catch { spec = null; }
    pod = containerPod(spec);
  }
  let workload, pull, reach;
  if (pod) {
    workload = await fleet.ask("workload", workloadLabels(pod.spec, pod.spec.containers[0], "none"));
    pull = await fleet.ask("pull", pullLabels(spec.image, { registries: what.registries, mirrorHas: what.mirrorHas, route: what.route }));
    reach = (spec.outbound ?? []).map((name) => outboundLabels({ name }, what.listed).name === "listed");
  }
  const labels = containerLabels({ device: what?.device, held: bytes !== null, verified: pod !== null, admission: what?.admission, workload, pull, rootMapped: what?.rootMapped, reach: reach ?? [], room: what?.room });
  const answer = await fleet.demand("container", labels);
  return { answer, pod, line: `container ${lineOf("container", labels)}` };
}

export function fleetKernel(kernels) {
  const asker = {
    async ask(word, labels) {
      const line = lineOf(word, labels);
      try { return String(await kernels[word].decide(line)); } catch { return "invalid"; }
    },
    async demand(word, labels, go = GO[word]) {
      const answer = await asker.ask(word, labels);
      if (!go.includes(answer)) refuse(`fleet.${word}`, `the fleet kernel's ${word} word answered ${answer} for ${word} ${lineOf(word, labels)}`, { answer, line: `${word} ${lineOf(word, labels)}` });
      return answer;
    },
  };
  return asker;
}
