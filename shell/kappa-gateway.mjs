// κ gateway: κ buckets (kappa-bucket.mjs) served to unchanged S3 and OCI clients, read only.
//   S3, path style:  GET /<bucket>?list-type=2 (prefix, delimiter, max-keys, continuation-token, start-after)
//                    GET | HEAD /<bucket>/<key>, with Range: bytes=a-b | a- | -n (206)
//   OCI:             GET /v2/, and for a bucket holding an OCI image layout (index.json, blobs/sha256/<hex>):
//                    GET | HEAD /v2/<bucket>/blobs/sha256:<hex>, /v2/<bucket>/manifests/<tag or digest>,
//                    GET /v2/<bucket>/tags/list
//   Hugging Face Hub buckets (kappa-hf.mjs): /api/buckets/<ns>/<name>[/tree|/paths-info], /buckets/<ns>/<name>/resolve/<path>
// Buckets are found by name through bucketOf(name) -> current version CID (from a channel, a pointer, a table); bytes
// come through get(cid, kind) from any source (a holder, gateways, mirrors), every block checked against its CID.
// The ETag is the object's SHA-256, and x-amz-checksum-sha256 carries it as S3 does. Without a writer, writes answer
// 501. With one (kappa-write.mjs), S3 writes need AWS Signature Version 4 and every OCI request needs HTTP Basic
// credentials; each change becomes a new bucket version only when the writer commits it (a signed channel promotion).
import { createServer } from "node:http";
import { openHf } from "./kappa-hf.mjs";
import { openBucket, readObject } from "./kappa-bucket.mjs";
import { PAYLOAD } from "./kappa-blocks.mjs";
import { openWrites } from "./kappa-write.mjs";

const xml = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const b64 = (hex) => Buffer.from(hex, "hex").toString("base64");
const s3Error = (r, status, code, message) => { r.writeHead(status, { "content-type": "application/xml" }).end(`<?xml version="1.0" encoding="UTF-8"?><Error><Code>${code}</Code><Message>${xml(message)}</Message></Error>`); };
const ociError = (r, status, code, message) => { r.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify({ errors: [{ code, message }] })); };

function rangeOf(header, size) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(header ?? "");
  if (!m || (!m[1] && !m[2])) return null;
  let start, end;
  if (!m[1]) { const n = Number(m[2]); start = Math.max(0, size - n); end = size; }
  else { start = Number(m[1]); end = m[2] ? Math.min(size, Number(m[2]) + 1) : size; }
  return start < size && start < end ? { start, end } : "unsatisfiable";
}

/** Open the gateway on host:port. Gives { port, close }. */
export async function openGateway({ bucketOf, get, host = "127.0.0.1", port = 0, parallel = 64, window = 64, writer = null, bucketsOf = null } = {}) {
  const writes = writer ? openWrites({ writer, bucketOf, get }) : null;
  // version CID -> opened bucket (versions never change). Opening reads one block; each request then reads only the
  // nodes on its path (a lookup) or under its range (a listing), whatever the bucket's size.
  const cache = new Map();
  const bucket = async (name) => {
    const v = await bucketOf(name); if (!v) return null;
    if (!cache.has(v)) { const p = openBucket(v, get); cache.set(v, p); p.catch(() => cache.delete(v)); }
    return cache.get(v);
  };
  // Streams entry bytes start..end in windows of `window` blocks, each window fetched `parallel` at a time. The first
  // window is read before any header is written, so when no source can give it the answer is a clean 502, never a
  // 200 that breaks off. A later window that fails can only end the connection, which the client sees as cut short.
  async function send(q, r, entry, start, end, head, status, headers) {
    const step = window * PAYLOAD;
    let first;
    try { first = head || start >= end ? null : await readObject(entry, get, { parallel, start, end: Math.min(end, start + step) }); }
    catch (e) { r.writeHead(502, { "content-type": "text/plain", "x-error-code": "SourceUnavailable", "x-error-message": "no source gave this object's blocks" }).end("no source gave this object's blocks\n"); return; }
    r.writeHead(status, headers);
    if (head || !first) { r.end(); return; }
    if (!r.write(first)) await new Promise((ok) => r.once("drain", ok));
    for (let at = start + step; at < end; at += step) {
      const part = await readObject(entry, get, { parallel, start: at, end: Math.min(end, at + step) });
      if (!r.write(part)) await new Promise((ok) => r.once("drain", ok));
    }
    r.end();
  }
  async function object(q, r, entry, extra = {}) {
    const head = q.method === "HEAD", range = q.headers.range ? rangeOf(q.headers.range, entry.size) : null;
    if (range === "unsatisfiable") { r.writeHead(416, { "content-range": `bytes */${entry.size}` }).end(); return; }
    const base = { "accept-ranges": "bytes", etag: `"${entry.sha256}"`, "x-amz-checksum-sha256": b64(entry.sha256), "content-type": entry.type ?? "application/octet-stream", "x-kappa-list": entry.list, "cache-control": "public, max-age=31536000, immutable", ...extra };
    if (q.headers["if-none-match"] === `"${entry.sha256}"`) { r.writeHead(304, base).end(); return; }
    if (range) return send(q, r, entry, range.start, range.end, head, 206, { ...base, "content-length": range.end - range.start, "content-range": `bytes ${range.start}-${range.end - 1}/${entry.size}` });
    return send(q, r, entry, 0, entry.size, head, 200, { ...base, "content-length": entry.size });
  }
  async function oci(q, r, url) {
    if (writes && (await writes.oci(q, r, url)) !== false) return;
    if (url.pathname === "/v2/" || url.pathname === "/v2") { r.writeHead(200, { "content-type": "application/json", "docker-distribution-api-version": "registry/2.0" }).end("{}"); return; }
    const m = /^\/v2\/(.+)\/(blobs|manifests|tags)\/(.+)$/.exec(url.pathname);
    if (!m) return ociError(r, 404, "NAME_UNKNOWN", "not found");
    const b = await bucket(decodeURIComponent(m[1])); if (!b) return ociError(r, 404, "NAME_UNKNOWN", `no repository ${m[1]}`);
    if (!["GET", "HEAD"].includes(q.method)) return ociError(r, 405, "UNSUPPORTED", "this gateway is read only");
    // Blobs are found by their OCI image layout key, blobs/sha256/<hex>.
    const blob = async (digest) => { const d = /^sha256:([0-9a-f]{64})$/.exec(digest); return d ? b.lookup(`blobs/sha256/${d[1]}`) : null; };
    if (m[2] === "tags" && m[3] === "list") {
      const index = await b.lookup("index.json"); const tags = index ? JSON.parse(new TextDecoder().decode(await readObject(index, get))).manifests.map((x) => x.annotations?.["org.opencontainers.image.ref.name"]).filter(Boolean) : [];
      r.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ name: m[1], tags })); return;
    }
    let digest = m[3], type = null;
    if (m[2] === "manifests" && !digest.startsWith("sha256:")) {
      const index = await b.lookup("index.json"); if (!index) return ociError(r, 404, "MANIFEST_UNKNOWN", "no index.json");
      const found = JSON.parse(new TextDecoder().decode(await readObject(index, get))).manifests.find((x) => x.annotations?.["org.opencontainers.image.ref.name"] === digest);
      if (!found) return ociError(r, 404, "MANIFEST_UNKNOWN", `no tag ${digest}`);
      digest = found.digest; type = found.mediaType;
    }
    const e = await blob(digest); if (!e) return ociError(r, 404, m[2] === "blobs" ? "BLOB_UNKNOWN" : "MANIFEST_UNKNOWN", `no ${digest}`);
    if (m[2] === "manifests" && !type) { const doc = JSON.parse(new TextDecoder().decode(await readObject(e, get))); type = doc.mediaType ?? "application/vnd.oci.image.manifest.v1+json"; }
    return object(q, r, m[2] === "manifests" ? { ...e, type } : e, { "docker-content-digest": `sha256:${e.sha256}` });
  }
  const hf = openHf({ bucket, object, bucketsOf });
  async function s3(q, r, url) {
    const [, name, ...rest] = url.pathname.split("/"), key = decodeURIComponent(rest.join("/"));
    if (!name) return s3Error(r, 400, "InvalidRequest", "name a bucket");
    if (!["GET", "HEAD"].includes(q.method)) return writes ? writes.s3(q, r, decodeURIComponent(name), key, url) : s3Error(r, 501, "NotImplemented", "this gateway is read only; a bucket changes by a new signed version");
    const b = await bucket(decodeURIComponent(name)); if (!b) return s3Error(r, 404, "NoSuchBucket", `no bucket ${name}`);
    if (!key) {
      if (q.method === "HEAD") { r.writeHead(200).end(); return; }
      const p = url.searchParams, max = Math.min(1000, Number(p.get("max-keys") ?? 1000));
      const after = p.get("continuation-token") ? Buffer.from(p.get("continuation-token"), "base64url").toString() : p.get("start-after") ?? "";
      const l = await b.list({ prefix: p.get("prefix") ?? "", delimiter: p.get("delimiter") ?? "", after, max });
      const body = `<?xml version="1.0" encoding="UTF-8"?><ListBucketResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/"><Name>${xml(name)}</Name><Prefix>${xml(p.get("prefix") ?? "")}</Prefix>${p.get("delimiter") ? `<Delimiter>${xml(p.get("delimiter"))}</Delimiter>` : ""}<KeyCount>${l.contents.length + l.prefixes.length}</KeyCount><MaxKeys>${max}</MaxKeys><IsTruncated>${l.truncated}</IsTruncated>${l.next ? `<NextContinuationToken>${Buffer.from(l.next).toString("base64url")}</NextContinuationToken>` : ""}${l.contents.map((c) => `<Contents><Key>${xml(c.key)}</Key><LastModified>1970-01-01T00:00:00.000Z</LastModified><ETag>&quot;${c.sha256}&quot;</ETag><ChecksumAlgorithm>SHA256</ChecksumAlgorithm><Size>${c.size}</Size><StorageClass>STANDARD</StorageClass></Contents>`).join("")}${l.prefixes.map((x) => `<CommonPrefixes><Prefix>${xml(x)}</Prefix></CommonPrefixes>`).join("")}</ListBucketResult>`;
      r.writeHead(200, { "content-type": "application/xml" }).end(body); return;
    }
    const e = await b.lookup(key); if (!e) return s3Error(r, 404, "NoSuchKey", `no key ${key}`);
    return object(q, r, e, { "x-amz-version-id": b.version });
  }
  const server = createServer(async (q, r) => {
    try { const url = new URL(q.url, "http://gateway"); if (url.pathname.startsWith("/v2")) await oci(q, r, url); else if ((await hf(q, r, url)) === false) await s3(q, r, url); }
    catch (error) { if (!r.headersSent) s3Error(r, 502, "BadGateway", error.message); else r.destroy(error); }
  });
  await new Promise((ok) => server.listen(port, host, ok));
  return { port: server.address().port, close: () => new Promise((ok) => server.close(ok)) };
}
