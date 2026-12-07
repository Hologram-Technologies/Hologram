// The mailbox under worker_threads' MessagePort, so receiveMessageOnPort can read a message at once. A message posted
// on a port is also rung on the platform's own port, but the platform gives it only when the receiver's event loop
// runs; a worker blocked in Atomics.wait (Angular's compiler waits so for its compiler options) never runs it. So each
// channel has two rings of shared memory, one per direction: postMessage writes the message's bytes there before it
// returns, and rings the platform port as a doorbell; the receiver takes messages from its ring, on the doorbell or at
// once by receiveMessageOnPort. Shared memory exists only where the page is cross-origin isolated (Node always has
// it); without it there is no mailbox, and receiveMessageOnPort is refused by name as before.
//
// A ring: three Int32s (where the reader is, where the writer is, in bytes written since the ring began, modulo 2^32;
// and whether the reader's end is closed, after which a message is dropped, as Node drops one sent to a closed port)
// and the bytes. One writer and one reader each, as a channel's direction has. An entry is its length (4 bytes)
// then its bytes. A message the serializer below cannot write (a port, a transfer, a function, a shared buffer) or
// one that does not fit goes by the platform instead, with a marker in the ring that keeps its place in the order.

export const RING_BYTES = 256 * 1024;

/** Whether this realm can have mailboxes: shared memory and a wait, as a cross-origin isolated page or Node has. */
export const mailboxes = () => typeof SharedArrayBuffer === "function" && typeof Atomics?.wait === "function" && globalThis.crossOriginIsolated !== false;

export const newRing = (bytes = RING_BYTES) => new SharedArrayBuffer(12 + bytes);

export function ring(buffer) {
  const at = new Int32Array(buffer, 0, 3);
  const data = new Uint8Array(buffer, 12);
  const size = data.length;
  const copyIn = (pos, bytes) => {
    const start = pos % size, first = Math.min(bytes.length, size - start);
    data.set(bytes.subarray(0, first), start);
    if (first < bytes.length) data.set(bytes.subarray(first), 0);
  };
  const copyOut = (pos, n) => {
    const out = new Uint8Array(n), start = pos % size, first = Math.min(n, size - start);
    out.set(data.subarray(start, start + first), 0);
    if (first < n) out.set(data.subarray(0, n - first), first);
    return out;
  };
  const u32 = (n) => new Uint8Array(new Uint32Array([n]).buffer);
  return {
    /** Writes one entry; false when it does not fit now. */
    write(bytes) {
      if (Atomics.load(at, 2)) return true;
      const head = Atomics.load(at, 0) >>> 0, tail = Atomics.load(at, 1) >>> 0;
      const used = (tail - head) >>> 0;
      if (used + 4 + bytes.length > size) return false;
      copyIn(tail, u32(bytes.length));
      copyIn((tail + 4) >>> 0, bytes);
      Atomics.store(at, 1, (tail + 4 + bytes.length) | 0);
      return true;
    },
    /** The next entry, not yet taken; null when the ring is empty. */
    peek() {
      const head = Atomics.load(at, 0) >>> 0, tail = Atomics.load(at, 1) >>> 0;
      if (head === tail) return null;
      const n = new Uint32Array(copyOut(head, 4).buffer)[0];
      return copyOut((head + 4) >>> 0, n);
    },
    /** Takes the entry peek gave, and wakes a writer waiting for room. */
    take(entry) { Atomics.store(at, 0, ((Atomics.load(at, 0) >>> 0) + 4 + entry.length) | 0); Atomics.notify(at, 0); },
    /** Waits, at most `ms`, until an entry of `n` bytes fits; whether it does. */
    waitRoom(n, ms) {
      const until = Date.now() + ms;
      for (;;) {
        if (Atomics.load(at, 2)) return true;
        const head = Atomics.load(at, 0);
        if ((((Atomics.load(at, 1) >>> 0) - (head >>> 0)) >>> 0) + 4 + n <= size) return true;
        const left = until - Date.now();
        if (left <= 0) return false;
        Atomics.wait(at, 0, head, left);
      }
    },
    /** The reader's end closes: what is written after is dropped. */
    close() { Atomics.store(at, 2, 1); Atomics.notify(at, 0); },
    get closed() { return Atomics.load(at, 2) === 1; },
    /** Whether an entry of `n` bytes could ever fit. */
    fits: (n) => 4 + n <= size,
  };
}

// The serializer: what the structured clone algorithm copies, written synchronously. Values it does not write throw
// NOT_HERE, and the message goes by the platform, whose own clone then copies it or refuses it as Node's would.
const NOT_HERE = Symbol("not here");
const T = { undef: 0, nul: 1, yes: 2, no: 3, num: 4, big: 5, str: 6, arr: 7, obj: 8, date: 9, re: 10, map: 11, set: 12, ab: 13, view: 14, err: 15, ref: 16, hole: 17, boxed: 18, marker: 19 };
const VIEWS = ["Int8Array", "Uint8Array", "Uint8ClampedArray", "Int16Array", "Uint16Array", "Int32Array", "Uint32Array", "Float32Array", "Float64Array", "BigInt64Array", "BigUint64Array", "DataView"];
const ERRORS = ["Error", "EvalError", "RangeError", "ReferenceError", "SyntaxError", "TypeError", "URIError"];
const encoder = new TextEncoder(), decoder = new TextDecoder();

class Writer {
  bytes = new Uint8Array(256); n = 0; view = new DataView(this.bytes.buffer);
  room(k) { if (this.n + k <= this.bytes.length) return; let size = this.bytes.length * 2; while (size < this.n + k) size *= 2; const next = new Uint8Array(size); next.set(this.bytes.subarray(0, this.n)); this.bytes = next; this.view = new DataView(next.buffer); }
  byte(b) { this.room(1); this.bytes[this.n++] = b; }
  u32(v) { this.room(4); this.view.setUint32(this.n, v, true); this.n += 4; }
  f64(v) { this.room(8); this.view.setFloat64(this.n, v, true); this.n += 8; }
  raw(b) { this.u32(b.length); this.room(b.length); this.bytes.set(b, this.n); this.n += b.length; }
  str(s) { this.raw(encoder.encode(s)); }
  done() { return this.bytes.slice(0, this.n); }
}

/** A message as bytes; throws NOT_HERE when the platform must carry it, as for any object `opaque` names (a port). */
export function encode(value, opaque = () => false) {
  const w = new Writer(), seen = new Map();
  const put = (v) => {
    switch (typeof v) {
      case "undefined": return w.byte(T.undef);
      case "boolean": return w.byte(v ? T.yes : T.no);
      case "number": w.byte(T.num); return w.f64(v);
      case "bigint": w.byte(T.big); return w.str(v.toString());
      case "string": w.byte(T.str); return w.str(v);
      case "object": break;
      default: throw NOT_HERE; // functions and symbols: the platform refuses them, with its own DataCloneError
    }
    if (v === null) return w.byte(T.nul);
    if (seen.has(v)) { w.byte(T.ref); return w.u32(seen.get(v)); }
    seen.set(v, seen.size);
    const tag = Object.prototype.toString.call(v).slice(8, -1);
    if (Array.isArray(v)) { w.byte(T.arr); w.u32(v.length); for (let i = 0; i < v.length; i++) { if (i in v) put(v[i]); else w.byte(T.hole); } return putProps(v, true); }
    if (tag === "Date") { w.byte(T.date); return w.f64(v.getTime()); }
    if (tag === "RegExp") { w.byte(T.re); w.str(v.source); return w.str(v.flags); }
    if (tag === "Map") { w.byte(T.map); w.u32(v.size); for (const [k, x] of v) { put(k); put(x); } return; }
    if (tag === "Set") { w.byte(T.set); w.u32(v.size); for (const x of v) put(x); return; }
    if (tag === "ArrayBuffer") { w.byte(T.ab); return w.raw(new Uint8Array(v)); }
    if (ArrayBuffer.isView(v)) {
      const kind = VIEWS.indexOf(tag);
      if (kind < 0 || Object.prototype.toString.call(v.buffer) !== "[object ArrayBuffer]") throw NOT_HERE;
      w.byte(T.view); w.byte(kind); put(v.buffer); w.u32(v.byteOffset); w.u32(tag === "DataView" ? v.byteLength : v.length); return;
    }
    if (tag === "Error") {
      // As the structured clone: the name if it is one of the standard ones, the message, the stack, the cause.
      w.byte(T.err);
      const name = ERRORS.includes(v.name) ? v.name : "Error";
      w.str(name);
      const own = (k) => Object.prototype.hasOwnProperty.call(v, k);
      w.byte(own("message") ? 1 : 0); if (own("message")) w.str(String(v.message));
      w.byte(typeof v.stack === "string" ? 1 : 0); if (typeof v.stack === "string") w.str(v.stack);
      w.byte(own("cause") ? 1 : 0); if (own("cause")) put(v.cause);
      return;
    }
    if (tag === "Boolean" || tag === "Number" || tag === "String" || tag === "BigInt") { w.byte(T.boxed); w.str(tag); return put(v.valueOf()); }
    // A plain object, or any other object the clone copies as one (its own enumerable string keys). Objects the
    // platform treats otherwise (ports, blobs, shared buffers, images, streams) go by the platform.
    if (tag !== "Object" || opaque(v)) throw NOT_HERE;
    w.byte(T.obj);
    return putProps(v, false);
  };
  const putProps = (v, array) => {
    const keys = Object.keys(v).filter((k) => !array || !/^(0|[1-9]\d*)$/.test(k) || Number(k) >= 2 ** 32 - 1);
    w.u32(keys.length);
    for (const k of keys) { w.str(k); put(v[k]); }
  };
  put(value);
  return w.done();
}

/** Bytes back to a message. */
export function decode(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), refs = [];
  let n = 0;
  const byte = () => bytes[n++];
  const u32 = () => { const v = view.getUint32(n, true); n += 4; return v; };
  const f64 = () => { const v = view.getFloat64(n, true); n += 8; return v; };
  const str = () => { const k = u32(); const s = decoder.decode(bytes.subarray(n, n + k)); n += k; return s; };
  const props = (o) => { for (let k = u32(); k > 0; k--) { const key = str(); o[key] = get(); } return o; };
  const get = () => {
    const t = byte();
    switch (t) {
      case T.undef: return undefined;
      case T.nul: return null;
      case T.yes: return true;
      case T.no: return false;
      case T.num: return f64();
      case T.big: return BigInt(str());
      case T.str: return str();
      case T.ref: return refs[u32()];
      case T.arr: { const a = new Array(u32()); refs.push(a); for (let i = 0; i < a.length; i++) { if (bytes[n] === T.hole) n++; else a[i] = get(); } return props(a); }
      case T.obj: { const o = {}; refs.push(o); return props(o); }
      case T.date: { const d = new Date(f64()); refs.push(d); return d; }
      case T.re: { const source = str(), flags = str(); const r = new RegExp(source, flags); refs.push(r); return r; }
      case T.map: { const m = new Map(); refs.push(m); for (let k = u32(); k > 0; k--) { const key = get(); m.set(key, get()); } return m; }
      case T.set: { const s = new Set(); refs.push(s); for (let k = u32(); k > 0; k--) s.add(get()); return s; }
      case T.ab: { const k = u32(); const b = bytes.slice(n, n + k).buffer; n += k; refs.push(b); return b; }
      case T.view: { const slot = refs.length; refs.push(null); const kind = VIEWS[byte()]; const buffer = get(); const offset = u32(), length = u32(); const v = new globalThis[kind](buffer, offset, length); refs[slot] = v; return v; }
      case T.err: {
        const slot = refs.length; refs.push(null);
        const name = str();
        const e = Object.create(globalThis[name].prototype);
        if (byte()) Object.defineProperty(e, "message", { value: str(), writable: true, configurable: true });
        if (byte()) Object.defineProperty(e, "stack", { value: str(), writable: true, configurable: true });
        refs[slot] = e;
        if (byte()) Object.defineProperty(e, "cause", { value: get(), writable: true, configurable: true });
        return e;
      }
      case T.boxed: { const slot = refs.length; refs.push(null); str(); const v = Object(get()); refs[slot] = v; return v; }
      default: throw new Error(`mailbox: an entry this serializer did not write (tag ${t})`);
    }
  };
  return get();
}

/** A marker entry: the message with this number came by the platform. */
export const marker = (id) => { const w = new Writer(); w.byte(T.marker); w.u32(id); return w.done(); };
export const markerOf = (bytes) => (bytes[0] === T.marker ? new DataView(bytes.buffer, bytes.byteOffset).getUint32(1, true) : null);

/** Whether `encode` refused a value because the platform must carry it. */
export const notHere = (error) => error === NOT_HERE;
