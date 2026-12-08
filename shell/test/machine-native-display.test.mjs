// The native engine's display (machine-native-display.mjs): the app's look read as desktop-tauri/src-tauri/src/machine.rs
// writes it, its tiles put into one copy of the screen and handed to attachDisplay as a band of whole rows, and the
// canvas's evdev tuples sent as the app's input events.
import { test } from "node:test";
import assert from "node:assert/strict";
import { eventsOf, nativeDisplay, patch, readLook, screenFor, startNativeMachine } from "../machine-native-display.mjs";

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
