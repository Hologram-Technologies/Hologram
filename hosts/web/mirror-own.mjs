// mirror-own.mjs: "Own" for a page a person (or Q, for them) has read. A kept page is one small record naming the page
// as the mirror drew it: its address, title, the κ label of its root (the BLAKE3 name over all its pieces) and when.
// The record is named by its own bytes, so anyone holding it can check it is unchanged. To say "this is mine", the
// person's wallet signs a short text that carries the record's name; the wallet's own signer does that, after the
// person's device check, never Q. Nothing here moves money or sends anything.
//
// Form 2 (UOR Containers, afflom/containers at b859324443a6e43c3d3f19560a063127d60d33aa, as reference only): the record
// is one canonical DAG-CBOR block, its root a CID link to the page's κ, and its name the block's CIDv1 (BLAKE3-256,
// dag-cbor). This moves the published JSON form (hologram/kept-page/1, named by blake3 of its JSON) to DAG-CBOR; a form 1
// record a device kept is upgraded by upgradeKept, after it is checked under form 1.
import { labelOf } from "./store.mjs";
import { cidOf, labelOfCid } from "./kappa-cid.mjs";
import { openAnswers } from "./browser-act.mjs";
// The page's root: a mirror root is a DAG-CBOR block's CID; a κ label (older roots, other drawings) is linked as raw.
const rootLink = (root) => new Link(/^blake3:/.test(String(root)) ? cidOf(String(root), "raw") : (labelOfCid(root), String(root)));
const isRoot = (root) => { try { rootLink(root); return true; } catch { return false; } };
import { encode, cidOfBlock, Link, PAYLOAD } from "./kappa-blocks.mjs";

export const KEPT = "hologram/kept-page/2";
const KEPT1 = "hologram/kept-page/1";
const enc = new TextEncoder();

/** The one block of a record: canonical DAG-CBOR, so the same page kept the same way has the same name. */
export const bytesOf = (r) => encode({ kind: KEPT, url: String(r.url), title: String(r.title ?? ""), root: rootLink(r.root), at: String(r.at) });
const bytesOf1 = (r) => enc.encode(JSON.stringify({ kind: KEPT1, url: String(r.url), title: String(r.title ?? ""), root: String(r.root), at: String(r.at) }));

/** A kept page from what the mirror drew. Gives { record, name }. */
export function keepPage({ url, title = "", root, at = new Date().toISOString() }) {
  if (!/^https?:\/\//.test(String(url))) throw Object.assign(new Error("only a web page is kept"), { code: "own.url" });
  if (!isRoot(root)) throw Object.assign(new Error("the page has no κ root yet"), { code: "own.root" });
  const record = { kind: KEPT, url: String(url), title: String(title).slice(0, 200), root, at };
  const block = bytesOf(record);
  if (block.length > PAYLOAD) throw Object.assign(new Error("a kept page's record is one block of at most 262144 bytes; this address is too long"), { code: "own.size" });
  return { record, name: cidOfBlock(block) };
}

/** Whether a record is the one its name says. */
export const checkKept = (record, name) => { try { return record?.kind === KEPT && cidOfBlock(bytesOf(record)) === name; } catch { return false; } };

/** A kept page as form 2: a form 2 one as it is, a form 1 one made again from its own fields once it checks under
 * form 1 (the same url, title, root and time), anything else null. */
export function upgradeKept(kept) {
  if (checkKept(kept?.record, kept?.name)) return kept;
  const r = kept?.record;
  if (r?.kind !== KEPT1 || labelOf(bytesOf1(r)) !== kept?.name) return null;
  try { return keepPage({ url: r.url, title: r.title, root: r.root, at: r.at }); } catch { return null; }
}

/** The words the wallet signs for a kept page: short, readable, and carrying the record's name (under 1000 characters,
 * the wallet signer's limit for a message). */
export function ownWords({ record, name }) {
  return [`I keep this page in Hologram.`, `Page: ${record.url}`, `Kept: ${record.at}`, `Name: ${name}`].join("\n").slice(0, 1000);
}

// ---- The one connection between the Browser (the person, or Q for them) and the wallet: the model QWallet
// (browser/app/src/QWallet.lex.tex, 5 theorems). The Browser can ask for exactly one thing, that the wallet sign the
// words of a kept page; the words must carry the page's name; only on a test network; and the wallet signs only after
// its own device check of the person. Q gets no more than the person. Anything else is refused before it is sent.
export const ASK = "hologram/wallet-ask/1";
export const WHO = Object.freeze({ person: 0, q: 1 });
export const GATE = Object.freeze({ refuse: 0, showToPerson: 1, signIt: 2 });

export const LIST = "1 1 2 2 2\n000000000000121000000000000000000000000000000000000000000000000000121000000000000000000000000000000000000000";
const walletListed = openAnswers(LIST);

/** The model's walletGate: 0 refuse, 1 show it to the person, 2 sign it. The list is QWallet's proved answers.
 * A request the reader refuses still answers as it did, by the same equalities. */
export function walletGate(who, ask, wordsCarryName, testNet, deviceChecked) {
  try { return walletListed(who, ask, wordsCarryName, testNet, deviceChecked); }
  catch { return ask === 0 && wordsCarryName === 1 && testNet === 1 ? (deviceChecked === 1 ? 2 : 1) : 0; }
}

/** The request the Browser hands the wallet for a kept page, or null when the model refuses it. The Browser never
 * holds the device check, so what it can reach is at most "show it to the person"; the wallet decides the rest. */
export function walletAsk(kept, { who = WHO.person, testNet = true } = {}) {
  if (!checkKept(kept?.record, kept?.name)) return null;
  const words = ownWords(kept);
  const gate = walletGate(who, 0, words.includes(kept.name) ? 1 : 0, testNet ? 1 : 0, 0);
  if (gate !== GATE.showToPerson) return null;
  return { kind: ASK, ask: "own-page", who: who === WHO.q ? "q" : "person", name: kept.name, words };
}
