// The person's κ-session for Dashboard settings, owned by the wallet frame because the frame holds the key.
// Kappa.Session decides every step, merge and placement (KSN-01..35); this file only builds its requests from facts the
// frame holds, moves bytes, and keeps what the model accepted. BLAKE3 is the host's, since prism-code has no primitive for it.

const enc = new TextEncoder(), dec = new TextDecoder();
const join = (...parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out; };
const u64 = n => { const b = new Uint8Array(8); new DataView(b.buffer).setBigUint64(0, BigInt(n)); return b; };
const word = (b, at) => Number(new DataView(b.buffer, b.byteOffset + at, 8).getBigUint64(0));
const bit = x => Uint8Array.of(Number(Boolean(x)));
const hex = b => [...b].map(x => x.toString(16).padStart(2, '0')).join('');
const unhex = s => Uint8Array.from(String(s).match(/../g), h => parseInt(h, 16));
const ZERO = new Uint8Array(32);
// Levels as Kappa.Session counts them: none 0, read 1, write 2, own 3. A settings step needs Write.
export const LEVEL = { none: 0, read: 1, write: 2, own: 3 };
export const SETTING = { theme: 1, language: 2 };

// Requests, kind 110 ('n') and one sub-kind byte. Each κ is 32 bytes; the model compares pairs itself.
const q = (sub, ...parts) => join(Uint8Array.of(110, sub.charCodeAt(0)), ...parts);
export const inputQuestion = (item, value) => q('i', Uint8Array.of(item), u64(value));
const stepParts = s => [s.runtime, s.runtimeExpected, s.prev, s.head, s.key, s.grantKey, Uint8Array.of(s.level, s.need), bit(s.signed), u64(s.headSeq), u64(s.stepSeq)];
export const stepQuestion = s => q('s', ...stepParts(s));
export const mergeStepQuestion = s => q('j', ...stepParts(s), bit(s.namesOther), u64(s.conflicts), u64(s.resolved));
export const itemQuestion = (base, ours, theirs) => q('m', u64(base), u64(ours), u64(theirs));
export const placeQuestion = p => q('a', u64(p.holders), bit(p.onDevice), u64(p.providers), u64(p.need), u64(p.asking), u64(p.unmet));
export const recoveryCreateQuestion = ({ allowed, onSheet }) => q('c', bit(allowed), bit(onSheet));
export const recoveryUseQuestion = r => q('y', bit(r.opens), bit(r.used), u64(r.paperEpoch), u64(r.currentEpoch), Uint8Array.of(r.level));
export const shareQuestion = s => q('z', bit(s.locatorMatches), bit(s.addressIsSealed), bit(s.addressIsPlain), bit(s.placed));
/** What a session is bound to: a fixed label per kind, never the rules app's κ, so a rebuild breaks no session. A rule change
 *  that alters what a step means takes a new label (…/2) and an explicit migration step signed at Own. */
export const runtimeLabel = kind => enc.encode(`hologram.session/1 runtime ${kind}`);
/** The exact bytes a step's κ is taken over (Kappa.Session.stepBytes). */
export const stepBytes = (runtime, head, seq, input) => join(enc.encode('hologram.session/1 step'), runtime, head, u64(seq), input);

/**
 * One session over injected powers: `dispatch` (the rules app, bytes in and out), `blake3` (32-byte κ), `sign(head, step)`
 * (the frame's signer under SIG-06, answering {envelope} or {refused}), `vault` ({put(bytes) → placement facts, list() → steps})
 * and `store` ({get, put}). `runtime` is BLAKE3 of runtimeLabel(kind); `key` is this device's key κ; `judgedBy` is the κ of the
 * rules app that judged each step, kept beside its envelope so anyone can replay the step against those rules later.
 */
export function createSession({ dispatch, blake3, sign, vault, store, runtime, key, judgedBy }) {
  const ask = async bytes => dispatch(bytes);
  const text = async bytes => dec.decode(await ask(bytes));
  const load = async () => ({ head: hex(ZERO), seq: 0, items: {}, base: {}, ...(await store.get('ksession')) });
  const out = s => ({ head: s.head, seq: s.seq, items: s.items });

  // Write one setting: the model turns the page's {item, value} into the step's input, or refuses it.
  async function step(m) {
    const input = await ask(inputQuestion(Number(m.item) & 255, Number(m.value) >>> 0));
    if (input.length !== 9) return { refused: dec.decode(input) };
    const s = await load(), seq = s.seq + 1, head = unhex(s.head);
    const kappa = blake3(stepBytes(runtime, head, seq, input));
    const signed = await sign(s.head, hex(kappa));
    const facts = { runtime, runtimeExpected: runtime, prev: head, head, key, grantKey: key, level: LEVEL.own, need: LEVEL.write, signed: Boolean(signed.envelope), headSeq: s.seq, stepSeq: seq };
    const said = await text(stepQuestion(facts));
    if (said !== 'step: accept') return { refused: signed.refused ?? said };
    const placed = await vault.put(seq, join(stepBytes(runtime, head, seq, input), enc.encode(JSON.stringify({ envelope: signed.envelope, judgedBy }))));
    const agreed = await text(placeQuestion({ asking: 0, unmet: 0, ...placed }));
    if (agreed !== 'place: agree the head') return { refused: agreed };
    const value = word(input, 1), next = { ...s, head: hex(kappa), seq, items: { ...s.items, [input[0]]: value } };
    await store.put('ksession', next);
    return out(next);
  }

  // session.sync waits on Storage's vault read contract: other devices' steps must be read and each checked by (110,'s')
  // before (110,'m') and (110,'j') merge them.
  return { step: m => step(m), read: async () => out(await load()) };
}
