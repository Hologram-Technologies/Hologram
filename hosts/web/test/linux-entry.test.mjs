// The front door's way straight into Linux (linux-entry.mjs): what is done for someone who has come in, and what a
// refusal says.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { doorPlan, entryPlan, imageFor, imageHere, imageOf, machinesHeld, IMAGES, MACHINE, manifestHere, progressWords, refusalWords, scaleFor, screenSize, screenWords, startLinuxEntry, STILL_WORDS } from "../linux-entry.mjs";

test("in the app coming in leads to Linux; in a browser, or after choosing Hologram's desktop, it does not", () => {
  assert.equal(entryPlan({ bridge: {}, later: false }), "linux");
  assert.equal(entryPlan({ bridge: undefined, later: false }), "nothing");
  assert.equal(entryPlan({ bridge: {}, later: true }), "nothing");
  assert.equal(MACHINE, "desktop");
});

test("a refusal is one plain sentence, with the app's reason when it gives one", () => {
  assert.equal(refusalWords({ code: "machine.busy" }), "Linux is still starting or going to sleep. Try again in a moment.");
  assert.equal(refusalWords({ code: "machine.grant" }), "This window may not use the Linux machine.");
  assert.equal(refusalWords({ code: "machine.failed", message: "Windows Hypervisor Platform is off" }), "Linux could not start on this computer: Windows Hypervisor Platform is off");
  assert.equal(refusalWords(undefined), "Linux could not start on this computer.");
});

test("the image is the one the release names, whole, and none otherwise", async () => {
  assert.deepEqual(await manifestHere(async () => ({ ok: true, json: async () => ({ base: "blake3:ab", parts: {} }) })), { base: "blake3:ab", parts: {} });
  assert.equal(await manifestHere(async () => ({ ok: false })), null);
  assert.equal(await manifestHere(async () => { throw new Error("offline"); }), null);
});

test("getting the image says how far it is, in megabytes, and that it happens once", () => {
  assert.equal(progressWords({ stage: "disk", done: 120e6, total: 305e6 }), "Getting Linux, this once: 120 of 305 MB");
  assert.equal(progressWords({ stage: "boot", done: 0, total: 0 }), "Getting Linux, this once");
  assert.equal(progressWords({ stage: "import", done: 0, total: 1 }), "Getting Linux ready. This happens once.");
  assert.equal(progressWords(), "Starting Linux");
});

test("the screen asked for is every device pixel of the box, in whole eights, so it comes up and is never scaled", () => {
  assert.deepEqual(screenSize(1627, 1217, 1), [1624, 1216]);
  assert.deepEqual(screenSize(1280, 720, 2), [2560, 1440]);
  assert.deepEqual(screenSize(1280.5, 719.5, 1.5), [1920, 1072]);
  assert.deepEqual(screenSize(10, 10, 1), [320, 200]);
});

test("the door's rule is the proved model's, on every one of its 32 rows", () => {
  const table = JSON.parse(readFileSync(new URL("./door-table.json", import.meta.url), "utf8"));
  assert.equal(table.rows.length, 32);
  for (const row of table.rows) {
    const facts = { who: row.who === "in", later: row.later === "yes", bridge: row.bridge === "present", peer: row.peer === "offers", wasm: row.wasm === "ready" };
    assert.equal(doorPlan(facts), row.answer, row.request);
  }
  // A value that is not exactly true opens nothing: the model counts a fact only when it is 1.
  assert.equal(doorPlan({ who: true, bridge: "yes" }), "web");
  assert.equal(doorPlan({ who: 1, bridge: true }), "welcome");
  assert.equal(doorPlan(), "welcome");
});

test("Debian is the image unless another was chosen, and each is its own machine", () => {
  assert.equal(imageOf(null), "debian");
  assert.equal(imageOf("ubuntu"), "ubuntu");
  assert.equal(imageOf("arch"), "debian");
  assert.equal(imageOf("constructor"), "debian");
  assert.equal(IMAGES.alpine.id, MACHINE);
  assert.notEqual(IMAGES.ubuntu.id, IMAGES.alpine.id);
  assert.deepEqual(IMAGES.alpine.allow, []);
});

test("Debian's manifest names the published image, in the shape the app's parser reads", () => {
  const record = JSON.parse(readFileSync(new URL("../machine/debian-base.json", import.meta.url), "utf8"));
  const hex = /^blake3:[0-9a-f]{64}$/;
  for (const name of [record.base, record.parts.kernel, record.parts.initrd, record.parts.disk]) assert.match(name, hex);
  const at = "https://github.com/Hologram-Technologies/Hologram/releases/download/";
  for (const file of [record.files.boot, record.files.disk]) {
    assert.ok(file.url.startsWith(at));
    assert.match(file.sha256, /^[0-9a-f]{64}$/);
    assert.ok(Number.isSafeInteger(file.bytes));
  }
  assert.ok(record.files.disk.url.includes(record.parts.disk.slice(7)));
  assert.deepEqual(Object.keys(record.files.boot.holds), ["vmlinuz", "initrd"]);
  assert.equal(typeof record.files.disk.packed, "string");
  // The app's limits (machine_base.rs): boot 64 MiB, packed 2 GiB, unpacked 16 GiB.
  assert.ok(record.files.boot.bytes <= 64 * 2 ** 20 && record.files.disk.bytes <= 2 * 2 ** 30 && record.files.disk.unpacked.bytes <= 16 * 2 ** 30);
});

test("a dense display's ratio becomes the scale Ubuntu draws at, in quarters from 1 to 3", () => {
  assert.equal(scaleFor(1), 1);
  assert.equal(scaleFor(2), 2);
  assert.equal(scaleFor(1.5), 1.5);
  assert.equal(scaleFor(1.3), 1.25);
  assert.equal(scaleFor(4), 3);
  assert.equal(scaleFor(0.5), 1);
  assert.equal(scaleFor(undefined), 1);
});

test("Ubuntu starts as its own machine with its hosts and scale; Alpine as before; choosing sleeps one and starts the other", async () => {
  const saved = { document: globalThis.document, add: globalThis.addEventListener, remove: globalThis.removeEventListener, ratio: globalThis.devicePixelRatio, store: Object.getOwnPropertyDescriptor(globalThis, "localStorage") };
  const node = () => ({ style: {}, children: [], append(...more) { this.children.push(...more); }, replaceChildren(...more) { this.children = more; }, setAttribute() {}, focus() {}, querySelector: () => null });
  globalThis.document = { createElement: node };
  globalThis.addEventListener = () => {};
  globalThis.removeEventListener = () => {};
  globalThis.devicePixelRatio = 2;
  // The person has let Ubuntu reach its update sites: nothing is asked here.
  Object.defineProperty(globalThis, "localStorage", { configurable: true, writable: true, value: shelf({ "holo.linux-ubuntu-updates": "yes", "holo.linux-debian-updates": "yes" }) });
  try {
    const layer = { ...node(), hidden: true, getBoundingClientRect: () => ({ width: 1280, height: 720 }) };
    const starts = [], ran = [], slept = [];
    const start = async (bridge, options) => { starts.push(options); return { display: {}, run: async (command) => { ran.push([options.id, command]); }, stop: async () => { slept.push(options.id); } }; };
    const manifest = async (get, file) => ({ base: "blake3:ab", file });
    const screens = [];
    const entry = startLinuxEntry({ layer, bridge: { screen: async (ask) => { screens.push(ask); } }, manifest, start, attach: () => ({ stop() {} }), image: "alpine" });
    await entry.enter();
    assert.equal(entry.state.phase, "linux");
    // A machine found awake at another size is asked for this box's size, so it is not drawn stretched.
    assert.deepEqual(screens, [{ id: "desktop", width: 1280, height: 720 }], "in CSS pixels, as Alpine is started");
    assert.equal(starts[0].id, "desktop");
    assert.equal(starts[0].manifest.file, null);
    assert.deepEqual(starts[0].allow, []);
    assert.deepEqual([starts[0].width, starts[0].height], [1280, 720], "Alpine, which does not scale, is given CSS pixels");
    assert.deepEqual(ran, []);
    assert.equal(await entry.choose("arch"), "alpine");
    assert.equal(await entry.choose("ubuntu"), "ubuntu");
    assert.deepEqual(slept, ["desktop"]);
    assert.equal(entry.state.phase, "linux");
    assert.equal(starts[1].id, "ubuntu");
    assert.equal(starts[1].manifest.file, null);
    assert.deepEqual(starts[1].allow, [...IMAGES.ubuntu.allow]);
    await Promise.resolve();
    assert.deepEqual(ran, [["ubuntu", "holo-scale 2"]]);
    // Without its record Debian is refused in words, never started as whatever the app has.
    const none = startLinuxEntry({ layer, bridge: {}, manifest: async () => null, start, attach: () => ({ stop() {} }), image: "debian" });
    await none.enter();
    assert.equal(none.state.phase, "refused");
    assert.equal(none.state.reason, "Linux could not start on this computer: the record of the Debian image is not here");
    assert.equal(starts.length, 2);
  } finally {
    globalThis.document = saved.document;
    globalThis.addEventListener = saved.add;
    globalThis.removeEventListener = saved.remove;
    if (saved.ratio === undefined) delete globalThis.devicePixelRatio; else globalThis.devicePixelRatio = saved.ratio;
    if (saved.store) Object.defineProperty(globalThis, "localStorage", saved.store); else delete globalThis.localStorage;
  }
});

test("a splash is told the wait's sentence and how far it is in one box, and is ended once, by the screen or by a refusal", async () => {
  const saved = { document: globalThis.document, add: globalThis.addEventListener, remove: globalThis.removeEventListener };
  const node = () => ({ style: {}, children: [], append(...more) { this.children.push(...more); }, replaceChildren(...more) { this.children = more; }, setAttribute() {}, focus() {}, querySelector: () => null });
  globalThis.document = { createElement: node };
  globalThis.addEventListener = () => {};
  globalThis.removeEventListener = () => {};
  try {
    const layer = { ...node(), hidden: true, getBoundingClientRect: () => ({ width: 1280, height: 720 }) };
    const calls = []; let ended = 0;
    const splash = (box, words, progress) => { calls.push([box, words, progress]); return () => { ended += 1; }; };
    const start = async (bridge, options) => {
      options.onProgress({ stage: "disk", done: 50e6, total: 200e6 });
      options.onProgress({ stage: "import" });
      assert.equal(layer.children[0], calls[0][0]);
      assert.equal(layer.children[0].children[0].textContent, "Getting Linux ready. This happens once.");
      return { display: {}, stop: async () => {} };
    };
    const entry = startLinuxEntry({ layer, bridge: { screen: async () => {} }, manifest: async () => ({ base: "blake3:ab" }), start, attach: () => ({ stop() {} }), image: "alpine", splash });
    await entry.enter();
    assert.deepEqual(calls.map(([, words, progress]) => [words, progress]), [["Starting Linux", null], ["Getting Linux, this once: 50 of 200 MB", 0.25], ["Getting Linux ready. This happens once.", null]]);
    assert.ok(calls.every(([box]) => box === calls[0][0]));
    assert.equal(entry.state.phase, "linux");
    assert.equal(ended, 1);
    await entry.leave();
    assert.equal(ended, 1);

    // A refusal ends it once too, and a splash that throws leaves the plain sentence.
    let ends = 0;
    const refused = startLinuxEntry({ layer, bridge: {}, manifest: async () => ({ base: "blake3:ab" }), start: async () => { throw Object.assign(new Error("no"), { code: "machine.failed" }); }, attach: () => ({ stop() {} }), image: "alpine", splash: () => () => { ends += 1; } });
    await refused.enter();
    assert.equal(refused.state.phase, "refused");
    assert.equal(ends, 1);
    let said = "";
    const plain = startLinuxEntry({ layer, bridge: {}, manifest: async () => ({ base: "blake3:ab" }), start: async () => { said = layer.children[0].children[0].textContent; return { display: {}, stop: async () => {} }; }, attach: () => ({ stop() {} }), image: "alpine", splash: () => { throw new Error("broken"); } });
    await plain.enter();
    assert.equal(said, "Starting Linux");
    assert.equal(plain.state.phase, "linux");
  } finally {
    globalThis.document = saved.document; globalThis.addEventListener = saved.add; globalThis.removeEventListener = saved.remove;
  }
});

test("a machine whose screen cannot be read is said so in words, never left as a black box", () => {
  assert.equal(screenWords(new Error("the screen came in a form this page cannot read")), "Linux started, but its screen could not be shown: the screen came in a form this page cannot read");
  assert.equal(screenWords(), "Linux started, but its screen could not be shown.");
});

test("a machine's last screen is kept when it sleeps and shown, with words and no input, while that same sleep wakes", async () => {
  const saved = { document: globalThis.document, add: globalThis.addEventListener, remove: globalThis.removeEventListener, storage: Object.getOwnPropertyDescriptor(globalThis, "localStorage") };
  const node = (tag, props) => ({ tag, style: {}, children: [], append(...more) { this.children.push(...more); }, replaceChildren(...more) { this.children = more; }, setAttribute() {}, focus() {}, querySelector: () => null, ...props });
  globalThis.document = { createElement: (tag) => node(tag) };
  globalThis.addEventListener = () => {};
  globalThis.removeEventListener = () => {};
  const kept = new Map();
  Object.defineProperty(globalThis, "localStorage", { configurable: true, writable: true, value: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k) } });
  try {
    // A whole 8 by 8 look, as the app sends it.
    const bytes = new Uint8Array(52 + 16 + 8 * 8 * 4), view = new DataView(bytes.buffer);
    [8, 8, 0, 1].forEach((v, i) => view.setUint32(i * 4, v, true));
    [0, 0, 8, 8].forEach((v, i) => view.setUint32(52 + i * 4, v, true));
    const blobs = new Map();
    const frames = { get: async (l) => blobs.get(l) ?? null, put: async (l, b) => { blobs.set(l, b); }, delete: async (l) => { blobs.delete(l); } };
    const layer = { ...node("div"), hidden: true, getBoundingClientRect: () => ({ width: 800, height: 600 }) };
    const record = { snapshot: null };
    const bridge = { list: async () => ({ machines: { desktop: record } }), screen: async () => {} };
    let wake, painted = [], sent = 0, fails = false, next = "blake3:s1";
    const start = async () => { await new Promise((go) => { wake = go; }); return { display: {}, frame: () => bytes.buffer, stop: async () => (fails ? null : { snapshot: (record.snapshot = next) }) }; };
    const attach = () => { sent++; return { stop() {} }; };
    const entry = startLinuxEntry({ layer, bridge, manifest: async () => null, start, attach, image: "alpine", frames, paint: async (canvas, b) => { painted.push([canvas.width, canvas.height, b.length]); } });
    // No sleep yet: the plain wait, no picture.
    let entering = entry.enter();
    await new Promise((r) => setTimeout(r, 0));
    assert.deepEqual(layer.children.map((c) => c.className), ["linux-note"]);
    wake(); await entering;
    assert.equal(entry.state.phase, "linux");
    // It goes to sleep: the frame is kept for the sleep the app's record now names. (The test's encoder is the
    // browser's, absent here, so give the kept record by hand as keepFrame would with one.)
    globalThis.OffscreenCanvas = class { constructor(w, h) { this.w = w; this.h = h; } getContext() { return { putImageData() {} }; } async convertToBlob() { return { arrayBuffer: async () => new Uint8Array([1, 2, 3, 4]).buffer }; } };
    globalThis.ImageData = globalThis.ImageData ?? class { constructor(d, w, h) { Object.assign(this, { data: d, width: w, height: h }); } };
    await entry.leave();
    await new Promise((r) => setTimeout(r, 0)); await new Promise((r) => setTimeout(r, 0));
    const rec = JSON.parse(kept.get("holo.linux-frame:desktop"));
    assert.deepEqual([rec.width, rec.height, rec.snapshot], [8, 8, "blake3:s1"]);
    assert.equal(blobs.size, 1);
    // Opened again: the picture is there before the machine answers, under the words, and nothing is attached to it.
    const before = sent;
    entering = entry.enter();
    await new Promise((r) => setTimeout(r, 0)); await new Promise((r) => setTimeout(r, 0));
    assert.deepEqual(layer.children.map((c) => c.className), ["linux-still", "linux-note"]);
    assert.equal(layer.children[1].children[0].textContent, STILL_WORDS);
    assert.deepEqual(painted, [[8, 8, 4]]);
    assert.equal(sent, before);
    wake(); await entering;
    assert.deepEqual(layer.children.map((c) => c.className), ["linux-screen"]);
    // A sleep that fails answers nothing and the record keeps the older sleep: no picture is kept against it.
    fails = true;
    await entry.leave();
    await new Promise((r) => setTimeout(r, 0)); await new Promise((r) => setTimeout(r, 0));
    assert.equal(kept.has("holo.linux-frame:desktop"), false);
    assert.equal(blobs.size, 0);
    fails = false; next = "blake3:s2";
    entering = entry.enter();
    await new Promise((r) => setTimeout(r, 0)); await new Promise((r) => setTimeout(r, 0));
    assert.deepEqual(layer.children.map((c) => c.className), ["linux-note"]);
    wake(); await entering;
    // Leaving and coming straight back: the frame being kept is kept first, and is the one shown.
    entry.leave();
    entering = entry.enter();
    for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 0));
    assert.deepEqual(layer.children.map((c) => c.className), ["linux-still", "linux-note"]);
    assert.equal(JSON.parse(kept.get("holo.linux-frame:desktop")).snapshot, "blake3:s2");
    wake(); await entering;
    // The record names another sleep now (slept elsewhere): the plain wait, and the stale picture is dropped.
    await entry.leave();
    await new Promise((r) => setTimeout(r, 0)); await new Promise((r) => setTimeout(r, 0));
    record.snapshot = "blake3:other";
    entering = entry.enter();
    await new Promise((r) => setTimeout(r, 0)); await new Promise((r) => setTimeout(r, 0));
    assert.deepEqual(layer.children.map((c) => c.className), ["linux-note"]);
    assert.equal(kept.has("holo.linux-frame:desktop"), false);
    assert.equal(blobs.size, 0);
    wake(); await entering;
  } finally {
    globalThis.document = saved.document; globalThis.addEventListener = saved.add; globalThis.removeEventListener = saved.remove;
    delete globalThis.OffscreenCanvas;
    if (saved.storage) Object.defineProperty(globalThis, "localStorage", saved.storage); else delete globalThis.localStorage;
  }
});

const shelf = (start = {}) => { const m = new Map(Object.entries(start)); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), map: m }; };

test("the image for a device: the person's choice, else a machine already held, else Debian, however large the device", () => {
  // The person's choice wins over everything.
  assert.equal(imageFor({ chosen: "alpine", held: ["ubuntu"] }), "alpine");
  assert.equal(imageFor({ chosen: "ubuntu", held: [MACHINE] }), "ubuntu");
  assert.equal(imageFor({ chosen: "arch", held: [] }), "debian"); // not an image: no choice
  // A machine already here is the one used, Alpine's first.
  assert.equal(imageFor({ held: [MACHINE] }), "alpine");
  assert.equal(imageFor({ held: ["ubuntu"] }), "ubuntu");
  assert.equal(imageFor({ held: ["ubuntu", MACHINE] }), "alpine");
  // Otherwise Debian.
  assert.equal(imageFor({ held: [], size: { name: "large" }, storageFreeGiB: 500, arch: "x86_64" }), "debian");
  assert.equal(imageFor(), "debian");
});

test("the image follows the choice, the earlier decision, then the machine held; Ubuntu is never started unasked", async () => {
  const roomy = { memoryGiB: 32, processors: 16, storageFreeGiB: 200, arch: "x86_64" };
  const app = (list = []) => ({ asked: 0, async list() { this.asked++; return list; }, async device() { return roomy; } });
  // A roomy device with no machine: Debian, and nothing is kept.
  let store = shelf();
  assert.equal(await imageHere(app(), store), "debian");
  assert.equal(store.map.size, 0);
  // Decided before this rule: Ubuntu stays for that person, and the app is not asked.
  store = shelf({ "holo.linux-image-auto": "ubuntu" });
  const later = app();
  assert.equal(await imageHere(later, store), "ubuntu");
  assert.equal(later.asked, 0);
  // The person's choice is over the kept decision.
  store.setItem("holo.linux-image", "alpine");
  assert.equal(await imageHere(app(), store), "alpine");
  // A machine already held decides, given as ids or as { id }, and is kept.
  store = shelf();
  assert.equal(await imageHere(app([{ id: MACHINE }]), store), "alpine");
  assert.equal(store.map.get("holo.linux-image-auto"), "alpine");
  store = shelf();
  assert.equal(await imageHere(app(["ubuntu"]), store), "ubuntu");
  assert.equal(store.map.get("holo.linux-image-auto"), "ubuntu");
  // The app cannot list: Debian, and nothing is kept.
  store = shelf();
  assert.equal(await imageHere({ async list() { throw new Error("no"); } }, store), "debian");
  assert.equal(await imageHere(undefined, store), "debian");
  assert.equal(store.map.size, 0);
});

test("the machines held are read from the app's own list: an object of records keyed by id", async () => {
  const app = { backend: "whp", available: true, engine: "none", why: "", machines: { ubuntu: { snapshot: "blake3:ab" }, other: {} } };
  // The app keys its records by the id each image starts as: these two, or the rule would not know a held machine.
  assert.deepEqual([IMAGES.alpine.id, IMAGES.ubuntu.id], ["desktop", "ubuntu"]);
  assert.deepEqual(machinesHeld(app), ["ubuntu", "other"]);
  assert.deepEqual(machinesHeld({ ...app, machines: {} }), []);
  assert.deepEqual(machinesHeld({ machines: [{ id: "desktop" }, "ubuntu", 7] }), ["desktop", "ubuntu"]);
  assert.deepEqual(machinesHeld(["desktop", { id: "ubuntu" }, null]), ["desktop", "ubuntu"]);
  for (const unread of [undefined, null, "desktop", 3, {}, { machines: null }, { machines: "desktop" }]) assert.equal(machinesHeld(unread), undefined);
  // The app's shape: a machine it has had decides; none had, Debian.
  assert.equal(await imageHere({ list: async () => ({ ...app, machines: { [MACHINE]: {} } }) }, shelf()), "alpine");
  assert.equal(await imageHere({ list: async () => ({ ...app, machines: { ubuntu: {} } }) }, shelf()), "ubuntu");
  const store = shelf();
  assert.equal(await imageHere({ list: async () => ({ ...app, machines: {} }) }, store), "debian");
  assert.equal(store.map.size, 0);
  // A list with no machines named is unread: Debian, nothing kept.
  const none = shelf();
  assert.equal(await imageHere({ list: async () => ({ backend: "whp" }) }, none), "debian");
  assert.equal(none.map.size, 0);
});

test("with no choice the entry decides at its first start, and a choice made before it is kept as the person's", async () => {
  const calls = [];
  const start = async (_bridge, opts) => { calls.push(opts.id); return { display: {}, stop() {}, run() {} }; };
  const node = () => ({ style: {}, children: [], append(...more) { this.children.push(...more); }, replaceChildren(...more) { this.children = more; }, setAttribute() {}, focus() {}, querySelector: () => null });
  const layer = { ...node(), hidden: true, getBoundingClientRect: () => ({ width: 800, height: 600 }) };
  const attach = () => ({ stop() {} });
  const bridge = { async list() { return []; }, async device() { return { memoryGiB: 32, processors: 16, storageFreeGiB: 200, arch: "x86_64" }; }, async screen() {} };
  const had = ["document", "localStorage", "addEventListener", "removeEventListener"].map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]);
  const store = shelf({ "holo.linux-ubuntu-updates": "yes", "holo.linux-debian-updates": "yes" });
  Object.defineProperty(globalThis, "document", { configurable: true, writable: true, value: { createElement: node } });
  Object.defineProperty(globalThis, "localStorage", { configurable: true, writable: true, value: store });
  Object.defineProperty(globalThis, "addEventListener", { configurable: true, writable: true, value() {} });
  Object.defineProperty(globalThis, "removeEventListener", { configurable: true, writable: true, value() {} });
  try {
    const entry = startLinuxEntry({ layer, bridge, manifest: async () => ({ base: "x" }), start, attach, image: null });
    assert.equal(entry.state.image, "debian");
    await entry.enter();
    assert.equal(entry.state.image, "debian");
    assert.deepEqual(calls, ["debian"]);
    assert.equal(store.map.get("holo.linux-image"), undefined);
    // Choosing the image in use makes it the person's own.
    await entry.choose("alpine");
    assert.equal(store.map.get("holo.linux-image"), "alpine");
    // Chosen before any start: Alpine stays, whatever the device is.
    const other = shelf();
    Object.defineProperty(globalThis, "localStorage", { configurable: true, writable: true, value: other });
    const again = startLinuxEntry({ layer, bridge, manifest: async () => ({ base: "x" }), start, attach, image: null });
    await again.choose("alpine");
    await again.enter();
    assert.equal(again.state.image, "alpine");
    assert.equal(calls.at(-1), MACHINE);
    assert.equal(other.map.get("holo.linux-image"), "alpine");
    // Leaving while the image is being decided: nothing starts, the splash is ended once, and the entry is idle.
    Object.defineProperty(globalThis, "localStorage", { configurable: true, writable: true, value: shelf() });
    let release, ended = 0;
    const slow = { ...bridge, list: () => new Promise((done) => { release = () => done({ machines: {} }); }) };
    const before = calls.length;
    const third = startLinuxEntry({ layer, bridge: slow, manifest: async () => ({ base: "x" }), start, attach, image: null, splash: () => () => { ended++; } });
    const entering = third.enter();
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(third.state.phase, "waking");
    third.leave();
    release();
    await entering;
    assert.equal(third.state.phase, "idle");
    assert.equal(calls.length, before);
    assert.equal(ended, 1);
    assert.equal(layer.hidden, true);
  } finally {
    for (const [k, d] of had) { if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k]; }
  }
});

test("a page that goes away ends its watch of the screen and leaves the machine running; its holder hears each phase", async () => {
  const saved = { document: globalThis.document, add: globalThis.addEventListener, remove: globalThis.removeEventListener };
  const node = () => ({ children: [], hidden: false, style: {}, append(...c) { this.children.push(...c); }, replaceChildren(...c) { this.children = c; }, setAttribute() {}, focus() {}, getBoundingClientRect: () => ({ width: 800, height: 600 }) });
  const heard = {};
  globalThis.document = { createElement: node };
  globalThis.addEventListener = (name, f) => { (heard[name] ??= []).push(f); };
  globalThis.removeEventListener = () => {};
  try {
    const did = [];
    const phases = [];
    const start = async () => ({ display: { stop() { did.push("watch ended"); } }, stop: async () => { did.push("slept"); } });
    const attach = () => ({ stop() { did.push("view stopped"); } });
    const layer = node();
    const entry = startLinuxEntry({ layer, bridge: { screen: async () => {} }, manifest: async () => ({ base: "blake3:ab" }), start, attach, image: "alpine", onState: (phase, reason) => phases.push([phase, reason]) });
    // Before Linux is on screen there is no watch to end.
    for (const f of heard.pagehide) f({});
    assert.deepEqual(did, []);
    await entry.enter();
    assert.deepEqual(phases, [["waking", ""], ["linux", ""]]);
    for (const f of heard.pagehide) f({});
    assert.deepEqual(did, ["view stopped", "watch ended"], "the machine is not put to sleep");
    // A page kept and shown again starts its view afresh; one shown for the first time does nothing.
    for (const f of heard.pageshow) f({ persisted: false });
    assert.equal(phases.length, 2);
    for (const f of heard.pageshow) f({ persisted: true });
    await new Promise((r) => setTimeout(r, 0));
    assert.deepEqual(phases.slice(2).map(([p]) => p), ["idle", "waking", "linux"]);
    // A refusal is heard with its reason.
    const no = [];
    const refused = startLinuxEntry({ layer: node(), bridge: {}, manifest: async () => ({ base: "blake3:ab" }), start: async () => { throw Object.assign(new Error("no"), { code: "machine.failed" }); }, attach, image: "alpine", onState: (phase, reason) => no.push([phase, reason]) });
    await refused.enter();
    assert.equal(no.at(-1)[0], "refused");
    assert.ok(no.at(-1)[1].length > 0);
    // A holder that throws changes nothing.
    const quiet = startLinuxEntry({ layer: node(), bridge: { screen: async () => {} }, manifest: async () => ({ base: "blake3:ab" }), start, attach, image: "alpine", onState: () => { throw new Error("holder"); } });
    await quiet.enter();
    assert.equal(quiet.state.phase, "linux");
  } finally {
    globalThis.document = saved.document; globalThis.addEventListener = saved.add; globalThis.removeEventListener = saved.remove;
  }
});

test("the whole screen always shows: sized from the frames, drawn smaller while larger than the view, fitted again when the view alone narrows", async () => {
  const saved = { document: globalThis.document, add: globalThis.addEventListener, remove: globalThis.removeEventListener, ratio: globalThis.devicePixelRatio, ro: globalThis.ResizeObserver };
  const node = () => ({ style: {}, children: [], width: 300, height: 150, append(...more) { this.children.push(...more); }, replaceChildren(...more) { this.children = more; }, setAttribute() {}, focus() {}, querySelector: () => null });
  const boxes = [];
  globalThis.document = { createElement: node };
  globalThis.addEventListener = () => {}; globalThis.removeEventListener = () => {};
  globalThis.devicePixelRatio = 1;
  globalThis.ResizeObserver = class { constructor(fn) { this.fn = fn; boxes.push(this); } observe() {} disconnect() { this.off = true; } };
  try {
    let box = { width: 1000, height: 600 };
    const layer = { ...node(), hidden: true, getBoundingClientRect: () => box };
    const asked = [];
    // A drawer like the WebGPU one: it sets the canvas's own size from its CSS box, so that size is never the screen's.
    let screen = null, told = null, stopped = false;
    const attach = (canvas) => {
      const view = { canvas, get screen() { return screen; }, onScreen(fn) { told = fn; return () => { told = null; }; }, stop() { stopped = true; } };
      view.frame = (width, height) => { screen = { width, height }; told?.(screen); canvas.width = parseInt(canvas.style.width, 10); canvas.height = parseInt(canvas.style.height, 10); };
      return view;
    };
    let view = null;
    const entry = startLinuxEntry({ layer, bridge: { screen: async (s) => { asked.push(s); } }, manifest: async () => ({ base: "blake3:ab" }), start: async () => ({ display: {}, stop: async () => {} }), attach: (c, d) => (view = attach(c, d)), image: "alpine" });
    await entry.enter();
    const canvas = layer.children[0];
    assert.deepEqual([canvas.style.width, canvas.style.height], ["1000px", "600px"], "before a frame, the size asked, not the canvas's 300 by 150");
    view.frame(1920, 1080); // the machine woke at the size it slept with
    assert.deepEqual([canvas.style.width, canvas.style.height, canvas.style.marginTop], ["1000px", "562px", "19px"], "drawn smaller, whole, centred");
    await new Promise((r) => setTimeout(r, 200));
    assert.deepEqual(asked.at(-1), { id: "desktop", width: 1000, height: 600 }, "a machine that woke at another size is asked for the view's");
    view.frame(1920, 1080);
    assert.deepEqual([canvas.style.width, canvas.style.height], ["1000px", "562px"], "the drawer sizing the canvas does not shrink it further");
    box = { width: 500, height: 600 }; // the panel narrowed: no window resize
    boxes[0].fn();
    assert.deepEqual([canvas.style.width, canvas.style.height], ["500px", "281px"]);
    await new Promise((r) => setTimeout(r, 200));
    assert.deepEqual(asked.at(-1), { id: "desktop", width: 496, height: 600 }, "and the machine is asked for the view's new size");
    box = { width: 1000, height: 600 }; boxes[0].fn();
    view.frame(1000, 600);
    assert.deepEqual([canvas.style.width, canvas.style.height], ["1000px", "600px"], "it grows back, one pixel for one once the machine has the size");
    entry.leave();
    assert.ok(boxes.every((o) => o.off) && told === null && stopped, "leaving stops watching");
  } finally {
    Object.assign(globalThis, { document: saved.document, addEventListener: saved.add, removeEventListener: saved.remove, devicePixelRatio: saved.ratio, ResizeObserver: saved.ro });
  }
});

test("moved to a display of another density, Ubuntu is scaled again and asked for the new device pixels", async () => {
  const saved = { document: globalThis.document, add: globalThis.addEventListener, remove: globalThis.removeEventListener, ratio: globalThis.devicePixelRatio, mm: globalThis.matchMedia, store: Object.getOwnPropertyDescriptor(globalThis, "localStorage") };
  const node = () => ({ style: {}, children: [], append(...c) { this.children.push(...c); }, replaceChildren(...c) { this.children = c; }, setAttribute() {}, focus() {}, querySelector: () => null });
  const medias = [];
  globalThis.document = { createElement: node };
  globalThis.addEventListener = () => {}; globalThis.removeEventListener = () => {};
  globalThis.devicePixelRatio = 1;
  Object.defineProperty(globalThis, "localStorage", { configurable: true, writable: true, value: shelf({ "holo.linux-ubuntu-updates": "yes" }) });
  globalThis.matchMedia = (q) => { const m = { q, fns: new Set(), addEventListener(_, f) { this.fns.add(f); }, removeEventListener(_, f) { this.fns.delete(f); } }; medias.push(m); return m; };
  try {
    const layer = { ...node(), hidden: true, getBoundingClientRect: () => ({ width: 1000, height: 600 }) };
    const ran = [], asked = [];
    const entry = startLinuxEntry({ layer, bridge: { screen: async (s) => { asked.push([s.width, s.height]); } }, manifest: async () => ({ base: "blake3:ab" }), start: async () => ({ display: {}, run: async (c) => { ran.push(c); }, stop: async () => {} }), attach: (c) => ({ canvas: c, screen: null, onScreen: () => () => {}, stop() {} }), size: async () => null, image: "ubuntu" });
    await entry.enter();
    await Promise.resolve();
    assert.deepEqual(ran, ["holo-scale 1"]);
    assert.equal(medias.at(-1).q, "(resolution: 1dppx)");
    globalThis.devicePixelRatio = 2;
    for (const f of [...medias.at(-1).fns]) f();
    await new Promise((r) => setTimeout(r, 200));
    assert.deepEqual(ran, ["holo-scale 1", "holo-scale 2"]);
    assert.deepEqual(asked.at(-1), [2000, 1200]);
    assert.equal(medias.at(-1).q, "(resolution: 2dppx)", "and the next change is watched");
    entry.leave();
    assert.ok(medias.every((m) => m.fns.size === 0), "leaving stops watching");
  } finally {
    if (saved.store) Object.defineProperty(globalThis, "localStorage", saved.store); else delete globalThis.localStorage;
    Object.assign(globalThis, { document: saved.document, addEventListener: saved.add, removeEventListener: saved.remove, devicePixelRatio: saved.ratio, matchMedia: saved.mm });
  }
});

test("Alpine on a dense display: given CSS pixels and drawn larger by the ratio, filling the view", async () => {
  const saved = { document: globalThis.document, add: globalThis.addEventListener, remove: globalThis.removeEventListener, ratio: globalThis.devicePixelRatio };
  const node = () => ({ style: {}, children: [], append(...c) { this.children.push(...c); }, replaceChildren(...c) { this.children = c; }, setAttribute() {}, focus() {}, querySelector: () => null });
  globalThis.document = { createElement: node };
  globalThis.addEventListener = () => {}; globalThis.removeEventListener = () => {};
  globalThis.devicePixelRatio = 2;
  try {
    const layer = { ...node(), hidden: true, getBoundingClientRect: () => ({ width: 1000, height: 600 }) };
    const starts = [];
    let screen = null, told = null;
    const entry = startLinuxEntry({ layer, bridge: { screen: async () => {} }, manifest: async () => ({ base: "blake3:ab" }), start: async (b, o) => { starts.push(o); return { display: {}, stop: async () => {} }; }, attach: (c) => ({ canvas: c, get screen() { return screen; }, onScreen(fn) { told = fn; return () => {}; }, stop() {} }), image: "alpine" });
    await entry.enter();
    assert.deepEqual([starts[0].width, starts[0].height], [1000, 600]);
    screen = { width: 1000, height: 600 }; told(screen);
    const canvas = layer.children[0];
    assert.deepEqual([canvas.style.width, canvas.style.height, canvas.style.marginLeft, canvas.style.marginTop], ["1000px", "600px", "0px", "0px"], "the whole view, at twice the machine's pixels");
    entry.leave();
  } finally {
    Object.assign(globalThis, { document: saved.document, addEventListener: saved.add, removeEventListener: saved.remove, devicePixelRatio: saved.ratio });
  }
});

test("Ubuntu goes online only after the person's yes: no answer, no, and a damaged answer start it with no network; the yes can be taken back", async () => {
  const YES = "holo.linux-ubuntu-updates";
  const names = ["document", "localStorage", "addEventListener", "removeEventListener"];
  const had = names.map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]);
  const put = (k, value) => Object.defineProperty(globalThis, k, { configurable: true, writable: true, value });
  const node = () => ({ style: {}, children: [], append(...more) { this.children.push(...more); }, replaceChildren(...more) { this.children = more; }, setAttribute() {}, focus() {}, querySelector: () => null });
  const buttons = (n) => [...(n.onclick ? [n] : []), ...(n.children ?? []).flatMap(buttons)];
  const settle = () => new Promise((done) => setTimeout(done, 5));
  put("document", { createElement: node });
  put("addEventListener", () => {});
  put("removeEventListener", () => {});
  // One start of `image` with `store` as the device's: the names handed over, and what was pressed when it asked.
  const run = async (store, image, press = null) => {
    put("localStorage", store);
    const layer = { ...node(), hidden: true, getBoundingClientRect: () => ({ width: 800, height: 600 }) };
    const starts = [];
    const start = async (_bridge, options) => { starts.push(options.allow); return { display: {}, stop() {}, run() {} }; };
    const entry = startLinuxEntry({ layer, bridge: { async screen() {} }, manifest: async () => ({ base: "x" }), start, attach: () => ({ stop() {} }), image });
    const entered = entry.enter();
    await settle();
    const asked = buttons(layer);
    if (starts.length === 0 && press !== null) { asked[press].onclick(); await entered; }
    return { allow: starts[0], asked: asked.length, entry };
  };
  const all = [...IMAGES.ubuntu.allow];
  try {
    // No answer kept: nothing starts until the person says, so nothing is handed over.
    assert.deepEqual(await run(shelf(), "ubuntu").then(({ allow, asked }) => ({ allow, asked })), { allow: undefined, asked: 2 });
    // Yes: the list, kept, and not asked again.
    const said = shelf();
    assert.deepEqual((await run(said, "ubuntu", 0)).allow, all);
    const again = await run(said, "ubuntu");
    assert.deepEqual([again.allow, again.asked], [all, 0]);
    // Taken back: the next start asks, and "Not now" gives no network and is not kept, so the start after asks too.
    assert.equal(again.entry.updates, true);
    again.entry.updates = false;
    assert.equal(again.entry.updates, false);
    assert.deepEqual((await run(said, "ubuntu", 1)).allow, []);
    assert.equal((await run(said, "ubuntu")).asked, 2);
    // A damaged answer, and a device that cannot be read or written, are no answer.
    for (const bad of ["", "true", "YES", "yes ", "{", "1"]) {
      const broken = shelf();
      broken.setItem(YES, bad);
      const got = await run(broken, "ubuntu", 1);
      assert.deepEqual([got.asked, got.allow], [2, []], JSON.stringify(bad));
    }
    const shut = { getItem() { throw new Error("shut"); }, setItem() { throw new Error("shut"); }, removeItem() { throw new Error("shut"); } };
    assert.deepEqual((await run(shut, "ubuntu", 1)).allow, []);
    assert.deepEqual((await run(shut, "ubuntu", 0)).allow, all, "a yes that cannot be kept counts for this start");
    // Alpine has no list: never asked, and no network whatever is kept for Ubuntu.
    for (const store of [shelf(), said]) assert.deepEqual(await run(store, "alpine").then(({ allow, asked }) => ({ allow, asked })), { allow: [], asked: 0 });
  } finally {
    for (const [k, d] of had) if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k];
  }
});

// One entry on a page of plain objects, with an app that notes what it is asked.
async function entryOf(image, { held = {}, refuses = () => null } = {}, use) {
  const node = () => ({ style: {}, children: [], append(...more) { this.children.push(...more); }, replaceChildren(...more) { this.children = more; }, setAttribute() {}, focus() {}, remove() {}, querySelector: () => null });
  const had = ["document", "localStorage", "addEventListener", "removeEventListener"].map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]);
  const put = (k, value) => Object.defineProperty(globalThis, k, { configurable: true, writable: true, value });
  const store = shelf({ "holo.linux-debian-updates": "yes", "holo.linux-ubuntu-updates": "yes" });
  put("document", { createElement: (tag) => Object.assign(node(), { tag }) });
  put("localStorage", store);
  const on = {}, box = { width: 1280, height: 720 };
  put("addEventListener", (name, f) => { on[name] = f; });
  put("removeEventListener", () => {});
  const asked = [], starts = [], layer = { ...node(), getBoundingClientRect: () => box };
  const bridge = { list: async () => ({ machines: held }), screen: async (ask) => { asked.push(["screen", ask]); }, type: async (ask) => { asked.push(["type", ask]); } };
  const start = async (_, options) => { const no = refuses(options.id); starts.push(options); if (no) throw no; return { display: {}, stop: async () => ({}) }; };
  const all = (n) => [n, ...(n.children ?? []).flatMap(all)];
  const words = () => all(layer).map((n) => n.textContent).filter(Boolean);
  const press = (text) => all(layer).find((n) => n.tag === "button" && n.textContent === text).onclick();
  try { await use({ entry: startLinuxEntry({ layer, bridge, manifest: async () => ({ base: "x" }), start, attach: () => ({ stop() {} }), image }), starts, asked, words, press, store, on, box }); }
  finally { for (const [k, d] of had) { if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k]; } }
}

test("a Linux that is off is said so with Start Linux, waits for a press while a sign-in changes, and starts when the person signs in again", async () => {
  await entryOf("debian", {}, async ({ entry, starts, words, press }) => {
    const off = () => starts.at(-1).onFail(Object.assign(new Error("off"), { code: "machine.off" }));
    await entry.enter();
    off();
    assert.equal(entry.state.phase, "refused");
    assert.deepEqual(words(), ["Linux is switched off.", "Start Linux", "Use Hologram's desktop"]);
    await entry.enter();
    assert.equal(starts.length, 1, "a sign-in that changes starts nothing");
    await press("Start Linux");
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(starts.length, 2);
    assert.equal(entry.state.phase, "linux");
    off();
    await entry.leave(); // signed out
    await entry.enter(); // signed in again: the person opened Linux
    assert.equal(starts.length, 3);
  });
});

test("a choice that finds no Linux is said, and choosing Debian then starts it and is the one kept; only machines held are offered", async () => {
  const refuses = (id) => (id === "desktop" ? Object.assign(new Error("there is no such Linux on it. Choose Debian in the View menu."), { code: "machine.call" }) : null);
  await entryOf("alpine", { held: { ubuntu: {} }, refuses }, async ({ entry, starts, store }) => {
    assert.deepEqual(await entry.held(), ["ubuntu"]);
    await entry.enter();
    assert.equal(entry.state.phase, "refused");
    assert.equal(await entry.choose("debian"), "debian");
    assert.equal(entry.state.phase, "linux");
    assert.equal(starts.at(-1).id, "debian");
    assert.equal(store.map.get("holo.linux-image"), "debian");
  });
  await entryOf("debian", { held: undefined }, async ({ entry }) => assert.deepEqual(await entry.held(), []));
});

test("no size is sent with a start, and a new window size is told to Debian on its serial line only", async () => {
  await entryOf("debian", {}, async ({ entry, starts, asked, on, box }) => {
    await entry.enter();
    assert.equal("memory" in starts[0] || "vcpus" in starts[0], false);
    asked.length = 0;
    box.width = 1000;
    on.resize();
    await new Promise((r) => setTimeout(r, 200));
    assert.deepEqual(asked, [["screen", { id: "debian", width: 1000, height: 720 }], ["type", { id: "debian", text: "size\n" }]]);
  });
  const { startNativeMachine } = await import("../machine-native-display.mjs");
  const woke = [];
  await startNativeMachine({ wake: async (body) => { woke.push(body); return { restored: false, ms: 1 }; }, sleep: async () => ({}) }, { id: "debian", base: "blake3:b", width: 1920, height: 1080, memory: 3072, vcpus: 4 });
  assert.deepEqual(woke, [{ id: "debian", base: "blake3:b", allow: [], width: 1920, height: 1080 }], "not even when one is named");
  assert.equal(IMAGES.debian.told, "size\n");
  assert.deepEqual([IMAGES.alpine.told, IMAGES.ubuntu.told], ["", ""]);
});
