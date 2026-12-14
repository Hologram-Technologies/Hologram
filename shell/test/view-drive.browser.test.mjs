// The app's View read and acted on from the page that holds it (view.mjs driveView; docs/HOLO-BUILD-PLAN.md, step
// 2.6), in Chromium, Firefox and WebKit: a real View, mounted as the shell mounts one (sandboxed, another origin),
// answers its title, text and controls; a press and typed text reach its own script; a password field is not typed
// into; a control that is gone is refused; a frame with no View does not answer. (Waits poll on a timer.)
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
const types = { ".html": "text/html", ".mjs": "text/javascript", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm", ".svg": "image/svg+xml" };
// The View: a field, a button whose press its own script answers, a link, a password field, and a control it removes.
const VIEW = `<!doctype html><title>Echo</title><h1>Echo</h1><p>Say something.</p>
<input id="m" placeholder="Message"><button id="s">Send</button><p id="out"></p>
<input id="k" type="password" placeholder="Key"><button id="gone" aria-label="Remove me">x</button>
<script>
  const $ = (id) => document.getElementById(id);
  let typed = 0;
  $("m").addEventListener("input", () => { typed += 1; });
  $("s").addEventListener("click", () => { $("out").textContent = "You said: " + $("m").value + " (" + typed + " input events)"; });
  $("gone").addEventListener("click", () => $("gone").remove());
</script>`;
// A page of the shell's origin that mounts it, as space.mjs does, and offers the driver to the test. (The View's
// text is written into this page's script, so its closing tags are written so as not to close that script.)
const HOST = `<!doctype html><meta charset="utf-8"><title>host</title><iframe id="v" title="View" style="width:600px;height:300px"></iframe><iframe id="empty" title="No View"></iframe>
<script type="module">
  import { mountView, viewDocument, driveView } from "./view.mjs";
  const frame = document.getElementById("v");
  await mountView(frame, viewDocument({ entry: "index.html", files: { "index.html": ${JSON.stringify(VIEW).split("</").join("<\\/")} } }, { errors: "none" }));
  window.drive = driveView(frame, { wait: 3000 });
  window.none = driveView(document.getElementById("empty"), { wait: 400 });
  window.mounted = true;
</script>`;
const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, "http://localhost").pathname;
    if (pathname === "/__drive.html") { response.setHeader("content-type", "text/html"); return response.end(HOST); }
    const path = resolve(root, "." + pathname);
    assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
    response.setHeader("content-type", types[extname(path)] ?? "application/octet-stream");
    response.end(await readFile(path));
  } catch { response.writeHead(404).end(); }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const url = `http://127.0.0.1:${server.address().port}/__drive.html`;
test.after(() => server.close());

for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: a mounted View answers what it shows, and a press and typed text reach its own script`, { timeout: 120_000 }, async () => {
    const browser = await playwright[name].launch();
    try {
      const page = await browser.newPage();
      const errors = [];
      page.on("pageerror", (error) => errors.push(String(error)));
      await page.goto(url);
      await page.waitForFunction(() => window.mounted === true, null, { timeout: 60_000, polling: 100 });
      const ask = (code) => page.evaluate(`(async () => { try { return await (${code}); } catch (e) { return { refused: e.code, why: e.message }; } })()`);

      const read = await ask("drive.read()");
      assert.equal(read.title, "Echo");
      assert.match(read.text, /Echo\s+Say something\./);
      assert.deepEqual(read.controls.map((c) => [c.n, c.kind, c.type, c.name]), [[0, "input", "text", "Message"], [1, "button", "submit", "Send"], [2, "input", "password", "Key"], [3, "button", "submit", "Remove me"]]);
      assert.deepEqual(read.controls.map((c) => c.value), ["", undefined, undefined, undefined], "a field's value is given; a password's never is");

      // Typed text is the field's value and its script hears it; the press runs the page's own handler.
      assert.deepEqual(await ask('drive.type(0, "hello there")'), { typed: 0 });
      assert.deepEqual(await ask("drive.press(1)"), { pressed: 1 });
      const after = await ask("drive.read()");
      assert.match(after.text, /You said: hello there \(1 input events\)/);
      assert.equal(after.controls[0].value, "hello there");

      // Refused by the page itself: a password field, a control that takes no text, a control that has gone.
      assert.deepEqual(await ask('drive.type(2, "a secret")'), { refused: "view.refused", why: "a password field is not typed into" });
      assert.deepEqual(await ask('drive.type(1, "x")'), { refused: "view.refused", why: "that control takes no text" });
      await ask("drive.press(3)");
      assert.deepEqual(await ask("drive.press(3)"), { refused: "view.refused", why: "no such control: read the page again" });
      assert.deepEqual(await ask("drive.press(99)"), { refused: "view.refused", why: "no such control: read the page again" });
      assert.equal((await ask("drive.read()")).controls.length, 3, "a new read has what is there now");

      // A frame with no View in it does not answer, and the driver says so in its own time.
      assert.deepEqual(await ask("none.read()"), { refused: "view.silent", why: "the app's View did not answer" });
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });
}
