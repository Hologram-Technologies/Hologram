// Q's skills as a model the running page is causally connected to (generated-only plan, rules 7 and 8).
//
// Every object here is a κ object in the UOR Containers layout (afflom/containers), through shell/kappa-blocks.mjs:
// the model, each step, and the checker holo itself. The page is handed one κ, the model's. It reads the model's
// state from that block, opens the checker holo by the κ the state pins, and asks the checker for every decision:
// whether a step is accepted, what the next state is, what a skill does, what the page shows.
//
// This file decides nothing. It has no conditional on purpose: it carries bytes in and out and stores what the
// model answers. A refused step gets the same state and parent back from the model, so the stored model is the same
// bytes and the same κ: no change, and no branch here to make it so. Its rows are in hub/model/hosts.toml as debt
// (js-projection, crypto-hash, crypto-signatures, browser-dom): the κ hashing and Ed25519 checks are the host's until
// prism-code has those primitives.
import { decode, wrap, encode, toBlocks, cidOfBlock, fromBlocks, Link } from "../../shell/kappa-blocks.mjs";
import { cidOf, labelOfCid } from "../../shell/kappa-cid.mjs";
import { openHolo, kappa } from "../../shell/kernel.mjs";

export const MODEL = "hologram.evolve/1";
export const STEP = "hologram.evolve/1 step";
export const ROLE = Object.freeze({ person: 1, q: 2, verifier: 3 });
export const ZERO = "0 0 0 0 0 0 0 0";

/** The eight 32-bit words of the BLAKE3 digest a CID names: how the model reads a κ. */
export const wordsOf = (cid) => labelOfCid(cid).label.slice(7).match(/.{8}/g).map((h) => parseInt(h, 16));
/** The dag-cbor CID of eight words: a κ the model answered, as a name in the store. */
export const cidOfWords = (words) => cidOf(`blake3:${words.map((w) => w.toString(16).padStart(8, "0")).join("")}`, "dag-cbor");
export const nums = (text) => String(text).split(" ").map(Number);

/** A block store held in memory: get by CID, put bytes (named by their own κ). */
export function memoryStore(entries = []) {
  const held = new Map(entries);
  const put = (bytes) => { const cid = cidOfBlock(bytes); held.set(cid, bytes); return cid; };
  return { held, get: async (cid) => held.get(cid), put, putValue: (value) => put(wrap(value)) };
}

/** A value stored as one wrapped block, read back with every block checked against its κ. */
export const readValue = async (store, cid) => decode(await fromBlocks(cid, store.get));

/** The checker holo into the store as a chain of blocks; its root CID is the κ a model pins. */
export function putHolo(store, holoBytes) {
  const { root, blocks } = toBlocks(holoBytes);
  [...blocks].map(([cid, bytes]) => store.held.set(cid, bytes));
  return root;
}

/** The first model: the pinned checker, the exam's rule (how many recorded runs a skill must fit), no runs, no skills. */
export const genesis = (store, checkerRoot, minFit) =>
  store.putValue({ model: MODEL, state: [...wordsOf(checkerRoot), minFit, 0, 0].join(" "), parent: ZERO });

/**
 * Open the model a κ names: its block, then the checker its state pins, read block by block against that κ and
 * opened by shell/kernel.mjs (a holo that verifies and replays its own vectors). Nothing is loaded by path.
 */
export async function openModel(store, cid) {
  const model = await readValue(store, cid);
  const state = nums(model.state);
  const checkerCid = cidOfWords(state.slice(0, 8));
  const holoBytes = await fromBlocks(checkerCid, store.get);
  const checker = await openHolo({ holoBytes, pin: kappa(holoBytes) });
  const vectors = await checker.replay();
  return { cid, model, state, checkerCid, vectors, ask: (line) => checker.ask("e", line) };
}

/**
 * The signing keys (Ed25519): the person's, Q's, and the verifier's. The verifier is the runtime's control plane: it
 * records what ran and may tighten the rules, and Q's code is never handed its key. Nothing waits on the person; their
 * key is kept for the steps only they may take (loosening a rule, moving the checker). Made fresh here; in the app the
 * person's is the Prism ID frame's.
 */
export async function makeKeys() {
  const make = () => crypto.subtle.generateKey("Ed25519", false, ["sign", "verify"]);
  const person = await make(), q = await make(), verifier = await make();
  return { person, q, verifier, byRole: [null, person.publicKey, q.publicKey, verifier.publicKey] };
}

/** A step, signed by `who` (a key pair) claiming `role`. The step is a κ object; its prev is the κ it extends. */
export async function sign(store, who, role, prev, op, payload) {
  const step = { kind: STEP, op, prev: new Link(prev), signer: role, payload };
  const bytes = encode(step);
  const signature = new Uint8Array(await crypto.subtle.sign("Ed25519", who.privateKey, bytes));
  const cid = store.putValue({ step, signature });
  return { cid, step, bytes, signature };
}

/** 1 when the signature is the claimed role's, else 0: the host's check, handed to the model as a number. */
const signedBit = async (keys, s) => Number(await crypto.subtle.verify("Ed25519", keys.byRole[s.step.signer], s.signature, s.bytes));

/** Store what the model answered as the next model. Gives { message, cid }: the same cid when it refused. */
function commit(store, answer) {
  const [message, state, parent] = answer.split("\n");
  return { message, cid: store.putValue({ model: MODEL, state, parent }) };
}

/** A skill step or a rule step (op 7). The checker decides which it is, whether it is accepted, and what follows. */
export async function apply(store, keys, rt, s) {
  const line = [7, s.step.signer, await signedBit(keys, s), ...wordsOf(s.step.prev.cid), ...wordsOf(rt.cid), ...nums(rt.model.parent), rt.state.length, ...rt.state, ...nums(s.step.payload)];
  return commit(store, await rt.ask(line.join(" ")));
}

/** Undo (op 9): back to the parent model, a rule step when it changes the rules. */
export async function undo(store, keys, rt, s) {
  const parent = await readValue(store, cidOfWords(nums(rt.model.parent)));
  const back = nums(parent.state);
  const line = [9, s.step.signer, await signedBit(keys, s), ...wordsOf(s.step.prev.cid), ...wordsOf(rt.cid), ...nums(rt.model.parent), ...nums(parent.parent), back.length, ...back, ...rt.state];
  return commit(store, await rt.ask(line.join(" ")));
}

/**
 * Run skill `i` on words (op 8): no model, no network. The outcome is the skill's whatever is signed; the run enters the
 * exam only when `s` is a step the verifier (or the person) signed, chained from the running model. Its payload is
 * the skill's index and the words.
 */
export async function run(store, keys, rt, s) {
  const line = [8, s.step.signer, await signedBit(keys, s), ...wordsOf(s.step.prev.cid), ...wordsOf(rt.cid), ...nums(rt.model.parent), ...nums(s.step.payload), ...rt.state];
  const [outcome, state, parent] = (await rt.ask(line.join(" "))).split("\n");
  return { outcome: nums(outcome), cid: store.putValue({ model: MODEL, state, parent }) };
}
/** The payload of a run: the skill's index, then the words with their count first. */
export const runPayload = (i, words) => [i, words.length, ...words].join(" ");

/**
 * Tighten (op 12): the model decides how far, to the fewest recorded runs any admitted skill fits, never lower. The
 * verifier only signs the request; the payload is empty.
 */
export async function tighten(store, keys, rt, s) {
  const line = [12, s.step.signer, await signedBit(keys, s), ...wordsOf(s.step.prev.cid), ...wordsOf(rt.cid), ...nums(rt.model.parent), ...rt.state];
  return commit(store, await rt.ask(line.join(" ")));
}

/**
 * A finished task enters the exam (op 10) only by a rule step, signed by the verifier (or the person): the records are
 * the ruler every new skill is judged by, so Q, which proposes skills, never writes them. The payload is the record.
 */
export async function recordTask(store, keys, rt, s) {
  const line = [10, s.step.signer, await signedBit(keys, s), ...wordsOf(s.step.prev.cid), ...wordsOf(rt.cid), ...nums(rt.model.parent), ...nums(s.step.payload), ...rt.state];
  return commit(store, await rt.ask(line.join(" ")));
}
/** The payload of a task's record: its words and its calls, each with its length first. */
export const taskRecord = (t) => [t.words.length, ...t.words, t.calls.length, ...t.calls].join(" ");

/** Q learns from the exam's last two records and proposes the skill, judged in the same model call (op 11). */
export async function proposeLearned(store, keys, rt, s, table) {
  const line = [11, s.step.signer, await signedBit(keys, s), ...wordsOf(s.step.prev.cid), ...wordsOf(rt.cid), ...nums(rt.model.parent), ...table, ...rt.state];
  return commit(store, await rt.ask(line.join(" ")));
}

/**
 * One autonomous cycle, the same every time and with no person: the verifier records the task Q finished, Q learns
 * from the last two records and proposes, the pinned checker and the exam decide, and the model's own rule tightens
 * the exam as far as the recorded runs allow. A refusal leaves the κ as it was.
 */
export async function cycle(store, keys, rt, task, table) {
  const recorded = await recordTask(store, keys, rt, await sign(store, keys.verifier, ROLE.verifier, rt.cid, 10, taskRecord(task)));
  const after = await openModel(store, recorded.cid);
  const proposed = await proposeLearned(store, keys, after, await sign(store, keys.q, ROLE.q, after.cid, 11, table.join(" ")), table);
  const learned = await openModel(store, proposed.cid);
  const tightened = await tighten(store, keys, learned, await sign(store, keys.verifier, ROLE.verifier, learned.cid, 12, ""));
  return { recorded: recorded.message, proposed: proposed.message, tightened: tightened.message, cid: tightened.cid };
}

/**
 * One agreed head for one model: steps run one at a time against it. `fn(rt)` gets the model at the head and gives a
 * step's result; the head becomes that result's κ (the same κ when the model refused). A step signed against an older
 * head is refused by the model's own chaining rule, so concurrent writers never fork the model; a writer that signs
 * inside `fn` signs against the head it is given, so nothing it records is lost.
 */
export function writer(store, cid) {
  let head = cid, tail = Promise.resolve();
  const step = (fn) => {
    const run = tail.then(async () => { const out = await fn(await openModel(store, head)); head = out.cid; return out; });
    tail = run.then(() => {}, () => {});
    return run;
  };
  return { head: () => head, step };
}

/** Learn a skill from two finished runs (op 4), against the device's tool table and fixed phrases. */
export const learn = (rt, a, b, table) => rt.ask([4, a.words.length, ...a.words, a.calls.length, ...a.calls, b.words.length, ...b.words, b.calls.length, ...b.calls, ...table].join(" "));

/** What the page shows, from the model (op 5). */
export const view = (rt) => rt.ask([5, ...rt.state].join(" "));
