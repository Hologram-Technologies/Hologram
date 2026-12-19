// Derived artifacts by content address: what a pure, pinned step made from bytes named by their BLAKE3 label (a
// component transpiled by the pinned jco, say), kept across visits so the step runs once per input, ever, in this
// browser. A returning visit then pays a read and a hash instead of the step.
//
// Safe to keep because the step is a function of its inputs alone, and every input is in the key: the kinds of
// step, the label of each input (the component, the transpiler's own files) and its options. A new jco, or other
// bytes, is another key, so nothing is ever stale. What is kept is not trusted on its own:
//   - each output blob is kept under its own BLAKE3 label and hashed again when read;
//   - the record that ties the inputs to the outputs is sealed with HMAC-SHA-256 under the browser's
//     non-extractable receipt key (receipt.mjs), so storage edited below the page cannot plant a record;
//   - a record whose seal, labels or bytes do not hold is treated as absent and dropped, and the step runs again.
// With no Cache API (Node) or no key, nothing is kept and every lookup misses. It decides nothing.
import { blake3Hex } from "./hash.mjs";

export const DERIVED_SCHEMA = "holospace/derived/1";
const enc = new TextEncoder();
const hex = (bytes) => Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
const unhex = (text) => Uint8Array.from(text.match(/../g) ?? [], (h) => parseInt(h, 16));
const label = (bytes) => `blake3:${blake3Hex(bytes)}`;

/**
 * A cache over IndexedDB (`indexedDB`), sealed with `key` (an HMAC CryptoKey; receipt.mjs's receiptKey()).
 * IndexedDB, not the Cache API: measured 2026-11-30, the Cache API of Playwright's WebKit forgets everything at a
 * reload on a page with no service worker and takes 80 to 150 ms an operation there, where IndexedDB keeps it in all
 * three engines and takes 2 to 16 ms.
 * get(kind, inputs) gives { value, blobs } or null; put(kind, inputs, value, blobs) keeps them. `value` is any JSON;
 * `blobs` is [[name, Uint8Array]], kept by label. `stats` counts hits, misses and refusals.
 */
export function derivedCache({ indexedDB = globalThis.indexedDB, key = null, name = "holospace-derived" } = {}) {
  const stats = { hits: 0, misses: 0, refused: 0, kept: 0 };
  if (!indexedDB || !key || !globalThis.crypto?.subtle) {
    return Object.freeze({ enabled: false, stats, get: async () => { stats.misses += 1; return null; }, put: async () => false });
  }
  let opened = null;
  const open = () => (opened ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(name, 1);
    request.onupgradeneeded = () => { request.result.createObjectStore("records"); request.result.createObjectStore("blobs"); };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => { opened = null; reject(request.error); };
  }));
  const run = async (stores, mode, work) => {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(stores, mode);
      let result;
      Promise.resolve(work(tx)).then((value) => { result = value; }, reject);
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  };
  const ask = (store, keyOf) => new Promise((resolve, reject) => { const r = store.get(keyOf); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
  const recordKey = (kind, inputs) => `${kind}/${blake3Hex(enc.encode(JSON.stringify([kind, ...inputs])))}`;
  const sealOf = async (record) => hex(await crypto.subtle.sign("HMAC", key, enc.encode(JSON.stringify(record))));

  return Object.freeze({
    enabled: true,
    stats,
    async get(kind, inputs) {
      const at = recordKey(kind, inputs);
      const found = await run(["records", "blobs"], "readonly", async (tx) => {
        const kept = await ask(tx.objectStore("records"), at);
        if (!kept) return null;
        const blobs = [];
        for (const [, blobLabel] of Array.isArray(kept.blobs) ? kept.blobs : []) blobs.push(await ask(tx.objectStore("blobs"), blobLabel));
        return { kept, blobs };
      });
      if (!found) { stats.misses += 1; return null; }
      const refuse = async () => { stats.refused += 1; await run(["records"], "readwrite", (tx) => tx.objectStore("records").delete(at)).catch(() => {}); return null; };
      const { seal, ...record } = found.kept;
      if (record.schema !== DERIVED_SCHEMA || record.kind !== kind || JSON.stringify(record.inputs) !== JSON.stringify(inputs) || typeof seal !== "string") return refuse();
      let sound = false;
      try { sound = await crypto.subtle.verify("HMAC", key, unhex(seal), enc.encode(JSON.stringify(record))); } catch { sound = false; }
      if (!sound) return refuse();
      const blobs = [];
      for (let i = 0; i < record.blobs.length; i += 1) {
        const [blobName, blobLabel] = record.blobs[i];
        const bytes = found.blobs[i] instanceof Uint8Array ? found.blobs[i] : null;
        if (!bytes || label(bytes) !== blobLabel) return refuse();
        blobs.push([blobName, bytes]);
      }
      stats.hits += 1;
      return { value: record.value, blobs };
    },
    async put(kind, inputs, value, blobs = []) {
      const labelled = blobs.map(([blobName, bytes]) => [blobName, label(bytes), bytes]);
      const record = { schema: DERIVED_SCHEMA, kind, inputs, value, blobs: labelled.map(([blobName, l]) => [blobName, l]) };
      const sealed = { ...record, seal: await sealOf(record) };
      await run(["records", "blobs"], "readwrite", (tx) => {
        for (const [, l, bytes] of labelled) tx.objectStore("blobs").put(bytes, l);
        tx.objectStore("records").put(sealed, recordKey(kind, inputs));
      });
      stats.kept += 1;
      return true;
    },
  });
}
