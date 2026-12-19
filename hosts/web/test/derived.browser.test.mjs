// Derived artifacts by content address (derived.mjs) in Chromium, Firefox and WebKit: a value and its blobs come
// back after a reload; a record edited in storage, a blob edited in storage, and a record sealed under another key
// are each refused, counted and dropped, never returned. Playwright is taken from the global install.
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
const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, "http://localhost").pathname;
    if (pathname === "/derived-test.html") { response.setHeader("content-type", "text/html"); return response.end("<!doctype html><meta charset=\"utf-8\"><title>derived</title>"); }
    const path = resolve(root, "." + pathname);
    assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
    response.setHeader("content-type", { ".mjs": "text/javascript", ".js": "text/javascript", ".wasm": "application/wasm" }[extname(path)] ?? "application/octet-stream");
    response.end(await readFile(path));
  } catch { response.writeHead(404).end(); }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const url = `http://127.0.0.1:${server.address().port}/derived-test.html`;
test.after(() => server.close());

const edit = async ({ target, name, field, change }) => {
  const db = await new Promise((ok, no) => { const r = indexedDB.open("holospace-derived", 1); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  await new Promise((ok, no) => {
    const tx = db.transaction(target, "readwrite");
    const store = tx.objectStore(target);
    const cursor = store.openCursor();
    cursor.onsuccess = () => { const c = cursor.result; if (!c) return; const v = c.value; if (target === "blobs") { const copy = v.slice(); copy[0] ^= 1; c.update(copy); } else { c.update({ ...v, value: { ...v.value, [field]: change } }); } c.continue(); };
    tx.oncomplete = ok; tx.onerror = () => no(tx.error);
  });
  db.close();
  return name;
};

for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: derived artifacts are kept across a reload, and an edited record or blob, or another key's seal, is refused`, async () => {
    const browser = await playwright[name].launch();
    try {
      const page = await browser.newPage();
      await page.goto(url);
      const put = await page.evaluate(async () => {
        const { derivedCache } = await import("./derived.mjs");
        const { receiptKey } = await import("./receipt.mjs");
        const cache = derivedCache({ key: await receiptKey() });
        await cache.put("test", ["blake3:aa", "plain"], { js: "export {}", n: 1 }, [["core.wasm", new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0])]]);
        const got = await cache.get("test", ["blake3:aa", "plain"]);
        return { enabled: cache.enabled, value: got.value, blob: [...got.blobs[0][1]], other: await cache.get("test", ["blake3:bb", "plain"]) };
      });
      assert.deepEqual(put, { enabled: true, value: { js: "export {}", n: 1 }, blob: [0, 97, 115, 109, 1, 0, 0, 0], other: null });
      await page.reload();
      const kept = await page.evaluate(async () => {
        const { derivedCache } = await import("./derived.mjs");
        const { receiptKey } = await import("./receipt.mjs");
        const cache = derivedCache({ key: await receiptKey() });
        const got = await cache.get("test", ["blake3:aa", "plain"]);
        return { value: got?.value ?? null, stats: cache.stats };
      });
      assert.deepEqual(kept, { value: { js: "export {}", n: 1 }, stats: { hits: 1, misses: 0, refused: 0, kept: 0 } }, "kept across a reload");
      for (const [target, label] of [["records", "an edited record"], ["blobs", "an edited blob"]]) {
        await page.evaluate(async () => {
          const { derivedCache } = await import("./derived.mjs");
          const { receiptKey } = await import("./receipt.mjs");
          await derivedCache({ key: await receiptKey() }).put("test", ["blake3:aa", "plain"], { js: "export {}", n: 1 }, [["core.wasm", new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0])]]);
        });
        await page.evaluate(edit, { target, name: label, field: "js", change: "globalThis.planted = 1" });
        const after = await page.evaluate(async () => {
          const { derivedCache } = await import("./derived.mjs");
          const { receiptKey } = await import("./receipt.mjs");
          const cache = derivedCache({ key: await receiptKey() });
          return { got: await cache.get("test", ["blake3:aa", "plain"]), stats: cache.stats, again: await cache.get("test", ["blake3:aa", "plain"]) };
        });
        assert.deepEqual(after, { got: null, stats: { hits: 0, misses: 1, refused: 1, kept: 0 }, again: null }, `${label} is refused, then gone`);
      }
      const foreign = await page.evaluate(async () => {
        const { derivedCache } = await import("./derived.mjs");
        const { receiptKey, newReceiptKey } = await import("./receipt.mjs");
        await derivedCache({ key: await newReceiptKey() }).put("test", ["blake3:cc", "plain"], { js: "x" }, []);
        const cache = derivedCache({ key: await receiptKey() });
        return { got: await cache.get("test", ["blake3:cc", "plain"]), refused: cache.stats.refused };
      });
      assert.deepEqual(foreign, { got: null, refused: 1 }, "a record sealed under another key is refused");
    } finally {
      await browser.close();
    }
  });
}
