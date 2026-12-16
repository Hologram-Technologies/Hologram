// The edges of Hologram's window frame, in Chromium, Firefox and WebKit: each is drawn where the panel it moves really
// ends, stays under the pointer, and its width comes back after a reload, for each person on this device their own.
// The people here are made up, and nothing of theirs leaves this page.
// Playwright is taken from the global install (PLAYWRIGHT_MODULE overrides where). Run `npm run precache` first.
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
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".css": "text/css", ".holo": "application/octet-stream", ".wasm": "application/wasm", ".svg": "image/svg+xml" };
const server = createServer(async (request, response) => {
  try {
    const path = resolve(root, "." + new URL(request.url, "http://localhost").pathname);
    assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
    response.setHeader("content-type", types[extname(path)] ?? "application/octet-stream");
    response.end(await readFile(path));
  } catch { response.writeHead(404).end(); }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const url = `http://127.0.0.1:${server.address().port}/`;
test.after(() => server.close());

for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: each edge follows the pointer, and each person's widths come back`, async () => {
    const browser = await playwright[name].launch();
    try {
      const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
      await page.addInitScript(() => sessionStorage.setItem("hologram.entered", "1"));
      const open = async () => {
        await page.goto(`${url}window-frame.html`, { timeout: 90_000 });
        await page.waitForFunction(() => globalThis.hologramFrame?.state && document.getElementById("start")?.hidden, null, { timeout: 90_000 });
        await settle();
      };
      const settle = async () => { await page.waitForTimeout(400); await page.evaluate(() => hologramFrame.settled()); };
      const view = () => page.evaluate(() => { const v = hologramFrame.view(); return { bar: v.columnWide, folded: v.columnMode === 4, talk: v.talkWide }; });
      const middle = async (id) => { const r = await page.locator(id).boundingBox(); return { x: r.x + r.width / 2, y: r.y + 300, wide: r.width }; };
      const drag = async (id, dx) => {
        const from = await middle(id);
        await page.mouse.move(from.x, from.y); await page.mouse.down();
        await page.mouse.move(from.x + dx / 2, from.y, { steps: 10 }); await page.mouse.move(from.x + dx, from.y, { steps: 10 });
        await settle();
        const held = await middle(id);
        await page.mouse.up(); await settle();
        assert.equal(held.wide, 8, "the edge takes no more of the window while it is dragged");
        return held.x - from.x;
      };
      const be = (prism) => page.evaluate((prism) => { if (prism) localStorage.setItem("holo.account", JSON.stringify({ name: prism, prism })); else localStorage.removeItem("holo.account"); }, prism);

      await open();
      assert.equal((await view()).folded, true, "a new person starts with the bar folded");
      await drag("#colgrip", 252);
      assert.deepEqual(await view().then((v) => [v.folded, v.bar]), [false, 300], "drawn out, it opens as wide as it was put");
      assert.ok(Math.abs(await drag("#colgrip", -60) + 60) <= 1, "the edge is under the pointer");
      assert.equal((await view()).bar, 240);
      await drag("#colgrip", -200);
      assert.equal((await view()).folded, true, "drawn narrow, it folds");
      assert.match(await page.evaluate(() => localStorage.getItem("holo.widths")), /^2 240 /, "and keeps the width it had");
      await page.locator("#colgrip").focus(); await page.keyboard.press("Enter"); await settle();
      assert.equal((await view()).folded, false, "Enter opens it");
      await page.locator("#colgrip").dblclick(); await settle();
      await drag("#colgrip", 56);
      assert.equal((await view()).bar, 240);

      // The panel beside the chat: the edge is where the two meet, before and after it is dragged.
      await page.evaluate(async () => { const { FRAME_CODES: F } = await import("./ui-surfaces.mjs"); hologramFrame.send(F.on.addTab, F.kind.browser); hologramFrame.send(F.on.assist, 1); });
      await settle();
      const meets = async () => { const q = await page.locator("#q").boundingBox(), e = await middle("#grip"); return Math.abs(q.x - e.x) <= 1 && q.x + q.width <= 1600; };
      assert.equal(await meets(), true, "the edge is where the chat begins, and the chat ends inside the window");
      const talk = (await view()).talk;
      assert.ok(Math.abs(await drag("#grip", -137) + 137) <= 1, "the panel's edge is under the pointer");
      assert.equal((await view()).talk, talk + 137);
      assert.equal(await meets(), true);

      // After a reload, and for each person their own.
      await open();
      assert.deepEqual(await view().then((v) => [v.folded, v.bar]), [false, 240], "the width comes back, and the bar is open as it was left");
      await be("made-up-one"); await open(); await drag("#colgrip", 80);
      await be("made-up-two"); await open(); await drag("#colgrip", 252);
      const two = (await view()).bar;
      await be("made-up-one"); await open(); const one = (await view()).bar;
      await be("made-up-two"); await open(); assert.equal((await view()).bar, two, "the second person's own");
      await be(null); await open(); assert.equal((await view()).bar, 240, "the guest's own");
      assert.notEqual(one, two); assert.notEqual(one, 240); assert.notEqual(two, 240);
      // The panel the chat page draws itself has that page's own edge, and the frame draws none over it.
      const files = async () => { await open(); await page.evaluate(async () => { const { FRAME_CODES: F } = await import("./ui-surfaces.mjs"); hologramFrame.send(F.on.addTab, F.kind.files); }); await settle(); const edge = page.frameLocator("#q").locator('[aria-label="Resize the panel"]'); await edge.waitFor({ timeout: 60_000 }); await page.waitForTimeout(1_000); return edge.boundingBox(); };
      const e = await files();
      assert.equal(await page.locator("#grip").isVisible(), false, "one edge, not two");
      await page.mouse.move(e.x + 3, e.y + 300); await page.mouse.down(); await page.mouse.move(e.x - 67, e.y + 300, { steps: 10 }); await page.mouse.up();
      assert.ok(Math.abs((await files()).x - (e.x - 70)) <= 1, "its width comes back too");
      await be("made-up-one"); const theirs = await files(), chat = await page.locator("#q").boundingBox();
      assert.ok(Math.abs(theirs.x - (chat.x + chat.width / 2)) <= 4, "and is each person's own: one who drew none has the usual half"); await be(null);
      // A damaged width is brought back within bounds, or not read at all.
      for (const [kept, bar] of [["1 999999 999999", 400], ["not a width", 48]]) { await page.evaluate((k) => localStorage.setItem("holo.widths", k), kept); await open(); assert.equal((await view()).bar, bar, kept); }
    } finally { await browser.close(); }
  });
}
