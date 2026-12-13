// A long list in the surface renderer (step 3c, docs/TAURI-GPUI.md), in Chromium, Firefox and WebKit, under the
// shell page's own policy: a list of more than LONG rows is drawn only where it is seen, and what is drawn is what the
// whole list would draw. Its ARIA snapshot equals the snapshot of the same rows drawn as a plain list; the focus,
// a keyboard press, the selection and an IME composition survive scrolling and redraws.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "./browser-test.mjs";

const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = await import(pathToFileURL(moduleAt).href);
const root = fileURLToPath(new URL("../", import.meta.url));
const POLICY = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; require-trusted-types-for 'script'; trusted-types holospace";
const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, "http://localhost").pathname;
    if (pathname === "/surface-test.html") { response.setHeader("content-type", "text/html"); response.setHeader("content-security-policy", POLICY); return response.end("<!doctype html><meta charset=\"utf-8\"><title>surface</title><div id=\"pane\" style=\"height: 400px; overflow-y: auto\"></div><div id=\"plain\"></div>"); }
    const path = resolve(root, "." + pathname);
    assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
    response.setHeader("content-type", { ".mjs": "text/javascript", ".js": "text/javascript" }[extname(path)] ?? "application/octet-stream");
    response.end(await readFile(path));
  } catch { response.writeHead(404).end(); }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const url = `http://127.0.0.1:${server.address().port}/surface-test.html`;
test.after(() => server.close());

const ROWS = 2000;

for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: a long list is drawn where it is seen, with the same ARIA tree, and keeps focus, selection and IME`, { timeout: 120_000 }, async () => {
    const browser = await playwright[name].launch();
    try {
      const page = await (await browser.newContext()).newPage();
      const violations = [];
      page.on("console", (m) => { if (/trusted|content security policy|refused/i.test(m.text()) && !/unknown directive/i.test(m.text())) violations.push(m.text()); });
      await page.goto(url);
      const frames = () => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => done())))));
      const drawnIds = () => page.evaluate(() => [...document.querySelectorAll("#pane [data-surface-id]")].map((n) => n.getAttribute("data-surface-id")));

      await page.evaluate(async (ROWS) => {
        const { renderSurface, LONG } = await import("./surface-render.mjs");
        const E = (id, parent, slot, text = "", variant = "", action = "") => ({ id, parent, slot, text, variant, action });
        const els = [E("home", "", "page"), E("rows", "home", "list")];
        for (let i = 0; i < ROWS; i += 1) {
          els.push(E(`row-${i}`, "rows", "list-item", `Row ${i}`));
          if (i === 3) els.push(E("open-3", "row-3", "button", "Open 3", "outline", "row open 3"));
          if (i === 4) els.push(E("note-4", "row-4", "input", "Note", "text"));
        }
        window.t = { renderSurface, LONG, els, asked: [], E };
        window.t.draw = (elements) => renderSurface(document.getElementById("pane"), (window.t.els = elements), { onAction: (line) => window.t.asked.push(line) });
        window.t.first = window.t.draw(els);
      }, ROWS);
      await frames();

      // Drawn where it is seen: some rows, a spacer for the rest, and the list as tall as all its rows.
      const look = await page.evaluate((ROWS) => {
        const pane = document.getElementById("pane");
        const list = pane.querySelector('[data-surface-id="rows"]');
        const rows = [...list.children].filter((n) => n.hasAttribute("data-surface-id"));
        const h = rows[1].getBoundingClientRect().top - rows[0].getBoundingClientRect().top;
        return { long: window.t.LONG, rows: rows.length, spacers: list.querySelectorAll("[data-surface-spacer][aria-hidden=true]").length, height: list.getBoundingClientRect().height, h, setsize: rows[0].getAttribute("aria-setsize"), posinset: rows.map((n) => n.getAttribute("aria-posinset")).slice(0, 3), first: window.t.first };
      }, ROWS);
      assert.ok(ROWS > look.long);
      assert.ok(look.rows > 10 && look.rows < 200, `${look.rows} rows drawn`);
      assert.ok(look.spacers >= 1);
      assert.ok(Math.abs(look.height - ROWS * look.h) < ROWS * look.h * 0.05, `the list is ${look.height} px for ${ROWS} rows of ${look.h} px`);
      assert.equal(look.setsize, String(ROWS));
      assert.deepEqual(look.posinset, ["1", "2", "3"]);

      // A redraw of the same tree checks only what changed, and still refuses a change the catalogue does not allow,
      // drawing none of it.
      const refused = await page.evaluate(() => {
        const good = window.t.els;
        const bad = good.map((e) => (e.id === "row-1" ? { ...e, text: "Row 1, drawn?" } : e.id === "row-2" ? { ...e, variant: "nope" } : e));
        let code = null;
        try { window.t.draw(bad); } catch (error) { code = error.code; }
        const ok = window.t.draw(good.map((e) => ({ ...e })));
        return { code, row1: document.querySelector('#pane [data-surface-id="row-1"]').textContent, ok };
      });
      assert.equal(refused.code, "surface.variant");
      assert.equal(refused.row1, "Row 1", "nothing of a refused draw is drawn");
      assert.equal(refused.ok.created + refused.ok.changed + refused.ok.removed, 0);

      // The ARIA tree of what is drawn equals the tree of the same rows drawn as a plain (short) list.
      const ariaOf = async () => {
        const ids = new Set(await drawnIds());
        await page.evaluate((ids) => { const set = new Set(ids); window.t.renderSurface(document.getElementById("plain"), window.t.els.filter((e) => set.has(e.id))); }, [...ids]);
        return [await page.locator('#pane [data-surface-id="rows"]').ariaSnapshot(), await page.locator('#plain [data-surface-id="rows"]').ariaSnapshot()];
      };
      let [long, plain] = await ariaOf();
      assert.match(long, /listitem: Row 0/);
      assert.match(long, /button "Open 3"/);
      assert.equal(long, plain, "the drawn rows' ARIA tree is the plain list's");

      // Keyboard focus on a row's button survives scrolling it far out of view, and a key still reaches the model.
      await page.focus("#open-3");
      const focusedBefore = await page.evaluate(() => (window.t.node = document.activeElement).id);
      await page.evaluate(() => { const p = document.getElementById("pane"); p.scrollTop = p.scrollHeight; });
      await frames();
      const away = await page.evaluate((ROWS) => ({ same: document.activeElement === window.t.node && window.t.node.isConnected, end: !!document.querySelector(`#pane [data-surface-id="row-${ROWS - 1}"]`), zero: !!document.querySelector('#pane [data-surface-id="row-0"]') }), ROWS);
      assert.equal(focusedBefore, "open-3");
      assert.deepEqual(away, { same: true, end: true, zero: false }, "the focused row stays drawn; the rows in view are drawn; the rest are not");
      await page.keyboard.press("Enter");
      assert.deepEqual(await page.evaluate(() => window.t.asked), ["row open 3"]);
      [long, plain] = await ariaOf();
      assert.equal(long, plain, "with a row held out of the window, the ARIA tree is still the plain list's");

      // A selection in a row survives a change elsewhere and a scroll that would take its row out of view.
      await page.evaluate(() => { document.getElementById("pane").scrollTop = 0; });
      await frames();
      await page.evaluate(() => {
        const text = document.querySelector('#pane [data-surface-id="row-10"]').firstChild;
        const r = document.createRange(); r.setStart(text, 0); r.setEnd(text, 6);
        getSelection().removeAllRanges(); getSelection().addRange(r);
        window.t.draw(window.t.els.map((e) => (e.id === "row-12" ? { ...e, text: "Row 12, changed" } : e)));
        document.getElementById("pane").scrollTop = 30000;
      });
      await frames();
      const sel = await page.evaluate(() => ({ text: getSelection().toString(), connected: getSelection().anchorNode?.isConnected, changed: document.querySelector('#pane [data-surface-id="row-12"]')?.textContent ?? null }));
      assert.deepEqual(sel, { text: "Row 10", connected: true, changed: null });
      await page.evaluate(() => { document.getElementById("pane").scrollTop = 0; });
      await frames();
      assert.equal(await page.evaluate(() => document.querySelector('#pane [data-surface-id="row-12"]').textContent), "Row 12, changed", "a change made out of view is drawn when it comes into view");

      // An IME composition in a row's input survives a redraw and a scroll in the middle of it. Chromium composes
      // through the browser's own IME path (CDP); Firefox and WebKit have no IME a test can drive, so there the
      // composition's events are dispatched and its text typed between them.
      await page.focus("#note-4");
      await page.evaluate(() => { const n = (window.t.input = document.getElementById("note-4")); window.t.events = []; for (const k of ["blur", "compositionstart", "compositionend"]) n.addEventListener(k, () => window.t.events.push(k)); });
      const cdp = name === "chromium" ? await page.context().newCDPSession(page) : null;
      if (cdp) await cdp.send("Input.imeSetComposition", { text: "にほ", selectionStart: 2, selectionEnd: 2 });
      else { await page.evaluate(() => window.t.input.dispatchEvent(new CompositionEvent("compositionstart", { data: "" }))); await page.keyboard.insertText("にほ"); }
      await page.evaluate(() => { window.t.draw(window.t.els.map((e) => (e.id === "row-0" ? { ...e, text: "Row 0, while composing" } : e))); document.getElementById("pane").scrollTop = 25000; });
      await frames();
      if (cdp) await cdp.send("Input.insertText", { text: "日本" });
      else { await page.keyboard.insertText("ん"); await page.evaluate(() => window.t.input.dispatchEvent(new CompositionEvent("compositionend", { data: "にほん" }))); }
      const ime = await page.evaluate(() => ({ same: document.getElementById("note-4") === window.t.input, focused: document.activeElement === window.t.input, value: window.t.input.value, caret: window.t.input.selectionStart, blurred: window.t.events.includes("blur"), composed: window.t.events[0] === "compositionstart" && window.t.events.at(-1) === "compositionend" }));
      const want = cdp ? "日本" : "にほん";
      assert.deepEqual(ime, { same: true, focused: true, value: want, caret: want.length, blurred: false, composed: true });

      // The list made short again is drawn whole, with no spacer and no aria-setsize.
      const short = await page.evaluate(() => {
        window.t.draw(window.t.els.filter((e) => !/^row-(\d+)$/.test(e.id) || Number(e.id.slice(4)) < 50));
        const list = document.querySelector('#pane [data-surface-id="rows"]');
        return { rows: list.querySelectorAll('[data-slot="list-item"]').length, spacers: list.querySelectorAll("[data-surface-spacer]").length, setsize: list.querySelectorAll("[aria-setsize]").length };
      });
      assert.deepEqual(short, { rows: 50, spacers: 0, setsize: 0 });
      assert.deepEqual(violations, []);
    } finally { await browser.close(); }
  });
}
