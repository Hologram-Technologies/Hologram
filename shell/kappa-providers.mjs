// kappa-providers.mjs: block sources for openSources (kappa-sources.mjs) over stores that are not κ-native.
//
// Each is { name, get(cid, signal) -> Uint8Array | null } and, where the store takes writes, put(cid, bytes). A block
// is kept under a name made from its CID, so the store needs to know nothing about κ: openSources checks every block
// it gives against the CID asked for, and nothing here is trusted. "Not held" is null; any other failure throws.
//
//   s3Source        any S3-compatible store, path style: GET | PUT <endpoint>/<bucket>/<prefix><cid>, signed with AWS
//                   Signature Version 4 when a key is given, unsigned (a public bucket) when not.
//   registrySource  a kappa-registry (UOR-Foundation/kappa-registry): GET | PUT /v2/<namespace>/blobs/blake3:<hex>,
//                   the block's κ label, which the registry itself checks on a put.
import { labelOfCid } from "./kappa-cid.mjs";
import { checkPointer } from "./kappa-pointer.mjs";

const enc = new TextEncoder();
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const refuse = (code, message, more = {}) => { throw Object.assign(new Error(message), { code, ...more }); };
const sha256 = async (bytes, subtle) => hex(await subtle.digest("SHA-256", bytes));
const hmac = async (key, text, subtle) => new Uint8Array(await subtle.sign("HMAC", await subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]), enc.encode(text)));
// RFC 3986 unreserved characters stay; everything else is percent-encoded, as Signature Version 4 canonical paths are.
const segment = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

/** The headers that sign one S3 request with AWS Signature Version 4 (header form, whole payload hashed). */
export async function signS3({ method, url, body = new Uint8Array(), accessKeyId, secretAccessKey, region, now = new Date(), subtle = globalThis.crypto.subtle }) {
  const u = new URL(url), date = now.toISOString().replace(/[-:]|\.\d{3}/g, ""), day = date.slice(0, 8);
  const payload = await sha256(body, subtle);
  const headers = { host: u.host, "x-amz-content-sha256": payload, "x-amz-date": date }, signed = Object.keys(headers).sort().join(";");
  const query = [...u.searchParams].map(([k, v]) => `${segment(k)}=${segment(v)}`).sort().join("&");
  const canonical = [method, u.pathname, query, ...Object.keys(headers).sort().map((k) => `${k}:${headers[k]}`), "", signed, payload].join("\n");
  const scope = `${day}/${region}/s3/aws4_request`;
  let key = enc.encode(`AWS4${secretAccessKey}`);
  for (const part of [day, region, "s3", "aws4_request"]) key = await hmac(key, part, subtle);
  const signature = hex(await hmac(key, ["AWS4-HMAC-SHA256", date, scope, await sha256(enc.encode(canonical), subtle)].join("\n"), subtle));
  return { "x-amz-content-sha256": payload, "x-amz-date": date, authorization: `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${scope}, SignedHeaders=${signed}, Signature=${signature}` };
}

/** A source over an S3-compatible store. Without accessKeyId requests are unsigned, and there is no put. */
export function s3Source(name, { endpoint, bucket, prefix = "", region = "us-east-1", accessKeyId = null, secretAccessKey = null, fetch: f = globalThis.fetch.bind(globalThis), subtle = globalThis.crypto.subtle } = {}) {
  if (!endpoint || !bucket) refuse("providers.s3", "an S3 source needs an endpoint and a bucket");
  const urlOf = (cid) => { labelOfCid(cid); return `${String(endpoint).replace(/\/+$/, "")}/${segment(bucket)}/${prefix.split("/").map(segment).join("/")}${cid}`; };
  const sign = async (method, url, body) => (accessKeyId ? signS3({ method, url, body, accessKeyId, secretAccessKey, region, subtle }) : {});
  const source = {
    name, kind: "s3",
    async get(cid, signal) {
      const url = urlOf(String(cid)), r = await f(url, { headers: await sign("GET", url), signal });
      if (r.status === 200) return new Uint8Array(await r.arrayBuffer());
      if (r.status === 404) return null;
      refuse("providers.s3", `${name}: GET answered ${r.status}`, { status: r.status });
    },
  };
  if (accessKeyId) source.put = async (cid, bytes, signal) => {
    const url = urlOf(String(cid)), r = await f(url, { method: "PUT", headers: { ...(await sign("PUT", url, bytes)), "content-type": "application/vnd.ipld.dag-cbor" }, body: bytes, signal });
    if (!r.ok) refuse("providers.s3", `${name}: PUT answered ${r.status}`, { status: r.status });
  };
  return source;
}

/** A source over a kappa-registry namespace; `token` is sent as a bearer token when given. */
export function registrySource(name, { base, namespace, token = null, fetch: f = globalThis.fetch.bind(globalThis) } = {}) {
  if (!base || !/^[a-z0-9]+(?:[._-][a-z0-9]+)*(?:\/[a-z0-9]+(?:[._-][a-z0-9]+)*)*$/.test(namespace ?? "")) refuse("providers.registry", "a registry source needs a base and a namespace");
  const urlOf = (cid) => new URL(`/v2/${namespace}/blobs/${labelOfCid(String(cid)).label}`, base).href;
  const auth = token ? { authorization: `Bearer ${token}` } : {};
  return {
    name, kind: "kappa-registry",
    async get(cid, signal) {
      const r = await f(urlOf(cid), { headers: auth, signal });
      if (r.status === 200) return new Uint8Array(await r.arrayBuffer());
      if (r.status === 404) return null;
      refuse("providers.registry", `${name}: GET answered ${r.status}`, { status: r.status });
    },
    async put(cid, bytes, signal) {
      const r = await f(urlOf(cid), { method: "PUT", headers: { ...auth, "content-type": "application/octet-stream" }, body: bytes, signal });
      if (!r.ok) refuse("providers.registry", `${name}: PUT answered ${r.status}`, { status: r.status });
    },
  };
}

/**
 * A name source over the BitTorrent Mainline DHT: a bucket's newest version from a signed pointer nobody hosts.
 * `find(key)` gives the BEP 44 record under a publisher key ({ key, seq, value, sig }) or null; a host supplies it, since
 * a page cannot reach the DHT. `buckets` maps a bucket id to { key, channel }: the publisher key and the channel's first
 * promotion, both pinned by the app or the person, never taken from a record. `channels` is openChannels(...) trusting
 * those channels. The record is only a hint: its signature is checked (kappa-pointer.mjs), then the promotion it names
 * must descend from the device's checkpoint with every step signed by enough keys (kappa-channel.mjs). A record that
 * fails any check changes nothing, and the checkpoint's version is still given.
 */
export function pointerSource(name, { find, buckets, channels, subtle = globalThis.crypto.subtle }) {
  return {
    name, kind: "mainline-dht",
    async resolve(bucket, get) {
      const pin = buckets[bucket];
      if (!pin) return null;
      let failed = null;
      try {
        const record = await find(pin.key);
        if (record) {
          if (record.key !== pin.key) throw Object.assign(new Error("a record under another key"), { code: "pointer.key" });
          const p = await checkPointer(record, subtle);
          if (!p.promotion) throw Object.assign(new Error("not a channel pointer"), { code: "pointer.value" });
          await channels.advance(p.promotion, get);
        }
      } catch (e) { failed = e; }
      const now = await channels.current(pin.channel);
      if (now) return now.head;
      if (failed) throw failed;
      return null;
    },
  };
}
