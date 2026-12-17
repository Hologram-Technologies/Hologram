// Device sync: a stored object, from this browser to the same person's other devices (Phase 1.7, A4).
//
// Who the person's devices are is not decided here. It is the Prism ID's: a device is one of the person's when its
// session verifies under the id's log (the frame's verifySession, where stitch's Stitch.PrismId model decides that the
// signer is an active device of the id and the session is for this page's origin). What may be kept is not decided
// here either: every object that arrives is put to the store's admission kernel (`admit`), and only bytes it accepts
// under the label they were sent for are kept. Which object goes is the person's own act (`share(label)`).
//
// The devices find each other on the id's sealed channel (frame.appChannel): its relay topic is one only the id's
// devices derive, and each message is sealed under the id's private boundary key, so the relay sees an opaque name and
// ciphertext, as it does today. On it they exchange signals (holospace/signal/1): "hello", then an "offer" and an
// "answer" carrying WebRTC session descriptions. Each signal is also signed by the sending device's session key, whose
// delegation the id's device key signed, and the receiver refuses any that does not verify as a device of its own id,
// for its own origin, sent by the device it names, recently and once. A session description carries its DTLS
// certificate's fingerprint, so the signature binds the direct path's encryption to that device.
//
// The object then moves over an RTCDataChannel between the two browsers: DTLS on the path, and inside it each message
// sealed under the id's boundary key, the same sealing the relay path uses. The relay is used only for the signals.
// No STUN or TURN server is used unless the setting names one (relay.mjs), so with none the direct path is found
// between host addresses alone. When no direct path opens in time (no route, or no WebRTC in the browser), the
// object goes over the relay, sealed, as the channel always carried it.
//
// Since the link (link.mjs): which sessions open, which path carries them and what a request is given are the net
// kernel's (`net`, net-kernel.mjs): `peer` (HK-83) is asked for every signal, with what the check of it found as its
// facts; `carry` (HK-84) before a direct path is tried, before a STUN server is used (only once the same network was
// tried and did not open) and before anything goes through the relay; `serve` (HK-85) before a request for an object
// is answered. Beside the pushes of `share(label)`, a device now asks for what it lacks: `want(label)` brings an
// object over the direct path as a self-verifying stream (kappa-stream.mjs, each frame judged by `flow`, HK-86), or
// over the relay as the parts it always carried. With no kernel to ask, nothing opens and nothing is sent.
import { labelOf } from "./store.mjs";

// The link and its streams are loaded when device sync starts, not with the page: a visit that never has a Prism ID
// pays nothing for them. The address is a value so the page's bundle does not take the module in.
const LINK_AT = "./link.mjs";

export const SIGNAL = "holospace/signal/1";
export const SYNC = "holospace/sync/1";
export const SIGNAL_TYPES = Object.freeze(["hello", "offer", "answer", "candidate"]);
/** age: how old a signal may be; sdp: the largest session description; seen: how many signals are remembered against replay. */
export const SIGNAL_LIMITS = Object.freeze({ age: 120_000, sdp: 65_536, seen: 2048, early: 64 });
/** part: bytes of an object per message; blob: the largest object; pending: objects being put together at once. */
export const SYNC_LIMITS = Object.freeze({ part: 49_152, blob: 4_194_304, pending: 16 });
/** How long a direct path is waited for before the relay carries the object (ms). */
export const DIRECT_TIMEOUT = 4_000;
/** How long a path on the same machine or network is given before a STUN server, if the setting names one, is tried (ms). */
export const LOCAL_TIMEOUT = 1_500;
/** How long an object asked for over the relay is waited for (ms). */
export const WANT_TIMEOUT = 15_000;
/** What the check of a signal found, as the `peer` word's facts: who it is from, whether it is proved, whether it is fresh. */
const SIGNAL_FACTS = Object.freeze({
  "signal.shape": { proof: "none" }, "signal.signature": { proof: "invalid" }, "signal.stale": { fresh: "no" }, "signal.replay": { fresh: "no" },
  "signal.app": { party: "stranger" }, "signal.session": { party: "stranger" }, "signal.identity": { party: "stranger" }, "signal.device": { party: "stranger" },
});
const CLOSED = Object.freeze({ ask: async () => "invalid", known: () => "invalid" });

const LABEL = /^blake3:[0-9a-f]{64}$/;
const DEVICE = /^sha256:[0-9a-f]{64}$/;
const SESSION = /^[0-9a-f]{32}$/;
const B64U = /^[A-Za-z0-9_-]*$/;
const enc = new TextEncoder();
const refuse = (code, message) => { throw Object.assign(new Error(message), { code }); };

const toB64u = (bytes) => {
  let text = "";
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const fromB64u = (text) => Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (text.length % 4)) % 4)), (c) => c.charCodeAt(0));
const randomHex = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, "0")).join("");

/** A signal's signed text: its fields, in this order, and nothing else. */
export function signalText({ type, from, to, session, at, sdp = null }) {
  return JSON.stringify({ kind: SIGNAL, type, from, to, session, at, sdp });
}

/**
 * A signal as it is sent: `{ kind, signal, signature, delegation }`, `signal` the text signed by this device's
 * session key (`identity.sign`, the frame's sign) and `delegation` the id's grant of that key.
 */
export async function signSignal(identity, fields) {
  const signal = signalText(fields);
  const { signature, delegation } = await identity.sign(enc.encode(signal));
  return { kind: SIGNAL, signal, signature, delegation };
}

/**
 * The signal, if it is one this device takes; otherwise a typed refusal:
 *   signal.shape      not a signal, or not in its one signed form
 *   signal.stale      older than SIGNAL_LIMITS.age, or from the future by as much
 *   signal.app        its session is for another origin than this page's
 *   signal.session    its session does not verify under the id's log (the Prism ID's decision)
 *   signal.identity   it verifies, but as a device of another Prism ID
 *   signal.device     it names another device than the one that signed it
 *   signal.signature  the session key did not sign this text
 *   signal.replay     it was taken once already
 * `verify(delegation, options)` is the frame's verifySession; `account` this device's Prism ID; `origin` this page's.
 */
/** The scope a session made without the frame names (front-session.mjs): good for device sync's signals and asks only. */
export const SYNC_SCOPE = "device-sync";

export async function checkSignal(message, { verify, account, origin, now = Date.now(), seen = null }) {
  if (message?.kind !== SIGNAL || typeof message.signal !== "string" || typeof message.signature !== "string" || !B64U.test(message.signature)
    || typeof message.delegation !== "object" || message.delegation === null) refuse("signal.shape", "not a holospace signal");
  let s;
  try { s = JSON.parse(message.signal); } catch { refuse("signal.shape", "the signal is not JSON"); }
  if (s?.kind !== SIGNAL || signalText(s) !== message.signal) refuse("signal.shape", "the signal is not in its signed form");
  if (!SIGNAL_TYPES.includes(s.type) || !DEVICE.test(s.from) || !(s.to === "*" || DEVICE.test(s.to)) || !SESSION.test(s.session) || !Number.isSafeInteger(s.at)) refuse("signal.shape", "the signal's fields are not a signal's");
  if (s.type === "hello" ? s.sdp !== null : typeof s.sdp !== "string" || s.sdp.length > SIGNAL_LIMITS.sdp) refuse("signal.shape", "an offer or answer carries a session description, and a hello none");
  if (Math.abs(now - s.at) > SIGNAL_LIMITS.age) refuse("signal.stale", "the signal is too old to take");
  if (message.delegation.app !== origin) refuse("signal.app", `the signal's session is for ${String(message.delegation.app).slice(0, 200)}, not ${origin}`);
  let who;
  try { who = await verify(message.delegation, { fresh: 0, now, scope: SYNC_SCOPE }); } catch (error) { refuse("signal.session", `the signal's session does not verify (${error?.code ?? error?.message ?? error})`); }
  if (who?.account !== account) refuse("signal.identity", "the signal was signed by a device of another Prism ID");
  if (who.key !== s.from) refuse("signal.device", "the signal names another device than the one that signed it");
  let valid = false;
  try {
    const key = await crypto.subtle.importKey("raw", fromB64u(who.sessionKey), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    valid = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, fromB64u(message.signature), enc.encode(message.signal));
  } catch { valid = false; }
  if (!valid) refuse("signal.signature", "the device's session key did not sign this signal");
  if (seen) {
    // A session has many candidates, some in the same millisecond: each is taken once, by what it says.
    const once = `${s.from} ${s.type} ${s.session} ${s.at}${s.type === "candidate" ? ` ${s.sdp}` : ""}`;
    if (seen.has(once)) refuse("signal.replay", "the signal was taken once already");
    seen.add(once);
    if (seen.size > SIGNAL_LIMITS.seen) seen.delete(seen.values().next().value);
  }
  return Object.freeze(s);
}

/** The messages that carry an object: `{ kind, op: "put", label, part, parts, bytes }`, its bytes cut in parts. */
export function syncParts(label, bytes) {
  if (!LABEL.test(label)) refuse("sync.label", `${label} is not a BLAKE3 label`);
  if (bytes.length > SYNC_LIMITS.blob) refuse("sync.size", `an object of ${bytes.length} bytes is larger than the ${SYNC_LIMITS.blob} device sync carries`);
  const parts = Math.max(1, Math.ceil(bytes.length / SYNC_LIMITS.part));
  return Array.from({ length: parts }, (_, part) => ({ kind: SYNC, op: "put", label, part, parts, bytes: toB64u(bytes.subarray(part * SYNC_LIMITS.part, (part + 1) * SYNC_LIMITS.part)) }));
}

const wantShape = (value) => value?.kind === SYNC && value.op === "want" && LABEL.test(value.label) && DEVICE.test(value.from);
const syncShape = (value) => value?.kind === SYNC && value.op === "put" && LABEL.test(value.label) && Number.isSafeInteger(value.parts) && value.parts >= 1
  && value.parts <= Math.ceil(SYNC_LIMITS.blob / SYNC_LIMITS.part) && Number.isSafeInteger(value.part) && value.part >= 0 && value.part < value.parts
  && typeof value.bytes === "string" && B64U.test(value.bytes) && value.bytes.length <= Math.ceil((SYNC_LIMITS.part * 4) / 3);

/**
 * Sync with the person's other devices. Given:
 *   identity  { account() -> { id, key } | null, sign(bytes), verify(delegation, options) }: the frame's Prism ID
 *   channel   (listen) -> { send(value), seal(value), open(text), stop() }: the frame's appChannel
 *   store     the holospace store (getBlob, putBlob, hasBlob)
 *   admit     (bytes, label) -> Promise<boolean>: the store's admission kernel, for bytes received for a label
 *   RTC       RTCPeerConnection, or null where there is none; ice: the STUN and TURN servers the setting names
 *   skip      (label) -> Promise<boolean>: labels never sent (the relay setting itself)
 *   net       the net kernel's asker (net-kernel.mjs); without one every word answers invalid and nothing opens
 *   privacy   the holospace's class: "open", "private" or "local"
 *   stun      the STUN servers used only when a path on the same network did not open within `local` ms
 *   relay     whether the person's setting allows the relay to carry objects
 *   wait      how long an object asked for over the relay is waited for (ms)
 *   party     who the other end is, for the peer and serve words: "device" (the person's own, the default), "guest"
 *             (someone holding an invite: share-link.mjs) or "granted" (the sharer, as a guest sees them)
 *   invite    (device, found) -> "none" | "live" | "spent" | "expired": the state of the invite that device presents;
 *             `found` is what the signal's check found ({} when every check passed), device null for this end's own
 *   given     ({ kind, label?, port?, party }) -> facts: what this end shares with that party; the default is
 *             everything the store holds but its settings, which is right only between a person's own devices
 *   heard     (value) -> boolean: other messages on the channel (not a signal, not an object); true when taken
 *   ports     Map of port name -> (duplex) => void: what answers a stream another device opens here (link.mjs)
 * Gives start(), stop(), share(label), want(label), linkTo(device), peers(), on(type, listener) and trail.
 * Events: "peer" { device, path }, "received" { label, via, kept }, "refused" { code, via, label?, answer? }.
 */
export function deviceSync({ identity, channel, store, admit, RTC = globalThis.RTCPeerConnection ?? null, ice = [], stun = [], direct = DIRECT_TIMEOUT, local = LOCAL_TIMEOUT, origin = globalThis.location?.origin, skip = async () => false, net = CLOSED, privacy = "open", relay = true, ports = new Map(), wait = WANT_TIMEOUT, party = "device", invite = () => "none", given = null, heard: overheard = null }) {
  const listeners = new Map();
  const emit = (type, detail) => { for (const fn of listeners.get(type) ?? []) { try { fn(detail); } catch { /* the listener's own */ } } };
  const trail = [];
  const note = (entry) => { trail.push(entry); if (trail.length > 500) trail.shift(); };
  // What could not be taken in is refused by name to whoever listens, never only written down: a page that may not
  // write (another holds the store) cannot keep an object it is sent.
  const failed = (error) => { const code = error?.code ?? error?.name ?? String(error); note({ failed: code }); emit("refused", { code }); };
  const seen = new Set();
  const peers = new Map(); // device -> { device, path: "connecting" | "direct" | "relay", session, pc, dc, settled }
  const pending = new Map(); // label -> { parts, got: Map }
  const latest = new Map(); // device -> when the newest hello or offer taken from it was made, by its own clock
  const asked = new Set(); // labels this end asked another for, and has not yet been given
  const page = randomHex(16); // this page's hello, so a device that reloads is offered again
  let me = null;
  let ch = null;
  let stopped = false;
  let link = null;
  // The kernel's answers for this session's paths, asked once at start: the facts do not change while it runs.
  const paths = { local: "invalid", reflexive: "invalid", store: "invalid" };
  const carryFacts = (path, tried) => ({ path, sealed: "yes", stun: stun.length > 0 || ice.length > 0 ? "on" : "off", store: relay ? "on" : "off", tried, pack: privacy });
  // `invite` is told what the check found (empty when every check passed), so an invite is claimed only by a device
  // whose signal proved itself, and the device's own signals never claim it.
  const peerFacts = (found = {}, device = null) => ({ party, proof: "valid", invite: invite(device === me?.key ? null : device, found), fresh: "yes", privacy, asker: "person", ...found });
  // What a device of the person's is given: any object this store holds, except what is never sent (the settings), and
  // a stream to a port this page shares. A machine's port (machine-link.mjs: `handler.machine`, its kind and the
  // person's control switch for that device) is given only when the net kernel's machine word (HK-100) says so; it
  // is that word, not this page, that decides who sees and who controls. Every peer here was proved (checkSignal).
  const machineFacts = (handler, device) => ({ party, proof: "valid", port: handler.machine.port, offered: "yes", control: handler.machine.control(device) });
  const portWithin = async (port, device) => {
    const handler = ports.get(port);
    if (!handler) return false;
    if (!handler.machine) return true;
    return (await net.ask("machine", machineFacts(handler, device))) === "give";
  };
  // The same word for every message of a stream, with no await: its answer for these facts was had when the stream opened.
  const mayNow = (port, device) => () => { const handler = ports.get(port); return Boolean(handler?.machine) && net.known("machine", machineFacts(handler, device)) === "give"; };
  const shared = given ?? (async ({ kind, label, port, device }) => ({ within: kind === "object" ? "yes" : (await portWithin(port, device)) ? "yes" : "no", privacy, secret: kind === "object" && (await skip(label)) ? "yes" : "no", mode: "write" }));
  // `device` here is always the peers map's key, never a name the device sends. A key enters the map only from a signal
  // checkSignal passed: the frame's verifySession proved the session is the Prism ID's and its device is `s.from`
  // (who.key === s.from), and that session's key signed the signal. The offer and answer are such signals, and their
  // SDP carries the DTLS fingerprint, so the data channel the link runs on ends at the holder of that device's key; a
  // party without it fails DTLS and no link is made. A link's requests are made here from local values (link.mjs),
  // and `device` is put last, so nothing can name another.
  // Each device's link sees the ports through this: a stream's handler is told which device opened it, and the
  // facts asked of the serve word name that device, so a port can be shared with one device and not another.
  const portsOf = (device) => ({ get: (name) => { const handler = ports.get(name); return handler ? (duplex) => handler(duplex, handler.machine ? { device, may: mayNow(name, device) } : { device }) : undefined; }, has: (name) => ports.has(name), get size() { return ports.size; } });
  // No direct path: the relay carries what goes to that device, if the kernel allows it; otherwise nothing does.
  const fallBack = (peer) => { close(peer); setPath(peer, paths.store === "relayed" ? "relay" : "off"); };

  const send = async (fields) => { await ch.send(await signSignal(identity, { ...fields, from: me.key, at: Date.now() })); note({ sent: fields.type, to: fields.to }); };
  const setPath = (peer, path) => {
    if (peer.path === path) return;
    peer.path = path;
    note({ peer: peer.device, path });
    emit("peer", { device: peer.device, path });
    if (path !== "connecting") peer.done?.();
  };
  const close = (peer) => { clearTimeout(peer.timer); clearTimeout(peer.wider); peer.link?.close(); peer.link = null; try { peer.lc?.close(); } catch { /* closed */ } try { peer.dc?.close(); } catch { /* closed */ } try { peer.pc?.close(); } catch { /* closed */ } };
  // A send on a channel that is closing or closed is dropped: the peer has gone, and its close is what the link and
  // the sync hear of that. WebKit throws for such a send ("Error sending binary data through RTCDataChannel."), and
  // a send waits on a seal or comes from a message handler, so the channel can close between a check and the send.
  const sendOpen = (channel, bytes) => {
    if (channel?.readyState !== "open") return false;
    try { channel.send(bytes); return true; } catch (error) { if (channel.readyState === "open") throw error; return false; }
  };
  // The link's pipe over a data channel: whole binary messages, in order, with the channel's own count of what waits.
  const pipeOf = (lc) => ({
    send: (bytes) => sendOpen(lc, bytes),
    buffered: () => lc.bufferedAmount,
    drained: (low) => new Promise((done) => {
      if (lc.bufferedAmount <= low) return done();
      lc.bufferedAmountLowThreshold = low;
      const tick = () => { if (lc.bufferedAmount <= low || lc.readyState !== "open") { lc.removeEventListener?.("bufferedamountlow", tick); clearInterval(poll); done(); } };
      const poll = setInterval(tick, 50);
      lc.addEventListener?.("bufferedamountlow", tick);
    }),
    close() {},
  });

  // A direct path to one device. Both ends open the same negotiated channel; whoever offers is the one whose device
  // id sorts first, so two devices never offer to each other at once.
  // `wide` is a second try, with the STUN servers: only after the first, on the same machine or network, did not open,
  // and only when the kernel's carry word allows it. The first try names no server, so it asks no one outside.
  function connect(device, session, hello, wide = false) {
    const before = peers.get(device);
    if (before) close(before);
    const peer = { device, session, hello, wide, path: null, pc: null, dc: null, lc: null, link: null, timer: null, wider: null, since: before && wide ? before.since : Date.now() };
    peer.settled = new Promise((done) => { peer.done = done; });
    peers.set(device, peer);
    setPath(peer, "connecting");
    const allowed = wide ? paths.reflexive === "direct" : paths.local === "direct";
    if (!RTC || !allowed) { fallBack(peer); return peer; }
    try {
      peer.pc = new RTC({ iceServers: wide ? [...ice, ...stun] : [...ice] });
      peer.dc = peer.pc.createDataChannel("holospace-sync", { negotiated: true, id: 0, ordered: true });
      peer.lc = peer.pc.createDataChannel("holospace-link", { negotiated: true, id: 1, ordered: true });
    } catch { fallBack(peer); return peer; }
    peer.lc.binaryType = "arraybuffer";
    peer.lc.onopen = () => {
      if (peers.get(device) !== peer) return;
      peer.link = link({ pipe: pipeOf(peer.lc), first: me.key < device, party, net, object: (label) => store.getBlob(label), admit, shared: (request) => shared({ ...request, device }), ports: portsOf(device) });
      peer.link.on("refused", (event) => { note({ refused: event.code, via: "link" }); emit("refused", { code: event.code, via: "link", answer: event.answer, label: event.label }); });
    };
    peer.lc.onmessage = (event) => { if (event.data instanceof ArrayBuffer) peer.link?.heard(new Uint8Array(event.data)); };
    peer.dc.onopen = () => { if (peers.get(device) === peer) { clearTimeout(peer.timer); clearTimeout(peer.wider); setPath(peer, "direct"); } };
    peer.dc.onclose = () => { if (peers.get(device) === peer && peer.path === "direct") fallBack(peer); };
    peer.dc.onmessage = (event) => { if (typeof event.data === "string") ch.open(event.data).then((value) => take(value, "direct"), () => emit("refused", { code: "sync.sealed", via: "direct" })).catch(failed); };
    peer.pc.onconnectionstatechange = () => { if (["failed", "closed"].includes(peer.pc.connectionState) && peers.get(device) === peer && peer.path !== "relay" && peer.path !== "off") fallBack(peer); };
    peer.timer = setTimeout(() => expire(peer), Math.max(0, direct - (Date.now() - peer.since)));
    // The device that offers tries again with the STUN servers once the same network had its time.
    if (!wide && stun.length > 0 && paths.reflexive === "direct" && me.key < device) peer.wider = setTimeout(() => { if (peers.get(device) === peer && peer.path === "connecting") offer(device, peer.hello, true).catch(() => fallBack(peer)); }, local);
    return peer;
  }
  // A path not open in time is no path: the relay carries what goes to that device. Checked by the timer, and again
  // whenever the paths are read, since a browser may hold back a page's timers while it is not in front.
  function expire(peer) {
    if (peers.get(peer.device) === peer && peer.path === "connecting" && Date.now() - peer.since >= direct) fallBack(peer);
  }
  // Trickle: a description is sent as soon as it is made, and each candidate after it as it is found, signed as every
  // signal is. Nothing waits for gathering to end. A candidate that arrives before its description is kept until then.
  const sdpOf = (pc) => { try { return pc.localDescription?.sdp ?? ""; } catch { return ""; } };
  const early = new Map(); // session -> candidates heard before the description they belong to
  const trickle = (peer) => {
    peer.pc.onicecandidate = (event) => {
      if (!event.candidate || peers.get(peer.device) !== peer || peer.path !== "connecting") return;
      let text = "";
      try { text = JSON.stringify(event.candidate.toJSON ? event.candidate.toJSON() : event.candidate); } catch { return; }
      send({ type: "candidate", to: peer.device, session: peer.session, sdp: text }).catch(() => {});
    };
  };
  const addCandidate = (peer, text) => { let candidate; try { candidate = JSON.parse(text); } catch { return; } peer.pc.addIceCandidate(candidate).catch(() => {}); };
  const described = (peer) => { peer.described = true; for (const text of early.get(peer.session) ?? []) addCandidate(peer, text); early.delete(peer.session); };
  async function offer(device, hello, wide = false) {
    const peer = connect(device, randomHex(16), hello, wide);
    if (!peer.pc) return;
    try {
      trickle(peer);
      await peer.pc.setLocalDescription(await peer.pc.createOffer());
      await send({ type: "offer", to: device, session: peer.session, sdp: sdpOf(peer.pc) });
    } catch { if (peers.get(device) === peer) fallBack(peer); }
  }
  async function answer(s) {
    // A second offer from a device whose first is still not open is its try with the STUN servers: answered in kind.
    const before = peers.get(s.from);
    const wide = Boolean(before?.pc) && before.path === "connecting" && !before.wide && stun.length > 0 && Date.now() - before.since >= local / 2;
    const peer = connect(s.from, s.session, before?.hello ?? null, wide);
    if (!peer.pc) return;
    try {
      trickle(peer);
      await peer.pc.setRemoteDescription({ type: "offer", sdp: s.sdp });
      described(peer);
      await peer.pc.setLocalDescription(await peer.pc.createAnswer());
      await send({ type: "answer", to: s.from, session: s.session, sdp: sdpOf(peer.pc) });
    } catch { if (peers.get(s.from) === peer) fallBack(peer); }
  }

  async function signal(message) {
    let s = null;
    let found = {};
    let code = null;
    try {
      s = await checkSignal(message, { verify: identity.verify, account: me.id, origin, seen });
    } catch (error) {
      code = error.code;
      found = SIGNAL_FACTS[code] ?? { proof: "none" };
    }
    // What the check found is put to the kernel: only its `open` lets a signal lead to a session.
    const word = await net.ask("peer", peerFacts(found, s?.from ?? null));
    if (word !== "open" || s === null) {
      note({ refused: code ?? "net.peer", answer: word });
      emit("refused", { code: code ?? "net.peer", via: "signal", answer: word });
      return;
    }
    if (s.from === me.key || (s.to !== "*" && s.to !== me.key)) return;
    note({ heard: s.type, from: s.from });
    // The relay hands a page that starts listening what it still keeps, so a hello or an offer of a session that is over
    // can come after the live one. Older than what was already taken from that device, it is left.
    if (s.type === "hello" || s.type === "offer") {
      if (latest.get(s.from) > s.at) return;
      latest.set(s.from, s.at);
    }
    const peer = peers.get(s.from);
    if (s.type === "hello") {
      // A device already reached from this same page needs nothing new.
      if (peer && peer.hello === s.session && peer.path !== "relay") return;
      // A browser without WebRTC has no direct path to offer or answer: the relay reaches that device, and it is told this page is here.
      if (!RTC || paths.local !== "direct") {
        if (peer?.hello !== s.session) connect(s.from, randomHex(16), s.session);
        if (s.to === "*") await send({ type: "hello", to: s.from, session: page });
        return;
      }
      if (me.key < s.from) return offer(s.from, s.session);
      // The device that offers is the other one: it is told this page is here. A path already begun is kept as it is.
      if (peer) peer.hello = s.session;
      else peers.set(s.from, { device: s.from, path: null, hello: s.session });
      if (s.to === "*") await send({ type: "hello", to: s.from, session: page });
      return;
    }
    if (s.type === "offer" && me.key > s.from) return answer(s);
    if (s.type === "answer" && peer?.pc && peer.session === s.session && peer.pc.signalingState === "have-local-offer") {
      await peer.pc.setRemoteDescription({ type: "answer", sdp: s.sdp }).then(() => described(peer), () => { if (peers.get(s.from) === peer) fallBack(peer); });
      return;
    }
    if (s.type === "candidate") {
      if (peer?.pc && peer.session === s.session && peer.described) return addCandidate(peer, s.sdp);
      const kept = early.get(s.session) ?? [];
      if (kept.length < SIGNAL_LIMITS.early) { kept.push(s.sdp); early.set(s.session, kept); }
      if (early.size > SIGNAL_LIMITS.early) early.delete(early.keys().next().value);
    }
  }

  // An object's part, by either path: put together, put to the admission kernel, kept only if it accepts.
  async function take(value, via) {
    if (!syncShape(value)) { emit("refused", { code: "sync.shape", via }); return; }
    // Between a person's own devices an object may be pushed. From anyone else, an object arrives only as the answer
    // to this end's own request; anything more is a write, and the serve word is asked (it refuses a guest's).
    if (party !== "device" && !asked.has(value.label)) {
      const word = await net.ask("serve", { party, kind: "object", within: "yes", mode: "write", privacy, secret: "no" });
      if (word !== "give") { note({ refused: "net.serve", label: value.label, via }); emit("refused", { code: "net.serve", via, label: value.label, answer: word }); return; }
    }
    let entry = pending.get(value.label);
    if (!entry || entry.parts !== value.parts) {
      if (pending.size >= SYNC_LIMITS.pending) pending.delete(pending.keys().next().value);
      entry = { parts: value.parts, got: new Map() };
      pending.set(value.label, entry);
    }
    entry.got.set(value.part, fromB64u(value.bytes));
    if (entry.got.size < entry.parts) return;
    pending.delete(value.label);
    const chunks = Array.from({ length: entry.parts }, (_, i) => entry.got.get(i));
    const bytes = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
    let at = 0;
    for (const chunk of chunks) { bytes.set(chunk, at); at += chunk.length; }
    if (!(await admit(bytes, value.label).catch(() => false))) {
      note({ refused: "sync.admission", label: value.label, via });
      emit("refused", { code: "sync.admission", via, label: value.label });
      return;
    }
    const had = await store.hasBlob(value.label).catch(() => false);
    if (!had) await store.putBlob(bytes);
    note({ received: value.label, via });
    emit("received", { label: value.label, via, kept: !had });
  }

  // Another device asks, over the relay, for an object: the serve word decides, and the relay carries it if it may.
  // What a request over the relay is signed as, by anyone who is not one of the person's own devices.
  const wantText = (label, from, at) => `holospace/want/1 ${label} ${from} ${at}`;
  async function wanted(value) {
    if (value.from === me.key || paths.store !== "relayed") return;
    // The id's own channel is only the id's devices'. Any other channel may be heard by more than the one this end
    // opened a session with, so a request on it must be signed by that session's key, and is put to the peer word.
    if (party !== "device") {
      let found = {};
      try {
        const who = await identity.verify(value.delegation, { fresh: 0, scope: SYNC_SCOPE });
        if (who.key !== value.from) found = { party: "stranger" };
        else {
          const key = await crypto.subtle.importKey("raw", fromB64u(who.sessionKey), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
          const signed = typeof value.signature === "string" && B64U.test(value.signature) && await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, fromB64u(value.signature), enc.encode(wantText(value.label, value.from, value.at)));
          if (!signed) found = { proof: "invalid" };
          else if (!Number.isSafeInteger(value.at) || Math.abs(Date.now() - value.at) > SIGNAL_LIMITS.age) found = { fresh: "no" };
        }
      } catch { found = { proof: "none" }; }
      const word = await net.ask("peer", peerFacts(found, value.from));
      if (word !== "open") { note({ refused: "net.peer", label: value.label }); emit("refused", { code: "net.peer", via: "relay", label: value.label, answer: word }); return; }
    }
    const facts = await shared({ kind: "object", label: value.label, party });
    const answer = await net.ask("serve", { party, kind: "object", within: facts.within, mode: "read", privacy: facts.privacy, secret: facts.secret });
    const bytes = answer === "give" ? await store.getBlob(value.label).catch(() => null) : null;
    if (answer !== "give") { note({ refused: "net.serve", label: value.label }); emit("refused", { code: "net.serve", via: "relay", label: value.label, answer }); return; }
    if (bytes === null) return;
    for (const part of syncParts(value.label, bytes)) await ch.send(part);
    note({ served: value.label, via: "relay" });
  }

  // Whatever a message leads to ends here: a path closed under a signal, or a store that would not keep, is noted.
  const heard = (value) => {
    if (stopped) return undefined;
    const work = value?.kind === SIGNAL ? signal(value) : wantShape(value) ? wanted(value) : value?.kind === SYNC ? take(value, "relay") : (overheard?.(value), null);
    return work?.catch(failed);
  };

  return {
    trail,
    on(type, listener) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(listener);
      return () => listeners.get(type)?.delete(listener);
    },
    peers: () => { for (const p of [...peers.values()]) expire(p); return [...peers.values()].filter((p) => p.path !== null).map(({ device, path }) => ({ device, path })); },
    /** Join the id's channel and say hello. Needs the Prism ID to be ready (identity.account()). */
    async start() {
      me = identity.account();
      if (!me?.id || !me?.key) refuse("sync.identity", "there is no Prism ID on this device yet");
      if (link === null) { const made = await import(LINK_AT); await made.readyWithin(2000); link = made.link; }
      paths.local = await net.ask("carry", carryFacts("local", "no"));
      paths.reflexive = await net.ask("carry", carryFacts("reflexive", "yes"));
      paths.store = await net.ask("carry", carryFacts("store", "yes"));
      ch = await channel(heard);
      await send({ type: "hello", to: "*", session: page });
    },
    stop() {
      stopped = true;
      for (const peer of peers.values()) close(peer);
      ch?.stop();
    },
    /**
     * Send an object this store holds to the id's other devices: directly to each device a direct path reaches, and
     * over the relay, sealed, once, when any device is not reached directly or none is known yet (the relay keeps it
     * for the devices that come later). Answers `{ label, direct, relay }`.
     */
    async share(label) {
      if (!ch) refuse("sync.stopped", "device sync has not started");
      if (await skip(label)) refuse("sync.setting", "this browser's settings are not sent to other devices");
      const bytes = await store.getBlob(label);
      if (bytes === null) refuse("sync.missing", `this browser does not hold ${label}`);
      const parts = syncParts(label, bytes);
      const wait = (p) => new Promise((done) => { const tick = () => { expire(p); if (p.path !== "connecting") done(); else setTimeout(tick, 250); }; tick(); });
      await Promise.all([...peers.values()].filter((p) => p.path === "connecting").map((p) => Promise.race([p.settled, wait(p)])));
      const reached = [...peers.values()].filter((p) => p.path === "direct" && p.dc?.readyState === "open");
      for (const peer of reached) for (const part of parts) sendOpen(peer.dc, await ch.seal(part));
      // The relay carries it only when the kernel's carry word answered relayed for this session.
      const relayed = paths.store === "relayed" && (reached.length === 0 || [...peers.values()].some((p) => p.path === "relay"));
      if (relayed) for (const part of parts) await ch.send(part);
      note({ shared: label, direct: reached.map((p) => p.device), relay: relayed });
      return { label, direct: reached.map((p) => p.device), relay: relayed };
    },
    /** The link to a device a direct path reaches (link.mjs: want, open), or null. */
    linkTo: (device) => { const peer = peers.get(device); return peer?.path === "direct" ? peer.link ?? null : null; },
    /**
     * An object this device lacks, from another of the person's devices: over the link of each device a direct path
     * reaches, as a self-verifying stream, and otherwise asked for over the relay. Kept only as its label. Answers
     * `{ label, bytes, via }`, via "held", "direct" or "relay"; refused with `sync.unreachable` when no device gave it.
     */
    async want(label) {
      if (!ch) refuse("sync.stopped", "device sync has not started");
      if (!LABEL.test(label)) refuse("sync.label", `${label} is not a BLAKE3 label`);
      const held = await store.getBlob(label).catch(() => null);
      if (held !== null) return { label, bytes: held, via: "held" };
      asked.add(label);
      try { return await this.fetched(label); } finally { asked.delete(label); }
    },
    async fetched(label) {
      for (const peer of [...peers.values()].filter((p) => p.path === "direct" && p.link)) {
        try {
          const began = performance.now();
          const bytes = await peer.link.want(label);
          const arrived = performance.now();
          await store.putBlob(bytes);
          note({ received: label, via: "direct" });
          emit("received", { label, via: "direct", kept: true });
          // arrive: asked, sent, verified and admitted; keep: written to this store.
          return { label, bytes, via: "direct", ms: { arrive: arrived - began, keep: performance.now() - arrived } };
        } catch (error) { note({ refused: error?.code ?? String(error), label, via: "link" }); }
      }
      if (paths.store !== "relayed") refuse("sync.unreachable", `no device of yours gave ${label}`);
      const arrived = new Promise((done) => {
        const timer = setTimeout(() => { off(); done(false); }, wait);
        const off = this.on("received", (event) => { if (event.label === label) { clearTimeout(timer); off(); done(true); } });
      });
      const at = Date.now();
      const proof = party === "device" ? {} : await identity.sign(enc.encode(wantText(label, me.key, at)));
      await ch.send({ kind: SYNC, op: "want", label, from: me.key, at, ...proof });
      if (!(await arrived)) refuse("sync.unreachable", `no device of yours gave ${label}`);
      return { label, bytes: await store.getBlob(label), via: "relay" };
    },
  };
}
