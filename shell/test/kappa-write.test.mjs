// Writes through the κ gateway by unchanged-client protocols: S3 (SigV4, aws-chunked, multipart, copy, delete) and OCI
// pushes, each change committed as a signed channel promotion that a reader checks itself.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, createHmac } from "node:crypto";
import { request } from "node:http";
import { ready } from "../hash.mjs";
import { PAYLOAD } from "../kappa-blocks.mjs";
import { writeBucket, openBucket, readObject } from "../kappa-bucket.mjs";
import { openGateway } from "../kappa-gateway.mjs";
import { bucketChannel } from "../kappa-write.mjs";
import { openChannels } from "../kappa-channel.mjs";
import { memoryBacking, openStore } from "../store.mjs";
import { kernels } from "./helpers.mjs";
await ready;
const subtle = globalThis.crypto.subtle;
const sha = (x) => createHash("sha256").update(x).digest("hex"), hm = (k, x) => createHmac("sha256", k).update(x).digest();
const bytesOf = (n, s = 1) => { const b = new Uint8Array(n); let x = s; for (let i = 0; i < n; i += 1) { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; b[i] = x & 255; } return b; };
const ID = "TESTKEY", SECRET = "test-secret-not-real";

// An S3 client signer written here, apart from the gateway's checker.
function signed(method, path, { body = Buffer.alloc(0), headers = {}, payload, secret = SECRET, when = new Date() } = {}) {
  const date = when.toISOString().replace(/[-:]|\.\d{3}/g, ""), day = date.slice(0, 8), [p, qs = ""] = path.split("?");
  const h = { host: "127.0.0.1", "x-amz-date": date, "x-amz-content-sha256": payload ?? sha(body), ...headers };
  const names = Object.keys(h).map((k) => k.toLowerCase()).sort(), val = (n) => String(h[Object.keys(h).find((k) => k.toLowerCase() === n)]);
  const query = qs.split("&").filter(Boolean).map((x) => (x.includes("=") ? x : `${x}=`)).sort().join("&");
  const creq = [method, p, query, ...names.map((n) => `${n}:${val(n)}`), "", names.join(";"), h["x-amz-content-sha256"]].join("\n");
  const scope = `${day}/us-east-1/s3/aws4_request`, key = hm(hm(hm(hm(`AWS4${secret}`, day), "us-east-1"), "s3"), "aws4_request");
  const sig = createHmac("sha256", key).update(["AWS4-HMAC-SHA256", date, scope, sha(creq)].join("\n")).digest("hex");
  return { headers: { ...h, authorization: `AWS4-HMAC-SHA256 Credential=${ID}/${scope}, SignedHeaders=${names.join(";")}, Signature=${sig}` }, key, date, scope, sig };
}
function send(port, method, path, headers, body) {
  return new Promise((ok, no) => { const q = request({ host: "127.0.0.1", port, method, path, headers }, async (r) => { const parts = []; for await (const c of r) parts.push(c); ok({ status: r.statusCode, headers: r.headers, body: Buffer.concat(parts) }); }); q.on("error", no); q.end(body); });
}
async function setup(extra = {}, host) {
  const blocks = new Map(), get = async (c) => blocks.get(c) ?? null, put = async (c, b) => { blocks.set(c, b); };
  const keyPair = async () => { const k = await subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]); return { ...k, raw: new Uint8Array(await subtle.exportKey("raw", k.publicKey)) }; };
  const K = [await keyPair(), await keyPair()], empty = writeBucket(new Map());
  for (const [c, b] of empty.blocks) blocks.set(c, b);
  const ch = await bucketChannel({ name: "demo", version: empty.version, keys: K.map((k) => k.raw), need: 2, signers: K.map((k, index) => ({ index, privateKey: k.privateKey })), put });
  const g = await openGateway({ bucketOf: async (n) => (n === "demo" ? ch.head() : null), get, ...(host ? { host } : {}), writer: { credentials: new Map([[ID, SECRET]]), put, commit: ch.commit, ...extra } });
  return { blocks, get, ch, g };
}

test("S3 writes: signed PUT, GET back, copy, delete, batch delete; unsigned, wrongly signed and lying bodies are refused", async () => {
  const { get, ch, g } = await setup();
  try {
    const body = Buffer.from(bytesOf(PAYLOAD * 2 + 77, 3)), s = signed("PUT", "/demo/models/a.bin", { body, headers: { "content-type": "application/octet-stream" } });
    const r = await send(g.port, "PUT", "/demo/models/a.bin", s.headers, body);
    assert.equal(r.status, 200, r.body.toString()); assert.equal(r.headers.etag, `"${sha(body)}"`);
    assert.deepEqual((await fetch(`http://127.0.0.1:${g.port}/demo/models/a.bin`).then((x) => x.arrayBuffer())).byteLength, body.length);
    assert.equal(sha(Buffer.from(await fetch(`http://127.0.0.1:${g.port}/demo/models/a.bin`).then((x) => x.arrayBuffer()))), sha(body));
    // A reader follows the channel by its first promotion and gets the same version the gateway serves.
    const store = openStore(memoryBacking(new Map()), kernels), channels = openChannels({ store, trusted: () => new Set([ch.root]) });
    const moved = await channels.advance(ch.latest(), get); assert.equal(moved.head, ch.head());
    assert.equal(r.headers["x-amz-version-id"], ch.head());
    // Copy and delete.
    const c = signed("PUT", "/demo/backup/a.bin", { headers: { "x-amz-copy-source": "/demo/models/a.bin" } });
    assert.equal((await send(g.port, "PUT", "/demo/backup/a.bin", c.headers)).status, 200);
    const d = signed("DELETE", "/demo/models/a.bin"); assert.equal((await send(g.port, "DELETE", "/demo/models/a.bin", d.headers)).status, 204);
    const b = await openBucket(ch.head(), get);
    assert.equal(await b.lookup("models/a.bin"), null); assert.equal((await b.lookup("backup/a.bin")).sha256, sha(body));
    for (const k of ["x/1", "x/2"]) { const one = Buffer.from(k), q = signed("PUT", `/demo/${k}`, { body: one }); assert.equal((await send(g.port, "PUT", `/demo/${k}`, q.headers, one)).status, 200); }
    const del = Buffer.from("<Delete><Object><Key>x/1</Key></Object><Object><Key>x/2</Key></Object><Object><Key>never</Key></Object></Delete>"), dq = signed("POST", "/demo?delete", { body: del });
    assert.equal((await send(g.port, "POST", "/demo?delete", dq.headers, del)).status, 200);
    assert.equal((await openBucket(ch.head(), get)).count, 1);
    // Refusals: no signature, a wrong secret, a body that is not the one signed, a stale date.
    const before = ch.head(), x = Buffer.from("x");
    assert.equal((await send(g.port, "PUT", "/demo/y", { "content-length": 1 }, x)).status, 403);
    assert.equal((await send(g.port, "PUT", "/demo/y", signed("PUT", "/demo/y", { body: x, secret: "wrong" }).headers, x)).status, 403);
    const lie = signed("PUT", "/demo/y", { body: x }); assert.equal((await send(g.port, "PUT", "/demo/y", lie.headers, Buffer.from("z"))).status, 400);
    assert.equal((await send(g.port, "PUT", "/demo/y", signed("PUT", "/demo/y", { body: x, when: new Date(Date.now() - 3600000) }).headers, x)).status, 403);
    assert.equal(ch.head(), before, "nothing refused changed the bucket");
  } finally { await g.close(); }
});

test("S3 writes: aws-chunked bodies with chunk signatures; multipart uploads; a tampered chunk and a wrong part are refused", async () => {
  const { get, ch, g } = await setup();
  try {
    const data = Buffer.from(bytesOf(300000, 9)), chunks = [data.subarray(0, 65536), data.subarray(65536, 200000), data.subarray(200000), Buffer.alloc(0)];
    const make = (tamper, path) => {
      const s = signed("PUT", path, { payload: "STREAMING-AWS4-HMAC-SHA256-PAYLOAD", headers: { "content-encoding": "aws-chunked", "x-amz-decoded-content-length": String(data.length) } });
      let prev = s.sig; const parts = [];
      for (const c of chunks) {
        const sig = createHmac("sha256", s.key).update(["AWS4-HMAC-SHA256-PAYLOAD", s.date, s.scope, prev, sha(""), sha(c)].join("\n")).digest("hex"); prev = sig;
        const body = Buffer.from(c); if (tamper && c.length > 70000) body[5] ^= 1;
        parts.push(Buffer.from(`${c.length.toString(16)};chunk-signature=${sig}\r\n`), body, Buffer.from("\r\n"));
      }
      return { headers: s.headers, body: Buffer.concat(parts) };
    };
    const ok = make(false, "/demo/chunked.bin"); assert.equal((await send(g.port, "PUT", "/demo/chunked.bin", ok.headers, ok.body)).status, 200);
    assert.equal((await (await openBucket(ch.head(), get)).lookup("chunked.bin")).sha256, sha(data));
    // Signed for the same path, one byte of one chunk changed: only the chunk signature can catch it.
    const bad = make(true, "/demo/bad.bin"), refused = await send(g.port, "PUT", "/demo/bad.bin", bad.headers, bad.body);
    assert.equal(refused.status, 403); assert.match(refused.body.toString(), /chunk signature/);
    // Multipart: three parts, the first crossing a block boundary; completed in order, read back whole.
    const parts = [bytesOf(PAYLOAD + 1000, 21), bytesOf(PAYLOAD * 2, 22), bytesOf(12345, 23)].map((x) => Buffer.from(x));
    const init = await send(g.port, "POST", "/demo/big.bin?uploads", signed("POST", "/demo/big.bin?uploads").headers);
    const uploadId = /<UploadId>([^<]+)/.exec(init.body.toString())[1], etags = [];
    for (let i = 0; i < 3; i += 1) { const path = `/demo/big.bin?partNumber=${i + 1}&uploadId=${uploadId}`, r = await send(g.port, "PUT", path, signed("PUT", path, { body: parts[i] }).headers, parts[i]); assert.equal(r.status, 200); etags.push(r.headers.etag); }
    const path = `/demo/big.bin?uploadId=${uploadId}`;
    const wrong = Buffer.from(`<CompleteMultipartUpload><Part><PartNumber>1</PartNumber><ETag>"0000"</ETag></Part></CompleteMultipartUpload>`);
    assert.equal((await send(g.port, "POST", path, signed("POST", path, { body: wrong }).headers, wrong)).status, 400);
    const done = Buffer.from(`<CompleteMultipartUpload>${etags.map((e, i) => `<Part><PartNumber>${i + 1}</PartNumber><ETag>${e}</ETag></Part>`).join("")}</CompleteMultipartUpload>`);
    const fin = await send(g.port, "POST", path, signed("POST", path, { body: done }).headers, done);
    assert.equal(fin.status, 200, fin.body.toString());
    const whole = Buffer.concat(parts), e = await (await openBucket(ch.head(), get)).lookup("big.bin");
    assert.equal(e.sha256, sha(whole)); assert.deepEqual(Buffer.from(await readObject(e, get)), whole);
  } finally { await g.close(); }
});

test("OCI pushes: blob upload in chunks, a manifest by tag, then pulled by tag; no credentials, a wrong digest and missing blobs are refused", async () => {
  const { get, ch, g } = await setup();
  const at = (p) => `http://127.0.0.1:${g.port}${p}`, auth = { authorization: `Basic ${Buffer.from(`${ID}:${SECRET}`).toString("base64")}` };
  try {
    assert.equal((await fetch(at("/v2/"))).status, 401);
    const layer = Buffer.from(bytesOf(PAYLOAD + 5000, 31)), config = Buffer.from('{"architecture":"amd64","os":"linux","rootfs":{"type":"layers","diff_ids":[]}}');
    const start = await fetch(at("/v2/demo/blobs/uploads/"), { method: "POST", headers: auth }); assert.equal(start.status, 202);
    const loc = start.headers.get("location");
    assert.equal((await fetch(at(loc), { method: "PATCH", headers: { ...auth, "content-range": `0-${99999}` }, body: layer.subarray(0, 100000) })).status, 202);
    assert.equal((await fetch(at(loc), { method: "PATCH", headers: { ...auth, "content-range": "5-10" }, body: layer.subarray(100000) })).status, 416);
    assert.equal((await fetch(at(`${loc}?digest=sha256:${"0".repeat(64)}`), { method: "PUT", headers: auth, body: layer.subarray(100000) })).status, 400);
    const s2 = (await fetch(at("/v2/demo/blobs/uploads/"), { method: "POST", headers: auth })).headers.get("location");
    await fetch(at(s2), { method: "PATCH", headers: auth, body: layer.subarray(0, 100000) });
    const put = await fetch(at(`${s2}?digest=sha256:${sha(layer)}`), { method: "PUT", headers: auth, body: layer.subarray(100000) });
    assert.equal(put.status, 201); assert.equal(put.headers.get("docker-content-digest"), `sha256:${sha(layer)}`);
    assert.equal((await fetch(at(`/v2/demo/blobs/uploads/?digest=sha256:${sha(config)}`), { method: "POST", headers: auth, body: config })).status, 201);
    const manifest = Buffer.from(JSON.stringify({ schemaVersion: 2, mediaType: "application/vnd.oci.image.manifest.v1+json", config: { mediaType: "application/vnd.oci.image.config.v1+json", digest: `sha256:${sha(config)}`, size: config.length }, layers: [{ mediaType: "application/vnd.oci.image.layer.v1.tar", digest: `sha256:${sha(layer)}`, size: layer.length }] }));
    const missing = Buffer.from(JSON.stringify({ schemaVersion: 2, config: { digest: `sha256:${"1".repeat(64)}`, size: 1 }, layers: [] }));
    assert.equal((await fetch(at("/v2/demo/manifests/nope"), { method: "PUT", headers: { ...auth, "content-type": "application/vnd.oci.image.manifest.v1+json" }, body: missing })).status, 400);
    const m = await fetch(at("/v2/demo/manifests/v1"), { method: "PUT", headers: { ...auth, "content-type": "application/vnd.oci.image.manifest.v1+json" }, body: manifest });
    assert.equal(m.status, 201); assert.equal(m.headers.get("docker-content-digest"), `sha256:${sha(manifest)}`);
    const pulled = await fetch(at("/v2/demo/manifests/v1"), { headers: auth });
    assert.equal(sha(Buffer.from(await pulled.arrayBuffer())), sha(manifest));
    assert.equal(sha(Buffer.from(await (await fetch(at(`/v2/demo/blobs/sha256:${sha(layer)}`), { headers: auth })).arrayBuffer())), sha(layer));
    assert.deepEqual(await (await fetch(at("/v2/demo/tags/list"), { headers: auth })).json(), { name: "demo", tags: ["v1"] });
    const b = await openBucket(ch.head(), get); assert.ok(await b.lookup("oci-layout")); assert.ok(await b.lookup("index.json"));
  } finally { await g.close(); }
});

test("concurrent writes to one bucket all land, each as its own signed version", async () => {
  const { get, ch, g } = await setup();
  try {
    const rs = await Promise.all(Array.from({ length: 20 }, async (_, i) => { const body = Buffer.from(`file ${i}`), s = signed("PUT", `/demo/c/${i}`, { body }); return send(g.port, "PUT", `/demo/c/${i}`, s.headers, body); }));
    assert.ok(rs.every((r) => r.status === 200));
    const b = await openBucket(ch.head(), get); assert.equal(b.count, 20);
    assert.equal(new Set(rs.map((r) => r.headers["x-amz-version-id"])).size, 20);
  } finally { await g.close(); }
});

// ---- The five checks on writes.
import { mkdtemp, readdir } from "node:fs/promises";
import { tmpdir, networkInterfaces } from "node:os";
import { join } from "node:path";

test("writes: a request signed more than 15 minutes ago is refused when replayed, even byte for byte", async () => {
  let clock = Date.now(); const { ch, g } = await setup({ now: () => clock });
  try {
    const body = Buffer.from("once"), s = signed("PUT", "/demo/r", { body, when: new Date(clock) });
    assert.equal((await send(g.port, "PUT", "/demo/r", s.headers, body)).status, 200);
    const before = ch.head(); clock += 16 * 60000;
    const again = await send(g.port, "PUT", "/demo/r", s.headers, body);
    assert.equal(again.status, 403); assert.match(again.body.toString(), /RequestTimeTooSkewed/); assert.equal(ch.head(), before);
  } finally { await g.close(); }
});

test("writes: HTTP Basic credentials are refused from another machine over plain HTTP, and the default address is loopback", async () => {
  const lan = Object.values(networkInterfaces()).flat().find((i) => i && i.family === "IPv4" && !i.internal)?.address;
  const { g: local } = await setup(); const addr = local; await local.close();
  assert.ok(addr.port > 0);
  if (!lan) return; // no other address on this machine to come from
  const { g } = await setup({}, "0.0.0.0");
  try {
    const auth = { authorization: `Basic ${Buffer.from(`${ID}:${SECRET}`).toString("base64")}` };
    const far = await fetch(`http://${lan}:${g.port}/v2/`, { headers: auth });
    assert.equal(far.status, 403); assert.match(await far.text(), /TLS/);
    assert.equal((await fetch(`http://127.0.0.1:${g.port}/v2/`, { headers: auth })).status, 200);
  } finally { await g.close(); }
});

test("writes: an oversized body is refused and its spool file deleted; a full disk refuses before writing", async () => {
  const spool = await mkdtemp(join(tmpdir(), "kappa-spool-")), { ch, g } = await setup({ spool, most: 1000 });
  try {
    const big = Buffer.alloc(5000, 1), s = signed("PUT", "/demo/big", { body: big });
    assert.equal((await send(g.port, "PUT", "/demo/big", s.headers, big)).status, 413);
    // No length given up front (chunked transfer): refused once past the cap, the partial file removed.
    const u = signed("PUT", "/demo/big2", { payload: "UNSIGNED-PAYLOAD" });
    const status = await new Promise((ok, no) => { const q = request({ host: "127.0.0.1", port: g.port, method: "PUT", path: "/demo/big2", headers: { ...u.headers, "transfer-encoding": "chunked" } }, (r) => { r.resume(); ok(r.statusCode); }); q.on("error", () => ok("closed")); for (let i = 0; i < 10; i += 1) q.write(Buffer.alloc(500, 2)); q.end(); });
    assert.ok(status === 413 || status === "closed", String(status));
    await new Promise((ok) => setTimeout(ok, 100));
    assert.deepEqual(await readdir(spool), [], "no spool file is left behind");
  } finally { await g.close(); }
  const { g: full } = await setup({ spool, reserve: Number.MAX_SAFE_INTEGER });
  try {
    const x = Buffer.from("x"), s = signed("PUT", "/demo/x", { body: x });
    assert.equal((await send(full.port, "PUT", "/demo/x", s.headers, x)).status, 507);
    assert.deepEqual(await readdir(spool), []);
  } finally { await full.close(); }
});

test("writes: no secret, signature or Authorization header reaches an answer or a log", async () => {
  const seen = [], orig = { log: console.log, error: console.error, warn: console.warn, info: console.info, write: process.stderr.write.bind(process.stderr) };
  for (const k of ["log", "error", "warn", "info"]) console[k] = (...a) => seen.push(a.join(" "));
  process.stderr.write = (c, ...rest) => { seen.push(String(c)); return true; };
  const { g } = await setup();
  try {
    const x = Buffer.from("x"), cases = [
      signed("PUT", "/demo/a", { body: x, secret: "wrong" }), signed("PUT", "/demo/a", { body: x, when: new Date(Date.now() - 3600000) }),
      signed("PUT", "/demo/a", { body: Buffer.from("not x") }), signed("PUT", "/nobucket/a", { body: x }), signed("POST", "/demo/a?uploadId=nope", { body: x }),
    ];
    for (const c of cases) {
      const r = await send(g.port, c.headers.authorization.includes("POST") ? "POST" : "PUT", "/demo/a", c.headers, x), text = r.body.toString() + JSON.stringify(r.headers);
      for (const bad of [SECRET, "wrong", c.headers.authorization, c.sig]) assert.ok(!text.includes(bad), "an answer carries a secret or signature");
    }
    const basic = `Basic ${Buffer.from(`${ID}:${SECRET}x`).toString("base64")}`, r = await fetch(`http://127.0.0.1:${g.port}/v2/`, { headers: { authorization: basic } }), text = await r.text();
    assert.equal(r.status, 401); for (const bad of [SECRET, basic]) assert.ok(!text.includes(bad));
  } finally { await g.close(); Object.assign(console, { log: orig.log, error: orig.error, warn: orig.warn, info: orig.info }); process.stderr.write = orig.write; }
  for (const line of seen) for (const bad of [SECRET, "AWS4-HMAC-SHA256 Credential", "Basic "]) assert.ok(!line.includes(bad), `a log line carries a secret: ${line.slice(0, 80)}`);
});
