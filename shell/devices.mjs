// A window moved between the person's devices (docs/prompts/TAURI-GPUI-PROMPT.md, step 2c): desktop to phone and back,
// with its state the same by κ at each end.
//
// A window's model state is data, so moving it is offering its label. The device it leaves keeps the state in its store
// as one canonical JSON object and tells the person's other devices, over device sync, of one small signed object
// (holospace/window/1): which app, its title, the state's label, and which device it is for. The device it goes to asks
// for the state by its label (device-sync.mjs `want`), which arrives verified, directly or over the relay, and is kept
// only as that label. So what opens there is the state that left, or nothing.
//
// Nothing here decides. Who may be asked and what is given are the net kernel's (`peer`, `serve`); what is kept is the
// admission kernel's. A window is listed only when one of the person's own devices signed it, for this device or any.
import { canonical } from "./agent-context.mjs";
import { SIGNED, signObject, signerOf } from "./agent-capsule.mjs";
import { labelOf } from "./store.mjs";

export const WINDOW_SCHEMA = "holospace/window/1";
const LABEL = /^blake3:[0-9a-f]{64}$/;
const APP = /^[a-z][a-z0-9-]{0,63}$/;
const enc = new TextEncoder();
const dec = new TextDecoder();
const refuse = (code, message, extra = {}) => { throw Object.assign(new Error(message), { code, ...extra }); };

/** The κ of a window's state: the label of its canonical JSON. Equal states have equal labels on every device. */
export function stateLabel(state) {
  return labelOf(enc.encode(canonical(state)));
}

/**
 * Windows between the person's devices, over `sync` (device-sync.mjs). `identity`, `verify` and `origin` are as
 * agent-capsule.mjs takes them. Gives:
 *   send({ app, title, state, to })  keep the state, and tell the other devices (or only `to`, a device key) of it
 *   take(label)                      look at an object that arrived; list it when it is a window sent here
 *   list()                           the windows heard, newest last: { label, app, title, state, from, to, at }
 *   open(label)                      { app, title, state, label }: the state fetched by its κ and checked against it
 */
export function windowLinks({ identity, verify, origin, store, sync }) {
  const windows = new Map();

  async function take(label) {
    let envelope;
    try { envelope = JSON.parse(dec.decode(await store.getBlob(label))); } catch { return null; }
    if (envelope?.kind !== SIGNED) return null;
    let signer;
    try { signer = await signerOf(envelope, { verify, origin }); } catch { return null; }
    const value = signer.value;
    if (value?.schema !== WINDOW_SCHEMA) return null;
    const me = identity.account();
    // Only a window one of the person's own devices signed, and not this one, is listed; anyone else's is not.
    if (signer.signature !== "valid" || signer.who.account !== me?.id || signer.who.key !== value.from || value.from === me?.key) return null;
    if (value.to !== null && value.to !== me?.key) return null;
    if (!APP.test(value.app ?? "") || typeof value.title !== "string" || value.title.length > 200 || !LABEL.test(value.state) || !Number.isSafeInteger(value.at)) return null;
    windows.set(label, Object.freeze({ label, app: value.app, title: value.title, state: value.state, from: value.from, to: value.to, at: value.at }));
    return windows.get(label);
  }
  sync?.on?.("received", (event) => { take(event.label).catch(() => null); });

  return Object.freeze({
    take,
    list: () => [...windows.values()].sort((a, b) => a.at - b.at),
    async send({ app, title = "", state, to = null, now = Date.now() }) {
      const me = identity.account();
      if (!me?.key) refuse("window.identity", "there is no Prism ID on this device yet");
      if (!APP.test(app ?? "")) refuse("window.app", `${app} is not an app's name`);
      const bytes = enc.encode(canonical(state));
      const kept = await store.putBlob(bytes);
      if (kept.label !== labelOf(bytes)) refuse("window.store", "the store kept the window's state under another label");
      const signed = await signObject(identity, { schema: WINDOW_SCHEMA, app, title: String(title).slice(0, 200), state: kept.label, from: me.key, to, at: now });
      const { label } = await store.putBlob(enc.encode(JSON.stringify(signed)));
      const shared = await sync.share(label);
      return { label, state: kept.label, shared };
    },
    async open(label) {
      const sent = windows.get(label) ?? await take(label) ?? refuse("window.missing", `${label} is not a window one of your devices sent here`);
      const got = await sync.want(sent.state);
      if (labelOf(got.bytes) !== sent.state) refuse("window.state", "the state that arrived is not the one sent");
      let state;
      try { state = JSON.parse(dec.decode(got.bytes)); } catch { refuse("window.state", "the window's state is not JSON"); }
      if (canonical(state) !== dec.decode(got.bytes)) refuse("window.state", "the window's state is not in its canonical form");
      return Object.freeze({ app: sent.app, title: sent.title, state, label: sent.state, via: got.via });
    },
  });
}
