// The Hugging Face Hub bucket API over κ buckets: the calls huggingface_hub 1.17 makes for reading.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { ready } from "../hash.mjs";
import { writeBucket, putObject } from "../kappa-bucket.mjs";
import { PAYLOAD } from "../kappa-blocks.mjs";
import { openGateway } from "../kappa-gateway.mjs";
await ready;
const sha = (x) => createHash("sha256").update(x).digest("hex");

async function setup() {
  const blocks = new Map(), entries = new Map(), get = async (c) => blocks.get(c) ?? null;
  const add = (k, b) => { const { entry, blocks: bs } = putObject(b); for (const [c, x] of bs) blocks.set(c, x); entries.set(k, entry); };
  const big = new Uint8Array(PAYLOAD * 3 + 11).map((_, i) => (i * 7 + (i >> 9)) & 255);
  add("model.bin", big); add("config.json", Buffer.from("{}")); add("logs/a.txt", Buffer.from("a"));
  for (let i = 0; i < 2500; i += 1) add(`shards/${String(i).padStart(5, "0")}`, Buffer.from(String(i)));
  const v = writeBucket(entries); for (const [c, b] of v.blocks) blocks.set(c, b);
  const g = await openGateway({ get, bucketOf: async (n) => (n === "u/b" ? v.version : null), bucketsOf: async (ns) => (ns === "u" ? ["u/b"] : []) });
  return { g, big, at: (p) => `http://127.0.0.1:${g.port}${p}` };
}

test("Hub bucket API: info, namespace list, tree by level and in pages, paths-info, resolve with Range, not-found codes", async () => {
  const { g, big, at } = await setup();
  try {
    assert.deepEqual(await (await fetch(at("/api/buckets/u/b"))).json(), { id: "u/b", private: false, createdAt: "1970-01-01T00:00:00.000Z", size: big.length + 2 + 1 + [...Array(2500).keys()].reduce((n, i) => n + String(i).length, 0), totalFiles: 2503 });
    assert.deepEqual((await (await fetch(at("/api/buckets/u"))).json()).map((b) => b.id), ["u/b"]);
    const top = await (await fetch(at("/api/buckets/u/b/tree"))).json();
    assert.deepEqual(top.map((x) => [x.type, x.path]), [["directory", "logs"], ["directory", "shards"], ["file", "config.json"], ["file", "model.bin"]]);
    const file = top.find((x) => x.path === "model.bin"); assert.equal(file.sha256, sha(big)); assert.equal(file.xetHash, ""); assert.match(file.kappa, /^bafyr4/);
    // Recursive listing in pages, each linked by Link: rel="next" on the host asked.
    let url = at("/api/buckets/u/b/tree/shards?recursive=true"), seen = [], pages = 0;
    while (url) { const r = await fetch(url); seen.push(...(await r.json()).map((x) => x.path)); pages += 1; url = /<([^>]+)>; rel="next"/.exec(r.headers.get("link") ?? "")?.[1]; if (url) assert.ok(url.startsWith(`http://127.0.0.1:${g.port}/`)); }
    assert.equal(pages, 3); assert.equal(seen.length, 2500); assert.equal(new Set(seen).size, 2500); assert.deepEqual(seen, [...seen].sort());
    const info = await (await fetch(at("/api/buckets/u/b/paths-info"), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ paths: ["config.json", "nope", "logs/a.txt"] }) })).json();
    assert.deepEqual(info.map((x) => x.path), ["config.json", "logs/a.txt"]);
    assert.equal(sha(Buffer.from(await (await fetch(at("/buckets/u/b/resolve/model.bin"))).arrayBuffer())), sha(big));
    const part = await fetch(at("/buckets/u/b/resolve/model.bin"), { headers: { range: `bytes=${PAYLOAD - 5}-${PAYLOAD + 4}` } });
    assert.equal(part.status, 206); assert.deepEqual(new Uint8Array(await part.arrayBuffer()), big.subarray(PAYLOAD - 5, PAYLOAD + 5));
    const head = await fetch(at("/buckets/u/b/resolve/model.bin"), { method: "HEAD" }); assert.equal(head.headers.get("content-length"), String(big.length));
    const nob = await fetch(at("/api/buckets/u/none")); assert.equal(nob.status, 404); assert.equal(nob.headers.get("x-error-code"), "RepoNotFound");
    const noe = await fetch(at("/buckets/u/b/resolve/none")); assert.equal(noe.status, 404); assert.equal(noe.headers.get("x-error-code"), "EntryNotFound");
    assert.equal((await fetch(at("/api/buckets/u/b/tree/nowhere"))).headers.get("x-error-code"), "EntryNotFound");
    for (const [method, path] of [["POST", "/api/buckets/u/new"], ["PUT", "/api/buckets/u/b"], ["DELETE", "/api/buckets/u/b"], ["POST", "/api/buckets/u/b/batch"], ["PUT", "/api/buckets/u/b/settings"], ["POST", "/api/buckets/u/b/resource-group"], ["POST", "/api/buckets/u/b/lfs-files/duplicate"], ["GET", "/api/buckets/u/b/batch"], ["DELETE", "/buckets/u/b/resolve/config.json"]]) {
      const w = await fetch(at(path), { method, ...(method === "GET" || method === "DELETE" ? {} : { body: "{}" }) });
      assert.equal(w.status, 405, `${method} ${path}`); assert.equal(w.headers.get("x-error-code"), "MethodNotAllowed");
    }
    for (const path of ["events", "resource-group", "xet-read-token", "xet-write-token", "xet-read-token/main"]) {
      const u = await fetch(at(`/api/buckets/u/b/${path}`));
      assert.equal(u.status, 501, path); assert.equal(u.headers.get("x-error-code"), "NotImplemented");
    }
    // S3 paths are untouched.
    assert.equal((await fetch(at("/u?list-type=2"))).status, 404);
  } finally { await g.close(); }
});

test("a block no source holds: 502 before any header, never a 200 that breaks off; a later block lost ends the connection", async () => {
  const { blocksOf } = await import("../kappa-tree.mjs");
  const blocks = new Map(), entries = new Map(), hidden = new Set(), get = async (c) => (hidden.has(c) ? null : blocks.get(c) ?? null);
  const big = new Uint8Array(PAYLOAD * 3 + 11).map((_, i) => (i * 5 + (i >> 7)) & 255);
  const { entry, blocks: bs } = putObject(big); for (const [c, x] of bs) blocks.set(c, x); entries.set("model.bin", entry);
  const v = writeBucket(entries); for (const [c, b] of v.blocks) blocks.set(c, b);
  const chain = (await blocksOf(entry.list, get)).blocks; // in order, with offsets
  const g = await openGateway({ get, window: 1, bucketOf: async (n) => (n === "u/b" ? v.version : null) });
  const at = (p) => `http://127.0.0.1:${g.port}${p}`, url = at("/buckets/u/b/resolve/model.bin");
  try {
    // The first block lost: a whole read and a range inside it both answer 502 with an error code, and no bytes.
    hidden.add(chain[0].cid);
    for (const headers of [{}, { range: "bytes=0-99" }]) {
      const r = await fetch(url, { headers });
      assert.equal(r.status, 502); assert.equal(r.headers.get("x-error-code"), "SourceUnavailable"); await r.text();
    }
    // A range that starts in a block still held is served whole, since its first block is there.
    const tail = await fetch(url, { headers: { range: `bytes=${chain[3].offset}-${big.length - 1}` } });
    assert.equal(tail.status, 206); assert.equal(sha(Buffer.from(await tail.arrayBuffer())), sha(big.subarray(chain[3].offset)));
    // A block after the first window lost: headers are already out, so the connection ends and the body never completes.
    hidden.clear(); hidden.add(chain[2].cid);
    const r = await fetch(url); assert.equal(r.status, 200);
    await assert.rejects(r.arrayBuffer());
    // Nothing lost: the whole object, exactly.
    hidden.clear();
    assert.equal(sha(Buffer.from(await (await fetch(url)).arrayBuffer())), sha(big));
  } finally { await g.close(); }
});
