// A machine's last screen, kept when it goes to sleep and shown the moment its tab opens again, while the wake runs.
//
// It is the machine's own last whole frame, never a drawn one, and it is a picture: the machine under it is not
// running yet, so linux-entry.mjs says so over it and sends it no input. The picture's bytes are kept under their κ
// (the plain BLAKE3 of the bytes, store.mjs's label) and are not shown if they no longer hash to it. Beside the label
// are the frame's size and the sleep's own κ (the `snapshot` the app's record holds once a sleep has succeeded): the
// picture is shown only while the record still names that same sleep. So a sleep that failed, a machine woken and
// slept somewhere else, a stopped machine and a deleted one all show today's plain sentence instead, and the stale
// picture is dropped.
//
// Kept on this device only, in the browser's own storage, unencrypted like the rest of it: the same screen the sleep
// itself holds in the engine's store. It is dropped when the person signs out (home.mjs).

import { blake3Hex } from "./hash.mjs";
import { patch, readLook } from "./machine-native-display.mjs";

const KEY = (id) => `holo.linux-frame:${id}`;
const CACHE = "holo-linux-frames";
const LABEL = /^blake3:[0-9a-f]{64}$/;
const labelOf = (bytes) => `blake3:${blake3Hex(bytes)}`;

/**
 * The whole screen of a look as { width, height, rgba }, or null when the look has no size, cannot be read, or does
 * not cover the screen (a look of only what changed is not a frame). The guest's layout is B, G, R, unused.
 */
export function wholeFrame(buffer) {
  let look;
  try { look = readLook(buffer); } catch { return null; }
  const { width, height } = look;
  if (!width || !height) return null;
  // The areas are summed, so pieces that lie over one another could pass for a whole screen: a look asked `whole`
  // (the only kind kept) is the screen's own tiles, which do not.
  let covered = 0;
  for (const { x, y, w, h } of look.rects) covered += Math.max(0, Math.min(w, width - x)) * Math.max(0, Math.min(h, height - y));
  if (covered < width * height) return null;
  const rgba = new Uint8Array(width * height * 4);
  if (!patch(rgba, width, look)) return null;
  for (let i = 0; i < rgba.length; i += 4) { const b = rgba[i]; rgba[i] = rgba[i + 2]; rgba[i + 2] = b; rgba[i + 3] = 255; }
  return { width, height, rgba };
}

/** The κ of machine `id`'s sleep as the app's list records it ({ machines: { id: { snapshot } } }), or null. */
export function snapshotOf(listed, id) {
  const snapshot = listed?.machines?.[id]?.snapshot;
  return typeof snapshot === "string" && snapshot ? snapshot : null;
}

/** Where pictures are kept by their label: the browser's Cache, or null where there is none. */
export function frameCache(caches = globalThis.caches) {
  if (!caches?.open) return null;
  const at = (label) => `/.linux-frames/${label.slice(7)}`;
  return {
    async get(label) { const hit = await (await caches.open(CACHE)).match(at(label)); return hit ? new Uint8Array(await hit.arrayBuffer()) : null; },
    async put(label, bytes) { await (await caches.open(CACHE)).put(at(label), new Response(bytes, { headers: { "content-type": "image/png" } })); },
    async delete(label) { await (await caches.open(CACHE)).delete(at(label)); },
    async clear() { await caches.delete(CACHE); },
  };
}

const read = (store, id) => {
  try {
    const kept = JSON.parse(store?.getItem(KEY(id)) ?? "null");
    const whole = kept && LABEL.test(kept.label) && Number.isSafeInteger(kept.width) && Number.isSafeInteger(kept.height) && kept.width > 0 && kept.height > 0 && typeof kept.snapshot === "string" && kept.snapshot;
    return whole ? kept : null;
  } catch { return null; }
};

/** Drop what is kept for machine `id`: its record here and its picture. */
export async function forgetFrame(id, store, cache) {
  const kept = read(store, id);
  try { store?.removeItem(KEY(id)); } catch { /* nothing kept */ }
  if (kept) await Promise.resolve(cache?.delete(kept.label)).catch(() => {});
}

/** Drop every kept picture: the person signed out. `ids` are the machines' ids. */
export async function forgetFrames(ids, store, cache) {
  for (const id of ids) await forgetFrame(id, store, cache);
  await Promise.resolve(cache?.clear?.()).catch(() => {});
}

/**
 * Keep machine `id`'s last frame for the sleep `snapshot`: `look` is a whole look's bytes, `encode` turns
 * { width, height, rgba } into the picture's bytes. Nothing is kept, and anything kept before is dropped, when the
 * sleep did not succeed (no snapshot), the look is not a whole frame, or the picture cannot be made or stored.
 * Returns the record kept, { label, width, height, snapshot }, or null.
 */
export async function keepFrame({ id, look, snapshot, store, cache, encode = pngOf }) {
  const before = read(store, id);
  const frame = snapshot && cache ? wholeFrame(look) : null;
  try {
    if (!frame) throw new Error("no frame to keep");
    const bytes = new Uint8Array(await encode(frame));
    const record = { label: labelOf(bytes), width: frame.width, height: frame.height, snapshot };
    await cache.put(record.label, bytes);
    store.setItem(KEY(id), JSON.stringify(record));
    if (before && before.label !== record.label) await Promise.resolve(cache.delete(before.label)).catch(() => {});
    return record;
  } catch {
    await forgetFrame(id, store, cache);
    return null;
  }
}

/**
 * The picture to show for machine `id` now, { bytes, width, height }, or null. `snapshot` is the sleep the app's
 * record names at this moment: a picture kept for another sleep, or whose bytes no longer hash to their label, is
 * dropped and not shown.
 */
export async function keptFrame({ id, snapshot, store, cache }) {
  const kept = read(store, id);
  if (!kept || !cache) return null;
  let bytes = null;
  if (snapshot && kept.snapshot === snapshot) { try { bytes = await cache.get(kept.label); } catch { bytes = null; } }
  if (!bytes || labelOf(bytes) !== kept.label) { await forgetFrame(id, store, cache); return null; }
  return { bytes, width: kept.width, height: kept.height };
}

/** A frame as a PNG's bytes, made by the browser. */
export async function pngOf({ width, height, rgba }) {
  const canvas = new OffscreenCanvas(width, height);
  canvas.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(rgba.buffer, rgba.byteOffset, rgba.length), width, height), 0, 0);
  return new Uint8Array(await (await canvas.convertToBlob({ type: "image/png" })).arrayBuffer());
}

/** Draw a kept picture over the whole of `canvas` (scaled when the canvas is another size than the frame was). */
export async function paintFrame(canvas, bytes) {
  const picture = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
  try { canvas.getContext("2d").drawImage(picture, 0, 0, canvas.width, canvas.height); } finally { picture.close?.(); }
}
