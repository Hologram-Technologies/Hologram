// kappa-decide.mjs: the storage decisions, asked of the built LexLean app (shell/kappa-rules, built by prism-code into
// kappa-rules/kappa-storage.holo). The hosts beside it fetch, hash-check and store; whenever they must choose, they lay
// out the facts as bytes and take the app's answer. Nothing here decides: a question is facts in, the answer out.
//
// The app is loaded once and verified by its digests (vendor/prism-code loadArchive). A question it cannot answer
// is a refusal, never a guess.
import { loadArchive } from "./vendor/prism-code/src/index.mjs";

const HOLO = new URL("./kappa-rules/kappa-storage.holo", import.meta.url);
let app = null;
/** Where the rules app's bytes are read from when not from a file. A service worker reads its κ object here. */
export const source = { get: (url) => fetch(url) };
async function bytesOf(url) {
  if (url.protocol === "file:") { const { readFile } = await import("node:fs/promises"); return new Uint8Array(await readFile(url)); }
  const r = await source.get(url); if (!r.ok) throw Object.assign(new Error(`the storage rules app did not load (${r.status})`), { code: "decide.load" });
  return new Uint8Array(await r.arrayBuffer());
}
const rules = () => (app ??= bytesOf(HOLO).then((b) => loadArchive(b, {})).then((a) => {
  if (a.identities?.verified !== true) throw Object.assign(new Error("the storage rules app is not the build it says it is"), { code: "decide.load" });
  return a;
}));

const u64 = (n) => { if (!Number.isSafeInteger(n) || n < 0) throw new RangeError(`not a count: ${n}`); const b = new Uint8Array(8); new DataView(b.buffer).setBigUint64(0, BigInt(n)); return b; };
const join = (...parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let i = 0; for (const p of parts) { out.set(p, i); i += p.length; } return out; };
/** One question to the app; its answer is text. */
export async function ask(bytes) { return new TextDecoder().decode(await (await rules()).dispatch(bytes)); }

/** After a placement: "sign", or why not, in the order a caller can act on ("refuse: payment" | "refuse: terms" | "refuse: unheld"). Rules.refusal. */
export const refusal = ({ held, need, asking, unmet }) => ask(join(Uint8Array.of(0x72), u64(held), u64(need), u64(asking), u64(unmet)));
/** Whether a store holds an object after a placement. Rules.holds. */
export const holds = async ({ takesWrites, failed, placed, total }) => (await ask(join(Uint8Array.of(0x68, takesWrites ? 1 : 0), u64(failed), u64(placed), u64(total)))) === "holds";

/**
 * The facts of one signed head, in the model's order (Rules.linkFails). Each is true when it holds; a fact the host could
 * not reach because an earlier one failed is false. Gives "ok" or the reason for the first that fails.
 */
export const LINK_FACTS = ["wellFormed", "namesLog", "signerIsPrism", "namespaceIsSigner", "sameSigner", "logResolves", "logIsNamed", "logKeepsPrior", "isHeadAction", "payloadIsHead", "prismAllows", "follows", "readable", "countsTrue"];
export const link = (facts) => ask(join(Uint8Array.of(0x61), Uint8Array.from(LINK_FACTS.map((k) => (facts[k] === true ? 1 : 0)))));
/** Which head of a vault counts (Rules.chosen): "none", "current" or "fork", from the live chains and their distinct newest ends. */
export const chosen = ({ live, ends }) => ask(join(Uint8Array.of(0x63), u64(live), u64(ends)));
/** Whether a head at seqB is later than one at seqA (Rules.laterWins). */
export const later = async (seqA, seqB) => (await ask(join(Uint8Array.of(0x6c), u64(seqA), u64(seqB)))) === "later";

const bits = (...b) => Uint8Array.from(b.map((x) => (x === true ? 1 : 0)));
/** Whether a pointer is taken (Rules.pointerFails): "ok" or the code of the first fact that fails, in the model's order. */
export const pointer = ({ keyOk, sigOk, sizeOk, formKnown, signed }) => ask(join(Uint8Array.of(0x70), bits(keyOk, sigOk, sizeOk, formKnown, signed)));
/** Whether a checked pointer replaces the one kept (Rules.pointerKept): "keep", "pointer.untrusted", "already kept" or "older than the one kept". */
export const kept = ({ trusted, haveKept, keptSeq, seq }) => ask(join(Uint8Array.of(0x6b), bits(trusted, haveKept), u64(keptSeq), u64(seq)));
/** The step one channel promotion meets (ChannelStep.stepOf): moved, already, older, conflict, untrusted, missing or signature. */
export const step = ({ held, signed, trusted, hasNow, nowSeq, topSeq, same, descends }) =>
  ask(join(Uint8Array.of(0x73), bits(held, signed, trusted, hasNow, same, descends), u64(nowSeq), u64(topSeq)));
/** A fact as the hub's rules read one: 1 when it holds, 2 when it does not, 0 when it was not told. */
const yn = (...b) => Uint8Array.from(b.map((x) => Number(x === true) + 2 * Number(x === false)));
/**
 * What a device opens of the release its channel names (the hub's Kappa.Release.opensAnswer): "keep" (the one named
 * is already current and whole), "take" (the named one, newly whole), "held" (the named one is refused and another
 * release is held whole: that one keeps opening) or "none" (refused, and no other whole release is held). `step` is
 * the hub's number for what the channel step did (1 moved, 2 already current, 6 no promotion known); `listK` and
 * `headK` are 1 and 1 when the list read is the one the head names, 1 and 2 when it is not, 0 when unknown.
 */
export const take = ({ step, listK, headK, whole, other }) => ask(join(Uint8Array.of(0x74, step, listK, headK), yn(whole, other)));
/** The hub's name for why the release named is not taken (Kappa.Release.refusalName of takeAnswer), such as "release.files". */
export const why = ({ step, listK, headK, whole }) => ask(join(Uint8Array.of(0x77, step, listK, headK), yn(whole)));
/**
 * Whether the files of the release named must be measured (the hub's Kappa.Release.measureAnswer): "recorded" only
 * for the release already current, when its note and its blocks are kept in one store and no read has failed since;
 * otherwise "measure". `step` is the hub's number, as for `take`.
 */
export const files = ({ step, oneStore, readFailed }) => ask(join(Uint8Array.of(0x66, step), yn(oneStore, readFailed)));
/** Whether the kept checkpoint is used (Kappa.Release.checkpointAnswer, KN-44): "use", or "absent" when it is not named or its bytes are not its name. */
export const checkpoint = ({ named, matches }) => ask(join(Uint8Array.of(0x6d), yn(named, matches)));
/**
 * The step a moved release meets against the last one taken whole (Kappa.Release.stepAboveFloor, by Rules.pointerKept,
 * KN-44): the hub's step number, 3 when the release found is older than the one kept whole. `seqOk` says whether the
 * whole record's sequence number was a count; when it was not, the record counts as none.
 */
export const floor = async ({ step, haveWhole, seqOk, wholeSeq, seq }) => Number(await ask(join(Uint8Array.of(0x67, step), bits(haveWhole, seqOk), u64(wholeSeq), u64(seq))));
/** Whether the worker answers a request from the site (ChannelStep.oursAnswer): "ours", "pass" or "unopened". */
export const ours = ({ get, home, loader, kept }) => ask(join(Uint8Array.of(0x76), yn(get, home, loader, kept)));
/**
 * What the worker answers once it has tried the site (ChannelStep.servesAnswer): "serve0" to "serve2" (the first of
 * the keys tried that is in the site), "missing" (the site's own 404 page), "absent" (a plain 404) or "unopened".
 * Each fact is a number as the rules read one: 1 yes, 2 no, 0 not told (a read that failed).
 */
export const serves = ({ opened, found, page }) => ask(Uint8Array.of(0x78, opened, ...found, page));
/** Which site a look leaves open (ChannelStep.afterLook): "now" (the one just opened), "before" or "none". */
export const after = ({ now, before }) => ask(Uint8Array.of(0x62, now, before));
/** Whether a newer release is looked for now (ChannelStep.looksAgain): "look" or "wait". Times in milliseconds. */
export const looks = ({ opened, elapsed, look }) => ask(join(Uint8Array.of(0x6f), bits(opened), u64(elapsed), u64(look)));
/** What a loader page does `since` milliseconds after it last reloaded (ChannelStep.loaderReloads): "reload" or "outside". */
export const loader = (since) => ask(join(Uint8Array.of(0x64), u64(since)));
/** Enough valid signatures for a signer set (ChannelStep.quorum). */
export const quorum = async (valid, need) => (await ask(join(Uint8Array.of(0x71), u64(valid), u64(need)))) === "enough";

/**
 * The size a private file of `size` bytes is padded to before it is sealed (Rules.padTo): the model gives the step of
 * the size's class (Rules.padStep), and the size rounds up to a whole number of steps, 1 byte counting for an empty file.
 */
export async function padTo(size) {
  const step = Number(await ask(join(Uint8Array.of(0x7a), u64(size))));
  if (!Number.isSafeInteger(step) || step <= 0) throw new Error(`the rules app gave no step for ${size}`);
  return Math.ceil(Math.max(size, 1) / step) * step;
}
