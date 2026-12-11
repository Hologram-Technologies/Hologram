// Block sources over an S3-compatible store and a kappa-registry: blocks kept under their CID, read back through
// openSources so only checked bytes return. The S3 server here checks each signature with its own code (node:crypto).
// The last test needs a real kappa-server (KAPPA_SERVER, as test/kappa-remote.test.mjs) and is skipped without one.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createServer as netServer } from "node:net";
import { createHash, createHmac } from "node:crypto";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ready } from "../hash.mjs";
import { toBlocks, fromBlocks } from "../kappa-blocks.mjs";
import { labelOfCid } from "../kappa-cid.mjs";
import { openSources } from "../kappa-sources.mjs";
import { s3Source, registrySource, signS3 } from "../kappa-providers.mjs";
await ready;

const data = new Uint8Array(600000).map((_, i) => (i * 29 + (i >> 8)) & 255);
const { root, blocks } = toBlocks(data), cids = [...blocks.keys()];
const KEY = "AKIDEXAMPLE", SECRET = "wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY";
const sha = (x) => createHash("sha256").update(x).digest("hex"), mac = (k, x) => createHmac("sha256", k).update(x).digest();
const listen = async (srv) => { await new Promise((ok) => srv.listen(0, "127.0.0.1", ok)); return `http://127.0.0.1:${srv.address().port}`; };

// An S3 store, path style, that refuses any request whose Signature Version 4 it cannot reproduce.
function s3Server({ open = false } = {}) {
  const held = new Map(); let refused = 0;
  const srv = createServer(async (q, r) => {
    const parts = []; for await (const c of q) parts.push(c); const body = Buffer.concat(parts);
    if (!open) {
      const m = /^AWS4-HMAC-SHA256 Credential=([^/]+)\/(\d{8})\/([^/]+)\/s3\/aws4_request, SignedHeaders=([a-z0-9;-]+), Signature=([0-9a-f]{64})$/.exec(q.headers.authorization ?? "");
      const ok = m && m[1] === KEY && q.headers["x-amz-content-sha256"] === sha(body) && (() => {
        const [, , day, region, signed, signature] = m, url = new URL(q.url, "http://x");
        const canonical = [q.method, url.pathname, url.search.slice(1), ...signed.split(";").map((h) => `${h}:${q.headers[h]}`), "", signed, sha(body)].join("\n");
        const key = mac(mac(mac(mac(`AWS4${SECRET}`, day), region), "s3"), "aws4_request");
        return mac(key, ["AWS4-HMAC-SHA256", q.headers["x-amz-date"], `${day}/${region}/s3/aws4_request`, sha(canonical)].join("\n")).toString("hex") === signature;
      })();
      if (!ok) { refused += 1; r.writeHead(403).end("<Error><Code>SignatureDoesNotMatch</Code></Error>"); return; }
    }
    const key = decodeURIComponent(new URL(q.url, "http://x").pathname);
    if (q.method === "PUT") { held.set(key, body); r.writeHead(200).end(); return; }
    const b = held.get(key); if (!b) { r.writeHead(404).end("<Error><Code>NoSuchKey</Code></Error>"); return; }
    r.writeHead(200).end(b);
  });
  return { srv, held, refused: () => refused };
}

test("signS3 forms the date, the payload hash and the authorization header", async () => {
  const h = await signS3({ method: "GET", url: "https://examplebucket.s3.amazonaws.com/test.txt", accessKeyId: "AKIAIOSFODNN7EXAMPLE", secretAccessKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY", region: "us-east-1", now: new Date("2013-05-24T00:00:00Z") });
  assert.equal(h["x-amz-date"], "20130524T000000Z");
  assert.equal(h["x-amz-content-sha256"], "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
  // The signature itself is checked by the server in the next test, which reproduces it with node:crypto.
  assert.match(h.authorization, /^AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE\/20130524\/us-east-1\/s3\/aws4_request, SignedHeaders=host;x-amz-content-sha256;x-amz-date, Signature=[0-9a-f]{64}$/);
});

test("an S3 store: blocks put under their CID come back through openSources; a wrong key is refused by the store", async () => {
  const s = s3Server(), endpoint = await listen(s.srv);
  try {
    const src = s3Source("s3", { endpoint, bucket: "kappa", prefix: "blocks/", accessKeyId: KEY, secretAccessKey: SECRET });
    for (const [c, b] of blocks) await src.put(c, b);
    assert.equal(s.held.size, blocks.size); assert.ok(s.held.has(`/kappa/blocks/${cids[0]}`)); assert.equal(s.refused(), 0);
    const get = openSources([src]).get;
    assert.deepEqual(await fromBlocks(root, get), data);
    assert.equal(await src.get(toBlocks(new Uint8Array(3)).root), null, "a block not held is null");
    const bad = s3Source("bad", { endpoint, bucket: "kappa", prefix: "blocks/", accessKeyId: KEY, secretAccessKey: "not the secret" });
    await assert.rejects(bad.get(cids[0]), (e) => e.code === "providers.s3" && e.status === 403);
    assert.equal(await openSources([bad], { hedge: 5 }).get(cids[0]), null, "an error is a miss to openSources");
    await assert.rejects(src.get("not-a-cid"), "a name that is not a CID is never sent");
  } finally { s.srv.close(); }
});

test("an S3 store that swaps a block for other bytes is struck; a public bucket is read unsigned and has no put", async () => {
  const s = s3Server({ open: true }), endpoint = await listen(s.srv);
  try {
    for (const [c, b] of blocks) s.held.set(`/pub/${c}`, Buffer.from(b));
    const src = s3Source("public", { endpoint, bucket: "pub" });
    assert.equal(src.put, undefined);
    assert.deepEqual(await fromBlocks(root, openSources([src]).get), data);
    s.held.set(`/pub/${cids[1]}`, Buffer.from("other bytes"));
    const o = openSources([src, registrySource("reg", { base: endpoint, namespace: "n" }), { name: "mine", get: async () => null }], { hedge: 5 });
    assert.deepEqual(o.sources(), [{ name: "public", kind: "s3", struck: false }, { name: "reg", kind: "kappa-registry", struck: false }, { name: "mine", kind: "other", struck: false }]);
    assert.equal(await o.get(cids[1]), null); assert.deepEqual(o.struck(), ["public"]);
    assert.equal(o.sources()[0].struck, true);
  } finally { s.srv.close(); }
});

test("a registry source asks for the block's blake3 label, sends its token, and gives null for 404", async () => {
  const seen = [], held = new Map();
  const srv = createServer(async (q, r) => {
    const parts = []; for await (const c of q) parts.push(c);
    seen.push([q.method, q.url, q.headers.authorization ?? ""]);
    if (q.method === "PUT") { held.set(q.url, Buffer.concat(parts)); r.writeHead(201).end(); return; }
    const b = held.get(q.url); if (!b) { r.writeHead(404).end(); return; } r.writeHead(200).end(b);
  });
  const base = await listen(srv);
  try {
    const src = registrySource("reg", { base, namespace: "team/blocks", token: "t0ken" });
    await src.put(cids[0], blocks.get(cids[0]));
    assert.deepEqual(seen[0], ["PUT", `/v2/team/blocks/blobs/${labelOfCid(cids[0]).label}`, "Bearer t0ken"]);
    assert.deepEqual(await openSources([src]).get(cids[0]), blocks.get(cids[0]));
    assert.equal(await src.get(cids[1]), null);
    assert.throws(() => registrySource("x", { base, namespace: "Not A Namespace" }), (e) => e.code === "providers.registry");
  } finally { srv.close(); }
});

const binary = process.env.KAPPA_SERVER ?? null;
test("a real kappa-registry holds an object's blocks and gives them back", { skip: binary ? false : "KAPPA_SERVER is not set (the path of a kappa-server binary)" }, async () => {
  const port = await new Promise((done) => { const probe = netServer().listen(0, "127.0.0.1", () => { const { port: p } = probe.address(); probe.close(() => done(p)); }); });
  const dir = mkdtempSync(join(tmpdir(), "kappa-providers-")), base = `http://127.0.0.1:${port}`;
  const server = spawn(binary, [], { env: { ...process.env, KAPPA_LISTEN_ADDR: `127.0.0.1:${port}`, KAPPA_STORE_ROOT: dir }, stdio: ["ignore", "ignore", "pipe"] });
  let log = ""; server.stderr.on("data", (c) => { log += c; });
  try {
    for (const started = Date.now(); ;) {
      try { if ((await fetch(`${base}/v2/`)).status < 500) break; } catch { /* not yet */ }
      if (server.exitCode !== null || Date.now() - started > 30000) throw new Error(`kappa-server did not start: ${log.slice(-2000)}`);
      await new Promise((done) => setTimeout(done, 100));
    }
    const src = registrySource("registry", { base, namespace: "si/blocks" });
    for (const [c, b] of blocks) await src.put(c, b);
    assert.deepEqual(await fromBlocks(root, openSources([src]).get), data);
    assert.equal(await src.get(toBlocks(new Uint8Array(5)).root), null);
  } finally { server.kill(); rmSync(dir, { recursive: true, force: true }); }
});
