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
