// Share: a project shown to someone else by a link (Phase 3 of holo-build-verdant-networking-prompt.md).
//
// The link's fragment (which a browser sends to no server) holds an invite: the label of the project's tree, a name,
// a one-time secret and an expiry. Nothing else: an invite that carries any other field (a relay, a host, a room) is
// refused before anything is contacted, so a link can introduce a person and never steer the one who opens it.
//
// Whoever opens it needs no account and no Prism ID. Their browser makes a key for this one session; the secret proves
// they hold the invite. From the secret both ends derive where they meet on the relay (a topic the relay sees only as
// a hash), the key that seals every message there, and the key that marks a session key as an invite holder's. Each
// signal is then signed by that session key and covers the session description's DTLS fingerprint, as between a
// person's own devices. So the invite is the authority: anyone it is passed to can use it, once, until it expires or is
// revoked. It says nothing of who they are.
//
// The session itself is device-sync.mjs's and the link's, unchanged, with the other end named a guest. So the net
// kernel decides everything a guest gets: `peer` (HK-83) refuses a spent or expired invite and any private or local
// holospace; `serve` (HK-85) gives a guest only what is reachable from the shared tree, read only; `flow` (HK-86)
// judges every frame; and the admission kernel keeps only what is its label.
import { canonical } from "./agent-context.mjs";
import { filesOf, treeLabelOf } from "./agent-branch.mjs";
import { deviceSync } from "./device-sync.mjs";
import { blake3, toHex } from "./hash.mjs";
import { labelOf } from "./store.mjs";

export const SHARE = "holospace/share/1";
/** ttl: how long an invite lasts unless said otherwise; part: characters of a sealed message per relay message. */
export const SHARE_LIMITS = Object.freeze({ ttl: 86_400_000, name: 200, part: 3000 });
const LABEL = /^blake3:[0-9a-f]{64}$/;
const B64U = /^[A-Za-z0-9_-]+$/;
const FIELDS = ["expires", "name", "secret", "tree", "v"];
const enc = new TextEncoder();
const dec = new TextDecoder();
const refuse = (code, message, extra = {}) => { throw Object.assign(new Error(message), { code, ...extra }); };
const toB64u = (bytes) => { let text = ""; for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
const fromB64u = (text) => Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (text.length % 4)) % 4)), (c) => c.charCodeAt(0));
const derived = (purpose, secret) => blake3(enc.encode(`${SHARE}\n${purpose}\n${secret}`));

/** An invite for the tree `tree`, and the fragment that carries it (`#share=...`). */
export function makeInvite({ tree, name = "project", ttl = SHARE_LIMITS.ttl, now = Date.now() }) {
  if (!LABEL.test(tree)) refuse("share.shape", "a share names a tree by its BLAKE3 label");
  const invite = { v: SHARE, tree, name: String(name).slice(0, SHARE_LIMITS.name), secret: toB64u(crypto.getRandomValues(new Uint8Array(32))), expires: now + ttl };
  return { invite, fragment: `share=${toB64u(enc.encode(canonical(invite)))}` };
}

/**
 * The invite a link carries, or a typed refusal: `share.shape` (not an invite), `share.steer` (it carries a field an
 * invite does not have: a link never names where to go), `share.expired`.
 */
export function readInvite(fragment, { now = Date.now() } = {}) {
  const text = String(fragment ?? "").replace(/^#/, "");
  const packed = /(?:^|&)share=([A-Za-z0-9_-]+)(?:&|$)/.exec(text)?.[1] ?? refuse("share.shape", "this link carries no share");
  let invite;
  try { invite = JSON.parse(dec.decode(fromB64u(packed))); } catch { refuse("share.shape", "the share is not readable"); }
  if (invite === null || typeof invite !== "object" || Array.isArray(invite)) refuse("share.shape", "the share is not an invite");
  const extra = Object.keys(invite).filter((key) => !FIELDS.includes(key));
  if (extra.length > 0) refuse("share.steer", `the share carries ${extra.map((k) => JSON.stringify(k)).join(", ")}, which an invite never does: a link does not say where to go`, { fields: extra });
  if (invite.v !== SHARE || !LABEL.test(invite.tree) || typeof invite.name !== "string" || invite.name.length > SHARE_LIMITS.name || typeof invite.secret !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(invite.secret) || !Number.isSafeInteger(invite.expires)) refuse("share.shape", "the share is not an invite");
  if (canonical(invite) !== dec.decode(fromB64u(packed))) refuse("share.shape", "the share is not in its one form");
  if (invite.expires <= now) refuse("share.expired", "this share has expired");
  return Object.freeze(invite);
}

/** What both ends derive from the secret: the invite's id, the relay topic, and the keys that seal and mark. */
export async function keysOf(secret) {
  return {
    id: `blake3:${toHex(derived("id", secret))}`,
    topic: `hs${toHex(derived("topic", secret)).slice(0, 48)}`,
    seal: await crypto.subtle.importKey("raw", derived("seal", secret), "AES-GCM", false, ["encrypt", "decrypt"]),
    mark: await crypto.subtle.importKey("raw", derived("mark", secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]),
  };
}

/**
 * This end's identity for one invite: a session key made here (its private half cannot be read out), marked as an
 * invite holder's with the invite's key. The shape device-sync.mjs takes: { account(), sign(bytes), verify(delegation) }.
 */
export async function inviteIdentity(keys, origin) {
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, false, ["sign", "verify"]);
  const raw = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  const idOf = async (bytes) => `sha256:${[...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
  const key = await idOf(raw);
  const delegation = { app: origin, invite: keys.id, key, sessionKey: toB64u(raw), mark: toB64u(new Uint8Array(await crypto.subtle.sign("HMAC", keys.mark, raw))) };
  return {
    account: () => ({ id: keys.id, key }),
    sign: async (bytes) => ({ signature: toB64u(new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, pair.privateKey, bytes))), delegation }),
    // A session key is an invite holder's when the invite's key marked it: only someone with the secret can have.
    async verify(given) {
      if (given?.invite !== keys.id || typeof given.sessionKey !== "string" || !B64U.test(given.sessionKey) || typeof given.mark !== "string" || !B64U.test(given.mark)) refuse("share.session", "not a session of this invite");
      const theirs = fromB64u(given.sessionKey);
      if (!(await crypto.subtle.verify("HMAC", keys.mark, fromB64u(given.mark), theirs))) refuse("share.session", "the session key was not marked with this invite");
      if ((await idOf(theirs)) !== given.key) refuse("share.session", "the session names another key than its own");
      return { account: keys.id, key: given.key, sessionKey: given.sessionKey };
    },
  };
}

/**
 * The invite's channel over a transport of text messages (`transport(listen) -> { send(text), stop() }`): every value
 * sealed with the invite's key before it leaves, and cut into parts a relay takes. What device-sync.mjs calls a channel.
 */
export function sealedChannel(transport, keys) {
  const seal = async (value) => {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, keys.seal, enc.encode(JSON.stringify(value))));
    const out = new Uint8Array(12 + sealed.length);
    out.set(iv); out.set(sealed, 12);
    return toB64u(out);
  };
  const open = async (text) => {
    const bytes = fromB64u(String(text));
    return JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.subarray(0, 12) }, keys.seal, bytes.subarray(12))));
  };
  return async (listen) => {
    const whole = new Map(); // message id -> { n, parts: Map }
    const inner = await transport((text) => {
      let part;
      try { part = JSON.parse(text); } catch { return; }
      if (typeof part?.m !== "string" || !Number.isSafeInteger(part.i) || !Number.isSafeInteger(part.n) || part.n < 1 || part.n > 256 || typeof part.x !== "string") return;
      const entry = whole.get(part.m) ?? { n: part.n, parts: new Map() };
      whole.set(part.m, entry);
      entry.parts.set(part.i, part.x);
      if (whole.size > 64) whole.delete(whole.keys().next().value);
      if (entry.parts.size < entry.n) return;
      whole.delete(part.m);
      open(Array.from({ length: entry.n }, (_, i) => entry.parts.get(i)).join("")).then(listen, () => { /* not sealed with this invite: not for us */ });
    });
    return {
      async send(value) {
        const text = await seal(value);
        const m = toHex(crypto.getRandomValues(new Uint8Array(8)));
        const n = Math.max(1, Math.ceil(text.length / SHARE_LIMITS.part));
        for (let i = 0; i < n; i++) await inner.send(JSON.stringify({ m, i, n, x: text.slice(i * SHARE_LIMITS.part, (i + 1) * SHARE_LIMITS.part) }));
      },
      seal, open,
      stop: () => inner.stop(),
    };
  };
}

/**
 * The relay as a transport, for a page: published to by fetch and listened to by server-sent events at its https
 * address (as the frame listens: no socket). The relay sees the topic, a hash, and sealed text.
 */
export function relayTransport({ relay, topic, fetch: fetchOf = globalThis.fetch.bind(globalThis), EventSource: Events = globalThis.EventSource }) {
  const at = `${String(relay).replace(/\/+$/, "")}/${topic}`;
  return async (listen) => {
    const source = new Events(`${at}/sse`);
    source.onmessage = (event) => { try { const told = JSON.parse(event.data); if (told?.event === "message" && typeof told.message === "string") listen(told.message); } catch { /* not a message */ } };
    return { send: async (text) => { const answer = await fetchOf(at, { method: "POST", body: text }); if (!answer.ok) refuse("share.relay", `the relay answered ${answer.status}`); }, stop: () => source.close() };
  };
}

// A transport is given as a function, or as `{ relay }`: that relay, at the topic the invite's secret derives. The
// relay is this browser's own setting, never something a link said.
const transportOf = (transport, keys) => (typeof transport === "function" ? transport : relayTransport({ ...transport, topic: keys.topic }));
const admitWith = (kernels) => async (bytes, label) => (await kernels.admission.decide(`${labelOf(bytes) === label ? "matches" : "differs"} blake3 import none`)) === "accept";

/**
 * Share the project under `root` of `live` (a vfs). Given the kernels, the net kernel's asker, this browser's store, a
 * transport, and device sync's own options (`RTC`, `stun`, `relay`, `origin`). The peer word is asked first: over a
 * private or local holospace no invite is made (`net.peer`). Gives:
 *   fragment        what to put after # in the link
 *   update(live)    the tree changed: guests are told its new head and may ask for what changed
 *   guests()        [{ device, path }]: "direct", "relay" or "connecting"
 *   revoke()        end it: the session closes and nothing more is given
 *   on(type, fn)    "refused" { code, answer, label? } and "peer" { device, path }
 */
export async function shareProject({ kernels, net, store, live, root = "/workspace", name = "project", transport, privacy = "open", ttl = SHARE_LIMITS.ttl, now = () => Date.now(), origin = globalThis.location?.origin, ...options }) {
  await net.demand("peer", { party: "guest", proof: "valid", invite: "live", fresh: "yes", privacy, asker: "person" });
  const within = new Set(); // every label a guest may ask for: each list this share has had, and each file of each
  const keep = async (vfs) => {
    const files = filesOf(vfs, root);
    const { label, listing } = treeLabelOf(files);
    for (const content of files.values()) within.add((await store.putBlob(content)).label);
    within.add((await store.putBlob(enc.encode(canonical(listing)))).label);
    return { tree: label, files: files.size };
  };
  let head = await keep(live);
  const { invite, fragment } = makeInvite({ tree: head.tree, name, ttl, now: now() });
  const keys = await keysOf(invite.secret);
  const identity = await inviteIdentity(keys, origin);
  let revoked = false;
  let guest = null; // the one device this invite opened a session with
  const following = new Set();
  const told = () => enc.encode(`${JSON.stringify({ tree: head.tree, files: head.files })}\n`);
  const ports = new Map([["head", (duplex) => {
    following.add(duplex);
    duplex.onend = () => following.delete(duplex);
    duplex.write(told()).catch(() => following.delete(duplex));
  }]]);
  const sync = deviceSync({
    ...options, identity, channel: sealedChannel(transportOf(transport, keys), keys), store, admit: admitWith(kernels), net, origin, privacy, ports, party: "guest",
    // The invite is spent by the first device it admits, as that device is admitted: a second holder asking before the
    // first's session reports its path is refused all the same. Only a device whose signal passed every check claims it.
    invite: (device, found = {}) => {
      if (revoked || invite.expires <= now()) return "expired";
      if (device === null) return "live";
      if (guest === null && Object.keys(found).length === 0) guest = device;
      return guest === null || device === guest ? "live" : "spent";
    },
    given: async ({ kind, label, port }) => ({ within: !revoked && (kind === "object" ? within.has(label) : ports.has(port)) ? "yes" : "no", privacy, secret: "no", mode: "read" }),
  });
  sync.on("peer", (event) => { if (guest === null && event.path !== "off") guest = event.device; });
  await sync.start();
  return Object.freeze({
    fragment, invite: Object.freeze({ id: keys.id, tree: invite.tree, name: invite.name, expires: invite.expires }),
    on: (type, fn) => sync.on(type, fn),
    guests: () => sync.peers(),
    head: () => head,
    async update(vfs = live) {
      if (revoked) refuse("share.revoked", "this share has ended");
      head = await keep(vfs);
      for (const duplex of following) duplex.write(told()).catch(() => following.delete(duplex));
      return head;
    },
    revoke() { revoked = true; following.clear(); sync.stop(); },
  });
}

/**
 * Open a share from its link's fragment, as a guest: no account, a key made here for this one session. Gives:
 *   name, tree, paths            the project as it was shared
 *   read(path)                   a file's bytes, asked for when first read and kept only as its label
 *   follow(fn)                   fn({ tree, paths, changed }) when the sharer's project changes
 *   path()                       "direct", "relayed" or "connecting"
 *   close()
 * Refused: `share.shape`, `share.steer`, `share.expired` (before anything is contacted), `share.unreachable` (the
 * sharer's tab is not there, or the invite was spent or revoked).
 */
export async function openShare({ fragment, kernels, net, store, transport, origin = globalThis.location?.origin, now = () => Date.now(), wait = 15_000, ...options }) {
  const invite = readInvite(fragment, { now: now() });
  const keys = await keysOf(invite.secret);
  const identity = await inviteIdentity(keys, origin);
  // What the sharer is to this end: the identity the person chose by opening the link. This end shares nothing.
  const sync = deviceSync({ ...options, identity, channel: sealedChannel(transportOf(transport, keys), keys), store, admit: admitWith(kernels), net, origin, party: "granted", given: async () => ({ within: "no" }), wait });
  await sync.start();
  const listingOf = async (tree) => {
    let got;
    try { got = await sync.want(tree); } catch (error) { refuse("share.unreachable", `the project could not be had: ${error?.code ?? error?.message ?? error}`); }
    let listing;
    try { listing = JSON.parse(dec.decode(got.bytes)); } catch { refuse("share.tree", "the project's list is not a list"); }
    if (canonical(listing) !== dec.decode(got.bytes) || Object.values(listing).some((label) => !LABEL.test(label))) refuse("share.tree", "the project's list is not in its one form");
    return listing;
  };
  let tree = invite.tree;
  let listing = await listingOf(tree);
  let fetched = 0;
  const share = {
    name: invite.name,
    get tree() { return tree; },
    get paths() { return Object.keys(listing); },
    fetched: () => fetched,
    path: () => { const [peer] = sync.peers(); return peer?.path === "direct" ? "direct" : peer?.path === "relay" ? "relayed" : "connecting"; },
    async read(path) {
      const label = listing[path] ?? refuse("share.path", `${path} is not a file of this project`);
      const got = await sync.want(label);
      if (got.via !== "held") fetched += 1;
      return got.bytes;
    },
    /** Hear of changes: needs the direct path (the head comes as a stream). Gives a function that stops it. */
    async follow(fn) {
      const peer = sync.peers().find((p) => p.path === "direct");
      const link = peer ? sync.linkTo(peer.device) : null;
      if (!link) refuse("share.relayed", "changes are followed over a direct path, and this share is relayed: open it again to see the latest");
      const duplex = await link.open("head");
      let text = "";
      let working = Promise.resolve();
      duplex.ondata = (chunk) => {
        text += dec.decode(chunk);
        for (let at = text.indexOf("\n"); at >= 0; at = text.indexOf("\n")) {
          const line = text.slice(0, at); text = text.slice(at + 1);
          working = working.then(async () => {
            const told = JSON.parse(line);
            if (!LABEL.test(told?.tree) || told.tree === tree) return;
            const next = await listingOf(told.tree);
            const changed = [...new Set([...Object.keys(next), ...Object.keys(listing)])].filter((p) => next[p] !== listing[p]);
            tree = told.tree; listing = next;
            fn({ tree, paths: Object.keys(listing), changed });
          }).catch(() => {});
        }
      };
      return () => duplex.end().catch(() => {});
    },
    close: () => sync.stop(),
    on: (type, fn) => sync.on(type, fn),
    /** Ask the sharer for any label, as a guest's page could: its serve word gives only what is of the shared tree. */
    wantRaw: async (label) => (await sync.want(label)).bytes,
    /** Push an object to the sharer: there to show that a guest writes nothing (the sharer's serve word refuses it). */
    push: async (bytes) => sync.share((await store.putBlob(bytes)).label),
  };
  return share;
}
