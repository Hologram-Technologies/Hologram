// A machine on one device, seen and touched from another of the same person's devices: the phone shows the Linux
// machine that runs on the person's computer, "the same anywhere" (owner, 2026-12-10).
//
// Nothing new is drawn and nothing new is sent. The device that runs the machine (the holder) has the app's machine
// bridge (window.hologramMachine, desktop-tauri's machine.rs). `shareMachine` answers a few of that bridge's calls over
// a stream of the link (link.mjs): `watch` (the pushed screen, as plain looks or, where the app can, as scene records
// of BLAKE3-named tiles, "hologram/scene/1"), `look`, `input` and `screen`. On the other device `remoteMachine` gives
// an object with those same calls, so nativeDisplay (machine-native-display.mjs) draws it exactly as it draws the
// app's own machine, every tile checked against its name where scenes are on. Running commands, files and the
// machine's start and sleep are not carried.
//
// Viewing never implies control (the core session's rule, as for an agent's control in PR 275). The view is the port
// `machine.<id>`: watch, look and the screen's size. Keys and the pointer go on a second port, `machine.<id>.input`,
// which the holder shares only with the devices the person has said "control from this device" for
// (`control(device, true)`): off by default, and taken away again by `control(device, false)`. A viewer without it
// sees and cannot touch.
//
// The link carries every byte as a frame of a self-verifying stream (kappa-stream.mjs), judged by the net kernel's
// flow word (HK-86); whether the stream is answered at all is the serve word's (HK-85), for the port `machine.<id>`,
// shared while it is in the link's ports map and not a moment longer. The link runs over the person's devices'
// direct WebRTC path, signed and sealed (device-sync.mjs).
//
// One stream, `machine.<id>`. Each message is 4 bytes of length (big-endian, of what follows), 1 byte of kind, then
// the payload:
//   viewer -> holder   1 watch  { turn, scene }    2 unwatch  { turn }    3 look { seq, whole }
//                      5 screen { width, height }
//                      4 input  { events }, on `machine.<id>.input` only
//   holder -> viewer   16 hello { kind, id, scenes }
//                      17 pushed  turn (4 bytes), packing (1 byte: 0 as they came, 1 deflate-raw), then the bytes
//                      18 looked  seq (4 bytes), then the bytes          19 refused { seq?, code, message }
// A watch is numbered (`turn`) and every push carries its number, so a push of a watch the viewer has left is never
// taken for the new one's. When the viewer falls behind (more than `behind` bytes written and not yet carried), the
// holder stops passing pushes on and, once the stream has drained, begins the watch anew: a watch's first push is the
// whole screen, so nothing is lost but frames, and no tile is skipped.
// A push is packed with deflate-raw (the platform's CompressionStream) when that saves more than a fifth, as the
// HTML session's website mirror does on the same record (measured there: 30 MB/s on the wire to 11). The viewer
// unpacks before anything reads it, so a tile is still held to its BLAKE3 name as it was named at the source.
import { bytesOf, screenFor } from "./machine-native-display.mjs";

export const MACHINE_LINK = "holospace/machine-link/1";
/** message: the largest message (a whole 3840x2160 screen and its header); events: input events in one message;
 * behind: bytes written to the stream and not yet carried, past which pushes wait for a new watch. */
export const MACHINE_LINK_LIMITS = Object.freeze({ message: 40 * 1024 * 1024, events: 512, behind: 8 * 1024 * 1024 });
const KIND = Object.freeze({ watch: 1, unwatch: 2, look: 3, input: 4, screen: 5, hello: 16, pushed: 17, looked: 18, refused: 19 });
const ID = /^[a-z0-9][a-z0-9-]{0,40}$/;
const EVENT_KINDS = new Set(["key", "button", "move", "wheel"]);
const enc = new TextEncoder();
const dec = new TextDecoder();
const fail = (code, message) => Object.assign(new Error(message), { code });
const through = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
/** `bytes` packed with deflate-raw when that saves more than a fifth: { packing: 0 | 1, bytes }. */
export async function packed(bytes) {
  if (typeof CompressionStream !== "function" || bytes.byteLength < 1024) return { packing: 0, bytes };
  const small = await through(bytes, new CompressionStream("deflate-raw"));
  return small.byteLength * 5 < bytes.byteLength * 4 ? { packing: 1, bytes: small } : { packing: 0, bytes };
}
/** What `packed` gave, as it was. */
export async function unpacked(packing, bytes, largest = MACHINE_LINK_LIMITS.message) {
  if (packing === 0) return bytes;
  if (packing !== 1) throw fail("machine-link.packing", `a packing of ${packing}`);
  const out = await through(bytes, new DecompressionStream("deflate-raw"));
  if (out.byteLength > largest) throw fail("machine-link.size", `a push of ${out.byteLength} bytes unpacked`);
  return out;
}

/** The link's port name for machine `id`. */
export function machinePort(id) {
  if (typeof id !== "string" || !ID.test(id)) throw fail("machine-link.id", "a machine's name is lower-case letters, digits and dashes");
  return `machine.${id}`;
}

const message = (kind, payload = new Uint8Array(0)) => {
  const out = new Uint8Array(5 + payload.length);
  new DataView(out.buffer).setUint32(0, 1 + payload.length);
  out[4] = kind;
  out.set(payload, 5);
  return out;
};
const json = (kind, value) => message(kind, enc.encode(JSON.stringify(value)));
const numbered = (kind, n, bytes) => {
  const payload = new Uint8Array(4 + bytes.byteLength);
  new DataView(payload.buffer).setUint32(0, n);
  payload.set(new Uint8Array(bytes), 4);
  return message(kind, payload);
};

/** Whole messages from a duplex's chunks, in order: `take(chunk)` calls `each(kind, payload)` for every message completed. */
export function messages(each, { largest = MACHINE_LINK_LIMITS.message } = {}) {
  let parts = [], have = 0, need = -1;
  const join = (n) => {
    const out = new Uint8Array(n);
    let at = 0;
    while (at < n) {
      const part = parts[0], take = Math.min(part.length, n - at);
      out.set(part.subarray(0, take), at);
      at += take;
      if (take === part.length) parts.shift(); else parts[0] = part.subarray(take);
    }
    have -= n;
    return out;
  };
  return (chunk) => {
    if (chunk.length) { parts.push(chunk); have += chunk.length; }
    for (;;) {
      if (need < 0) {
        if (have < 4) return;
        need = new DataView(join(4).buffer).getUint32(0);
        if (need < 1 || need > largest) throw fail("machine-link.size", `a message of ${need} bytes`);
      }
      if (have < need) return;
      const whole = join(need);
      need = -1;
      each(whole[0], whole.subarray(1));
    }
  };
}

const parse = (payload) => {
  try { return JSON.parse(dec.decode(payload)); } catch { throw fail("machine-link.json", "a message that is not JSON"); }
};
const whole = (n) => Number.isSafeInteger(n) && n >= 0;

/** Input events as the bridge takes them, or a refusal: only the four kinds nativeDisplay sends, with numbers only. */
export function checkedEvents(events, { most = MACHINE_LINK_LIMITS.events } = {}) {
  if (!Array.isArray(events) || events.length > most) throw fail("machine-link.input", `input is a list of at most ${most} events`);
  return events.map((e) => {
    if (!e || !EVENT_KINDS.has(e.kind)) throw fail("machine-link.input", "an event of a kind the machine does not take");
    if (e.kind === "key" || e.kind === "button") {
      if (!whole(e.code) || e.code > 0x2ff || typeof e.down !== "boolean") throw fail("machine-link.input", "a key or button with no code");
      return { kind: e.kind, code: e.code, down: e.down };
    }
    if (e.kind === "move") {
      if (!whole(e.x) || !whole(e.y) || e.x > 32767 || e.y > 32767) throw fail("machine-link.input", "a move off the tablet");
      return { kind: "move", x: e.x, y: e.y };
    }
    if (!Number.isSafeInteger(e.dx) || !Number.isSafeInteger(e.dy) || Math.abs(e.dx) > 12000 || Math.abs(e.dy) > 12000) throw fail("machine-link.input", "a wheel turned too far");
    return { kind: "wheel", dx: e.dx, dy: e.dy };
  });
}

/**
 * Shares machine `id`, run here through the app's bridge `machine`, as the link's port `machine.<id>` in `ports`
 * (the Map given to link()). Gives `stop()`, which takes the port away and ends every viewer's watch.
 * `onEvent({ type, ... })`, when given, hears "opened", "refused" { code } and "closed".
 */
export function shareMachine(ports, machine, id, { limits = MACHINE_LINK_LIMITS, onEvent = null } = {}) {
  const port = machinePort(id);
  const open = new Set();
  const tell = (event) => { try { onEvent?.(event); } catch { /* the listener's own */ } };
  const view = (duplex) => {
    let off = null, turn = 0, wantScene = false, writing = 0, stale = false, ended = false, pending = Promise.resolve();
    const send = (bytes) => {
      writing += bytes.length;
      return duplex.write(bytes).finally(() => {
        writing -= bytes.length;
        if (stale && writing === 0 && !ended) { stale = false; begin(); }
      });
    };
    const refuse = (code, words, seq) => { tell({ type: "refused", code }); send(json(KIND.refused, { ...(seq === undefined ? {} : { seq }), code, message: words })).catch(() => {}); };
    const stopWatch = () => { const was = off; off = null; return Promise.resolve().then(() => was?.()).catch(() => null); };
    // A watch on the bridge for the viewer's current turn; pushes of an older bridge watch are left.
    let bridgeTurn = 0;
    const begin = () => {
      if (typeof machine.watch !== "function") return refuse("machine-link.watch", "this machine has no pushed screen");
      const mine = ++bridgeTurn, viewerTurn = turn;
      const scene = wantScene && machine.scenes === 1;
      stopWatch().then(() => machine.watch(scene ? { id, scene: 1 } : { id }, (given) => {
        if (mine !== bridgeTurn || ended) return;
        if (writing > limits.behind) { stale = true; return; } // the next watch, once drained, sends the whole screen
        let bytes;
        try { bytes = bytesOf(given); } catch (error) { refuse("machine-link.bytes", error.message); return; }
        // Packed in the order they came: each push waits for the one before it to be handed to the stream.
        pending = pending.then(async () => {
          const { packing, bytes: out } = await packed(new Uint8Array(bytes));
          if (mine !== bridgeTurn || ended) return;
          const body = new Uint8Array(1 + out.byteLength);
          body[0] = packing;
          body.set(out, 1);
          await send(numbered(KIND.pushed, viewerTurn, body));
        }).catch(() => {});
      })).then((stop) => { if (mine === bridgeTurn && !ended) off = stop; else stop(); }, (error) => refuse(error?.code ?? "machine.watch", String(error?.message ?? error)));
    };
    const each = (kind, payload) => {
      if (kind === KIND.watch) {
        const asked = parse(payload);
        if (!whole(asked.turn)) return refuse("machine-link.turn", "a watch with no number");
        [turn, wantScene] = [asked.turn, asked.scene === true];
        return begin();
      }
      if (kind === KIND.unwatch) { bridgeTurn++; return stopWatch(); }
      if (kind === KIND.look) {
        const { seq, whole: all } = parse(payload);
        if (!whole(seq)) return refuse("machine-link.seq", "a look with no number");
        return machine.look({ id, whole: all === true }).then(
          (given) => send(numbered(KIND.looked, seq, bytesOf(given))),
          (error) => refuse(error?.code ?? "machine.look", String(error?.message ?? error), seq),
        ).catch(() => {});
      }
      if (kind === KIND.input) return refuse("machine-link.control", "keys and the pointer go on this machine's input port");
      if (kind === KIND.screen) {
        const { width, height } = parse(payload);
        if (!whole(width) || !whole(height)) return refuse("machine-link.screen", "a screen with no size");
        const [w, h] = screenFor(width, height);
        if (typeof machine.screen !== "function") return refuse("machine-link.screen", "this machine's screen keeps its size");
        return machine.screen({ id, width: w, height: h }).catch((error) => refuse(error?.code ?? "machine.screen", String(error?.message ?? error)));
      }
      return refuse("machine-link.kind", `a message of kind ${kind}`);
    };
    const take = messages((kind, payload) => {
      try { each(kind, payload); } catch (error) { refuse(error?.code ?? "machine-link.message", String(error?.message ?? error)); }
    }, { largest: limits.message });
    const close = () => { if (ended) return; ended = true; open.delete(close); bridgeTurn++; stopWatch(); tell({ type: "closed" }); };
    open.add(close);
    duplex.ondata = (chunk) => {
      try { take(chunk); } catch (error) { refuse(error.code, error.message); close(); duplex.end().catch(() => {}); }
    };
    duplex.onend = () => { close(); duplex.end().catch(() => {}); };
    tell({ type: "opened" });
    send(json(KIND.hello, { kind: MACHINE_LINK, id, scenes: machine.scenes === 1 ? 1 : 0 })).catch(() => {});
  };
  // Who sees and who controls is the net kernel's machine word (HK-100), not decided here. Each port says what it is
  // and gives the person's switch for a device as a fact (`machine`); device sync asks the word with those facts and
  // the party and proof it knows, and gives the stream only on "give" (serve's `within`).
  const switchOf = (device) => (allowed.has(device) ? "yes" : "no");
  view.machine = { port: "view", control: switchOf };
  ports.set(port, view);
  // The input port: only events, only from a device the person turned control on for. The port is in `ports` while
  // any device has control. Before a stream opens device sync asks the machine word; the handler asks it again for
  // every message (`may`, from device sync), so a switch turned off stops the next key, and checks the switch too.
  const inputPort = `${port}.input`;
  const allowed = new Set();
  const inputs = new Map(); // device -> Set of close
  const serveInput = (duplex, { device, may = null } = {}) => {
    const allows = () => allowed.has(device) && (may === null || may() === true);
    if (!allows()) { duplex.end().catch(() => {}); return; }
    let off = false;
    const close = () => { if (off) return; off = true; inputs.get(device)?.delete(close); duplex.end().catch(() => {}); };
    if (!inputs.has(device)) inputs.set(device, new Set());
    inputs.get(device).add(close);
    const take = messages((kind, payload) => {
      if (off || kind !== KIND.input || !allows()) return;
      let events;
      try { events = checkedEvents(parse(payload).events, { most: limits.events }); } catch (error) { tell({ type: "refused", code: error.code }); return; }
      if (events.length) machine.input({ id, events }).catch(() => {});
    }, { largest: 1 << 20 });
    duplex.ondata = (chunk) => { try { take(chunk); } catch { close(); } };
    duplex.onend = () => close();
  };
  serveInput.machine = { port: "input", control: switchOf };
  /**
   * Keys and the pointer from `device` (a device key of the person's Prism ID): off until the person turns it on for
   * that device, by their own press on this device. Never call it from anything that arrived over the link (the core
   * session's rule): no message kind here reaches it, and a test holds that.
   */
  const control = (device, on) => {
    if (typeof device !== "string" || !device) throw fail("machine-link.device", "control is turned on for one named device");
    if (on) allowed.add(device);
    else {
      allowed.delete(device);
      for (const close of [...(inputs.get(device) ?? [])]) close();
    }
    if (allowed.size > 0) ports.set(inputPort, serveInput); else ports.delete(inputPort);
    return allowed.has(device);
  };
  return {
    port,
    inputPort,
    control,
    /** The devices that may control the machine now. */
    get controllers() { return [...allowed]; },
    stop() { for (const device of [...allowed]) control(device, false); ports.delete(port); for (const close of [...open]) close(); },
  };
}

/**
 * Machine `id` on another device, over `link` (link.mjs): resolves, once the holder has said hello, to an object with
 * the bridge's display calls (`scenes`, `watch`, `look`, `input`, `screen`) and `close()`, so
 * nativeDisplay(await remoteMachine(link, id), id) draws it as the app's own. Refusals keep their codes.
 */
export async function remoteMachine(link, id, { limits = MACHINE_LINK_LIMITS, within = 15_000 } = {}) {
  const duplex = await link.open(machinePort(id));
  let pushed = null, turn = 0, seq = 0, closed = false, unpacking = Promise.resolve();
  const refusedInput = Promise.reject(fail("net.serve", "control from this device is not turned on"));
  refusedInput.catch(() => {});
  let input = null, retryAt = 0;
  const looks = new Map();
  let hello, unhello;
  const said = new Promise((resolve, reject) => { hello = resolve; unhello = reject; });
  const timer = setTimeout(() => unhello(fail("machine-link.hello", "the machine's device did not answer")), within);
  const lastRefusal = { code: "", message: "" };
  const take = messages((kind, payload) => {
    if (kind === KIND.hello) {
      const told = parse(payload);
      if (told.kind !== MACHINE_LINK || told.id !== id) return unhello(fail("machine-link.hello", "the stream is not this machine's"));
      clearTimeout(timer);
      return hello(told);
    }
    if (kind === KIND.pushed || kind === KIND.looked) {
      const n = new DataView(payload.buffer, payload.byteOffset, 4).getUint32(0);
      if (kind === KIND.pushed) {
        // Unpacked in the order they came, and handed on only if their watch is still the current one.
        const packing = payload[4], body = payload.slice(5);
        unpacking = unpacking.then(() => unpacked(packing, body, limits.message)).then((bytes) => {
          if (n === turn && pushed) pushed(bytes.buffer.byteLength === bytes.byteLength ? bytes.buffer : bytes.slice().buffer);
        }, (error) => Object.assign(lastRefusal, { code: error.code ?? "machine-link.packing", message: error.message }));
        return undefined;
      }
      const bytes = payload.slice(4).buffer;
      const waiting = looks.get(n);
      looks.delete(n);
      return waiting?.resolve(bytes);
    }
    if (kind === KIND.refused) {
      const { seq: n, code, message: words } = parse(payload);
      Object.assign(lastRefusal, { code, message: words });
      const waiting = whole(n) ? looks.get(n) : null;
      if (waiting) { looks.delete(n); waiting.reject(fail(code, words)); }
      return undefined;
    }
    return undefined;
  }, { largest: limits.message });
  duplex.ondata = (chunk) => take(chunk);
  duplex.onend = (error) => {
    closed = true;
    const why = error ?? fail("machine-link.closed", "the machine's device has gone");
    unhello(why);
    for (const waiting of looks.values()) waiting.reject(why);
    looks.clear();
  };
  const told = await said;
  const write = (bytes) => (closed ? Promise.reject(fail("machine-link.closed", "the machine's device has gone")) : duplex.write(bytes));
  return {
    scenes: told.scenes === 1 ? 1 : 0,
    get refused() { return { ...lastRefusal }; },
    async watch({ scene } = {}, listener) {
      const mine = ++turn;
      pushed = listener;
      await write(json(KIND.watch, { turn: mine, scene: scene === 1 }));
      return () => {
        if (turn !== mine) return;
        turn++;
        pushed = null;
        write(json(KIND.unwatch, { turn: mine })).catch(() => {});
      };
    },
    look({ whole: all = false } = {}) {
      const n = ++seq;
      return new Promise((resolve, reject) => {
        looks.set(n, { resolve, reject });
        write(json(KIND.look, { seq: n, whole: all === true })).catch((error) => { looks.delete(n); reject(error); });
      });
    },
    // Keys and the pointer: on the machine's input port, opened at the first event. Refused (`net.serve`) while the
    // holder has not turned control on for this device; asked again at a later event, so turning it on takes effect.
    async input({ events }) {
      const bytes = json(KIND.input, { events: checkedEvents(events, { most: limits.events }) });
      if (closed) throw fail("machine-link.closed", "the machine's device has gone");
      if (input === refusedInput && Date.now() >= retryAt) input = null;
      if (!input) {
        input = link.open(`${machinePort(id)}.input`).then(
          (d) => { d.onend = () => { input = null; }; return d; },
          () => { input = refusedInput; retryAt = Date.now() + 2000; throw fail("net.serve", "control from this device is not turned on"); },
        );
      }
      const d = await input;
      return d.write(bytes);
    },
    screen({ width, height }) { return write(json(KIND.screen, { width, height })); },
    close() { closed = true; pushed = null; return duplex.end().catch(() => {}); },
  };
}
