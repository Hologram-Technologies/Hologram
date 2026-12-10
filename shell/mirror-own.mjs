// mirror-own.mjs: "Own" for a page a person (or Q, for them) has read. A kept page is one small record naming the page
// as the mirror drew it: its address, title, the κ label of its root (the BLAKE3 name over all its pieces) and when.
// The record is named by its own bytes, so anyone holding it can check it is unchanged. To say "this is mine", the
// person's wallet signs a short text that carries the record's name; the wallet's own signer does that, after the
// person's device check, never Q. Nothing here moves money or sends anything.
import { labelOf } from "./store.mjs";

export const KEPT = "hologram/kept-page/1";
const enc = new TextEncoder();

/** The one byte form of a record: fixed key order, so the same page kept the same way has the same name. */
export const bytesOf = (r) => enc.encode(JSON.stringify({ kind: KEPT, url: String(r.url), title: String(r.title ?? ""), root: String(r.root), at: String(r.at) }));

/** A kept page from what the mirror drew. Gives { record, name }. */
export function keepPage({ url, title = "", root, at = new Date().toISOString() }) {
  if (!/^https?:\/\//.test(String(url))) throw Object.assign(new Error("only a web page is kept"), { code: "own.url" });
  if (!/^blake3:[0-9a-f]{64}$/.test(String(root))) throw Object.assign(new Error("the page has no κ root yet"), { code: "own.root" });
  const record = { kind: KEPT, url: String(url), title: String(title).slice(0, 200), root, at };
  return { record, name: labelOf(bytesOf(record)) };
}

/** Whether a record is the one its name says. */
export const checkKept = (record, name) => record?.kind === KEPT && labelOf(bytesOf(record)) === name;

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

/** The model's walletGate, replayed: 0 refuse, 1 show it to the person, 2 sign it. */
export function walletGate(who, ask, wordsCarryName, testNet, deviceChecked) {
  return ask === 0 && wordsCarryName === 1 && testNet === 1 ? (deviceChecked === 1 ? 2 : 1) : 0;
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
