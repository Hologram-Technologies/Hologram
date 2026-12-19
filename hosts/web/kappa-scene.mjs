// A screen as a tree of names (hologram/scene/1): a frame is which κ is where, and one κ names the whole screen.
//
// A screen is cut into tiles 64 on a side. A tile's name is the plain BLAKE3 of its pixels: exactly 16384 bytes, 64
// rows of 64 pixels, four bytes each in the source's own byte order, the fourth byte of every pixel of the screen set
// to 255 before it is named or drawn (a screen is opaque, whatever was left there). An edge tile is padded with
// zeros, fourth bytes too, so padding is told from picture. The place is never in the name. This is the rule agreed
// with the engine (hologram-hv), so the app and a page give one tile one name; names of different byte orders are
// not compared. A row's name is the BLAKE3 of its tiles' names, and the screen's
// name, its root, is the BLAKE3 of its rows' names. So two screens with the same root are the same picture, and two
// that differ are compared from the root down: an unchanged row costs one comparison, whatever is in it.
//
// What is decided is the model's (scene/app/src/Scene.lex.tex, the scene word, a kernel of its own): how many tiles a screen has, which
// drawer draws it, how sharp, and how many tiles are kept. This module is the glue: it names, keeps, writes and
// reads records, and draws. A tile's place is its index in the grid, below the grid's size, so a tile is inside the
// screen and overlaps no other by how a place is made.
//
// A record (what a sender gives a receiver for one frame):
//   0-3    "HSC1"
//   4-5    columns        6-7  rows                 (little-endian, as every number here)
//   8-11   the frame's number
//   12-15  the pixels' byte order, the engine's own number for it (2 is B8G8R8X8, what Linux uses)
//   16-47  the root after this frame
//   48-51  the count of entries
//   then each entry: 4 bytes of place, 32 of name, 1 byte (1: the pixels follow, 16384 bytes; 0: the receiver holds them)
// Entries are in rising order of place. A receiver hashes every tile it is sent, and after the frame its own root
// must be the record's: a record that breaks a rule is refused by a code, and nothing of it is shown.
//
// Kept beyond the window (keepScene, openScene): a scene is a small manifest, one canonical DAG-CBOR block (UOR
// Containers, afflom/containers at b859324443a6e43c3d3f19560a063127d60d33aa, as reference only) whose tiles are CID
// links (raw, the same digest as the tile's BLAKE3 name), named by the block's CIDv1. Each tile and the manifest are
// blobs at the kappa-registry's own path under the digest's label (store.mjs's layout), so a scene can move to a
// registry unchanged. Read back, every blob is hashed again. A tile's, a row's and the root's names on the wire are as
// agreed with the engine above; only the kept manifest changed form (it was JSON, hologram/scene/1).

import { blake3, toHex } from "./hash.mjs";
import { blobPath } from "./store.mjs";
import { cidOf, asLabel } from "./kappa-cid.mjs";
import { encode, decode, cidOfBlock, toBlocks, fromBlocks, Link, PAYLOAD } from "./kappa-blocks.mjs";

export const SCENE = "hologram/scene/2";
export const TILE = 64;
export const TILE_BYTES = TILE * TILE * 4;
const MAGIC = [0x48, 0x53, 0x43, 0x31];
const HEAD = 52;
const ENTRY = 37;

const refuse = (code, message) => { throw Object.assign(new Error(message), { code }); };
const fromHex = (hex) => { const out = new Uint8Array(hex.length / 2); for (let i = 0; i < out.length; i += 1) out[i] = parseInt(hex.substr(i * 2, 2), 16); return out; };
const same = (a, ai, b, bi, n) => { for (let i = 0; i < n; i += 1) if (a[ai + i] !== b[bi + i]) return false; return true; };

/** The engine's number for B8G8R8X8, the byte order Linux uses; 1 here is R8G8B8X8, what a canvas gives. */
export const FORMAT = Object.freeze({ rgbx: 1, bgrx: 2 });

/** The grid of a screen `width` by `height`: what the scene word answers as columns and rows, computed here for a test. */
export const gridOf = (width, height) => ({ cols: Math.ceil(width / TILE), rows: Math.ceil(height / TILE) });

/** One tile of a frame, by its place: its own 16384 bytes, the fourth byte of each pixel 255, an edge padded with zeros. */
export function tileAt(pixels, width, height, cols, index) {
  const x0 = (index % cols) * TILE, y0 = Math.floor(index / cols) * TILE, wide = Math.min(TILE, width - x0), high = Math.min(TILE, height - y0);
  const tile = new Uint8Array(TILE_BYTES);
  for (let y = 0; y < high; y += 1) {
    tile.set(pixels.subarray(((y0 + y) * width + x0) * 4, ((y0 + y) * width + x0 + wide) * 4), y * TILE * 4);
    for (let x = 0; x < wide; x += 1) tile[(y * TILE + x) * 4 + 3] = 255;
  }
  return tile;
}

/**
 * Names for a record that leaves the device. A plain name of plain pixels tells whoever holds it whether a known
 * picture is on a person's screen; so on the way out every name in a record is replaced by BLAKE3 over a fixed
 * label, the person's 32-byte key and the name. This is a different kind of name from κ and is never written as
 * one: it names the same tile only to holders of the key, and to anyone else it is noise. `of(name)` gives it;
 * `find(wire)` gives back the κ of a keyed name this end has itself made, or null. (hash.mjs has no keyed BLAKE3
 * of its own; the key goes in front of the name, which BLAKE3 allows since its digest cannot be extended.)
 */
export function keyedNames(key) {
  if (!(key instanceof Uint8Array) || key.length !== 32) refuse("scene.key", "a key is 32 bytes");
  const label = new TextEncoder().encode("hologram/scene/keyed-name/1\n"), made = new Map();
  const input = new Uint8Array(label.length + 64);
  input.set(label, 0); input.set(key, label.length);
  return {
    of(name) { input.set(name, label.length + 32); const wire = blake3(input); made.set(toHex(wire), name.slice()); return wire; },
    find: (wire) => made.get(toHex(wire)) ?? null,
  };
}
/** Set in a record's byte-order field when its names are keyed. */
export const KEYED = 0x80000000;

/**
 * The tiles of `pixels` (a frame, four bytes a pixel, `width` by `height`) that differ from `before` (the frame
 * before it, or null: then every tile). Gives [{ index, pixels }], each tile's own 16384 bytes, an edge padded.
 */
export function changedTiles(pixels, before, width, height, { cols, rows } = gridOf(width, height)) {
  const now = new Uint32Array(pixels.buffer, pixels.byteOffset, width * height);
  const was = before ? new Uint32Array(before.buffer, before.byteOffset, width * height) : null;
  const out = [];
  for (let ty = 0; ty < rows; ty += 1) {
    const y0 = ty * TILE, high = Math.min(TILE, height - y0);
    for (let tx = 0; tx < cols; tx += 1) {
      const x0 = tx * TILE, wide = Math.min(TILE, width - x0);
      let changed = !was;
      for (let y = 0; !changed && y < high; y += 1) {
        const at = (y0 + y) * width + x0;
        for (let x = 0; x < wide; x += 1) if ((now[at + x] ^ was[at + x]) & 0x00ffffff) { changed = true; break; } // the fourth byte is not picture
      }
      if (!changed) continue;
      out.push({ index: ty * cols + tx, pixels: tileAt(pixels, width, height, cols, ty * cols + tx) });
    }
  }
  return out;
}

/**
 * A scene's names: every tile's, every row's and the root. `set(index, hash)` names a tile; `seal()` names the rows
 * that changed and the root, and gives the root as a label. `copy()` is the scene as it stands, to keep or compare.
 */
export function sceneNames(cols, rows, from = null) {
  const count = cols * rows;
  const tiles = from ? from.tiles.slice() : new Uint8Array(count * 32);
  const rowNames = from ? from.rowNames.slice() : new Uint8Array(rows * 32);
  let root = from ? from.root.slice() : new Uint8Array(32);
  const dirty = new Set(from ? [] : Array.from({ length: rows }, (_, r) => r));
  const names = {
    cols, rows, count, tiles, rowNames,
    get root() { return root; },
    label: () => `blake3:${toHex(root)}`,
    nameAt: (index) => toHex(tiles.subarray(index * 32, index * 32 + 32)),
    is: (index, hash) => same(tiles, index * 32, hash, 0, 32),
    set(index, hash) {
      if (!Number.isInteger(index) || index < 0 || index >= count) refuse("scene.place", `place ${index} is outside a screen of ${count} tiles`);
      tiles.set(hash, index * 32);
      dirty.add(Math.floor(index / cols));
    },
    seal() {
      for (const r of dirty) rowNames.set(blake3(tiles.subarray(r * cols * 32, (r + 1) * cols * 32)), r * 32);
      if (dirty.size) root = blake3(rowNames);
      dirty.clear();
      return names.label();
    },
    copy: () => ({ cols, rows, tiles: tiles.slice(), rowNames: rowNames.slice(), root: root.slice() }),
  };
  return names;
}

/** The places where two sealed scenes of one grid differ, found from the root down: rows whose names are equal are skipped whole. */
export function differ(a, b) {
  if (a.cols !== b.cols || a.rows !== b.rows) refuse("scene.grid", "two scenes of different grids are not compared");
  if (same(a.root, 0, b.root, 0, 32)) return [];
  const out = [];
  for (let r = 0; r < a.rows; r += 1) {
    if (same(a.rowNames, r * 32, b.rowNames, r * 32, 32)) continue;
    for (let c = 0; c < a.cols; c += 1) { const i = r * a.cols + c; if (!same(a.tiles, i * 32, b.tiles, i * 32, 32)) out.push(i); }
  }
  return out;
}

/**
 * The tiles kept by name, the most `keep` of them (the scene word's number). The one used longest ago goes first,
 * and never one that `shown(name)` says is on screen. `hits` and `misses` count what was asked for.
 */
export function tileStore(keep, { shown = () => false, onDrop = () => {} } = {}) {
  const held = new Map();
  const store = {
    hits: 0, misses: 0,
    get size() { return held.size; },
    get keep() { return keep; },
    resize(most) { keep = most; trim(); },
    has: (name) => held.has(name),
    get(name) {
      const tile = held.get(name);
      if (!tile) { store.misses += 1; return null; }
      held.delete(name); held.set(name, tile);
      store.hits += 1;
      return tile;
    },
    peek: (name) => held.get(name) ?? null,
    put(name, pixels) {
      const had = held.get(name);
      if (had) { held.delete(name); held.set(name, had); return had; }
      const tile = { name, pixels };
      held.set(name, tile);
      trim();
      return tile;
    },
    names: () => [...held.keys()],
  };
  function trim() {
    if (held.size <= keep) return;
    for (const [name, tile] of held) {
      if (held.size <= keep) break;
      if (shown(name)) continue;
      held.delete(name);
      onDrop(tile);
    }
  }
  return store;
}

/**
 * The sending end. `frame(changes)` takes the tiles that changed ([{ index, pixels }]), names them, and gives
 * { root, seq, entries: [{ index, hash, name, pixels }], named } with only the tiles whose name is new at their
 * place. `record(frame, holds)` is the record's bytes: a tile's pixels go only where `holds(name)` is false.
 */
export function sceneSender(cols, rows, format = FORMAT.rgbx) {
  const names = sceneNames(cols, rows);
  let seq = 0;
  return {
    names,
    frame(changes) {
      const entries = [];
      for (const { index, pixels } of changes) {
        if (pixels.length !== TILE_BYTES) refuse("scene.tile", `a tile is ${TILE_BYTES} bytes, not ${pixels.length}`);
        const hash = blake3(pixels);
        if (seq > 0 && names.is(index, hash)) continue;
        names.set(index, hash);
        entries.push({ index, hash, name: toHex(hash), pixels });
      }
      entries.sort((a, b) => a.index - b.index);
      const root = names.seal();
      seq += 1;
      return { root, seq: seq - 1, entries };
    },
    record(frame, holds = () => false, seal = null) {
      const carried = frame.entries.map((e) => !holds(e.name));
      const out = new Uint8Array(HEAD + frame.entries.length * ENTRY + carried.filter(Boolean).length * TILE_BYTES);
      const view = new DataView(out.buffer);
      out.set(MAGIC, 0);
      view.setUint16(4, cols, true); view.setUint16(6, rows, true);
      view.setUint32(8, frame.seq, true);
      view.setUint32(12, seal ? (format | KEYED) >>> 0 : format, true);
      out.set(seal ? seal.of(fromHex(frame.root.slice(7))) : fromHex(frame.root.slice(7)), 16);
      view.setUint32(48, frame.entries.length, true);
      let at = HEAD;
      frame.entries.forEach((e, i) => {
        view.setUint32(at, e.index, true); out.set(seal ? seal.of(e.hash) : e.hash, at + 4); out[at + 36] = carried[i] ? 1 : 0; at += ENTRY;
        if (carried[i]) { out.set(e.pixels, at); at += TILE_BYTES; }
      });
      return out;
    },
  };
}

/**
 * The receiving end, over a tile store. `take(record)` checks the record against every rule and gives
 * { root, seq, drawn: [{ index, name, tile }], sent, held } (tiles to draw, how many came with pixels and how many
 * were already held), or throws: scene.record (not a record of this grid), scene.order (places not rising, so one
 * could repeat), scene.key (keyed names without the key, or plain names where keyed are expected), scene.format (another byte order), scene.place (outside the screen), scene.mismatch (pixels that are not their name), scene.missing
 * (a name the store does not hold: `error.names` lists them, and nothing is changed), scene.root (the root after
 * the frame is not the record's: the scene is put back as it was).
 */
export function sceneReceiver(cols, rows, store, format = FORMAT.rgbx, seal = null) {
  let names = sceneNames(cols, rows);
  let next = 0;
  return {
    get names() { return names; },
    take(record) {
      if (record.length < HEAD || !same(record, 0, MAGIC, 0, 4)) refuse("scene.record", "not a scene record");
      const view = new DataView(record.buffer, record.byteOffset, record.byteLength);
      if (view.getUint16(4, true) !== cols || view.getUint16(6, true) !== rows) refuse("scene.record", "a record of another grid");
      const seq = view.getUint32(8, true);
      if (seq !== next) refuse("scene.record", `frame ${seq} is not the next, ${next}`);
      const said = view.getUint32(12, true);
      if (((said & KEYED) !== 0) !== Boolean(seal)) refuse("scene.key", seal ? "a record with plain names, where keyed names are expected" : "a record with keyed names, and no key here");
      if ((said & ~KEYED) >>> 0 !== format) refuse("scene.format", "a record of another byte order: its names are not these names");
      const count = view.getUint32(48, true);
      if (count > cols * rows) refuse("scene.record", "more entries than the screen has tiles");
      const entries = [], missing = [];
      let at = HEAD, last = -1;
      for (let i = 0; i < count; i += 1) {
        if (at + ENTRY > record.length) refuse("scene.record", "a record cut short");
        const index = view.getUint32(at, true);
        if (index <= last) refuse("scene.order", "places are not in rising order");
        if (index >= cols * rows) refuse("scene.place", `place ${index} is outside the screen`);
        last = index;
        const wire = record.subarray(at + 4, at + 36), carried = record[at + 36];
        if (carried > 1) refuse("scene.record", "an entry that says neither sent nor held");
        at += ENTRY;
        let pixels = null, hash = wire;
        if (carried) {
          if (at + TILE_BYTES > record.length) refuse("scene.record", "a record cut short");
          pixels = record.subarray(at, at + TILE_BYTES);
          at += TILE_BYTES;
          hash = blake3(pixels);
          if (!same(seal ? seal.of(hash) : hash, 0, wire, 0, 32)) refuse("scene.mismatch", `the pixels at place ${index} are not the tile the record names`);
        } else if (seal) hash = seal.find(wire);
        const name = hash ? toHex(hash) : `keyed ${toHex(wire)}`;
        if (!carried && (!hash || !store.has(name))) missing.push(name);
        entries.push({ index, hash, name, pixels });
      }
      if (at !== record.length) refuse("scene.record", "bytes after the last entry");
      if (missing.length) throw Object.assign(new Error(`${missing.length} tiles named and not held`), { code: "scene.missing", names: missing });
      const after = sceneNames(cols, rows, names.copy());
      for (const e of entries) after.set(e.index, e.hash);
      const root = after.seal();
      if (!same(seal ? seal.of(after.root) : after.root, 0, record, 16, 32)) refuse("scene.root", "the screen after this frame is not the one the record names");
      const drawn = [];
      let sent = 0, held = 0;
      for (const e of entries) {
        const tile = e.pixels ? store.put(e.name, e.pixels.slice()) : store.get(e.name);
        if (e.pixels) sent += 1; else held += 1;
        drawn.push({ index: e.index, name: e.name, tile });
      }
      names = after;
      next += 1;
      return { root, seq, drawn, sent, held };
    },
  };
}

/**
 * Keeps a sealed scene in a store's backing, laid out as the kappa-registry lays out its own: each tile a blob under
 * its label, and a manifest of the labels, itself a blob. `pixelsOf(name)` gives a tile's bytes. Gives the manifest's label.
 */
/**
 * A small picture of a scene, made from its tiles: each `factor` by `factor` block of pixels becomes one, their
 * mean. For a screen kept or sent over a link: it is shown first, and the tiles sharpen it. { width, height, pixels }.
 */
export function coarseOf(scene, pixelsOf, factor = 8) {
  const side = TILE / factor, width = scene.cols * side, height = scene.rows * side, out = new Uint8Array(width * height * 4);
  for (let i = 0; i < scene.cols * scene.rows; i += 1) {
    const tile = pixelsOf(toHex(scene.tiles.subarray(i * 32, i * 32 + 32)));
    if (!tile) continue;
    const ox = (i % scene.cols) * side, oy = Math.floor(i / scene.cols) * side;
    for (let y = 0; y < side; y += 1) for (let x = 0; x < side; x += 1) {
      let r = 0, g = 0, b = 0;
      for (let v = 0; v < factor; v += 1) for (let u = 0; u < factor; u += 1) { const at = ((y * factor + v) * TILE + x * factor + u) * 4; r += tile[at]; g += tile[at + 1]; b += tile[at + 2]; }
      const to = ((oy + y) * width + ox + x) * 4, n = factor * factor;
      out[to] = Math.round(r / n); out[to + 1] = Math.round(g / n); out[to + 2] = Math.round(b / n); out[to + 3] = 255;
    }
  }
  return { width, height, factor, pixels: out };
}

export async function keepScene(backing, scene, pixelsOf, { width, height, coarse = null } = {}) {
  const labels = [];
  for (let i = 0; i < scene.cols * scene.rows; i += 1) {
    const name = toHex(scene.tiles.subarray(i * 32, i * 32 + 32));
    const label = `blake3:${name}`, path = blobPath(label);
    if (!(await backing.has(path))) {
      const pixels = pixelsOf(name);
      if (!pixels) refuse("scene.missing", `the tile ${name} is not held`);
      await backing.put(path, pixels);
    }
    labels.push(label);
  }
  let coarseLabel = null;
  if (coarse) { coarseLabel = `blake3:${toHex(blake3(coarse.pixels))}`; await backing.put(blobPath(coarseLabel), coarse.pixels); }
  const manifest = encode({ kind: SCENE, cols: scene.cols, rows: scene.rows, width: width ?? scene.cols * TILE, height: height ?? scene.rows * TILE, root: scene.root.slice(), ...(coarseLabel ? { coarse: { link: new Link(cidOf(coarseLabel)), width: coarse.width, height: coarse.height, factor: coarse.factor } } : {}), tiles: labels.map((l) => new Link(cidOf(l))) });
  // A manifest over 262144 bytes (a very large screen) is a { data, next } chain, named by its first block.
  if (manifest.length <= PAYLOAD) { const name = cidOfBlock(manifest); await backing.put(blobPath(asLabel(name)), manifest); return name; }
  const { root, blocks } = toBlocks(manifest);
  for (const [cid, bytes] of blocks) await backing.put(blobPath(asLabel(cid)), bytes);
  return root;
}

/** Reads a kept scene back by its manifest's label. Every blob is hashed again; the tiles' names must give the manifest's root. */
export async function openScene(backing, name, { onCoarse = null } = {}) {
  const label = asLabel(name);
  const read = async (l) => {
    const bytes = await backing.get(blobPath(l));
    if (!bytes) refuse("scene.missing", `${l} is not in the store`);
    if (`blake3:${toHex(blake3(bytes))}` !== l) refuse("scene.mismatch", `the bytes kept under ${l} are not its own`);
    return bytes;
  };
  let block = decode(await read(label));
  if (block.data instanceof Uint8Array && block.kind === undefined) block = decode(await fromBlocks(String(name).startsWith("blake3:") ? cidOf(label, "dag-cbor") : name, (cid) => read(asLabel(cid))));
  const m = { ...block, root: block.root instanceof Uint8Array && block.root.length === 32 ? `blake3:${toHex(block.root)}` : null, tiles: Array.isArray(block.tiles) ? block.tiles.map((t) => asLabel(t?.cid)) : null, coarse: block.coarse ? { ...block.coarse, label: asLabel(block.coarse.link?.cid) } : undefined };
  if (m.kind !== SCENE || !Number.isInteger(m.cols) || !Number.isInteger(m.rows) || !Array.isArray(m.tiles) || m.tiles.length !== m.cols * m.rows) refuse("scene.record", "not a scene's manifest");
  // The small picture first, when the scene was kept with one: checked by its own name like every other blob.
  if (m.coarse && onCoarse) await onCoarse({ ...m.coarse, pixels: await read(m.coarse.label) });
  const names = sceneNames(m.cols, m.rows);
  const tiles = new Map();
  for (let i = 0; i < m.tiles.length; i += 1) {
    const name = m.tiles[i].slice(7);
    if (!tiles.has(name)) tiles.set(name, await read(m.tiles[i]));
    names.set(i, fromHex(name));
  }
  if (names.seal() !== m.root) refuse("scene.root", "the kept tiles do not give the kept root");
  return { ...m, scene: names.copy(), tiles };
}

/** The device's GPU as WebGPU gives it, the stronger one where a device has two (a laptop's own beside its built-in one). */
const strongAdapter = async () => {
  try { return (await navigator.gpu?.requestAdapter?.({ powerPreference: "high-performance" })) ?? (await navigator.gpu?.requestAdapter?.()) ?? null; } catch { return null; }
};

/**
 * What this device has, as the scene word is told it: { gpu, gl, refresh, memory, cores }. `gpu` and `gl` are 1 or 0
 * (WebGPU with an adapter, WebGL2); `refresh` is the display's, the middle of sixty frames (60 where the page is given
 * none within two seconds, as a page out of view is); `memory` is the device's in megabytes as the browser says it
 * (0 where it does not), `cores` its processors. Facts only: what to do with them is the model's.
 */
export async function deviceOf({ frames = globalThis.requestAnimationFrame?.bind(globalThis), canvas = () => document.createElement("canvas") } = {}) {
  const gpu = (await strongAdapter()) ? 1 : 0;
  let gl = 0;
  try { gl = canvas().getContext("webgl2", { powerPreference: "high-performance" }) ? 1 : 0; } catch { gl = 0; }
  const refresh = !frames ? 60 : await new Promise((done) => {
    const t = [], timer = setTimeout(() => done(60), 2000);
    const f = (x) => { t.push(x); if (t.length < 61) return frames(f); clearTimeout(timer); const d = t.slice(1).map((v, i) => v - t[i]).sort((a, b) => a - b); done(Math.max(1, Math.min(480, Math.round(1000 / d[30])))); };
    frames(f);
  });
  return { gpu, gl, refresh, memory: Math.round((globalThis.navigator?.deviceMemory ?? 0) * 1024), cores: globalThis.navigator?.hardwareConcurrency ?? 1 };
}

// ---- Drawers. Each gives { kind, draw(index, tile), present(), resize(width, height), stop() }. ----

const VERTEX = `
@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  return vec4f(f32(i32(i & 1u) * 4 - 1), f32(i32(i >> 1u) * 4 - 1), 0.0, 1.0);
}`;
const FRAGMENT = `
@group(0) @binding(0) var screen: texture_2d<f32>;
@group(0) @binding(1) var smooth: sampler;
@group(0) @binding(2) var<uniform> part: vec4f;
@fragment fn fs(@builtin(position) at: vec4f) -> @location(0) vec4f {
  return vec4f(textureSampleLevel(screen, smooth, at.xy * part.zw * part.xy, 0.0).rgb, 1.0);
}`;

/**
 * WebGPU: the tiles are kept in an atlas on the GPU, one slot a name. A tile seen for the first time is uploaded
 * once, into its slot; from then on it is put on the screen by a copy inside the GPU, with no upload at all.
 */
export async function gpuDrawer(canvas, width, height, { cols, rows } = gridOf(width, height), keep = 4096) {
  const adapter = await strongAdapter();
  if (!adapter) return null;
  const device = await adapter.requestDevice().catch(() => null);
  if (!device) return null;
  const context = canvas.getContext("webgpu");
  if (!context) return null;
  const format = navigator.gpu.getPreferredCanvasFormat();
  context.configure({ device, format, alphaMode: "opaque" });
  const SIDE = 64; // slots along one side of a layer: 4096 slots a layer
  const layers = Math.max(1, Math.min(device.limits.maxTextureArrayLayers, Math.ceil(keep / (SIDE * SIDE))));
  const atlas = device.createTexture({ size: [SIDE * TILE, SIDE * TILE, layers], format: "rgba8unorm", usage: GPUTextureUsage.COPY_DST | GPUTextureUsage.COPY_SRC });
  const screen = device.createTexture({ size: [cols * TILE, rows * TILE], format: "rgba8unorm", usage: GPUTextureUsage.COPY_DST | GPUTextureUsage.TEXTURE_BINDING });
  const module = device.createShaderModule({ code: VERTEX + FRAGMENT });
  const pipeline = device.createRenderPipeline({ layout: "auto", vertex: { module, entryPoint: "vs" }, fragment: { module, entryPoint: "fs", targets: [{ format }] }, primitive: { topology: "triangle-list" } });
  const part = device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const bind = device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: screen.createView() }, { binding: 1, resource: device.createSampler({ magFilter: "linear", minFilter: "linear" }) }, { binding: 2, resource: { buffer: part } }] });
  const slots = new Map(), free = [];
  let used = 0, pending = [];
  const most = layers * SIDE * SIDE;
  const placeOf = (slot) => ({ origin: [(slot % SIDE) * TILE, (Math.floor(slot / SIDE) % SIDE) * TILE, Math.floor(slot / (SIDE * SIDE))] });
  const drawer = {
    kind: "webgpu", uploads: 0, copies: 0,
    draw(index, tile) {
      let slot = slots.get(tile.name);
      if (slot === undefined) {
        slot = free.length ? free.pop() : (used < most ? used++ : null);
        if (slot === null) { // the atlas is full: this tile goes straight to the screen
          device.queue.writeTexture({ texture: screen, origin: [(index % cols) * TILE, Math.floor(index / cols) * TILE] }, tile.pixels, { bytesPerRow: TILE * 4 }, [TILE, TILE]);
          drawer.uploads += 1;
          return;
        }
        slots.set(tile.name, slot);
        device.queue.writeTexture({ texture: atlas, ...placeOf(slot) }, tile.pixels, { bytesPerRow: TILE * 4 }, [TILE, TILE]);
        drawer.uploads += 1;
      }
      pending.push([slot, index]);
    },
    drop(tile) { const slot = slots.get(tile.name); if (slot !== undefined) { slots.delete(tile.name); free.push(slot); } },
    present() {
      const encoder = device.createCommandEncoder();
      for (const [slot, index] of pending) encoder.copyTextureToTexture({ texture: atlas, ...placeOf(slot) }, { texture: screen, origin: [(index % cols) * TILE, Math.floor(index / cols) * TILE] }, [TILE, TILE]);
      drawer.copies += pending.length;
      pending = [];
      device.queue.writeBuffer(part, 0, new Float32Array([width / (cols * TILE), height / (rows * TILE), 1 / canvas.width, 1 / canvas.height]));
      const pass = encoder.beginRenderPass({ colorAttachments: [{ view: context.getCurrentTexture().createView(), loadOp: "clear", storeOp: "store", clearValue: { r: 0, g: 0, b: 0, a: 1 } }] });
      pass.setPipeline(pipeline); pass.setBindGroup(0, bind); pass.draw(3); pass.end();
      device.queue.submit([encoder.finish()]);
    },
    stop() { atlas.destroy(); screen.destroy(); part.destroy(); },
    lost: device.lost,
    // Which GPU was given, not only asked for: a browser may ignore the preference. { vendor, architecture, device, description }.
    adapter: (({ vendor = "", architecture = "", device: model = "", description = "" } = {}) => ({ vendor, architecture, device: model, description }))(adapter.info),
  };
  return drawer;
}

/** WebGL2: the screen is one texture; a tile is written into it at its place. */
export function glDrawer(canvas, width, height, { cols, rows } = gridOf(width, height)) {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, desynchronized: true, powerPreference: "high-performance" });
  if (!gl) return null;
  const shader = (type, source) => { const s = gl.createShader(type); gl.shaderSource(s, source); gl.compileShader(s); return s; };
  const program = gl.createProgram();
  gl.attachShader(program, shader(gl.VERTEX_SHADER, "#version 300 es\nout vec2 at; void main(){ vec2 p = vec2(float(gl_VertexID & 1) * 4.0 - 1.0, float(gl_VertexID >> 1) * 4.0 - 1.0); at = vec2(p.x, -p.y) * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }"));
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER, "#version 300 es\nprecision mediump float; in vec2 at; uniform sampler2D screen; uniform vec2 part; out vec4 color; void main(){ color = vec4(texture(screen, at * part).rgb, 1.0); }"));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, cols * TILE, rows * TILE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.useProgram(program);
  gl.uniform2f(gl.getUniformLocation(program, "part"), width / (cols * TILE), height / (rows * TILE));
  const drawer = {
    kind: "webgl2", uploads: 0, copies: 0,
    draw(index, tile) { gl.texSubImage2D(gl.TEXTURE_2D, 0, (index % cols) * TILE, Math.floor(index / cols) * TILE, TILE, TILE, gl.RGBA, gl.UNSIGNED_BYTE, tile.pixels); drawer.uploads += 1; },
    drop() {},
    present() { gl.viewport(0, 0, canvas.width, canvas.height); gl.drawArrays(gl.TRIANGLES, 0, 3); },
    stop() { gl.deleteTexture(texture); gl.deleteProgram(program); },
  };
  return drawer;
}

/** The plain canvas: a tile is put at its place. Its picture is made once and kept with the tile. */
export function plainDrawer(canvas, width, height, { cols } = gridOf(width, height)) {
  const context = canvas.getContext("2d", { alpha: false, desynchronized: true });
  if (!context) return null;
  const drawer = {
    kind: "2d", uploads: 0, copies: 0,
    draw(index, tile) {
      if (!tile.image) { tile.image = new ImageData(new Uint8ClampedArray(tile.pixels.buffer, tile.pixels.byteOffset, TILE_BYTES), TILE, TILE); drawer.uploads += 1; } else drawer.copies += 1;
      const x = (index % cols) * TILE, y = Math.floor(index / cols) * TILE;
      context.putImageData(tile.image, x, y, 0, 0, Math.min(TILE, width - x), Math.min(TILE, height - y));
    },
    drop() {},
    present() {},
    stop() {},
  };
  return drawer;
}

/** The drawer the scene word chose (`path`: 3 WebGPU, 2 WebGL2, 1 the plain canvas), or the next that starts. */
export async function drawerFor(path, canvas, width, height, grid, keep) {
  canvas.width = width; canvas.height = height;
  if (path >= 3) { const d = await gpuDrawer(canvas, width, height, grid, keep).catch(() => null); if (d) return d; }
  if (path >= 2) { const d = glDrawer(canvas, width, height, grid); if (d) return d; }
  return plainDrawer(canvas, width, height, grid);
}
