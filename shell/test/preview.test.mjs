// The preview hosts held to the pins: preview/manifest.mjs and the Worker's copy (worker/files.mjs) are what
// preview/build.mjs writes from preview/site as it stands, and both hosts (the Cloudflare Worker, run here as its fetch
// handler, and preview/serve.mjs) answer every address with exactly the pinned bytes: each file at its path, the
// fallback page (404) anywhere else, nothing for a method but GET and HEAD, and every file readable by any origin, so
// a Holospace tab can check a zone before it uses it. test/preview.browser.test.mjs runs a preview through them.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { MANIFEST } from "../preview/manifest.mjs";
import { servePreview } from "../preview/serve.mjs";
import worker from "../preview/worker/worker.mjs";

const sha256 = (bytes) => createHash("sha256").update(Buffer.from(bytes)).digest("hex");
const PATHS = [...Object.keys(MANIFEST), "/", "/src/main.tsx", "/__holospace/other.js", "/__holospace-sw.js?v=2"];
// A pinned file at its own path; the fallback page anywhere else, 200 at the root and 404 elsewhere.
const expected = (path) => { const p = path.split("?")[0]; return Object.hasOwn(MANIFEST, p) ? [p, 200] : ["/index.html", p === "/" ? 200 : 404]; };

test("the pins are up to date with preview/site", () => {
  execFileSync(process.execPath, [fileURLToPath(new URL("../preview/build.mjs", import.meta.url)), "--check"], { stdio: "pipe" });
});

for (const [name, get] of [
  ["the Cloudflare Worker", async (path, method = "GET") => worker.fetch(new Request(`https://abc--3000.preview.test${path}`, { method }))],
  ["preview/serve.mjs", null],
]) {
  test(`${name} serves the pinned bytes at every address, and nothing else`, async () => {
    let host = null;
    const fetchFrom = get ?? (async (path, method = "GET") => { host ??= await servePreview({ port: 0 }); return fetch(`http://127.0.0.1:${host.port}${path}`, { method, headers: { host: `abc--3000.${host.zone}` } }); });
    try {
      for (const path of PATHS) {
        const [file, status] = expected(path);
        const response = await fetchFrom(path);
        assert.equal(response.status, status, path);
        assert.equal(sha256(await response.arrayBuffer()), MANIFEST[file].sha256, `${path} is ${file}, byte for byte`);
        assert.equal(response.headers.get("access-control-allow-origin"), "*", path);
        assert.equal(response.headers.get("x-content-type-options"), "nosniff");
      }
      assert.equal((await fetchFrom("/__holospace-sw.js")).headers.get("cache-control"), "no-cache", "the service worker is checked for a new version every time");
      assert.equal((await fetchFrom("/x", "POST")).status, 405);
      const head = await fetchFrom("/__holospace/relay.html", "HEAD");
      assert.equal(head.status, 200);
      assert.equal((await head.arrayBuffer()).byteLength, 0);
    } finally { host?.server.close(); }
  });
}
