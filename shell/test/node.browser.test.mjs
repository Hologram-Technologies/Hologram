// Node in the tab, in Chromium, Firefox and WebKit, through @holospace/api, under the shell page's own Content
// Security Policy: a CommonJS program and an ES module program (blob: modules there, which a test in Node cannot
// reach), each with what test/node.test.mjs and test/esm.test.mjs hold to Node, and a write that reaches the tree.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "node:test";

const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = await import(pathToFileURL(moduleAt).href);
const root = fileURLToPath(new URL("../", import.meta.url));
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".wasm": "application/wasm" };
const policy = /<meta http-equiv="Content-Security-Policy" content="[^"]+">/.exec(await readFile(join(root, "index.html"), "utf8"))[0];
const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, "http://localhost").pathname;
    if (pathname === "/node.html") { response.setHeader("content-type", types[".html"]); return response.end(`<!doctype html>${policy}<meta charset="utf-8"><title>node</title>`); }
    const path = resolve(root, "." + pathname);
    assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
    response.setHeader("content-type", types[extname(path)] ?? "application/octet-stream");
    response.end(await readFile(path));
  } catch { response.writeHead(404).end(); }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
test.after(() => server.close());

for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: node runs CommonJS and ES modules in the tab, as Node does`, async (t) => {
    const browser = await playwright[name].launch();
    try {
      const page = await browser.newPage();
      const errors = [];
      page.on("pageerror", (error) => errors.push(String(error)));
      await page.goto(`http://127.0.0.1:${server.address().port}/node.html`);
      const out = await page.evaluate(async () => {
        const { WebContainer } = await import("./api.mjs");
        const c = await WebContainer.boot();
        await c.mount({
          "cjs.js": { file: { contents: `const { join } = require("path").posix; const { Transform } = require("stream"); require("fs").writeFileSync("made.txt", "by node"); const t = new Transform({ transform(c, _e, cb) { cb(null, c.toString().toUpperCase()); } }); t.on("data", (d) => console.log(join("a", "b"), d.toString())); t.end("stream");` } },
          "main.mjs": { file: { contents: `import greet, { twice } from "./lib.mjs"; import cjs from "./counter.cjs"; import { posix } from "node:path"; const lazy = await import("./lazy.mjs"); console.log(greet("tab"), twice(21), cjs.count, posix.basename("/x/y.js"), lazy.default, import.meta.url.endsWith("/main.mjs"));` } },
          "lib.mjs": { file: { contents: `export const twice = (x) => x * 2; export default (who) => "hello " + who;` } },
          "counter.cjs": { file: { contents: `exports.count = 3;` } },
          "lazy.mjs": { file: { contents: `export default "lazy";` } },
          "parent.js": { file: { contents: `const { execFile } = require("child_process"); execFile("node", ["kid.js", "hi"], (e, out) => console.log("parent got", out.trim(), require("fs").readFileSync("kid.txt", "utf8")));` } },
          "kid.js": { file: { contents: `require("fs").writeFileSync("kid.txt", "from the kid"); console.log("kid says", process.argv[2]);` } },
        });
        const run = async (args) => { const p = await c.spawn("node", args); let text = ""; await p.output.pipeTo(new WritableStream({ write(d) { text += d; } })); return [await p.exit, text]; };
        const started = performance.now();
        const cjs = await run(["cjs.js"]);
        const first = performance.now() - started;
        const esm = await run(["main.mjs"]);
        const family = await run(["parent.js"]);
        const made = await c.fs.readFile("made.txt", "utf-8");
        c.teardown();
        return { cjs, esm, family, made, first };
      });
      t.diagnostic(`${name}: first node run ${Math.round(out.first)} ms (the runtime kernel opened on the way)`);
      assert.deepEqual(out.cjs, [0, "a/b STREAM\r\n"]);
      assert.deepEqual(out.esm, [0, "hello tab 42 3 y.js lazy true\r\n"]);
      assert.equal(out.made, "by node");
      assert.deepEqual(out.family, [0, "parent got kid says hi from the kid\r\n"], "a child process in a worker of its own; the parent reads what it wrote");
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });
}
