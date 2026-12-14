// The surface renderer in Chromium, Firefox and WebKit, under the shell page's own policy (Trusted Types required): a
// surface is drawn in Prism's catalogue (data-slot and its variant), and drawn again by element id, so a change to
// the model touches only what it changed and the person's focus survives it; an action reaches the model as its
// request line; nothing runs from a surface. A redraw of a 300-element surface is timed against one frame.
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
    if (pathname === "/surface-test.html") { response.setHeader("content-type", "text/html"); response.setHeader("content-security-policy", POLICY); return response.end("<!doctype html><meta charset=\"utf-8\"><title>surface</title><div id=\"root\"></div>"); }
    const path = resolve(root, "." + pathname);
    assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
    response.setHeader("content-type", { ".mjs": "text/javascript", ".js": "text/javascript" }[extname(path)] ?? "application/octet-stream");
    response.end(await readFile(path));
  } catch { response.writeHead(404).end(); }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const url = `http://127.0.0.1:${server.address().port}/surface-test.html`;
test.after(() => server.close());

for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: a surface is drawn in Prism's catalogue and drawn again by id, keeping the person's focus`, { timeout: 120_000 }, async () => {
    const browser = await playwright[name].launch();
    try {
      const page = await (await browser.newContext()).newPage();
      const violations = [];
      page.on("console", (m) => { if (/trusted|content security policy|refused/i.test(m.text()) && !/unknown directive/i.test(m.text())) violations.push(m.text()); });
      await page.goto(url);
      const out = await page.evaluate(async () => {
        const { renderSurface, elementAt } = await import("./surface-render.mjs");
        const { applyPatch } = await import("./surface.mjs");
        const E = (id, parent, slot, text = "", variant = "", action = "") => ({ id, parent, slot, text, variant, action });
        const box = document.getElementById("root");
        const asked = [];
        const onAction = (line, id) => asked.push([line, id]);
        let els = [E("home", "", "page"), E("title", "home", "heading", "Habits"), E("habits", "home", "list"), E("walk", "habits", "list-item", "Walk"), E("read", "habits", "list-item", "Read"), E("add", "home", "button", "Add habit", "brand", "habit add"), E("hr", "home", "separator")];
        const first = renderSurface(box, els, { onAction });
        const node = (id) => box.querySelector(`[data-surface-id="${id}"]`);
        const html = box.innerHTML;
        const add = node("add"), walk = node("walk");
        add.focus();
        add.click();
        // A change of variant and text: the same node, changed in place; focus stays.
        els = applyPatch(els, [{ set: "add", field: "variant", value: "outline" }, { set: "add", field: "text", value: "New habit" }]);
        const second = renderSurface(box, els, { onAction });
        const kept = node("add") === add && document.activeElement === add;
        // A move: the one node moves, and keeps its identity.
        els = applyPatch(els, { move: "walk", parent: "habits", after: "read" });
        const third = renderSurface(box, els, { onAction });
        // The focused element itself moved (a browser blurs a node taken out and put back): it keeps the focus.
        els = applyPatch(els, { move: "add", parent: "home", after: "title" });
        renderSurface(box, els, { onAction });
        const movedKept = node("add") === add && document.activeElement === add;
        els = applyPatch(els, { move: "add", parent: "home" });
        renderSurface(box, els, { onAction });
        const order = [...node("habits").children].map(elementAt);
        // A component change makes that one element again; a removal removes it.
        els = applyPatch(els, [{ set: "title", field: "slot", value: "text" }, { remove: "hr" }]);
        const fourth = renderSurface(box, els, { onAction });
        // An action changed in the model is the one a press sends.
        els = applyPatch(els, { set: "add", field: "action", value: "habit new" });
        renderSurface(box, els, { onAction });
        node("add").click();
        // 300 elements, then one changed: the redraw a spoken edit costs, against a 16.7 ms frame.
        const big = [E("home", "", "page"), E("list", "home", "list"), ...Array.from({ length: 298 }, (_, i) => E(`item-${i}`, "list", "list-item", `Item ${i}`))];
        const box2 = document.createElement("div"); document.body.append(box2);
        renderSurface(box2, big);
        const t0 = performance.now();
        const one = renderSurface(box2, applyPatch(big, { set: "item-150", field: "text", value: "Changed" }));
        const redraw = performance.now() - t0;
        return { first, second, third, fourth, html, kept, movedKept, order, walkSame: node("walk") === walk, title: node("title").tagName, asked, scripts: box.querySelectorAll("script").length, one, redraw };
      });
      assert.deepEqual(out.first, { created: 7, changed: 0, moved: 6, removed: 0, kept: 0 });
      assert.match(out.html, /<main data-slot="page" data-surface-id="home">/);
      assert.match(out.html, /<button data-slot="button" data-surface-id="add" id="add" type="button" data-variant="brand">Add habit<\/button>/, "a control's element id is its DOM id too");
      assert.match(out.html, /<h2 data-surface-id="title">Habits<\/h2>/, "a plain heading carries no slot");
      assert.match(out.html, /<ul data-slot="list" data-surface-id="habits"><li data-slot="list-item" data-surface-id="walk">Walk<\/li>/);
      assert.deepEqual(out.second, { created: 0, changed: 1, moved: 0, removed: 0, kept: 6 });
      assert.ok(out.kept, "the button kept its node and the person's focus");
      assert.equal(out.third.moved, 1, "one move moves one node");
      assert.ok(out.movedKept, "the focused button moved and kept the focus");
      assert.deepEqual(out.order, ["read", "walk"]);
      assert.ok(out.walkSame);
      assert.equal(out.title, "P", "another component is made again");
      assert.equal(out.fourth.removed, 2);
      assert.deepEqual(out.asked, [["habit add", "add"], ["habit new", "add"]]);
      assert.equal(out.scripts, 0);
      assert.deepEqual(out.one, { created: 0, changed: 1, moved: 0, removed: 0, kept: 299 });
      assert.ok(out.redraw < 16.7, `one change in 300 elements redrew in ${out.redraw.toFixed(2)} ms`);
      assert.deepEqual(violations, []);
    } finally { await browser.close(); }
  });
}
