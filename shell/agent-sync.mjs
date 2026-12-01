// What the agent knows, shared between the person's devices (docs/CURSOR-PARITY.md 3.7, 3.10; HK-32 index, HK-37 memo):
// an index root (the tree κ, the embedding model and its chunk vectors by κ) and memo entries, each as a signed object
// kept by κ and sent by device sync, which seals every message under the Prism ID's key (nothing is pushed anywhere
// else unless the person chooses). The receiving device takes them only as the memo word allows: the same inputs (the
// tree and the model it searches with), a pure step, and signed by one of the person's own devices; a peer's or an
// unsigned entry is used only once derived again here. So a second device searches a tree it knows with no embedding.
import { ask } from "./agent-kernel.mjs";
import { canonical } from "./agent-context.mjs";
import { signObject, signerOf } from "./agent-capsule.mjs";

export const INDEX_ROOT_SCHEMA = "holospace/index-root/1";
export const MEMO_SHARE_SCHEMA = "holospace/memo-share/1";
const enc = new TextEncoder();
const dec = new TextDecoder();
const b64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const source = (who, me) => (who?.account === me ? "device" : "peer");

/** The index root of `index` for `model`, signed: { label, blobs } to share (the vector table first). */
export async function shareIndex({ index, model, identity, store }) {
  const table = index.vectorTable(model).map(([k, scale, q]) => [k, scale, b64(new Uint8Array(q.buffer, q.byteOffset, q.byteLength))]);
  const vectors = (await store.putBlob(enc.encode(canonical({ model, table })))).label;
  const root = { schema: INDEX_ROOT_SCHEMA, tree: index.label, model, vectors, chunks: table.length };
  const { label } = await store.putBlob(enc.encode(canonical(await signObject(identity, root))));
  return { label, blobs: [vectors] };
}

/**
 * Adopt the index root kept under `label` into `index` for `model`, when the memo word answers reuse. Gives
 * { answer, adopted }: `adopted` chunk vectors taken, none when the word answered compute.
 */
export async function adoptIndex({ kernels, verify, origin, me, store, label, index, model }) {
  const { value: root, who, signature } = await signerOf(JSON.parse(dec.decode(await store.getBlob(label))), { verify, origin });
  const answer = await ask(kernels, "memo", { inputs: root.schema === INDEX_ROOT_SCHEMA && root.tree === index.label && root.model === model ? "match" : "differ", step: "pure", source: source(who, me), signed: signature === "valid" && who?.account === me ? "yes" : "no", rederived: "no" });
  if (answer !== "reuse") return { answer, adopted: 0 };
  const { table } = JSON.parse(dec.decode(await store.getBlob(root.vectors)));
  return { answer, adopted: index.adoptVectors(model, table.map(([k, scale, q]) => [k, scale, new Int8Array(unb64(q).buffer)])) };
}

/** This device's own memo entries, signed: { label } to share. */
export async function shareMemo({ memo, identity, store }) {
  const { label } = await store.putBlob(enc.encode(canonical(await signObject(identity, { schema: MEMO_SHARE_SCHEMA, entries: memo.own() }))));
  return { label };
}

/**
 * Take the memo entries kept under `label` into `memo`, each marked with who kept it and whether it is signed by one of
 * the person's devices; the memo word decides each use (memo.get). Gives the number taken.
 */
export async function takeMemo({ verify, origin, me, store, label, memo }) {
  let envelope; try { envelope = JSON.parse(dec.decode(await store.getBlob(label))); } catch { return 0; }
  const { value, who, signature } = await signerOf(envelope, { verify, origin });
  if (value.schema !== MEMO_SHARE_SCHEMA || !Array.isArray(value.entries)) return 0;
  const signed = signature === "valid" && who?.account === me;
  for (const { key, value: kept } of value.entries) memo.take(key, kept, { source: source(who, me), signed });
  return value.entries.length;
}
