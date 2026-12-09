// A screen as layers with places (hologram/layers/1), over the scene of names (kappa-scene.mjs).
//
// A flat screen names the finished picture, so a window that moves is new pixels on every frame. Here a screen is a
// short list of layers, front first. Each layer has a place (x, y, width, height, solid or not) and a surface, and a
// surface is a scene of names of its own: tiles of the layer's own picture, named by BLAKE3 in the layer's own
// coordinates. Moving a layer changes its place and none of its tiles, so a drag is a few bytes a frame, and the
// device composites. All layers share one tile store, so a picture that comes back (a menu opened again) is sent as
// names only.
//
// Decided by the model (the scene word, scene/app/src/Scene.lex.tex): each layer's rectangle clipped to the screen, and whether a
// layer is hidden: off the screen, or wholly behind one solid layer in front of it. A hidden layer's surface is not
// sent; it is sent when the model says the layer shows again. A layer covered only by several others together is
// still sent: that costs bytes, never correctness. `layersPlan` is the same rule in this file, held to the model's
// answers by test. Making and checking records is this file's code, held by its tests, not by a theorem.
//
// A record:
//   0-3    "HLY1"
//   4-7    the frame's number
//   8-11   the pixels' byte order (kappa-scene.mjs FORMAT)
//   12-43  the root after this frame: BLAKE3 over each layer in order (id, x, y, width, height, solid, surface root)
//   44-47  the count of entries
//   then each entry: 1 byte of kind, 4 of the layer's id, 4 of the body's length, the body
//     1 place:   x and y (signed 32), width and height (16), solid (1 byte)
//     2 order:   the ids, front first (the id field is 0)
//     3 surface: a scene record for that layer (kappa-scene.mjs)
//     4 gone:    nothing
// With a key (kappa-scene.mjs keyedNames), every name in the record, the root included, is the keyed name: for a
// record that leaves the device.
// A receiver that refuses a record is to be dropped and started again from a whole frame: a surface may already
// have taken its part.

import { blake3, toHex } from "./hash.mjs";
import { FORMAT, KEYED, changedTiles, gridOf, sceneReceiver, sceneSender } from "./kappa-scene.mjs";

export const LAYERS = "hologram/layers/1";
/** Places are sent to the model with this added, so a layer partly off the left or top edge stays a whole number. */
export const BIAS = 16384;
export const MOST = 64;
const MAGIC = new Uint8Array([0x48, 0x4c, 0x59, 0x31]);
const HEAD = 48, ENTRY = 9, PLACE = 13;
const KIND = Object.freeze({ place: 1, order: 2, surface: 3, gone: 4 });

const refuse = (code, message) => { throw Object.assign(new Error(message), { code }); };
const same = (a, ao, b, bo, n) => { for (let i = 0; i < n; i += 1) if (a[ao + i] !== b[bo + i]) return false; return true; };

/** The words to ask the scene word with: the screen, then each layer front first. */
export const layersAsk = (width, height, list) => `${width} ${height} ${list.map((l) => `${l.x + BIAS} ${l.y + BIAS} ${l.w} ${l.h} ${l.solid ? 1 : 0}`).join(" ")}`;

/** The model's answer, read: each layer's rectangle on the screen and whether it is hidden. */
export function layersRead(answer) {
  const n = answer.split(" ").map(Number);
  if (n.length % 5 || n.some((v) => !Number.isInteger(v))) refuse("layers.answer", `not an answer of layers: ${answer}`);
  const out = [];
  for (let i = 0; i < n.length; i += 5) out.push({ x: n[i], y: n[i + 1], w: n[i + 2], h: n[i + 3], hidden: n[i + 4] === 1 });
  return out;
}

/** The model's rule in this file (held to the model's answers by test): clip each layer, and mark the hidden ones. */
export function layersPlan(width, height, list) {
  const clip = list.map((l) => { const x0 = Math.max(l.x, 0), y0 = Math.max(l.y, 0), x1 = Math.min(l.x + l.w, width), y1 = Math.min(l.y + l.h, height); return { x0, y0, x1, y1, seen: x0 < x1 && y0 < y1 }; });
  return clip.map((c, i) => {
    if (!c.seen) return { x: 0, y: 0, w: 0, h: 0, hidden: true };
    let hidden = false;
    for (let j = 0; j < i && !hidden; j += 1) { const f = clip[j]; hidden = !!list[j].solid && f.x0 <= c.x0 && c.x1 <= f.x1 && f.y0 <= c.y0 && c.y1 <= f.y1; }
    return { x: c.x0, y: c.y0, w: c.x1 - c.x0, h: c.y1 - c.y0, hidden };
  });
}

const rootOf = (order, layers) => {
  const b = new Uint8Array(order.length * 49), v = new DataView(b.buffer);
  order.forEach((id, i) => { const l = layers.get(id), at = i * 49; v.setUint32(at, id, true); v.setInt32(at + 4, l.x, true); v.setInt32(at + 8, l.y, true); v.setUint16(at + 12, l.w, true); v.setUint16(at + 14, l.h, true); b[at + 16] = l.solid ? 1 : 0; b.set(l.root, at + 17); });
  return blake3(b);
};
const placed = (a, b) => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h && !!a.solid === !!b.solid;

/**
 * The sending end. `frame({ order, layers }, hidden, holds)` takes the ids front first and, for each, its place and
 * (when its picture changed) its pixels, `hidden` the ids the model marked hidden, and `holds(name)` whether the
 * other end has a tile. Gives { record, root, placed, surfaces, owed }: the record's bytes, and how many layers'
 * places and surfaces it carries, and how many surfaces wait because their layer is hidden.
 */
export function layersSender(format = FORMAT.rgbx, seal = null) {
  const layers = new Map();
  let order = [], seq = 0;
  return {
    frame(update, hidden = new Set(), holds = () => false) {
      if (update.order.length > MOST) refuse("layers.record", `more than ${MOST} layers`);
      const entries = [];
      const entry = (kind, id, body) => entries.push({ kind, id, body });
      for (const id of [...layers.keys()]) if (!update.order.includes(id)) { layers.delete(id); entry(KIND.gone, id, new Uint8Array(0)); }
      let placedN = 0, surfaces = 0, owed = 0;
      for (const id of update.order) {
        const now = update.layers[id];
        let l = layers.get(id);
        if (!l || l.w !== now.w || l.h !== now.h) {
          const grid = gridOf(now.w, now.h);
          l = { x: NaN, grid, sender: sceneSender(grid.cols, grid.rows, format), before: null, latest: null, owed: false, root: new Uint8Array(32) };
          layers.set(id, l);
        }
        if (!placed(l, now)) {
          Object.assign(l, { x: now.x, y: now.y, w: now.w, h: now.h, solid: !!now.solid });
          const body = new Uint8Array(PLACE), v = new DataView(body.buffer);
          v.setInt32(0, l.x, true); v.setInt32(4, l.y, true); v.setUint16(8, l.w, true); v.setUint16(10, l.h, true); body[12] = l.solid ? 1 : 0;
          entry(KIND.place, id, body); placedN += 1;
        }
        if (now.pixels) { l.latest = now.pixels; l.owed = true; }
        if (!l.owed) continue;
        if (hidden.has(id)) { owed += 1; continue; }
        const changes = changedTiles(l.latest, l.before, l.w, l.h, l.grid);
        l.before = l.latest; l.owed = false;
        if (!changes.length) continue;
        const frame = l.sender.frame(changes);
        l.root = l.sender.names.root.slice();
        entry(KIND.surface, id, l.sender.record(frame, holds, seal)); surfaces += 1;
      }
      if (order.length !== update.order.length || order.some((id, i) => id !== update.order[i])) {
        order = update.order.slice();
        const body = new Uint8Array(order.length * 4), v = new DataView(body.buffer);
        order.forEach((id, i) => v.setUint32(i * 4, id, true));
        entry(KIND.order, 0, body);
      }
      const root = rootOf(order, layers);
      const record = new Uint8Array(HEAD + entries.reduce((n, e) => n + ENTRY + e.body.length, 0)), view = new DataView(record.buffer);
      record.set(MAGIC, 0); view.setUint32(4, seq, true); view.setUint32(8, seal ? (format | KEYED) >>> 0 : format, true); record.set(seal ? seal.of(root) : root, 12); view.setUint32(44, entries.length, true);
      let at = HEAD;
      for (const e of entries) { record[at] = e.kind; view.setUint32(at + 1, e.id, true); view.setUint32(at + 5, e.body.length, true); record.set(e.body, at + ENTRY); at += ENTRY + e.body.length; }
      seq += 1;
      return { record, root: `blake3:${toHex(root)}`, placed: placedN, surfaces, owed };
    },
  };
}

/**
 * The receiving end, over one tile store for every layer. `take(record)` gives { root, seq, order, layers, drawn,
 * sent, held } (`layers` a Map of id to its place and grid, `drawn` [{ id, tiles: [{ index, name, tile }] }]), or
 * throws by a code: layers.record (not a record, cut short, too many layers, an unknown kind), layers.format,
 * layers.unknown (a surface or an order that names a layer with no place), layers.order (the order is not every
 * layer once), layers.root (the screen after the frame is not the one the record names), and the scene codes of a
 * surface (scene.mismatch, scene.missing and the rest).
 */
export function layersReceiver(store, format = FORMAT.rgbx, seal = null) {
  const layers = new Map();
  let order = [], next = 0;
  return {
    get order() { return order; },
    get layers() { return layers; },
    take(record) {
      if (record.length < HEAD || !same(record, 0, MAGIC, 0, 4)) refuse("layers.record", "not a record of layers");
      const view = new DataView(record.buffer, record.byteOffset, record.byteLength);
      const seq = view.getUint32(4, true);
      if (seq !== next) refuse("layers.record", `frame ${seq} is not the next, ${next}`);
      const said = view.getUint32(8, true);
      if (((said & KEYED) !== 0) !== Boolean(seal)) refuse("scene.key", seal ? "a record with plain names, where keyed names are expected" : "a record with keyed names, and no key here");
      if ((said & ~KEYED) >>> 0 !== format) refuse("layers.format", "a record of another byte order");
      const count = view.getUint32(44, true);
      const drawn = [];
      let at = HEAD, sent = 0, held = 0, nextOrder = null;
      for (let i = 0; i < count; i += 1) {
        if (at + ENTRY > record.length) refuse("layers.record", "a record cut short");
        const kind = record[at], id = view.getUint32(at + 1, true), length = view.getUint32(at + 5, true);
        at += ENTRY;
        if (at + length > record.length) refuse("layers.record", "a record cut short");
        const body = record.subarray(at, at + length), b = new DataView(body.buffer, body.byteOffset, body.byteLength);
        at += length;
        if (kind === KIND.place) {
          if (length !== PLACE || body[12] > 1) refuse("layers.record", "a place that is not a place");
          const w = b.getUint16(8, true), h = b.getUint16(10, true);
          let l = layers.get(id);
          if (!l || l.w !== w || l.h !== h) {
            if (!l && layers.size >= MOST) refuse("layers.record", `more than ${MOST} layers`);
            const grid = gridOf(w, h);
            l = { w, h, grid, receiver: sceneReceiver(grid.cols, grid.rows, store, format, seal), root: new Uint8Array(32) };
            layers.set(id, l);
          }
          Object.assign(l, { x: b.getInt32(0, true), y: b.getInt32(4, true), solid: body[12] === 1 });
        } else if (kind === KIND.surface) {
          const l = layers.get(id);
          if (!l) refuse("layers.unknown", `a surface for layer ${id}, which has no place`);
          const took = l.receiver.take(body);
          l.root = l.receiver.names.root.slice();
          sent += took.sent; held += took.held;
          drawn.push({ id, tiles: took.drawn });
        } else if (kind === KIND.order) {
          if (length % 4 || length / 4 > MOST) refuse("layers.record", "an order that is not ids");
          nextOrder = Array.from({ length: length / 4 }, (_, k) => b.getUint32(k * 4, true));
        } else if (kind === KIND.gone) {
          if (!layers.delete(id)) refuse("layers.unknown", `layer ${id} is not here to go`);
        } else refuse("layers.record", `an entry of kind ${kind}`);
      }
      if (at !== record.length) refuse("layers.record", "bytes after the last entry");
      const after = nextOrder ?? order;
      if (after.length !== layers.size || new Set(after).size !== after.length) refuse("layers.order", "the order is not every layer once");
      for (const id of after) if (!layers.has(id)) refuse("layers.unknown", `the order names layer ${id}, which has no place`);
      const root = rootOf(after, layers);
      if (!same(seal ? seal.of(root) : root, 0, record, 12, 32)) refuse("layers.root", "the screen after this frame is not the one the record names");
      order = after; next += 1;
      return { root: `blake3:${toHex(root)}`, seq, order, layers, drawn, sent, held };
    },
  };
}
