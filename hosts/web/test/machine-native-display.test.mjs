// The native engine's display (machine-native-display.mjs): the app's look read as hosts/desktop/src-tauri/src/machine.rs
// writes it, its tiles put into one copy of the screen and handed to attachDisplay as a band of whole rows, and the
// canvas's evdev tuples sent as the app's input events.
import { test } from "node:test";
import assert from "node:assert/strict";
import { runInNewContext } from "node:vm";
import { attachDisplay } from "../machine-display.mjs";
import { bytesOf, eventsOf, nativeDisplay, patch, readLook, screenFor, startNativeMachine } from "../machine-native-display.mjs";

/** A look as machine.rs `look` writes it: 9 u32, 2 u64, 4 u32 a tile, then the tiles' pixels. */
function look({ width, height, frames = 1, tiles = [] }) {
  const pixels = tiles.reduce((n, t) => n + t.w * t.h * 4, 0);
  const buffer = new ArrayBuffer(52 + tiles.length * 16 + pixels);
  const view = new DataView(buffer);
  [width, height, 2, tiles.length, 1, 10, 20, 3, 4].forEach((n, i) => view.setUint32(i * 4, n, true));
  view.setBigUint64(36, BigInt(frames), true);
  view.setBigUint64(44, 7n, true);
  let at = 52 + tiles.length * 16;
  tiles.forEach((t, i) => {
    [t.x, t.y, t.w, t.h].forEach((n, j) => view.setUint32(52 + i * 16 + j * 4, n, true));
    new Uint8Array(buffer, at, t.w * t.h * 4).fill(t.fill);
    at += t.w * t.h * 4;
  });
  return buffer;
}

test("a look is read as the app writes it", () => {
  const l = readLook(look({ width: 128, height: 64, frames: 9, tiles: [{ x: 64, y: 0, w: 64, h: 64, fill: 5 }] }));
  assert.deepEqual([l.width, l.height, l.format, l.frames], [128, 64, 2, 9]);
  assert.deepEqual(l.pointer, { visible: true, x: 10, y: 20, hotX: 3, hotY: 4, image: 7 });
  assert.deepEqual(l.rects, [{ x: 64, y: 0, w: 64, h: 64, offset: 52 + 16 }]);
  assert.throws(() => readLook(look({ width: 1, height: 1, tiles: [{ x: 0, y: 0, w: 1, h: 1, fill: 1 }] }).slice(0, 60)), /short/);
});

test("tiles are put in their place, cut at the screen's edge, and the band of rows they span is given", () => {
  const width = 100, height = 70;
  const screen = new Uint8Array(width * height * 4);
  const band = patch(screen, width, readLook(look({ width, height, tiles: [{ x: 64, y: 64, w: 64, h: 64, fill: 9 }] })));
  assert.deepEqual(band, { y0: 64, rows: 6 });
  assert.equal(screen[(64 * width + 64) * 4], 9);
  assert.equal(screen[(69 * width + 99) * 4 + 3], 9);
  assert.equal(screen[(63 * width + 99) * 4], 0);
  assert.equal(patch(screen, width, readLook(look({ width, height }))), null);
});

test("the display gives attachDisplay whole rows, the unchanged ones kept from before", async () => {
  const looks = [
    look({ width: 128, height: 128, tiles: [0, 64].flatMap((y) => [0, 64].map((x) => ({ x, y, w: 64, h: 64, fill: 1 }))) }),
    look({ width: 128, height: 128, tiles: [{ x: 64, y: 64, w: 64, h: 64, fill: 2 }] }),
    look({ width: 128, height: 128 }),
  ];
  const asked = [];
  const machine = { look: async (body) => { asked.push(body); return looks.shift(); } };
  const display = nativeDisplay(machine, "debian");
  const first = await display.frame({ full: true });
  assert.deepEqual([first.width, first.height, first.y0, first.rows, first.pixels.byteLength], [128, 128, 0, 128, 128 * 128 * 4]);
  const second = await display.frame();
  const rows = new Uint8Array(second.pixels);
  assert.deepEqual([second.y0, second.rows], [64, 64]);
  assert.equal(rows[0], 1, "the left half of the band is what the first look drew");
  assert.equal(rows[64 * 4], 2, "the right half is the new tile");
  assert.equal(await display.frame(), null, "an unchanged screen draws nothing");
  assert.deepEqual(asked, [{ id: "debian", whole: true }, { id: "debian", whole: false }, { id: "debian", whole: false }]);
});

test("a frame names the tiles that changed, in the look's own bytes, and copies no rows unless they are read", async () => {
  const one = look({ width: 128, height: 128, tiles: [{ x: 64, y: 64, w: 64, h: 64, fill: 2 }] });
  const display = nativeDisplay({ look: async () => one }, "alpine");
  const frame = await display.frame();
  const [{ data, ...tile }] = frame.tiles;
  assert.deepEqual([frame.tiles.length, tile], [1, { x: 64, y: 64, w: 64, h: 64, offset: 52 + 16 }]);
  assert.equal(data.buffer, one, "the look's bytes, not a copy");
  assert.equal(frame.bytes, 64 * 64 * 4);
  assert.equal(data[tile.offset], 2);
  assert.equal(frame.pixels, frame.pixels, "the band is made once");
});

test("where the app pushes looks, a frame hands over what came since the last, the later tile for a place pushed twice", async () => {
  let push = null, off = 0;
  const asked = [];
  const machine = { watch: async (body, onLook) => { asked.push(["watch", body]); push = onLook; return () => { off++; push = null; }; }, look: async (body) => { asked.push(["look", body]); return look({ width: 128, height: 128, tiles: [{ x: 0, y: 0, w: 64, h: 64, fill: 7 }] }); } };
  const display = nativeDisplay(machine, "alpine");
  assert.equal(await display.frame(), null, "nothing pushed yet, and nothing asked for");
  push(look({ width: 128, height: 128, frames: 1, tiles: [{ x: 64, y: 64, w: 64, h: 64, fill: 1 }] }));
  push(look({ width: 128, height: 128, frames: 2, tiles: [{ x: 64, y: 64, w: 64, h: 64, fill: 2 }, { x: 0, y: 0, w: 64, h: 64, fill: 3 }] }));
  const frame = await display.frame();
  assert.deepEqual(frame.tiles.map((t) => [t.x, t.y, t.data[t.offset]]), [[64, 64, 2], [0, 0, 3]]);
  assert.deepEqual([frame.y0, frame.rows, frame.frames], [0, 128, 2]);
  assert.equal(await display.frame(), null, "handed over once");
  const again = display.frame({ full: true });
  await new Promise((r) => setTimeout(r));
  assert.equal(off, 1, "the whole screen again is a new watch, never a look beside the pushed ones");
  push(look({ width: 128, height: 128, frames: 3, tiles: [{ x: 0, y: 0, w: 64, h: 64, fill: 7 }] }));
  assert.equal(await again, null, "it came after this frame was asked");
  assert.equal((await display.frame()).tiles[0].data[52 + 16], 7);
  assert.deepEqual(asked, [["watch", { id: "alpine" }], ["watch", { id: "alpine" }]]);
  display.stop();
  assert.equal(off, 2);
});

test("a refused watch falls back to asking for each look", async () => {
  const machine = { watch: async () => { throw Object.assign(new Error("no such command"), { code: "machine.call" }); }, look: async () => look({ width: 64, height: 64, tiles: [{ x: 0, y: 0, w: 64, h: 64, fill: 4 }] }) };
  const frame = await nativeDisplay(machine, "alpine").frame();
  assert.equal(frame.tiles[0].data[frame.tiles[0].offset], 4);
});

test("evdev tuples become the app's input events, the tablet's axes one move, in one call", async () => {
  const at = { x: 0, y: 0 };
  assert.deepEqual(eventsOf([[1, 3, 0, 100], [1, 3, 1, 200], [1, 0, 0, 0]], at), [{ kind: "move", x: 100, y: 200 }]);
  assert.deepEqual(eventsOf([[1, 3, 0, 300], [1, 1, 0x110, 1], [1, 0, 0, 0]], at), [{ kind: "move", x: 300, y: 200 }, { kind: "button", code: 0x110, down: true }]);
  assert.deepEqual(eventsOf([[0, 1, 42, 1], [0, 1, 10, 2], [0, 1, 42, 0], [0, 0, 0, 0]]), [{ kind: "key", code: 42, down: true }, { kind: "key", code: 10, down: true }, { kind: "key", code: 42, down: false }]);
  assert.deepEqual(eventsOf([[1, 2, 8, 1], [1, 2, 8, -1]]), [{ kind: "wheel", dx: 0, dy: 120 }, { kind: "wheel", dx: 0, dy: -120 }]);
  const sent = [];
  const display = nativeDisplay({ input: async (body) => sent.push(body) }, "debian");
  await display.send([[0, 1, 30, 1], [0, 0, 0, 0]]);
  await display.send([[0, 0, 0, 0]]);
  assert.deepEqual(sent, [{ id: "debian", events: [{ kind: "key", code: 30, down: true }] }]);
});

// Keys and the mouse in order (nativeDisplay `send`). The app may finish a later request before an earlier one.
const KEYS = (code, value) => [[0, 1, code, value], [0, 0, 0, 0]];
const MOVE = (x, y) => [[1, 3, 0, x], [1, 3, 1, y], [1, 0, 0, 0]];
const key = (code, down) => ({ kind: "key", code, down });
/** A machine that takes each request only when told: `open[i].yes()` or `.no(error)`; `asked` holds the requests. */
const slowMachine = () => {
  const asked = [], open = [];
  return { asked, open, input: ({ events }) => new Promise((yes, no) => { asked.push(events); open.push({ yes, no }); }) };
};
const settle = () => new Promise((resolve) => setImmediate(resolve));

test("letters reach the machine as typed although the app finishes later requests first", async () => {
  const reached = [];
  // Each request takes its events after a time of its own, the earliest asked the longest.
  let wait = 40;
  const display = nativeDisplay({ input: ({ events }) => new Promise((yes) => setTimeout(() => { reached.push(...events.map((e) => e.code)); yes(); }, (wait = Math.max(0, wait - 4)))) }, "alpine");
  const letters = Array.from({ length: 20 }, (_, i) => i + 16);
  await Promise.all(letters.map((code) => display.send(KEYS(code, 1))));
  assert.deepEqual(reached, letters);
});

test("behind a slow request everything that comes goes together as one more, in order", async () => {
  const machine = slowMachine(), display = nativeDisplay(machine, "alpine");
  const first = display.send(KEYS(30, 1));
  const rest = Array.from({ length: 16 }, (_, i) => display.send(KEYS(i + 31, 1)));
  assert.equal(machine.asked.length, 1);
  machine.open[0].yes();
  await first;
  await settle();
  assert.deepEqual(machine.asked[1].map((e) => e.code), Array.from({ length: 16 }, (_, i) => i + 31));
  machine.open[1].yes();
  await Promise.all(rest);
  assert.equal(machine.asked.length, 2);
});

test("waiting moves become the last one, and a press between two moves stays between them", async () => {
  const machine = slowMachine(), display = nativeDisplay(machine, "alpine");
  const all = [MOVE(1, 1), MOVE(2, 2), MOVE(3, 3), [[1, 1, 272, 1], [1, 0, 0, 0]], MOVE(4, 4), MOVE(5, 5), [[1, 1, 272, 0], [1, 0, 0, 0]], MOVE(6, 6)].map((t) => display.send(t));
  machine.open[0].yes();
  await all[0];
  await settle();
  assert.deepEqual(machine.asked, [
    [{ kind: "move", x: 1, y: 1 }],
    [{ kind: "move", x: 3, y: 3 }, { kind: "button", code: 272, down: true }, { kind: "move", x: 5, y: 5 }, { kind: "button", code: 272, down: false }, { kind: "move", x: 6, y: 6 }],
  ]);
  machine.open[1].yes();
  await Promise.all(all);
});

test("a refused request holds nothing up, and what may be held down is let go before anything else", async () => {
  const machine = slowMachine(), display = nativeDisplay(machine, "alpine");
  const shift = display.send(KEYS(42, 1));
  machine.open[0].yes();
  await shift;
  const lost = display.send([[0, 1, 30, 1], [0, 1, 30, 0], [0, 0, 0, 0]]), next = display.send(KEYS(48, 1));
  machine.open[1].no(new Error("refused"));
  await assert.rejects(lost, /refused/);
  await settle();
  assert.deepEqual(machine.asked[2], [key(42, false), key(30, false), key(48, true)]);
  machine.open[2].yes();
  await next;
  assert.equal(machine.asked.length, 3);
});

test("a machine that refuses everything is not asked for ever, and the letting go waits for the next key", async () => {
  const machine = slowMachine(), display = nativeDisplay(machine, "alpine");
  const lost = display.send(KEYS(42, 1));
  machine.open[0].no(new Error("asleep"));
  await assert.rejects(lost, /asleep/);
  await settle();
  assert.deepEqual(machine.asked[1], [key(42, false)]);
  machine.open[1].no(new Error("asleep"));
  await settle();
  assert.equal(machine.asked.length, 2);
  const next = display.send(KEYS(30, 1));
  assert.deepEqual(machine.asked[2], [key(42, false), key(30, true)]);
  machine.open[2].yes();
  await next;
});

test("the screen asked for is within what hologram-hv accepts, at most 3840 by 2160 for now", () => {
  assert.deepEqual(screenFor(2560, 1440), [2560, 1440]);
  assert.deepEqual(screenFor(7680, 4320), [3840, 2160]);
  assert.deepEqual(screenFor(100, 50), [320, 200]);
  assert.deepEqual(screenFor(undefined, NaN), [320, 200]);
  assert.deepEqual(screenFor(1366, 767), [1360, 760]);
  assert.deepEqual(screenFor(2559.6, 1599.9), [2552, 1592]);
});

test("a native machine gives startMachine's interface: woken, its console heard, its files, and put to sleep on stop", async () => {
  const calls = [];
  let hear = null;
  const bridge = {
    onConsole: (id, listener) => { hear = listener; return () => { hear = null; }; },
    wake: async (body) => { calls.push(["wake", body]); return { restored: true, ms: 480 }; },
    run: async (body) => { calls.push(["run", body]); return { stdout: "Linux\n", stderr: "", code: 0 }; },
    read: async ({ path }) => { if (path === "gone") throw Object.assign(new Error("not there"), { code: "machine.call" }); return new Uint8Array([104, 105]).buffer; },
    write: async (body) => calls.push(["write", body]),
    type: async (body) => calls.push(["type", body]),
    sleep: async (body) => { calls.push(["sleep", body]); return { snapshot: "blake3:x" }; },
  };
  const m = await startNativeMachine(bridge, { id: "alpine", base: "blake3:b", width: 5120, height: 2880, allow: ["dl-cdn.alpinelinux.org"] });
  assert.deepEqual(calls[0], ["wake", { id: "alpine", base: "blake3:b", allow: ["dl-cdn.alpinelinux.org"], width: 3840, height: 2160 }]);
  assert.equal(m.restored, true);
  // The wake is in the page's record: asked, then answered with the engine's own time beside the page's clock.
  const marks = performance.getEntriesByType("mark").filter((e) => e.name.startsWith("holo:linux:wake-") && e.detail?.id === "alpine");
  assert.deepEqual(marks.slice(-2).map((e) => [e.name, e.detail]), [["holo:linux:wake-asked", { id: "alpine" }], ["holo:linux:wake-answered", { id: "alpine", restored: true, engineMs: 480 }]]);
  assert.ok(marks.at(-1).startTime >= marks.at(-2).startTime);
  assert.deepEqual(await m.ready, { answered: true });
  assert.equal(await m.run("uname"), "Linux\n");
  const heard = [];
  m.output((t) => heard.push(t));
  hear("login: ");
  const shown = [];
  const t = m.terminal((x) => shown.push(x));
  assert.deepEqual([heard, shown], [["login: "], ["login: "]]);
  await t.write("root\n");
  assert.deepEqual(new Uint8Array(await m.shared.read("hi.txt")), new Uint8Array([104, 105]));
  assert.equal(await m.shared.read("gone"), undefined);
  await m.shared.write("a", new Uint8Array([1, 2]));
  await m.stop();
  assert.equal(hear, null, "the console is no longer heard");
  assert.deepEqual(calls.slice(2).map(([k, b]) => [k, b]), [["type", { id: "alpine", text: "root\n" }], ["write", { id: "alpine", path: "a", data: [1, 2] }], ["sleep", { id: "alpine" }]]);
});

test("a refused wake keeps its name and leaves nothing listening", async () => {
  let listening = false;
  const bridge = { onConsole: () => { listening = true; return () => { listening = false; }; }, wake: async () => { throw Object.assign(new Error("Windows Hypervisor Platform is off"), { code: "machine.failed" }); } };
  await assert.rejects(startNativeMachine(bridge, { id: "alpine" }), (e) => e.code === "machine.failed");
  assert.equal(listening, false);
});

test("given the release's manifest, the image is made ready first, its progress heard, and the machine wakes by the published base", async () => {
  const calls = [];
  let tell = null;
  const manifest = { base: "blake3:" + "1a".repeat(32), parts: {}, files: {} };
  const bridge = {
    onConsole: () => () => {},
    onProgress: (listener) => { tell = listener; return () => { tell = null; }; },
    prepare: async (body) => { calls.push(["prepare", body]); tell?.({ stage: "disk", done: 5, total: 10 }); return { base: manifest.base, local: "blake3:" + "2b".repeat(32), fresh: true }; },
    wake: async (body) => { calls.push(["wake", body]); return { restored: false, ms: 20000 }; },
  };
  const heard = [];
  await startNativeMachine(bridge, { id: "desktop", manifest, onProgress: (said) => heard.push(said) });
  assert.deepEqual(calls.map(([name]) => name), ["prepare", "wake"]);
  assert.deepEqual(calls[0][1], { manifest });
  assert.equal(calls[1][1].base, manifest.base, "the published κ; the core opens its own import of it");
  assert.deepEqual(heard, [{ stage: "disk", done: 5, total: 10 }]);
  assert.equal(tell, null, "the progress listener is let go");
});

test("a refused prepare is the refusal, and nothing wakes", async () => {
  let woke = false;
  const bridge = { onConsole: () => () => {}, prepare: async () => { throw Object.assign(new Error("the image's disk imports as blake3:…, not the manifest's"), { code: "machine.failed" }); }, wake: async () => { woke = true; return {}; } };
  await assert.rejects(startNativeMachine(bridge, { id: "desktop", manifest: { base: "blake3:" + "1a".repeat(32) } }), (e) => e.code === "machine.failed");
  assert.equal(woke, false);
});

test("after a look of no size the whole screen is asked for, since this viewer has nothing", async () => {
  const asked = [];
  const answers = [look({ width: 0, height: 0, tiles: [] }), look({ width: 64, height: 64, tiles: [{ x: 0, y: 0, w: 64, h: 64, fill: 5 }] }), look({ width: 64, height: 64, tiles: [] })];
  const display = nativeDisplay({ look: async (body) => { asked.push(body.whole); return answers.shift(); } }, "alpine");
  assert.equal(await display.frame({ full: true }), null);
  assert.equal((await display.frame()).tiles.length, 1);
  await display.frame();
  assert.deepEqual(asked, [true, true, false]);
});

test("a watch whose first look had no size is begun anew when the screen comes, never drawn from what changed", async () => {
  let push, watches = 0;
  const display = nativeDisplay({ watch: async (_, onLook) => { watches++; push = onLook; return () => {}; } }, "alpine");
  assert.equal(await display.frame({ full: true }), null);
  push(look({ width: 0, height: 0, tiles: [] }));
  assert.equal(await display.frame(), null);
  push(look({ width: 128, height: 64, tiles: [{ x: 64, y: 0, w: 64, h: 64, fill: 1 }] }));
  assert.equal(await display.frame(), null, "what changed is not drawn: the rest of the screen was never sent");
  assert.equal(watches, 2);
  push(look({ width: 128, height: 64, tiles: [{ x: 0, y: 0, w: 64, h: 64, fill: 2 }, { x: 64, y: 0, w: 64, h: 64, fill: 1 }] }));
  assert.equal((await display.frame()).tiles.length, 2);
});

test("pieces that overlap are handed over in the order they came, so the later is drawn on top", async () => {
  let push;
  const display = nativeDisplay({ watch: async (_, onLook) => { push = onLook; return () => {}; } }, "alpine");
  await display.frame({ full: true });
  push(look({ width: 256, height: 64, tiles: [{ x: 64, y: 0, w: 64, h: 64, fill: 1 }] }));
  push(look({ width: 256, height: 64, tiles: [{ x: 0, y: 0, w: 192, h: 64, fill: 2 }] }));
  push(look({ width: 256, height: 64, tiles: [{ x: 64, y: 0, w: 64, h: 64, fill: 3 }] }));
  const { tiles } = await display.frame();
  assert.deepEqual(tiles.map((t) => [t.x, t.w, t.data[t.offset]]), [[0, 192, 2], [64, 64, 3]]);
});

test("a narrow piece never takes the place of a wider one that began where it does", async () => {
  let push;
  const display = nativeDisplay({ watch: async (_, onLook) => { push = onLook; return () => {}; } }, "alpine");
  await display.frame({ full: true });
  push(look({ width: 256, height: 64, tiles: [{ x: 0, y: 0, w: 256, h: 64, fill: 1 }] }));
  push(look({ width: 256, height: 64, tiles: [{ x: 0, y: 0, w: 64, h: 64, fill: 2 }] }));
  push(look({ width: 256, height: 64, tiles: [{ x: 0, y: 0, w: 64, h: 64, fill: 3 }] }));
  const { tiles } = await display.frame();
  assert.deepEqual(tiles.map((t) => [t.x, t.w, t.data[t.offset]]), [[0, 256, 1], [0, 64, 3]]);
});

test("looks that wait undrawn past two screens become the kept screen, whole, with later pieces over it", async () => {
  let push;
  const display = nativeDisplay({ watch: async (_, onLook) => { push = onLook; return () => {}; } }, "alpine");
  await display.frame({ full: true });
  const one = (x, w, fill) => push(look({ width: 192, height: 64, tiles: [{ x, y: 0, w, h: 64, fill }] }));
  for (const [x, w] of [[0, 192], [0, 64], [64, 64], [128, 64], [0, 128], [64, 128]]) one(x, w, 4);
  one(0, 64, 7);
  const { tiles } = await display.frame();
  assert.deepEqual(tiles.map((t) => [t.x, t.w, t.h, t.offset]), [[0, 192, 64, 0], [64, 128, 64, 52 + 16], [0, 64, 64, 52 + 16]]);
  assert.equal(tiles[0].data.length, 192 * 64 * 4, "the kept screen");
  assert.equal(tiles[0].data[64 * 4], 4);
  assert.equal(tiles[2].data[tiles[2].offset], 7);
});

test("a first cold boot of a disk that needs its warm-up gets it once the desktop session is up, and the first sleep waits for it", async () => {
  const { WARM_UPS } = await import("../machine-native-display.mjs");
  const disk = Object.keys(WARM_UPS)[0];
  const manifest = { base: "blake3:" + "1a".repeat(32), parts: { disk } };
  const runs = [];
  let session = 0;
  const bridge = {
    onConsole: () => () => {},
    prepare: async () => ({}),
    wake: async () => ({ restored: false, ms: 20000 }),
    run: async ({ command }) => { runs.push(command); if (command.startsWith("ls /tmp/dbus-")) return { stdout: (session += 1) >= 2 ? "/tmp/dbus-abc\n" : "", stderr: "", code: 0 }; return { stdout: "1\n", stderr: "", code: 0 }; },
    sleep: async () => { runs.push("sleep"); return { snapshot: "blake3:s" }; },
  };
  const m = await startNativeMachine(bridge, { id: "desktop", manifest });
  await m.stop();
  assert.deepEqual(await m.warmed, { ran: true, out: "1" });
  assert.equal(runs.at(-1), "sleep", "the sleep comes after the warm-up");
  assert.equal(runs.filter((c) => c === WARM_UPS[disk]).length, 1);
});

test("a wake from a sleep, or a disk with no warm-up, runs nothing", async () => {
  const runs = [];
  const bridge = { onConsole: () => () => {}, prepare: async () => ({}), wake: async () => ({ restored: true, ms: 300 }), run: async (b) => { runs.push(b); return { stdout: "" }; }, sleep: async () => ({}) };
  const m = await startNativeMachine(bridge, { id: "desktop", manifest: { base: "blake3:" + "1a".repeat(32), parts: { disk: "blake3:" + "ae25c1a393be0c07376bd3af2a4047a54784019eed1af59adc7d7e7a80f1eafb" } } });
  assert.deepEqual(await m.warmed, { ran: false, why: "nothing to warm" });
  const cold = await startNativeMachine({ ...bridge, wake: async () => ({ restored: false }) }, { id: "desktop", manifest: { base: "blake3:" + "1a".repeat(32), parts: { disk: "blake3:" + "00".repeat(32) } } });
  assert.equal((await cold.warmed).ran, false);
  assert.equal(runs.length, 0);
});

test("a look that comes as a list of numbers, the app's channel fallen back to text, is read as the same bytes", async () => {
  const bytes = look({ width: 64, height: 64, tiles: [{ x: 0, y: 0, w: 64, h: 64, fill: 7 }] });
  const listed = Array.from(new Uint8Array(bytes));
  assert.deepEqual(new Uint8Array(bytesOf(listed)), new Uint8Array(bytes));
  assert.equal(bytesOf(bytes), bytes, "bytes are handed on as they are, not copied");
  const within = new Uint8Array(bytes.byteLength + 8);
  within.set(new Uint8Array(bytes), 8);
  assert.deepEqual(new Uint8Array(bytesOf(within.subarray(8))), new Uint8Array(bytes), "a view is read from where it begins");
  const frame = await nativeDisplay({ look: async () => listed }, "alpine").frame({ full: true });
  assert.deepEqual([frame.width, frame.height, new Uint8Array(frame.pixels)[0]], [64, 64, 7]);
});

test("a look that is not bytes is told once, by name, pushed or asked for, and draws nothing", async () => {
  const told = [];
  const asked = nativeDisplay({ look: async () => ({ not: "bytes" }) }, "alpine", { onFail: (error) => told.push(error.message) });
  assert.equal(await asked.frame({ full: true }), null);
  assert.equal(await asked.frame(), null);
  assert.deepEqual(told, ["the screen came in a form this page cannot read"]);
  let push;
  const pushed = nativeDisplay({ watch: async (body, onLook) => { push = onLook; return () => {}; } }, "alpine", { onFail: (error) => told.push(error.message) });
  await pushed.frame();
  push("text");
  push(new ArrayBuffer(8));
  assert.equal(await pushed.frame(), null);
  assert.deepEqual(told.slice(1), ["the screen came in a form this page cannot read"], "the page that pushed it is not thrown at");
});

test("a native machine hands its display the page's word for a screen that cannot be read", async () => {
  const told = [];
  const machine = { wake: async () => ({ restored: true, ms: 1 }), look: async () => "text", sleep: async () => ({}) };
  const started = await startNativeMachine(machine, { id: "alpine", onFail: (error) => told.push(error.message) });
  assert.equal(await started.display.frame({ full: true }), null);
  assert.deepEqual(told, ["the screen came in a form this page cannot read"]);
});

test("a watch begun anew waits for the last one's end, so a late end never ends the new watch", async () => {
  // The app as it is: one watch a machine, ended by the machine's name, and an end that is answered late.
  let live = null, watches = 0;
  const machine = {
    watch: async (_, onLook) => { watches++; live = onLook; return () => new Promise((done) => setTimeout(() => { live = null; done(); }, 5)); },
  };
  const display = nativeDisplay(machine, "ubuntu");
  await display.frame();
  const first = live;
  first(look({ width: 0, height: 0 }));
  first(look({ width: 64, height: 64, tiles: [{ x: 0, y: 0, w: 64, h: 64, fill: 3 }] }));
  const asked = display.frame();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(watches, 2);
  assert.ok(live && live !== first, "the new watch is the one the app holds");
  first(look({ width: 64, height: 64, tiles: [{ x: 0, y: 0, w: 64, h: 64, fill: 9 }] }));
  live(look({ width: 64, height: 64, tiles: [{ x: 0, y: 0, w: 64, h: 64, fill: 5 }] }));
  assert.equal(await asked, null);
  const frame = await display.frame();
  assert.equal(new Uint8Array(frame.pixels)[0], 5, "the ended watch's look is left");
});

test("a screen made in another realm is read as one made here: a framed page may be handed the top page's machine", () => {
  const here = look({ width: 128, height: 64, frames: 3, tiles: [{ x: 64, y: 0, w: 64, h: 64, fill: 5 }] });
  const there = runInNewContext("(bytes) => { const b = new ArrayBuffer(bytes.length); new Uint8Array(b).set(bytes); return b; }")(Array.from(new Uint8Array(bytesOf(here))));
  assert.equal(there instanceof ArrayBuffer, false, "the other realm's buffer is no instance of this one's");
  assert.equal(bytesOf(there), there);
  assert.deepEqual(readLook(there), readLook(here));
  const view = runInNewContext("(b) => new Uint8Array(b, 4, 8)")(there);
  assert.equal(bytesOf(view).byteLength, 8);
});

test("a watch that sends nothing is not waited on for ever: the whole screen is asked for, and it is counted", async () => {
  const asked = [];
  const machine = {
    watch: async () => () => {},
    look: async (body) => { asked.push(body); return look({ width: 64, height: 64, tiles: [{ x: 0, y: 0, w: 64, h: 64, fill: 9 }] }); },
  };
  const real = Date.now;
  let now = 1_000_000;
  Date.now = () => now;
  try {
    const display = nativeDisplay(machine, "alpine");
    assert.equal(await display.frame(), null, "a watch just begun is given its time");
    assert.equal(asked.length, 0);
    now += 3001;
    const frame = await display.frame();
    assert.deepEqual(asked, [{ id: "alpine", whole: true }]);
    assert.equal(frame.tiles[0].data[frame.tiles[0].offset], 9);
    assert.equal(await display.frame(), null, "and not asked again at every refresh");
    assert.equal(asked.length, 1);
    assert.deepEqual(display.counts, { looks: 1, pushed: 0, askedLate: 1, error: "" });
  } finally { Date.now = real; }
});

test("a watch that sends is never asked beside; what goes wrong in a pushed look is kept in words", async () => {
  let push = null;
  const asked = [];
  const machine = { watch: async (_body, onLook) => { push = onLook; return () => {}; }, look: async (body) => { asked.push(body); return new ArrayBuffer(0); } };
  const real = Date.now;
  let now = 1_000_000;
  Date.now = () => now;
  try {
    const display = nativeDisplay(machine, "alpine");
    await display.frame();
    push(look({ width: 64, height: 64, tiles: [{ x: 0, y: 0, w: 64, h: 64, fill: 3 }] }));
    now += 60_000;
    assert.equal((await display.frame()).tiles.length, 1);
    await display.frame();
    assert.equal(asked.length, 0);
    push("not bytes");
    assert.equal(display.counts.pushed, 1);
    assert.match(display.counts.error, /cannot read/);
  } finally { Date.now = real; }
});

test("where the app pushes a scene of names, the watch asks for it, each frame is checked, and a refused frame begins the watch anew", async () => {
  const { FORMAT, TILE_BYTES, sceneSender } = await import("../kappa-scene.mjs");
  const head = (width, height) => { const b = new Uint8Array(52), v = new DataView(b.buffer); [width, height, FORMAT.bgrx, 0].forEach((n, i) => v.setUint32(i * 4, n, true)); return b; };
  const pushOf = (record) => { const out = new Uint8Array(52 + record.length); out.set(head(64, 64), 0); out.set(record, 52); return out.buffer; };
  const tile = (fill) => { const p = new Uint8Array(TILE_BYTES); for (let i = 0; i < TILE_BYTES; i += 4) p.set([fill, fill, fill, 255], i); return p; };
  const asked = [];
  let push = null;
  const machine = { scenes: 1, watch: async (body, onLook) => { asked.push(body); push = onLook; return () => {}; }, look: async () => { throw new Error("not asked"); } };
  const display = nativeDisplay(machine, "ubuntu");
  assert.equal(await display.frame(), null);
  assert.deepEqual(asked, [{ id: "ubuntu", scene: 1 }]);
  let sender = sceneSender(1, 1, FORMAT.bgrx);
  push(pushOf(sender.record(sender.frame([{ index: 0, pixels: tile(7) }]))));
  const frame = await display.frame();
  assert.equal(frame.tiles[0].data[frame.tiles[0].offset], 7);
  assert.deepEqual([display.counts.scene.frames, display.counts.scene.checked, display.counts.scene.refused], [1, 1, 0]);
  // One byte of a tile changed on the way: nothing of the frame is drawn, it is said, and the watch is begun anew.
  const bad = new Uint8Array(pushOf(sender.record(sender.frame([{ index: 0, pixels: tile(9) }]))));
  bad[bad.length - 2] ^= 1;
  push(bad.buffer);
  assert.match(display.counts.error, /^scene\.mismatch/);
  assert.equal(await display.frame(), null, "nothing of the refused frame is handed on");
  await display.frame();
  assert.equal(asked.length, 2, "the watch was begun anew");
  sender = sceneSender(1, 1, FORMAT.bgrx);
  push(pushOf(sender.record(sender.frame([{ index: 0, pixels: tile(9) }]))));
  const after = await display.frame();
  assert.equal(after.tiles[0].data[after.tiles[0].offset], 9);
  assert.ok(display.counts.scene.ms >= 0 && display.counts.scene.worstMs >= 0 && display.counts.scene.worstTiles === 1, "the check's cost is counted");
  // Three refused in a row, none accepted between: scenes are given up, the next watch is a plain one, and it is said.
  assert.equal(display.counts.scenesGivenUp, undefined);
  for (let i = 0; i < 3; i += 1) {
    const s = sceneSender(1, 1, FORMAT.bgrx);
    const wrong = new Uint8Array(pushOf(s.record(s.frame([{ index: 0, pixels: tile(30 + i) }]))));
    wrong[wrong.length - 2] ^= 1;
    push(wrong.buffer);
    await display.frame(); await display.frame();
  }
  assert.match(display.counts.scenesGivenUp, /3 refused/);
  assert.deepEqual(asked.at(-1), { id: "ubuntu" }, "the watch is now a plain one");
  assert.match(display.counts.scene.error, /^scene\.mismatch/);
  display.stop?.();
});

/** A canvas and a page around it, as little as attachDisplay needs: `tell(name, event)` is what the browser would say. */
function drawnOn() {
  const listeners = new Map();
  const canvas = { width: 0, height: 0, focus() {}, setPointerCapture() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }), getContext: () => ({ putImageData() {} }), addEventListener: (name, fn) => listeners.set(name, fn), removeEventListener: (name) => listeners.delete(name) };
  return { canvas, tell: (name, event = {}) => listeners.get(name)?.({ preventDefault() {}, clientX: 0, clientY: 0, pointerId: 1, ...event }) };
}
/** attachDisplay over a display that keeps what it is sent, each call a batch, without the pointer's place. */
function handsOn(t) {
  const [was, wasNot] = [globalThis.requestAnimationFrame, globalThis.cancelAnimationFrame];
  [globalThis.requestAnimationFrame, globalThis.cancelAnimationFrame] = [() => 0, () => {}];
  const sent = [], { canvas, tell } = drawnOn();
  const view = attachDisplay(canvas, { frame: async () => null, send: async (tuples) => { sent.push(tuples.filter(([, type]) => type !== 3)); } });
  t.after(() => { view.stop(); [globalThis.requestAnimationFrame, globalThis.cancelAnimationFrame] = [was, wasNot]; });
  return { sent, tell, view };
}

test("keys and buttons still held when the window is left are let go in Linux, in the order they were pressed, once", (t) => {
  const { sent, tell } = handsOn(t);
  tell("keydown", { code: "AltLeft", key: "Alt", altKey: true });
  tell("keydown", { code: "KeyA", key: "a", altKey: true });
  tell("pointerdown", { button: 0 });
  tell("keyup", { code: "KeyA", key: "a", altKey: true });
  sent.length = 0;
  tell("blur");
  tell("blur");
  // One batch, each device's part closed (EV_SYN), and nothing the second time.
  assert.deepEqual(sent, [[[0, 1, 56, 0], [1, 1, 0x110, 0], [0, 0, 0, 0], [1, 0, 0, 0]]]);
});

test("leaving the window with nothing held sends nothing", (t) => {
  const { sent, tell, view } = handsOn(t);
  tell("keydown", { code: "KeyA", key: "a" });
  tell("keyup", { code: "KeyA", key: "a" });
  sent.length = 0;
  tell("blur");
  view.stop();
  assert.deepEqual(sent, []);
});

test("Alt+F4 is the window's: Linux gets no F4, Alt is let go before the window can close, and the next letter is right", (t) => {
  const { sent, tell } = handsOn(t);
  for (const [alt, code] of [["AltLeft", 56], ["AltRight", 100]]) {
    const kept = [], press = (name, event) => tell(name, { ...event, preventDefault: () => kept.push(`${name} ${event.code}`) });
    press("keydown", { code: alt, key: "Alt", altKey: true });
    sent.length = kept.length = 0;
    press("keydown", { code: "F4", key: "F4", altKey: true });
    press("keydown", { code: "F4", key: "F4", altKey: true, repeat: true });
    assert.deepEqual(kept, [], "the key is left to the window");
    assert.deepEqual(sent, [[[0, 1, code, 0], [0, 0, 0, 0]]], "Alt up at once, and once");
    // The window did not close after all: the releases put nothing down, and a letter comes alone.
    press("keyup", { code: "F4", key: "F4", altKey: true });
    press("keyup", { code: alt, key: "Alt" });
    press("keydown", { code: "KeyA", key: "a" });
    press("keyup", { code: "KeyA", key: "a" });
    assert.deepEqual(sent.flat().filter(([, type, , value]) => type === 1 && value), [[0, 1, 30, 1]]);
  }
});

test("F4 alone, F4 before Alt, and Ctrl+Alt+F4 are Linux's", (t) => {
  const { sent, tell } = handsOn(t), down = (code, more = {}) => tell("keydown", { code, key: code, ...more });
  down("F4");
  down("AltLeft", { key: "Alt", altKey: true });
  tell("blur");
  down("ControlLeft", { key: "Control", ctrlKey: true });
  down("AltLeft", { key: "Alt", ctrlKey: true, altKey: true });
  down("F4", { ctrlKey: true, altKey: true });
  assert.deepEqual(sent.flat().filter(([, type, , value]) => type === 1 && value).map(([, , code]) => code), [62, 56, 29, 56, 62]);
});

test("a view that stops lets go of what is held before it stops listening", (t) => {
  const { sent, tell, view } = handsOn(t);
  tell("keydown", { code: "ShiftLeft", key: "Shift", shiftKey: true });
  sent.length = 0;
  view.stop();
  assert.deepEqual(sent, [[[0, 1, 42, 0], [0, 0, 0, 0]]]);
});

test("a key the person still holds on coming back is down again by its own repeat, and nothing else is", (t) => {
  const { sent, tell } = handsOn(t);
  tell("keydown", { code: "ArrowDown", key: "ArrowDown" });
  tell("blur");
  sent.length = 0;
  tell("keydown", { code: "ArrowDown", key: "ArrowDown", repeat: true });
  tell("keydown", { code: "ArrowDown", key: "ArrowDown", repeat: true });
  tell("keyup", { code: "ArrowDown", key: "ArrowDown" });
  assert.deepEqual(sent, [[[0, 1, 108, 1], [0, 0, 0, 0]], [[0, 1, 108, 2], [0, 0, 0, 0]], [[0, 1, 108, 0], [0, 0, 0, 0]]]);
  // The app's engine is told the same for a press and a repeat, and nothing for EV_SYN.
  assert.deepEqual(eventsOf(sent[0]), [{ kind: "key", code: 108, down: true }]);
  assert.deepEqual(eventsOf(sent[1]), eventsOf(sent[0]));
});

test("at a wake every key and button is let go before the display is handed over; a refusal of that stops nothing", async () => {
  for (const refuses of [false, true]) {
    const sent = [];
    const machine = { wake: async () => ({ restored: true, ms: 1 }), look: async () => { throw new Error("none"); }, sleep: async () => null, input: async ({ id, events }) => { sent.push([id, events]); if (refuses) throw new Error("no"); } };
    const started = await startNativeMachine(machine, { id: "desktop", base: "blake3:00" });
    assert.equal(sent.length, 1);
    assert.equal(sent[0][0], "desktop");
    assert.ok(sent[0][1].every((e) => e.down === false));
    assert.deepEqual(sent[0][1].map((e) => `${e.kind} ${e.code}`), [...Array.from({ length: 247 }, (_, i) => `key ${i + 1}`), ...[272, 273, 274, 275, 276].map((c) => `button ${c}`)]);
    await started.stop();
  }
});

test("a long line goes over in pieces of eight letters with a rest between, whole and in order", async () => {
  const pieces = [], times = [];
  const display = nativeDisplay({ input: async ({ events }) => { pieces.push(events); times.push(performance.now()); } }, "debian");
  const codes = Array.from({ length: 20 }, (_, i) => 16 + i);
  await display.send(codes.flatMap((code) => [[0, 1, code, 1], [0, 1, code, 0]]));
  assert.deepEqual(pieces.map((p) => p.length), [16, 16, 8]);
  assert.deepEqual(pieces.flat().map((e) => [e.code, e.down]), codes.flatMap((code) => [[code, true], [code, false]]));
  assert.ok(times[1] - times[0] >= 10 && times[2] - times[1] >= 10, `rests: ${times[1] - times[0]}, ${times[2] - times[1]}`);
});
