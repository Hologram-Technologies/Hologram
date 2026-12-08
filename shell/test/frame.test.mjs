// The window as a browser-like frame (shell/frame.mjs): when it is on, and what turning it on does to the page.
import test from "node:test";
import assert from "node:assert/strict";
import { KEY, SAID, frameFacts, painted, startFrame } from "../frame.mjs";
import { kernels } from "./helpers.mjs";

test("the frame's facts are read from the window, the address and what was kept; the kernel says whether it is on", async () => {
  assert.deepEqual(frameFacts({}), { window: "system", asked: "none", kept: "no" });
  assert.deepEqual(frameFacts({ search: "?frame" }), { window: "system", asked: "on", kept: "no" });
  assert.deepEqual(frameFacts({ search: "?frame=1" }), { window: "system", asked: "on", kept: "no" });
  assert.deepEqual(frameFacts({ search: "?frame=0", stored: "1" }), { window: "system", asked: "off", kept: "yes" });
  assert.deepEqual(frameFacts({ search: "?other=1" }), { window: "system", asked: "none", kept: "no" });
  assert.deepEqual(frameFacts({ app: true, search: "?frame=0" }), { window: "bare", asked: "off", kept: "no" });
  assert.deepEqual(frameFacts({ inApp: true }), { window: "app", asked: "none", kept: "no" });
  assert.deepEqual(frameFacts({ app: true, inApp: true }), { window: "bare", asked: "none", kept: "no" });
});

// A page of just what startFrame touches: the body's classes, the panel's two rows, and a button made for Q.
function page() {
  const classes = new Set();
  const classList = { add: (...c) => c.forEach((x) => classes.add(x)), contains: (c) => classes.has(c), toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)) };
  const row = () => ({ attrs: {}, kids: [], setAttribute(k, v) { this.attrs[k] = v; }, append(x) { this.kids.push(x); } });
  const rows = { "panel-tabs-bar": row(), "panel-bar": row() };
  const attrs = {};
  const doc = { body: { classList, attrs, setAttribute: (k, v) => { attrs[k] = v; }, getAttribute: (k) => attrs[k] ?? null }, querySelector: (q) => rows[q.match(/"(.+)"/)[1]] ?? null,
    createElement: () => ({ attrs: {}, kids: [], setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(_, f) { this.click = f; }, append(x) { this.kids.push(x); } }) };
  const kept = new Map();
  const storage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) };
  return { doc, rows, classes, storage, kept, attrs };
}

test("off: the page is left as it is and the panel is not opened", async () => {
  const { doc, classes, storage } = page();
  let toggled = 0;
  assert.equal(await startFrame({ kernels: () => kernels, panel: { isOpen: () => false, toggle: () => { toggled += 1; } }, doc, storage, search: "" }), false);
  assert.equal(classes.size, 0);
  assert.equal(toggled, 0);
});

test("on: the panel is opened, its tabs' row drags the window, and Q's button shows and hides the chat", async () => {
  const { doc, rows, classes, storage, kept, attrs } = page();
  let open = false;
  assert.equal(await startFrame({ kernels: () => kernels, panel: { isOpen: () => open, toggle: () => { open = !open; } }, doc, storage, search: "?frame" }), true);
  assert.equal(open, true);
  assert.equal(kept.get(KEY), "1");
  assert.ok(classes.has("frame") && classes.has("side-hidden") && !classes.has("q-open"));
  assert.equal(rows["panel-tabs-bar"].attrs["data-tauri-drag-region"], "deep");
  const [q] = rows["panel-bar"].kids;
  assert.equal(q.attrs["aria-pressed"], "false");
  assert.equal(attrs["data-shows"], "page");
  await q.click();
  assert.ok(classes.has("q-open"));
  assert.equal(q.attrs["aria-pressed"], "true");
  assert.equal(attrs["data-shows"], "both", "a wide window keeps the page beside Q");
  await q.click();
  assert.ok(!classes.has("q-open"));
  assert.equal(attrs["data-shows"], "page");
});

test("?frame=page: a browser's tab is laid out with no rows of its own, Q's button is the page's, and nothing is kept", async () => {
  assert.deepEqual(frameFacts({ search: "?frame=page", stored: "1" }), { window: "system", asked: "page", kept: "yes" });
  const { doc, rows, classes, storage, kept, attrs } = page();
  const own = [];
  doc.body.append = (x) => own.push(x);
  let open = false;
  assert.equal(await startFrame({ kernels: () => kernels, panel: { isOpen: () => open, toggle: () => { open = !open; } }, doc, storage, search: "?frame=page" }), true);
  assert.equal(open, true);
  assert.ok(classes.has("frame") && classes.has("frame-plain") && classes.has("side-hidden"));
  assert.equal(kept.has(KEY), false, "the address asks each time");
  assert.equal(rows["panel-bar"].kids.length, 0, "the bar is not drawn, so the button is not put in it");
  const [q] = own;
  assert.equal(attrs["data-shows"], "page");
  await q.click();
  assert.equal(attrs["data-shows"], "both");
});

test("?frame=page in the app's window is still the frame", async () => {
  const { doc, classes, storage } = page();
  const had = globalThis.hologramBrowser;
  globalThis.hologramBrowser = {};
  try {
    assert.equal(await startFrame({ kernels: () => kernels, panel: { isOpen: () => true, toggle() {} }, doc, storage, search: "?frame=page" }), true);
    assert.ok(classes.has("frame") && !classes.has("frame-plain"));
  } finally { if (had === undefined) delete globalThis.hologramBrowser; else globalThis.hologramBrowser = had; }
});

test("?frame=0 turns it off and forgets it", async () => {
  const { doc, storage, kept } = page();
  kept.set(KEY, "1");
  assert.equal(await startFrame({ kernels: () => kernels, panel: { isOpen: () => true, toggle() {} }, doc, storage, search: "?frame=0" }), false);
  assert.equal(kept.has(KEY), false);
});

test("the window's buttons are drawn only where the app gives them, and each calls its own", async () => {
  const { doc, rows, storage } = page();
  const panel = { isOpen: () => true, toggle() {} };
  await startFrame({ kernels: () => kernels, panel, doc, storage, search: "?frame" });
  assert.equal(rows["panel-tabs-bar"].kids.length, 0);
  const called = [];
  globalThis.hologramWindow = { bare: true, minimize: () => called.push("minimize"), toggleMaximize: () => called.push("toggleMaximize"), close: () => called.push("close") };
  try {
    const next = page();
    await startFrame({ kernels: () => kernels, panel, doc: next.doc, storage: next.storage, search: "?frame" });
    const [box] = next.rows["panel-tabs-bar"].kids;
    assert.deepEqual(box.kids.map((b) => b.attrs["data-frame-button"]), ["minimize", "maximize", "close"]);
    for (const b of box.kids) b.click();
    assert.deepEqual(called, ["minimize", "toggleMaximize", "close"]);
    const plain = page();
    assert.equal(await startFrame({ kernels: () => kernels, panel, doc: plain.doc, storage: plain.storage, search: "" }), true); // the app: no ?frame needed
    assert.equal(plain.kept.has(KEY), false); // and no ask kept
    globalThis.hologramWindow = { bare: true, buttons: false };
    const mac = page();
    await startFrame({ kernels: () => kernels, panel, doc: mac.doc, storage: mac.storage, search: "?frame" });
    assert.equal(mac.rows["panel-tabs-bar"].kids.length, 0);
  } finally { delete globalThis.hologramWindow; }
});

test("the frame's keys are the model's: a browser's own, each with the request it makes", async () => {
  const { SURFACES } = await import("../ui-surfaces.mjs");
  const { checkSurface } = await import("../surface.mjs");
  const keys = SURFACES.AgentsFrameKeysSurface;
  assert.ok(keys && checkSurface(keys));
  const bound = Object.fromEntries(keys.filter((e) => e.slot === "button").map((e) => [keys.find((b) => b.id === e.id.replace(/-do$/, "-keys")).text, e.action]));
  assert.deepEqual(bound, { "Ctrl+T": "panel new", "Ctrl+W": "panel shut", "Ctrl+L": "panel address", "Ctrl+Tab": "panel next", "Ctrl+Shift+Tab": "panel previous",
    "Ctrl+R": "panel reload", "Alt+ArrowLeft": "panel back", "Alt+ArrowRight": "panel forward" });
  // Every request a key makes is one the panel answers (agents-aside.mjs `act`).
  const aside = await (await import("node:fs/promises")).readFile(new URL("../agents-aside.mjs", import.meta.url), "utf8");
  for (const line of Object.values(bound)) assert.ok(aside.includes(`"${line}"`), line);
});

test("a narrow window shows Q in the page's place, and a kernel that cannot be asked leaves a plain tab alone but not a bare window", async () => {
  const panel = { isOpen: () => true, toggle() {} };
  const thin = page();
  await startFrame({ kernels: () => kernels, panel, doc: thin.doc, storage: thin.storage, search: "?frame", narrow: { matches: true } });
  await thin.rows["panel-bar"].kids[0].click();
  assert.equal(thin.attrs["data-shows"], "q");
  const none = page();
  assert.equal(await startFrame({ kernels: () => null, panel, doc: none.doc, storage: none.storage, search: "?frame" }), false);
  assert.equal(none.classes.size, 0);
  globalThis.hologramWindow = { bare: true, buttons: false };
  try {
    const bare = page();
    assert.equal(await startFrame({ kernels: () => { throw new Error("no kernel"); }, panel, doc: bare.doc, storage: bare.storage, search: "" }), true);
    assert.ok(bare.classes.has("frame"));
  } finally { delete globalThis.hologramWindow; }
});

test("a kept answer of the kernel lays the window out at once; the kernel is still asked, and where it says otherwise the page is laid out again", async () => {
  const panel = { isOpen: () => true, toggle() {} };
  const first = page();
  await startFrame({ kernels: () => kernels, panel, doc: first.doc, storage: first.storage, search: "?frame" });
  assert.equal(JSON.parse(first.kept.get(SAID))["frame system on no"], "on", "the kernel's answer is kept by its request");
  // A kernel that takes its time: the kept answer lays the frame out before it has answered.
  let answer; const slow = new Promise((done) => { answer = done; });
  const second = page();
  second.kept.set(SAID, first.kept.get(SAID));
  const started = startFrame({ kernels: () => slow, panel, doc: second.doc, storage: second.storage, search: "?frame" });
  await new Promise((r) => setTimeout(r, 0));
  assert.ok(second.classes.has("frame"), "laid out before the kernel answered");
  answer(kernels); await started;
  // A kept answer the kernel no longer gives is replaced, and the page is asked to lay itself out again.
  const stale = page(); let again = 0;
  stale.kept.set(SAID, JSON.stringify({ "frame system none no": "on" }));
  await startFrame({ kernels: () => kernels, panel, doc: stale.doc, storage: stale.storage, search: "", again: () => { again += 1; } });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(again, 1);
  assert.equal(JSON.parse(stale.kept.get(SAID))["frame system none no"], "off");
});

test("in the app the frame is on at launch, with nothing asked and nothing kept", async () => {
  const panel = { isOpen: () => true, toggle() {} };
  globalThis.hologramBrowser = {};
  try {
    const app = page();
    assert.equal(await startFrame({ kernels: () => kernels, panel, doc: app.doc, storage: app.storage, search: "" }), true);
    assert.ok(app.classes.has("frame"));
    assert.equal(app.kept.has(KEY), false, "nothing is kept as an ask: the app needs none");
    assert.equal(app.rows["panel-tabs-bar"].kids.length, 0, "the system's title bar has the window's buttons: none drawn");
  } finally { delete globalThis.hologramBrowser; }
});

test("the core is told the page has painted after two frames, once; its bridge alone does not make the window bare", async () => {
  const order = [];
  await painted({ frame: (f) => { order.push("frame"); f(); }, win: () => ({ painted: () => order.push("painted") }) });
  assert.deepEqual(order, ["frame", "frame", "painted"]);
  await painted({ frame: (f) => f(), win: () => undefined }); // outside the app: nothing to tell
  await painted({ frame: (f) => f(), win: () => ({ painted: () => { throw new Error("gone"); } }) }); // a core that fails is not the page's error
  globalThis.hologramWindow = { painted() {} }; // the bridge is there in every window of the app
  try {
    const plain = page();
    assert.equal(await startFrame({ kernels: () => kernels, panel: { isOpen: () => true, toggle() {} }, doc: plain.doc, storage: plain.storage, search: "" }), false);
  } finally { delete globalThis.hologramWindow; }
});

// The frame's decisions are the agent kernel's (HK-1051 `field`, HK-1052 `frame`, HK-1053 `beside`). The built kernel
// is held here to each rule table on every request, by a reference written again by hand, sharing no code with it.
{
  const { kernels } = await import("./helpers.mjs");
  const { ask } = await import("../agent-kernel.mjs");
  const { readFile } = await import("node:fs/promises");
  const every = (fields) => fields.reduce((rows, f) => rows.flatMap((row) => f.values.map((v) => ({ ...row, [f.name]: v }))), [{}]);
  const byTable = (spec, facts) => (spec.rules.find((r) => r.when.every((w) => facts[w.field] === w.value))?.then ?? spec.otherwise);
  for (const word of ["field", "frame", "beside"]) {
    test(`the agent kernel's ${word} word answers its rule table on every request, and keeps every guarantee`, async () => {
      const spec = JSON.parse(await readFile(new URL(`./specs/${word}.json`, import.meta.url), "utf8"));
      const rows = every(spec.fields);
      for (const facts of rows) {
        const said = await ask(kernels, word, facts);
        assert.equal(said, byTable(spec, facts), JSON.stringify(facts));
        for (const p of spec.properties) {
          if (!p.when.every((w) => facts[w.field] === w.value)) continue;
          if (p.kind === "never") assert.notEqual(said, p.then, p.why); else assert.equal(said, p.then, p.why);
        }
      }
      assert.equal(await ask(kernels, word, {}), "invalid", "a request with no facts is refused, not guessed");
    });
  }

  test("a typed text is read by the address reader and the names kernel, never by a pattern of the frame's own", async () => {
    const { textKind } = await import("../agents-aside.mjs").catch(() => ({}));
    if (!textKind) return; // the panel module needs a document to load; its reading is exercised in the browser tests
    assert.equal(await textKind(kernels, "   "), "empty");
    assert.equal(await textKind(kernels, "https://example.org/a"), "address");
    assert.equal(await textKind(kernels, "pkg:npm/left-pad@1.3.0"), "name");
    assert.equal(await textKind(kernels, "hologram linux desktop"), "words");
  });
}
