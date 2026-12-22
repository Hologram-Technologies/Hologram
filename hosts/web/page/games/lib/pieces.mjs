// Pieces by address. A piece is bytes named `blake3:` + 64 hex of those bytes. It is read from this device first
// (Cache Storage "hologram.kappa", entries /kappa/<hex>, the same stand-in store the home page's player uses), else
// fetched from `base` + <hex>, and in both cases hashed and compared with its address before it is handed out.
import { kappa } from "../../vendor/prism-code-0.11.14/src/blake3.mjs";

// A piece's file is <64 hex> + SUFFIX. A piece is bytes of any kind (a record, code, a core, a game), so the suffix
// says nothing about what is inside; it is there because a publishing host may refuse a file with no extension, and
// ".wasm" is one it carries byte for byte. The store's key on the device has no suffix.
export const SUFFIX = ".wasm";
const STORE = "hologram.kappa", FORM = /^blake3:[0-9a-f]{64}$/;
export const stats = { fetched: 0, fetchedBytes: 0, held: 0, heldBytes: 0, refused: 0 };

export async function piece(address, base) {
  if (!FORM.test(address)) throw new Error("not an address");
  const hex = address.slice(7), key = `/kappa/${hex}`;
  const store = typeof caches === "object" ? await caches.open(STORE).catch(() => null) : null;
  const had = store ? await store.match(key).catch(() => null) : null;
  if (had) {
    const bytes = new Uint8Array(await had.arrayBuffer());
    if (kappa(bytes) === address) { stats.held++; stats.heldBytes += bytes.length; return bytes; }
    stats.refused++; await store.delete(key).catch(() => {});
  }
  const answer = await fetch(new URL(hex + SUFFIX, base), { cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer" });
  if (!answer.ok) throw new Error(`no piece at ${address}`);
  const bytes = new Uint8Array(await answer.arrayBuffer());
  if (kappa(bytes) !== address) { stats.refused++; throw new Error("a piece does not match its address"); }
  stats.fetched++; stats.fetchedBytes += bytes.length;
  if (store) await store.put(key, new Response(bytes, { headers: { "content-type": "application/octet-stream" } })).catch(() => {});
  return bytes;
}

/** Keeps bytes on this device under their address. Returns the address. */
export async function hold(bytes) {
  const address = kappa(bytes), store = await caches.open(STORE);
  await store.put(`/kappa/${address.slice(7)}`, new Response(bytes, { headers: { "content-type": "application/octet-stream" } }));
  return address;
}

/** The pack of model files (make.mjs): per file a line "@", its address, a space, its length, then that many bytes.
 * Returns a map from address to bytes. The caller checks each against its address before use. */
export function unpackSources(bytes) {
  const all = new Map(), dec = new TextDecoder();
  for (let at = 0; at < bytes.length;) { const nl = bytes.indexOf(10, at); if (nl < 0 || bytes[at] !== 64) throw new Error("not a pack of sources"); const [address, length] = dec.decode(bytes.subarray(at + 1, nl)).split(" "); const n = Number(length); if (!Number.isInteger(n) || nl + 1 + n > bytes.length) throw new Error("not a pack of sources"); all.set(address, bytes.subarray(nl + 1, nl + 1 + n)); at = nl + 1 + n; }
  return all;
}
