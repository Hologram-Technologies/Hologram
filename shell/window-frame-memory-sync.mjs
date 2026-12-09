// Q's memory carried between a person's devices through a kappa-registry, sealed before it leaves.
//
// What goes up is never the memory itself (window-frame-memory.mjs) but a sealed copy of one state: AES-GCM under a
// key made from the person's own secret (the one their passkey gives, account.mjs), with their Prism ID as the
// associated data, so it opens only with that secret and only as that id's. The registry holds bytes it cannot read,
// under their BLAKE3 address, and one tag naming the sealed state that stands. The same state sealed twice has the
// same bytes and so the same address: its nonce is made from the state and a second key, never drawn at random.
//
// What the registry's keeper can still see: the namespace (digits of the Prism ID), each sealed state's address, when
// it came, how many came, and that two were the same state; not the tables, and not their size (SEALED_BLOCK). What
// the keeper can still do: withhold, which cannot be told from having nothing; and hand a device that has never
// synced an older state, since such a device has agreed on none. Anyone who can write the namespace without the
// secret can stop sync (every sync then answers memory.sealed) but cannot be read as the person.
//
// Nothing here decides to send. `decide` is the caller's gate (the kernel's publish and egress words, and the
// person's yes); without one, or with any answer but "push", nothing is fetched and nothing is sent.
//
// Three labels settle what a sync does: this device's state, the registry's, and the one both last agreed on
// (the tag q/memory:synced). The side that did not change takes the other's. When both changed, `merge` makes one
// state of the two, counted one past the higher of them; with none given this device's tables stand and the other's are counted as set aside, not lost:
// the registry's state stays in the chain as this state's `prev` cannot name two, so it is named in `other`.
import { pullObject, pushObject } from "./kappa-remote.mjs";
import { MEMORY_REPOSITORY, MEMORY_SCHEMA, memoryBytes, readMemory } from "./window-frame-memory.mjs";

export const SEALED_KIND = "hologram/sealed-q-memory/1";
export const SEALED_TYPE = "application/vnd.hologram.q-memory.sealed.v1+json";
export const SYNCED_TAG = "synced";
export const REMOTE_TAG = "current";
/** What is sealed is filled out to a whole number of these, so its size does not say how much Q was taught. */
export const SEALED_BLOCK = 16384;

const enc = new TextEncoder(), dec = new TextDecoder();
const refuse = (code, message) => { throw Object.assign(new Error(message), { code }); };
const b64u = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = (text) => Uint8Array.from(atob(String(text).replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const PRISM = /^[a-z0-9]+:[0-9a-f]{16,128}$/;

/** The registry namespace of one person's memory: their Prism ID's own digits, nothing else of them. */
export const memoryNamespace = (prism) => { if (!PRISM.test(prism)) refuse("memory.prism", "that is not a Prism ID"); return `q-memory/${prism.slice(prism.indexOf(":") + 1, prism.indexOf(":") + 33)}`; };

/** The two keys a person's secret gives: one seals, one makes each state's nonce. Neither can be read out. */
export async function memoryKeys(secret) {
  const base = await crypto.subtle.importKey("raw", secret, "HKDF", false, ["deriveKey"]);
  const key = (info, algorithm, uses) => crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: enc.encode("hologram/q-memory/1"), info: enc.encode(info) }, base, algorithm, false, uses);
  return { seal: await key("seal", { name: "AES-GCM", length: 256 }, ["encrypt", "decrypt"]), mark: await key("nonce", { name: "HMAC", hash: "SHA-256", length: 256 }, ["sign"]) };
}
/** A state's bytes sealed for `prism`: one spelling, so one address. Filled out with spaces, which a state's reader passes over. */
export async function sealState(keys, prism, state) {
  const bytes = new Uint8Array(Math.max(1, Math.ceil(state.length / SEALED_BLOCK)) * SEALED_BLOCK).fill(32);
  bytes.set(state);
  const iv = new Uint8Array(await crypto.subtle.sign("HMAC", keys.mark, bytes)).slice(0, 12);
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: enc.encode(prism) }, keys.seal, bytes);
  return enc.encode(JSON.stringify({ data: b64u(data), iv: b64u(iv), kind: SEALED_KIND, prism }));
}
/** The state's bytes inside a sealed one; refused if it was changed, sealed under another secret, or for another id. */
export async function openState(keys, prism, sealed) {
  let read;
  try { read = JSON.parse(dec.decode(sealed)); } catch { refuse("memory.sealed", "that is not a sealed state"); }
  if (read?.kind !== SEALED_KIND || read.prism !== prism || typeof read.iv !== "string" || typeof read.data !== "string") refuse("memory.sealed", "that is not this person's sealed state");
  try { return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64u(read.iv), additionalData: enc.encode(prism) }, keys.seal, unb64u(read.data))); }
  catch { return refuse("memory.sealed", "the sealed state does not open with this person's secret"); }
}

/**
 * One sync of `memory` (qMemory) with `remote` (kappaRemote, in the person's namespace). Answers what it did:
 * same, pushed, took, merged, or the gate's own answer when it was not "push". `took` and `merged` carry the state
 * now standing, for the caller to hand to the models.
 */
export function qMemorySync({ memory, store, remote, keys, prism, decide, merge = null }) {
  const counts = { same: 0, pushed: 0, took: 0, merged: 0, setAside: 0, refused: 0, older: 0 };
  const sealedOf = async (state) => (await store.putObject(await sealState(keys, prism, memoryBytes(state)), { artifactType: SEALED_TYPE, config: { kind: SEALED_KIND, prism } })).manifest;
  const push = async (state, label) => {
    await pushObject(store, remote, await sealedOf(state), REMOTE_TAG);
    await store.setTag(MEMORY_REPOSITORY, SYNCED_TAG, label);
  };
  // The registry's state, opened, and the address it has on any device; null when the registry has none.
  const theirs = async () => {
    if ((await remote.getManifest(REMOTE_TAG)) === null) return null;
    const object = await store.getObject(await pullObject(remote, store, REMOTE_TAG));
    if (object?.artifactType !== SEALED_TYPE) refuse("memory.sealed", "the registry's tag names what is not a sealed state");
    const state = readMemory(await openState(keys, prism, object.bytes));
    if (!state) refuse("memory.sealed", "what was sealed is not a state of Q's memory");
    return { state, label: await memory.labelOf(state) };
  };
  async function sync() {
    const said = typeof decide === "function" ? await decide() : "no gate";
    if (said !== "push") { counts.refused += 1; return { answer: said }; }
    await memory.ready;
    await memory.settled();
    const mine = memory.label(), base = await store.getTag(MEMORY_REPOSITORY, SYNCED_TAG), other = await theirs();
    // The count of the state both last agreed on. It is under the seal, so the registry's keeper cannot raise it.
    const agreedOn = base ? await store.getObject(base).catch(() => null) : null;
    const agreed = (agreedOn && readMemory(agreedOn.bytes)?.count) || 0;
    if (other === null) {
      if (mine === null) { counts.same += 1; return { answer: "same" }; }
      await push(memory.state(), mine); counts.pushed += 1; return { answer: "pushed", label: mine };
    }
    if (other.label === mine) { if (base !== mine) await store.setTag(MEMORY_REPOSITORY, SYNCED_TAG, mine); counts.same += 1; return { answer: "same", label: mine }; }
    // A registry state with a lower count than the one already agreed on is an older one put back (by its keeper,
    // or by a device that pushed after the registry lost its tag): it is not taken, and this device's goes up again.
    if (mine !== null && other.label !== base && other.state.count < agreed) { await push(memory.state(), mine); counts.older += 1; counts.pushed += 1; return { answer: "pushed", label: mine, older: other.label }; }
    // One with the same count that is not the agreed state is neither older nor newer: another device's, made beside
    // this one's. It is not taken; the two are made one, below.
    if (mine === null || (mine === base && other.state.count > agreed)) {
      const label = await memory.adopt(other.state);
      await store.setTag(MEMORY_REPOSITORY, SYNCED_TAG, label);
      counts.took += 1;
      return { answer: "took", label, state: memory.state() };
    }
    if (other.label === base) { await push(memory.state(), mine); counts.pushed += 1; return { answer: "pushed", label: mine }; }
    // Both changed since they last agreed.
    const here = memory.state();
    const made = merge ? await merge(here, other.state) : null;
    if (!made) counts.setAside += 1;
    const label = await memory.adopt({ prev: mine, rules: made?.rules ?? here.rules, means: made?.means ?? here.means, count: Math.max(here.count, other.state.count) + 1 });
    await push(memory.state(), label);
    counts.merged += 1;
    return { answer: "merged", label, other: other.label, state: memory.state() };
  }
  let chain = Promise.resolve();
  return {
    /** One sync at a time. */
    sync: () => { const next = chain.then(sync); chain = next.catch(() => {}); return next; },
    counts: () => ({ ...counts }),
  };
}
export { MEMORY_SCHEMA };
