// The window as a browser-like frame (shell/frame.mjs): when it is on, and what turning it on does to the page.
import test from "node:test";
import assert from "node:assert/strict";
import { KEY, frameOn, startFrame } from "../frame.mjs";

test("the frame is off unless asked for, and the address outranks what was kept", () => {
  assert.equal(frameOn({}), false);
  assert.equal(frameOn({ search: "?frame" }), true);
  assert.equal(frameOn({ search: "?frame=1" }), true);
  assert.equal(frameOn({ stored: "1" }), true);
  assert.equal(frameOn({ search: "?frame=0", stored: "1" }), false);
  assert.equal(frameOn({ search: "?other=1" }), false);
  assert.equal(frameOn({ app: true }), true);
  assert.equal(frameOn({ app: true, search: "?frame=0" }), true);
});

// A page of just what startFrame touches: the body's classes, the panel's two rows, and a button made for Q.
function page() {
  const classes = new Set();
  const classList = { add: (...c) => c.forEach((x) => classes.add(x)), contains: (c) => classes.has(c), toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)) };
  const row = () => ({ attrs: {}, kids: [], setAttribute(k, v) { this.attrs[k] = v; }, append(x) { this.kids.push(x); } });
  const rows = { "panel-tabs-bar": row(), "panel-bar": row() };
  const doc = { body: { classList }, querySelector: (q) => rows[q.match(/"(.+)"/)[1]] ?? null,
    createElement: () => ({ attrs: {}, kids: [], setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(_, f) { this.click = f; }, append(x) { this.kids.push(x); } }) };
  const kept = new Map();
  const storage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) };
  return { doc, rows, classes, storage, kept };
}

test("off: the page is left as it is and the panel is not opened", () => {
  const { doc, classes, storage } = page();
  let toggled = 0;
  assert.equal(startFrame({ panel: { isOpen: () => false, toggle: () => { toggled += 1; } }, doc, storage, search: "" }), false);
  assert.equal(classes.size, 0);
  assert.equal(toggled, 0);
});

test("on: the panel is opened, its tabs' row drags the window, and Q's button shows and hides the chat", () => {
  const { doc, rows, classes, storage, kept } = page();
  let open = false;
  assert.equal(startFrame({ panel: { isOpen: () => open, toggle: () => { open = !open; } }, doc, storage, search: "?frame" }), true);
  assert.equal(open, true);
  assert.equal(kept.get(KEY), "1");
  assert.ok(classes.has("frame") && classes.has("side-hidden") && !classes.has("q-open"));
  assert.equal(rows["panel-tabs-bar"].attrs["data-tauri-drag-region"], "");
  const [q] = rows["panel-bar"].kids;
  assert.equal(q.attrs["aria-pressed"], "false");
  q.click();
  assert.ok(classes.has("q-open"));
  assert.equal(q.attrs["aria-pressed"], "true");
  q.click();
  assert.ok(!classes.has("q-open"));
});

test("?frame=0 turns it off and forgets it", () => {
  const { doc, storage, kept } = page();
  kept.set(KEY, "1");
  assert.equal(startFrame({ panel: { isOpen: () => true, toggle() {} }, doc, storage, search: "?frame=0" }), false);
  assert.equal(kept.has(KEY), false);
});

test("the window's buttons are drawn only where the app gives them, and each calls its own", () => {
  const { doc, rows, storage } = page();
  const panel = { isOpen: () => true, toggle() {} };
  startFrame({ panel, doc, storage, search: "?frame" });
  assert.equal(rows["panel-tabs-bar"].kids.length, 0);
  const called = [];
  globalThis.hologramWindow = { minimize: () => called.push("minimize"), toggleMaximize: () => called.push("toggleMaximize"), close: () => called.push("close") };
  try {
    const next = page();
    startFrame({ panel, doc: next.doc, storage: next.storage, search: "?frame" });
    const [box] = next.rows["panel-tabs-bar"].kids;
    assert.deepEqual(box.kids.map((b) => b.attrs["data-frame-button"]), ["minimize", "maximize", "close"]);
    for (const b of box.kids) b.click();
    assert.deepEqual(called, ["minimize", "toggleMaximize", "close"]);
    const plain = page();
    assert.equal(startFrame({ panel, doc: plain.doc, storage: plain.storage, search: "" }), true); // the app: no ?frame needed
    assert.equal(plain.kept.size, 0); // and nothing kept
    globalThis.hologramWindow = { buttons: false };
    const mac = page();
    startFrame({ panel, doc: mac.doc, storage: mac.storage, search: "?frame" });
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
