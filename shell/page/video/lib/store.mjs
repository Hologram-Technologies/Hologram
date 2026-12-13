// store.mjs: what Video keeps on the device. A stand-in, like the home page's: the app's own store replaces it.
// Everything kept is bytes under the BLAKE3 address of those bytes, in Cache Storage "hologram.kappa" at /kappa/<address>
// (the same place and form the home page's player uses, so a piece either of them holds serves both).
//   piece   raw bytes (a poster, a subtitle file, 1 MiB of a film)        address = blake3 of the bytes
//   record  a JSON value (a manifest, a catalogue page, a title, a state)  address = blake3 of its canonical text
// Bytes read back are hashed again and used only when the hash is the address asked for.
// A name (an add-on's address on the network, "the watch state") points at the address last kept for it; the names are
// a plain map in localStorage. A name is not checked by anything: it only says where to look first.
import { kappa } from "../../vendor/prism-code-0.11.14/src/blake3.mjs";
import { canonical } from "../../kappa.mjs";

const CACHE = "hologram.kappa", NAMES = "hologram.video.names", KEPT = "hologram.video.kept", LIMIT = 384 * 1048576;
const ADDRESS = /^blake3:[0-9a-f]{64}$/, enc = new TextEncoder(), dec = new TextDecoder();
export const isAddress = (a) => typeof a === "string" && ADDRESS.test(a);
export const stat = { read: 0, readBytes: 0, refused: 0, kept: 0, keptBytes: 0 };

let cache = null;
const open = () => (cache ??= caches.open(CACHE).catch(() => null));
const readJson = (key, otherwise) => { try { return JSON.parse(localStorage.getItem(key) ?? "null") ?? otherwise; } catch { return otherwise; } };
let names = null, saving = 0;
const nameMap = () => (names ??= readJson(NAMES, {}));
const save = () => { clearTimeout(saving); saving = setTimeout(() => { try { localStorage.setItem(NAMES, JSON.stringify(nameMap())); } catch {} }, 200); };
addEventListener?.("pagehide", () => { if (names) try { localStorage.setItem(NAMES, JSON.stringify(names)); } catch {} });

/** Bytes under their address, or null. Bytes that no longer hash to the address are thrown away and not returned. */
export async function getPiece(address) {
  if (!isAddress(address)) return null;
  const c = await open(); if (!c) return null;
  const kept = await c.match(`/kappa/${address}`).catch(() => null); if (!kept) return null;
  const bytes = new Uint8Array(await kept.arrayBuffer());
  if (kappa(bytes) !== address) { stat.refused++; await c.delete(`/kappa/${address}`).catch(() => {}); return null; }
  stat.read++; stat.readBytes += bytes.length;
  return bytes;
}
/** Keeps bytes and answers their address (hashed here unless the caller has just hashed them). Film pieces count against a limit; the oldest go first. */
export async function putPiece(bytes, { type = "application/octet-stream", film = false, address = kappa(bytes) } = {}) {
  const c = await open();
  if (!c) return address;
  try {
    if (film) {
      const k = readJson(KEPT, { list: [], bytes: 0 });
      if (!k.list.some((x) => x[0] === address)) {
        while (k.bytes + bytes.length > LIMIT && k.list.length) { const [old, size] = k.list.shift(); k.bytes -= size; await c.delete(`/kappa/${old}`).catch(() => {}); }
        k.list.push([address, bytes.length]); k.bytes += bytes.length; localStorage.setItem(KEPT, JSON.stringify(k));
      }
    }
    await c.put(`/kappa/${address}`, new Response(bytes, { headers: { "content-type": type } }));
    stat.kept++; stat.keptBytes += bytes.length;
  } catch {}
  return address;
}
export const recordBytes = (record) => enc.encode(canonical(record));
export const addressOf = (record) => kappa(recordBytes(record));
export const putRecord = (record) => putPiece(recordBytes(record), { type: "application/json" });
export async function getRecord(address) { const bytes = await getPiece(address); if (!bytes) return null; try { return JSON.parse(dec.decode(bytes)); } catch { return null; } }

export const named = (name) => nameMap()[name] ?? null;
export const name = (key, address) => { if (address == null) delete nameMap()[key]; else nameMap()[key] = address; save(); };
export const namesWith = (prefix) => Object.entries(nameMap()).filter(([k]) => k.startsWith(prefix));
export async function recordNamed(key) { const a = named(key); return a ? getRecord(a) : null; }
export async function keepNamed(key, record) { const a = await putRecord(record); name(key, a); return a; }
/** Removes everything Video kept: names, and the pieces its film list holds. Records and pictures stay until the browser clears them. */
export async function forgetAll() { names = {}; try { localStorage.removeItem(NAMES); localStorage.removeItem(KEPT); } catch {} await caches.delete(CACHE).catch(() => {}); cache = null; }
