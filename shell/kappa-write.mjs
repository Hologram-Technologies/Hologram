// κ gateway writes: unchanged S3 and OCI clients add, copy and delete objects in κ buckets (kappa-bucket.mjs).
//   S3:   PUT object (whole, or aws-chunked with or without chunk signatures), PUT with x-amz-copy-source,
//         multipart (POST ?uploads, PUT ?partNumber&uploadId, POST ?uploadId, DELETE ?uploadId),
//         DELETE object, POST ?delete (many keys). Every request is checked by AWS Signature Version 4.
//   OCI:  blob uploads (POST, PATCH, PUT ?digest, monolithic POST ?digest), manifest PUT by tag or digest, with HTTP
//         Basic credentials; the bucket holds them as an OCI image layout (index.json, blobs/sha256/<hex>).
// Bodies are spooled to disk and cut into blocks by kappa-tree.mjs's toTreeStreaming, so no object is held in memory.
// Every block goes to writer.put(cid, bytes). Each change is one bucket edit (editBucket), made one at a time per
// bucket, and a new version is current only when writer.commit(name, from, to) accepts it: for example a channel
// (kappa-channel.mjs) promotion signed k of n, which readers check themselves. The gateway is trusted by nobody.
import { createHash, createHmac, timingSafeEqual, randomUUID } from "node:crypto";
import { createWriteStream } from "node:fs";
import { open, mkdir, rm, statfs } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { toTreeStreaming } from "./kappa-tree.mjs";
import { openBucket, editBucket, readObject } from "./kappa-bucket.mjs";
import { promote } from "./kappa-channel.mjs";

const sha = (x) => createHash("sha256").update(x).digest("hex"), EMPTY = sha("");
const hmac = (k, x) => createHmac("sha256", k).update(x).digest();
// Secrets and signatures are compared in constant time: both sides hashed to 32 bytes, then timingSafeEqual.
const same = (a, b) => timingSafeEqual(createHash("sha256").update(String(a)).digest(), createHash("sha256").update(String(b)).digest());
const enc3986 = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
const fail = (status, code, message) => { throw Object.assign(new Error(message), { status, code }); };

/**
 * Checks an S3 request's AWS Signature Version 4 Authorization header against `credentials` (Map access key -> secret).
 * Gives { id, date, scope, key (the signing key), signature, payload (x-amz-content-sha256) }; throws a 403 otherwise.
 */
export function checkSigV4(q, credentials, now = Date.now()) {
  const m = /^AWS4-HMAC-SHA256 Credential=([^/]+)\/(\d{8})\/([^/]+)\/s3\/aws4_request, ?SignedHeaders=([a-z0-9;.-]+), ?Signature=([0-9a-f]{64})$/.exec(q.headers.authorization ?? "");
  if (!m) fail(403, "AccessDenied", "a write needs an AWS Signature Version 4 Authorization header");
  const [, id, day, region, signedHeaders, signature] = m, secret = credentials.get(id);
  if (!secret) fail(403, "InvalidAccessKeyId", "unknown access key");
  const date = q.headers["x-amz-date"] ?? "", payload = q.headers["x-amz-content-sha256"];
  const t = Date.parse(date.replace(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/, "$1-$2-$3T$4:$5:$6Z"));
  if (!/^\d{8}T\d{6}Z$/.test(date) || date.slice(0, 8) !== day || !(Math.abs(now - t) <= 15 * 60000)) fail(403, "RequestTimeTooSkewed", "x-amz-date is missing or more than 15 minutes off");
  if (!payload) fail(400, "InvalidRequest", "x-amz-content-sha256 is required");
  const names = signedHeaders.split(";");
  if (!names.includes("host") || !names.includes("x-amz-date") || !names.includes("x-amz-content-sha256")) fail(403, "AccessDenied", "host, x-amz-date and x-amz-content-sha256 must be signed");
  const [rawPath, rawQuery = ""] = q.url.split("?");
  const path = rawPath.split("/").map((s) => enc3986(decodeURIComponent(s))).join("/");
  const query = rawQuery.split("&").filter(Boolean).map((p) => { const i = p.indexOf("="), k = i < 0 ? p : p.slice(0, i), v = i < 0 ? "" : p.slice(i + 1); return [enc3986(decodeURIComponent(k)), enc3986(decodeURIComponent(v))]; })
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0)).map(([k, v]) => `${k}=${v}`).join("&");
  const headers = names.map((n) => `${n}:${String(q.headers[n] ?? "").trim().replace(/\s+/g, " ")}`);
  const canonical = [q.method, path, query, ...headers, "", signedHeaders, payload].join("\n");
  const scope = `${day}/${region}/s3/aws4_request`, key = hmac(hmac(hmac(hmac(`AWS4${secret}`, day), region), "s3"), "aws4_request");
  if (!same(createHmac("sha256", key).update(["AWS4-HMAC-SHA256", date, scope, sha(canonical)].join("\n")).digest("hex"), signature)) fail(403, "SignatureDoesNotMatch", "the request signature does not match");
  return { id, date, scope, key, signature, payload };
}

// The body's bytes as they arrive: plain, or aws-chunked (each chunk's signature checked when the payload is signed).
async function* bodyOf(q, auth) {
  const mode = auth?.payload ?? "";
  if (!mode.startsWith("STREAMING-")) { for await (const c of q) yield c; return; }
  const signed = mode.startsWith("STREAMING-AWS4-HMAC-SHA256-PAYLOAD");
  let buf = Buffer.alloc(0), prev = auth.signature;
  const it = q[Symbol.asyncIterator]();
  const more = async () => { const r = await it.next(); if (r.done) fail(400, "IncompleteBody", "the aws-chunked body ended early"); buf = buf.length ? Buffer.concat([buf, r.value]) : r.value; };
  for (;;) {
    let eol; while ((eol = buf.indexOf("\r\n")) < 0) await more();
    const line = buf.subarray(0, eol).toString(); buf = buf.subarray(eol + 2);
    const [hex, ...ext] = line.split(";"), size = parseInt(hex, 16);
    if (!/^[0-9a-fA-F]+$/.test(hex) || size > 64 << 20) fail(400, "InvalidRequest", "bad aws-chunked chunk header");
    while (buf.length < size + (size ? 2 : 0)) await more();
    const data = buf.subarray(0, size); buf = buf.subarray(size + (size ? 2 : 0));
    if (signed) {
      const sig = ext.map((e) => /^chunk-signature=([0-9a-f]{64})$/.exec(e)?.[1]).find(Boolean) ?? "";
      const want = createHmac("sha256", auth.key).update(["AWS4-HMAC-SHA256-PAYLOAD", auth.date, auth.scope, prev, EMPTY, sha(data)].join("\n")).digest("hex");
      if (!same(sig, want)) fail(403, "SignatureDoesNotMatch", "an aws-chunked chunk signature does not match");
      prev = sig;
    }
    if (!size) { for (;;) { const r = await it.next(); if (r.done) break; } return; } // trailers (checksums) are not needed: the body's own hash is checked
    yield data;
  }
}

// Spools a body to a file, hashing it: gives { file, size, sha256, md5 }. A signed hex payload hash must match.
// Free bytes on the spool's disk must stay above `reserve`; checked before and every 64 MiB.
async function roomFor(dir, bytes, reserve) {
  const s = await statfs(dir), free = Number(s.bavail) * Number(s.bsize);
  if (free - bytes < reserve) fail(507, "InsufficientStorage", "the gateway's disk is too full to take this upload");
}
async function spool(q, auth, dir, { most = 5 * 2 ** 30, reserve = 2 ** 30, append = null } = {}) {
  const declared = Number(q.headers["x-amz-decoded-content-length"] ?? q.headers["content-length"] ?? 0);
  if (declared + (append?.size ?? 0) > most) { q.resume(); fail(413, "EntityTooLarge", "the body is larger than this gateway takes in one request"); }
  await roomFor(dir, declared, reserve);
  const file = append?.file ?? join(dir, randomUUID()), out = createWriteStream(file, { flags: append ? "a" : "w" });
  let ok = false, checked = 0;
  const h = append?.hash ?? createHash("sha256"), m = createHash("md5"), whole = createHash("sha256"); let size = append?.size ?? 0;
  try {
    for await (const c of bodyOf(q, auth)) {
      size += c.length; if (size > most) fail(413, "EntityTooLarge", "the body is larger than this gateway takes in one request");
      if (size - checked > 64 << 20) { checked = size; await roomFor(dir, 64 << 20, reserve); }
      h.update(c); m.update(c); whole.update(c);
      if (!out.write(c)) await new Promise((ok) => out.once("drain", ok));
    }
    ok = true;
  } finally { await new Promise((done) => out.end(done)); if (!ok && !append) await rm(file, { force: true }); }
  const own = whole.digest("hex");
  try {
    if (auth && /^[0-9a-f]{64}$/.test(auth.payload) && auth.payload !== own) fail(400, "XAmzContentSHA256Mismatch", "the body's SHA-256 is not the one signed");
    const md5 = q.headers["content-md5"]; if (md5 && md5 !== m.copy().digest("base64")) fail(400, "BadDigest", "Content-MD5 does not match");
    const c256 = q.headers["x-amz-checksum-sha256"]; if (c256 && !append && Buffer.from(own, "hex").toString("base64") !== c256) fail(400, "BadDigest", "x-amz-checksum-sha256 does not match");
  } catch (e) { if (!append) await rm(file, { force: true }); throw e; }
  return { file, size, hash: h, sha256: append ? null : own, md5: m.digest("hex") };
}

// An object made from spooled parts in order, block by block, never held whole: gives its bucket entry.
async function objectOf(parts, put, type) {
  const handles = await Promise.all(parts.map((p) => open(p.file, "r"))), starts = []; let total = 0;
  for (const p of parts) { starts.push(total); total += p.size; }
  try {
    const readRange = async (a, b) => {
      const out = new Uint8Array(b - a);
      for (let i = 0, at = a; at < b; i += 1) {
        if (starts[i] + parts[i].size <= at) continue;
        const from = at - starts[i], n = Math.min(b, starts[i] + parts[i].size) - at;
        await handles[i].read(out, at - a, n, from); at += n;
      }
      return out;
    };
    let sha256 = parts.length === 1 && parts[0].sha256;
    if (!sha256) { const h = createHash("sha256"); for (let at = 0; at < total; at += 8 << 20) h.update(await readRange(at, Math.min(total, at + (8 << 20)))); sha256 = h.digest("hex"); }
    const { root } = await toTreeStreaming(total, readRange, async (cid, bytes) => put(cid, bytes));
    return { list: root, size: total, sha256, ...(type ? { type } : {}) };
  } finally { await Promise.all(handles.map((h) => h.close())); }
}

const xml = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const unxml = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
const b64 = (hex) => Buffer.from(hex, "hex").toString("base64");
// Before refusing a request whose body is still arriving, read up to `most` more bytes of it, so the client is not
// reset mid-send and reads the refusal; past that the connection is closed after the answer.
async function drain(q, r, most = 8 << 20) {
  if (q.complete || q.readableEnded) return;
  let n = 0;
  try { for await (const c of q.iterator({ destroyOnReturn: false })) { n += c.length; if (n > most) { r.shouldKeepAlive = false; r.setHeader?.("connection", "close"); return; } } } catch {}
}
async function small(q, most = 4 << 20) { const parts = []; let n = 0; for await (const c of q) { n += c.length; if (n > most) fail(400, "EntityTooLarge", "this body is limited to 4 MiB"); parts.push(c); } return Buffer.concat(parts); }

/**
 * Write handling for openGateway. writer: { credentials: Map id -> secret, put(cid, bytes), commit(name, from, to)
 * -> boolean, spool? (a folder), most? (bytes per request) }. bucketOf(name) gives the current version; get(cid)
 * reads blocks (it must see what put stored).
 */
export function openWrites({ writer, bucketOf, get }) {
  const dir = writer.spool ?? join(tmpdir(), `kappa-gateway-${process.pid}`), ready = mkdir(dir, { recursive: true });
  const queues = new Map(), uploads = new Map(), sessions = new Map();
  const limits = { most: writer.most ?? 5 * 2 ** 30, reserve: writer.reserve ?? 2 ** 30 }, now = writer.now ?? Date.now;
  // OCI upload sessions and S3 multipart uploads left unfinished for a day are dropped with their spool files.
  const sweep = async () => { const old = now() - 86400000; for (const m of [sessions, uploads]) for (const [id, x] of m) if (x.at < old) { m.delete(id); for (const f of x.file ? [x.file] : [...(x.parts?.values() ?? [])].map((p) => p.file)) await rm(f, { force: true }); } };
  // HTTP Basic sends the secret itself, so it is taken only from this machine or over TLS (writer.tls: a TLS front).
  const local = (q) => /^(127\.|::1$|::ffff:127\.)/.test(q.socket.remoteAddress ?? "");
  const put = async (cid, bytes) => writer.put(cid, bytes);
  // One change at a time per bucket; opsOf(bucket) is asked again if another writer moved the bucket meanwhile.
  function change(name, opsOf) {
    const run = async () => {
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const from = await bucketOf(name); if (!from) fail(404, "NoSuchBucket", `no bucket ${name}`);
        const ops = await opsOf(await openBucket(from, get));
        if (!ops.length) return from;
        const e = await editBucket(from, ops, get);
        for (const [c, b] of e.blocks) await put(c, b);
        if (await writer.commit(name, from, e.version)) return e.version;
      }
      fail(409, "OperationAborted", "the bucket kept changing; try again");
    };
    const p = (queues.get(name) ?? Promise.resolve()).then(run, run); queues.set(name, p.catch(() => {})); return p;
  }
  const done = (r, status, headers = {}, body = "") => { r.writeHead(status, headers).end(body); };
  const s3err = (r, e) => done(r, e.status ?? 500, { "content-type": "application/xml" }, `<?xml version="1.0" encoding="UTF-8"?><Error><Code>${e.code ?? "InternalError"}</Code><Message>${xml(e.message)}</Message></Error>`);

  async function s3(q, r, name, key, url) {
    try {
      await ready; const auth = checkSigV4(q, writer.credentials, now()), p = url.searchParams;
      if (!key) {
        if (q.method === "POST" && p.has("delete")) {
          const body = (await small(q)).toString(), keys = [...body.matchAll(/<Key>([\s\S]*?)<\/Key>/g)].map((x) => unxml(x[1])), quiet = /<Quiet>true<\/Quiet>/.test(body);
          if (auth.payload !== "UNSIGNED-PAYLOAD" && auth.payload !== sha(body)) fail(400, "XAmzContentSHA256Mismatch", "the body's SHA-256 is not the one signed");
          const v = await change(name, async (b) => { const ops = []; for (const k of new Set(keys)) if (await b.lookup(k)) ops.push({ delete: k }); return ops; });
          return done(r, 200, { "content-type": "application/xml", "x-amz-version-id": v }, `<?xml version="1.0" encoding="UTF-8"?><DeleteResult>${quiet ? "" : keys.map((k) => `<Deleted><Key>${xml(k)}</Key></Deleted>`).join("")}</DeleteResult>`);
        }
        fail(501, "NotImplemented", "a bucket is made and removed through its channel, not through this gateway");
      }
      if (q.method === "POST" && p.has("uploads")) {
        await sweep(); const id = randomUUID(); uploads.set(id, { name, key, type: q.headers["content-type"], parts: new Map(), at: now() });
        return done(r, 200, { "content-type": "application/xml" }, `<?xml version="1.0" encoding="UTF-8"?><InitiateMultipartUploadResult><Bucket>${xml(name)}</Bucket><Key>${xml(key)}</Key><UploadId>${id}</UploadId></InitiateMultipartUploadResult>`);
      }
      if (p.has("uploadId")) {
        const u = uploads.get(p.get("uploadId"));
        if (!u || u.name !== name || u.key !== key) fail(404, "NoSuchUpload", "no such multipart upload");
        if (q.method === "PUT") {
          const n = Number(p.get("partNumber")); if (!Number.isInteger(n) || n < 1 || n > 10000) fail(400, "InvalidArgument", "partNumber is 1 to 10000");
          const old = u.parts.get(n); const part = await spool(q, auth, dir, limits); u.parts.set(n, part); if (old) await rm(old.file, { force: true });
          return done(r, 200, { etag: `"${part.md5}"` });
        }
        if (q.method === "DELETE") { uploads.delete(p.get("uploadId")); for (const x of u.parts.values()) await rm(x.file, { force: true }); return done(r, 204); }
        if (q.method === "POST") {
          const body = (await small(q)).toString(), listed = [...body.matchAll(/<Part>[\s\S]*?<PartNumber>(\d+)<\/PartNumber>[\s\S]*?<ETag>([\s\S]*?)<\/ETag>[\s\S]*?<\/Part>/g)].map((x) => [Number(x[1]), unxml(x[2]).replace(/"/g, "")]);
          if (!listed.length) fail(400, "MalformedXML", "CompleteMultipartUpload lists no parts");
          for (let i = 0; i < listed.length; i += 1) {
            const [n, etag] = listed[i], part = u.parts.get(n);
            if (!part || part.md5 !== etag) fail(400, "InvalidPart", `part ${n} was not uploaded with that ETag`);
            if (i && listed[i - 1][0] >= n) fail(400, "InvalidPartOrder", "parts are listed in increasing order");
          }
          const entry = await objectOf(listed.map(([n]) => u.parts.get(n)), put, u.type);
          const v = await change(name, async () => [{ put: key, entry }]);
          uploads.delete(p.get("uploadId")); for (const x of u.parts.values()) await rm(x.file, { force: true });
          return done(r, 200, { "content-type": "application/xml", "x-amz-version-id": v }, `<?xml version="1.0" encoding="UTF-8"?><CompleteMultipartUploadResult><Bucket>${xml(name)}</Bucket><Key>${xml(key)}</Key><ETag>"${entry.sha256}"</ETag><ChecksumSHA256>${b64(entry.sha256)}</ChecksumSHA256></CompleteMultipartUploadResult>`);
        }
      }
      if (q.method === "PUT" && q.headers["x-amz-copy-source"]) {
        const src = decodeURIComponent(q.headers["x-amz-copy-source"].split("?")[0]).replace(/^\//, ""), cut = src.indexOf("/");
        const from = { name: src.slice(0, cut), key: src.slice(cut + 1) }, fromVersion = await bucketOf(from.name);
        const entry = fromVersion && cut > 0 ? await (await openBucket(fromVersion, get)).lookup(from.key) : null;
        if (!entry) fail(404, "NoSuchKey", `no key ${src}`);
        const v = await change(name, async () => [{ put: key, entry }]);
        return done(r, 200, { "content-type": "application/xml", "x-amz-version-id": v }, `<?xml version="1.0" encoding="UTF-8"?><CopyObjectResult><ETag>"${entry.sha256}"</ETag><LastModified>1970-01-01T00:00:00.000Z</LastModified></CopyObjectResult>`);
      }
      if (q.method === "PUT") {
        const body = await spool(q, auth, dir, limits);
        try {
          const entry = await objectOf([body], put, q.headers["content-type"]);
          const v = await change(name, async () => [{ put: key, entry }]);
          return done(r, 200, { etag: `"${entry.sha256}"`, "x-amz-checksum-sha256": b64(entry.sha256), "x-amz-version-id": v });
        } finally { await rm(body.file, { force: true }); }
      }
      if (q.method === "DELETE") {
        const v = await change(name, async (b) => ((await b.lookup(key)) ? [{ delete: key }] : []));
        return done(r, 204, { "x-amz-version-id": v });
      }
      fail(405, "MethodNotAllowed", "not a write this gateway knows");
    } catch (e) { if (!r.headersSent) { await drain(q, r); s3err(r, e); } else r.destroy(e); }
  }

  // OCI distribution pushes. Credentials: HTTP Basic, an access key and its secret.
  const basicOk = (q) => { const m = /^Basic (.+)$/.exec(q.headers.authorization ?? ""); if (!m) return false; const [id, ...rest] = Buffer.from(m[1], "base64").toString().split(":"); const s = writer.credentials.get(id); return Boolean(s) && same(s, rest.join(":")); };
  const ocierr = (r, e) => done(r, e.status ?? 500, { "content-type": "application/json" }, JSON.stringify({ errors: [{ code: e.code ?? "UNKNOWN", message: e.message }] }));
  async function finishBlob(name, s, digest) {
    if (!/^sha256:[0-9a-f]{64}$/.test(digest ?? "") || s.hash.copy().digest("hex") !== digest.slice(7)) fail(400, "DIGEST_INVALID", "the uploaded bytes do not have that digest");
    const entry = await objectOf([{ file: s.file, size: s.size, sha256: digest.slice(7) }], put);
    await change(name, async (b) => ((await b.lookup(`blobs/sha256/${entry.sha256}`)) ? [] : [{ put: `blobs/sha256/${entry.sha256}`, entry }]));
    await rm(s.file, { force: true });
  }
  async function oci(q, r, url) {
    try {
      await ready;
      if (!local(q) && !writer.tls) return done(r, 403, { "content-type": "application/json" }, JSON.stringify({ errors: [{ code: "DENIED", message: "credentials are taken over TLS or from this machine only" }] }));
      if (!basicOk(q)) return done(r, 401, { "www-authenticate": 'Basic realm="kappa-gateway"', "content-type": "application/json" }, JSON.stringify({ errors: [{ code: "UNAUTHORIZED", message: "credentials are needed" }] }));
      const up = /^\/v2\/(.+)\/blobs\/uploads\/?([^/]*)$/.exec(url.pathname);
      if (up) {
        const name = decodeURIComponent(up[1]), id = up[2], digest = url.searchParams.get("digest");
        if (!(await bucketOf(name))) fail(404, "NAME_UNKNOWN", `no repository ${name}`);
        if (!id && q.method === "POST") {
          const s = await spool(q, null, dir, limits); s.name = name;
          if (digest) { await finishBlob(name, s, digest); return done(r, 201, { location: `/v2/${name}/blobs/${digest}`, "docker-content-digest": digest }); }
          await sweep(); const sid = randomUUID(); s.at = now(); sessions.set(sid, s);
          return done(r, 202, { location: `/v2/${name}/blobs/uploads/${sid}`, "docker-upload-uuid": sid, range: "0-0" });
        }
        const s = sessions.get(id); if (!s || s.name !== name) fail(404, "BLOB_UPLOAD_UNKNOWN", "no such upload");
        if (q.method === "GET") return done(r, 204, { location: `/v2/${name}/blobs/uploads/${id}`, range: `0-${Math.max(0, s.size - 1)}`, "docker-upload-uuid": id });
        if (q.method === "DELETE") { sessions.delete(id); await rm(s.file, { force: true }); return done(r, 204); }
        const cr = /^(\d+)-(\d+)$/.exec(q.headers["content-range"] ?? "");
        if (cr && Number(cr[1]) !== s.size) fail(416, "BLOB_UPLOAD_INVALID", `the next chunk starts at ${s.size}`);
        const more = await spool(q, null, dir, { ...limits, append: s }); s.size = more.size;
        if (q.method === "PATCH") return done(r, 202, { location: `/v2/${name}/blobs/uploads/${id}`, range: `0-${Math.max(0, s.size - 1)}`, "docker-upload-uuid": id });
        if (q.method === "PUT") { sessions.delete(id); await finishBlob(name, s, digest); return done(r, 201, { location: `/v2/${name}/blobs/${digest}`, "docker-content-digest": digest }); }
        fail(405, "UNSUPPORTED", "not an upload method");
      }
      const man = /^\/v2\/(.+)\/manifests\/([^/]+)$/.exec(url.pathname);
      if (man && q.method === "PUT") {
        const name = decodeURIComponent(man[1]), ref = man[2], bytes = await small(q), hex = sha(bytes), digest = `sha256:${hex}`;
        const mediaType = (q.headers["content-type"] ?? "").split(";")[0] || JSON.parse(bytes).mediaType || "application/vnd.oci.image.manifest.v1+json";
        if (ref.startsWith("sha256:") && ref !== digest) fail(400, "DIGEST_INVALID", "the manifest does not have that digest");
        if (!ref.startsWith("sha256:") && !/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(ref)) fail(400, "TAG_INVALID", "not a tag");
        let doc; try { doc = JSON.parse(bytes); } catch { fail(400, "MANIFEST_INVALID", "the manifest is not JSON"); }
        const needs = [doc.config, ...(doc.layers ?? []), ...(doc.manifests ?? []), ...(doc.blobs ?? [])].filter((d) => d?.digest).map((d) => d.digest);
        const entry = await objectOf([await (async () => { const f = join(dir, randomUUID()), h = await open(f, "w"); await h.write(bytes); await h.close(); return { file: f, size: bytes.length, sha256: hex }; })()], put, mediaType);
        await change(name, async (b) => {
          for (const d of needs) if (!/^sha256:[0-9a-f]{64}$/.test(d) || !(await b.lookup(`blobs/sha256/${d.slice(7)}`))) fail(400, "MANIFEST_BLOB_UNKNOWN", `the manifest names ${d}, which this repository does not hold`);
          const ie = await b.lookup("index.json"), index = ie ? JSON.parse(new TextDecoder().decode(await readObject(ie, get))) : { schemaVersion: 2, mediaType: "application/vnd.oci.image.index.v1+json", manifests: [] };
          const tag = ref.startsWith("sha256:") ? null : ref;
          index.manifests = index.manifests.filter((x) => (tag ? x.annotations?.["org.opencontainers.image.ref.name"] !== tag : x.digest !== digest || x.annotations));
          if (tag || !index.manifests.some((x) => x.digest === digest)) index.manifests.push({ mediaType, digest, size: bytes.length, ...(tag ? { annotations: { "org.opencontainers.image.ref.name": tag } } : {}) });
          const ib = new TextEncoder().encode(JSON.stringify(index)), ifile = join(dir, randomUUID()), h = await open(ifile, "w"); await h.write(ib); await h.close();
          const ientry = await objectOf([{ file: ifile, size: ib.length, sha256: sha(ib) }], put, "application/vnd.oci.image.index.v1+json"); await rm(ifile, { force: true });
          const ops = [{ put: `blobs/sha256/${hex}`, entry }, { put: "index.json", entry: ientry }];
          if (!(await b.lookup("oci-layout"))) {
            const lb = new TextEncoder().encode('{"imageLayoutVersion":"1.0.0"}'), lf = join(dir, randomUUID()), lh = await open(lf, "w"); await lh.write(lb); await lh.close();
            ops.push({ put: "oci-layout", entry: await objectOf([{ file: lf, size: lb.length, sha256: sha(lb) }], put, "application/json") }); await rm(lf, { force: true });
          }
          return ops;
        });
        return done(r, 201, { location: `/v2/${name}/manifests/${digest}`, "docker-content-digest": digest });
      }
      return false; // a read: the gateway serves it
    } catch (e) { if (!r.headersSent) { await drain(q, r); ocierr(r, e); } else r.destroy(e); }
  }
  return { s3, oci, basicOk };
}

/**
 * A bucket's "current" as a channel (kappa-channel.mjs) whose promotions name bucket versions, signed by `signers` from
 * `keys` (need of them). Gives { root (the channel's CID, which readers trust), head(), commit(name, from, to) } for
 * openGateway's writer; each promotion block goes to put(cid, bytes).
 */
export async function bucketChannel({ name, version, keys, need, signers, put, subtle = globalThis.crypto.subtle }) {
  const first = await promote({ channel: name, seq: 0, head: version, keys, need }, signers, subtle); await put(first.cid, first.bytes);
  let seq = 0, prev = first.cid, head = version;
  return {
    root: first.cid, head: () => head, latest: () => prev,
    async commit(_, from, to) {
      if (from !== head) return false;
      const p = await promote({ channel: name, seq: seq + 1, prev, root: first.cid, head: to, keys, need }, signers, subtle);
      await put(p.cid, p.bytes); seq += 1; prev = p.cid; head = to; return true;
    },
  };
}
