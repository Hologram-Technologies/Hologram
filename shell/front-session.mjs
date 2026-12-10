// The person's Prism ID as device sync needs it, on a page without the frame (the front page, and the phone's frame):
// { account(), sign(bytes), verify(delegation, options) } and the id's sealed app channel, made exactly as the frame's
// panels.mjs makes them. The device is this origin's own ("prism-id" store, "self", shared with the frame); it signs
// one "prism/session/1" action for this origin naming a session key made here, and verifySession checks it against the
// id's log. The session key is non-extractable, held in this page's memory only, and lasts an hour: nothing new is
// kept anywhere, and a page open longer makes a new session. The channel's topic is appTopic, so only the id's current
// devices derive it, and every message is sealed under the id's private boundary key.
import { network, prismId } from "./account.mjs";
import { SYNC_SCOPE } from "./device-sync.mjs";
import { appTopic, verifySession } from "./frame/source/frame/panels.mjs";

export const SESSION_ACTION = "prism/session/1";
export const SESSION_MS = 60 * 60 * 1000;
/** A page hidden this long drops its session; a new one is made only while the page is seen. */
export const HIDDEN_MS = 3 * 60 * 1000;
const b64u = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const refuse = (code, message) => { throw Object.assign(new Error(message), { code }); };

/** This origin's device ("self" in the "prism-id" store the frame keeps), or null. */
export const heldDevice = () => new Promise((done) => {
  try {
    const open = indexedDB.open("prism-id", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("prism");
    open.onerror = () => done(null);
    open.onsuccess = () => {
      const request = open.result.transaction("prism", "readonly").objectStore("prism").get("self");
      request.onsuccess = () => { open.result.close(); done(request.result ?? null); };
      request.onerror = () => { open.result.close(); done(null); };
    };
  } catch { done(null); }
});

/**
 * A session for `origin` signed by the held device. Gives { identity, channel(listen), expires }. `held`, `Prism` and
 * `bus` are this page's own unless given (tests). Refused, `front.identity`, where this browser holds no Prism ID.
 */
export async function frontSession({ origin = globalThis.location?.origin, held = null, Prism = null, bus = null, now = Date.now(), lasts = SESSION_MS, page = globalThis.document ?? null, hidden = HIDDEN_MS } = {}) {
  if (page?.visibilityState === "hidden") refuse("front.hidden", "a session is made only while the page is seen");
  Prism ??= await prismId();
  held ??= await heldDevice();
  if (!held?.prism || !held?.device?.id) refuse("front.identity", "there is no Prism ID in this browser yet");
  const keys = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, false, ["sign", "verify"]);
  const sessionKey = b64u(await crypto.subtle.exportKey("raw", keys.publicKey));
  const expires = now + lasts;
  // Scoped to device sync: every other checker (sharing, grants, settling, the frame's own) refuses it (verifySession).
  const envelope = await Prism.signAction(held, SESSION_ACTION, { sessionKey, expires, scope: SYNC_SCOPE }, { now, audience: origin });
  const delegation = { app: origin, envelope, records: [...held.log.values()] };
  // Checked here as anyone it is shown to checks it, before it is used.
  const who = await verifySession(delegation, { hear: false, now, scope: SYNC_SCOPE });
  // Dropped for good once the page has been hidden for `hidden` ms: the key is let go, and a new session needs the page seen.
  let dropped = false, away = 0;
  let privateKey = keys.privateKey;
  const drop = () => { dropped = true; privateKey = null; page?.removeEventListener?.("visibilitychange", seen); };
  const seen = () => { clearTimeout(away); if (page.visibilityState === "hidden") away = setTimeout(drop, hidden); };
  page?.addEventListener?.("visibilitychange", seen);
  const live = () => !dropped && Date.now() < expires;
  const identity = {
    account: () => (live() ? { id: who.account, key: who.key, expires } : null),
    async sign(bytes) {
      if (!live()) refuse("front.expired", "this page's session has ended");
      return { signature: b64u(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, privateKey, bytes)), delegation };
    },
    verify: (given, options) => verifySession(given, options),
    scope: SYNC_SCOPE,
  };
  /** The id's app channel for this origin, as the frame's accounts.channel gives it. */
  const channel = async (listen) => {
    const relayBus = bus ?? (await network()).bus;
    const topic = await appTopic(Prism, held, origin);
    const parse = (bytes) => JSON.parse(new TextDecoder().decode(bytes));
    const stop = relayBus.subscribe(topic, (bytes) => { try { Prism.openPrivate(held, parse(bytes)).then(listen, () => {}); } catch { /* not ours */ } });
    const seal = async (value) => JSON.stringify((await Prism.sealPrivate(held, value)).sealed);
    return {
      send: async (value) => relayBus.publish(topic, new TextEncoder().encode(await seal(value))),
      stop,
      seal,
      open: (text) => Prism.openPrivate(held, parse(new TextEncoder().encode(text))),
    };
  };
  return { identity, channel, expires, drop, get dropped() { return dropped; } };
}
