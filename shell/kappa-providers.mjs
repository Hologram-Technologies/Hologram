// kappa-providers.mjs: block sources for openSources (kappa-sources.mjs) over stores that are not κ-native.
//
// Each is { name, get(cid, signal) -> Uint8Array | null } and, where the store takes writes, put(cid, bytes). A block
// is kept under a name made from its CID, so the store needs to know nothing about κ: openSources checks every block
// it gives against the CID asked for, and nothing here is trusted. "Not held" is null; any other failure throws.
//
//   s3Source        any S3-compatible store, path style: GET | PUT <endpoint>/<bucket>/<prefix><cid>, signed with AWS
//                   Signature Version 4 when a key is given, unsigned (a public bucket) when not.
//   providerSource  s3Source for a provider named in PROVIDERS: the person gives a bucket and keys, the host comes
//                   from the table, so a key is only ever sent to that provider's own host.
//   place           blocks put on each chosen source and read back, each checked against its CID both ways.
//   registrySource  a kappa-registry (UOR-Foundation/kappa-registry): GET | PUT /v2/<namespace>/blobs/blake3:<hex>,
//                   the block's κ label, which the registry itself checks on a put.
import { blake3, toHex } from "./hash.mjs";
import { labelOfCid } from "./kappa-cid.mjs";
import { checkPointer } from "./kappa-pointer.mjs";
import { encode as encodeBlock, cidOfBlock as cidOfProof } from "./kappa-blocks.mjs";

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
  if (accessKeyId) source.remove = async (cid, signal) => {
    const url = urlOf(String(cid)), r = await f(url, { method: "DELETE", headers: await sign("DELETE", url), signal });
    if (!r.ok && r.status !== 404) refuse("providers.s3", `${name}: DELETE answered ${r.status}`, { status: r.status });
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

/**
 * Stores that speak the S3 API, by the host each documents. {region} and {account} are filled from what the person
 * gives and may hold only lower-case letters, digits and '-', so nothing they type can change the host. "custom" takes
 * a whole endpoint (a self-run SeaweedFS, Garage, Ceph or MinIO, or a provider not listed), https unless it is this
 * machine. The hosts are as documented by each provider; none has been contacted by this code's tests.
 */
export const PROVIDERS = Object.freeze({
  "aws-s3": { label: "Amazon S3", endpoint: "https://s3.{region}.amazonaws.com", region: "us-east-1" },
  "backblaze-b2": { label: "Backblaze B2", endpoint: "https://s3.{region}.backblazeb2.com", region: "us-west-004" },
  "cloudflare-r2": { label: "Cloudflare R2", endpoint: "https://{account}.r2.cloudflarestorage.com", region: "auto" },
  "digitalocean": { label: "DigitalOcean Spaces", endpoint: "https://{region}.digitaloceanspaces.com", region: "nyc3" },
  "filebase": { label: "Filebase", endpoint: "https://s3.filebase.com", region: "us-east-1" },
  "google-cloud": { label: "Google Cloud Storage", endpoint: "https://storage.googleapis.com", region: "auto" },
  "hetzner": { label: "Hetzner", endpoint: "https://{region}.your-objectstorage.com", region: "fsn1" },
  "linode": { label: "Akamai (Linode)", endpoint: "https://{region}.linodeobjects.com", region: "us-east-1" },
  "scaleway": { label: "Scaleway", endpoint: "https://s3.{region}.scw.cloud", region: "fr-par" },
  "vultr": { label: "Vultr", endpoint: "https://{region}.vultrobjects.com", region: "ewr1" },
  "wasabi": { label: "Wasabi", endpoint: "https://s3.{region}.wasabisys.com", region: "us-east-1" },
  "custom": { label: "Another S3-compatible store", endpoint: null, region: "us-east-1" },
});
const WORD = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/;

/** An S3 source for provider `id`: { bucket, accessKeyId, secretAccessKey, region?, account?, endpoint? (custom), prefix?, name? }. */
export function providerSource(id, { name = id, region, account, endpoint, ...rest } = {}) {
  const row = Object.hasOwn(PROVIDERS, id) ? PROVIDERS[id] : refuse("providers.unknown", `no provider ${id}`);
  const reg = region ?? row.region;
  if (!WORD.test(reg)) refuse("providers.region", "a region is lower-case letters, digits and '-'");
  let host;
  if (row.endpoint) {
    if (endpoint) refuse("providers.endpoint", `${id} has its own host; only "custom" takes an endpoint`);
    if (row.endpoint.includes("{account}") && !WORD.test(account ?? "")) refuse("providers.account", `${id} needs the account id`);
    host = row.endpoint.replace("{region}", reg).replace("{account}", account);
  } else {
    let u; try { u = new URL(endpoint); } catch { refuse("providers.endpoint", "a custom store needs its endpoint URL"); }
    if (u.username || u.password || u.search || u.hash) refuse("providers.endpoint", "an endpoint is a scheme, a host and a path only");
    if (!(u.protocol === "https:" || (u.protocol === "http:" && LOCAL.test(u.hostname)))) refuse("providers.endpoint", "an endpoint is https, or http on this machine only");
    host = u.href;
  }
  return { ...s3Source(name, { ...rest, endpoint: host, region: reg }), provider: id };
}

/**
 * Put `blocks` (Map of CID -> bytes) on each of `targets` (sources with put) and read each back. A block whose bytes
 * are not its CID is refused before anything is sent. Gives one row per target: { name, kind, placed, failed: [{ cid,
 * why }] }; a target holds the object only when failed is empty. One target failing does not stop another.
 */
export async function place(blocks, targets, { parallel = 8, verify = true } = {}) {
  const want = new Map();
  for (const [cid, bytes] of blocks) {
    const digest = labelOfCid(String(cid)).label.slice("blake3:".length);
    if (toHex(blake3(bytes)) !== digest) refuse("providers.block", `block ${cid}: its bytes are not this κ`);
    want.set(String(cid), digest);
  }
  const todo = [...blocks];
  return Promise.all(targets.map(async (t) => {
    const row = { name: t.name, kind: t.kind ?? "other", placed: 0, failed: [] };
    if (typeof t.put !== "function") { row.failed = todo.map(([cid]) => ({ cid, why: "this source takes no writes" })); return row; }
    let at = 0;
    const worker = async () => {
      while (at < todo.length) {
        const [cid, bytes] = todo[at++];
        try {
          await t.put(cid, bytes);
          if (verify) { const back = await t.get(cid); if (!back || toHex(blake3(back)) !== want.get(String(cid))) throw new Error("read back as other bytes, or not at all"); }
          row.placed += 1;
        } catch (e) { row.failed.push({ cid, why: String(e?.message ?? e) }); }
      }
    };
    await Promise.all(Array.from({ length: Math.max(1, Math.min(parallel, todo.length)) }, worker));
    return row;
  }));
}

/**
 * Proves one store for this person, now: a fresh random block is put, read back and checked, a block that was never
 * put must be absent, and the test block is removed when the store can remove. Gives
 * { name, kind, wrote, readBack, missingIsAbsent, removed, proved, why }. A store is shown as working only after this
 * passes for the person's own keys; the provider table alone proves nothing.
 */
export async function prove(source, { random = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n)) } = {}) {
  const out = { name: source.name, kind: source.kind ?? "other", wrote: false, readBack: false, missingIsAbsent: false, removed: null, proved: false, why: null };
  const a = encodeBlock({ data: random(2048) }), b = encodeBlock({ data: random(2048) }), ca = cidOfProof(a), cb = cidOfProof(b);
  try {
    if (typeof source.put !== "function") { out.why = "this store takes no writes with what was given"; return out; }
    await source.put(ca, a); out.wrote = true;
    const back = await source.get(ca);
    out.readBack = Boolean(back) && back.length === a.length && toHex(blake3(back)) === toHex(blake3(a));
    if (!out.readBack) { out.why = "what was put did not come back as the same bytes"; }
    out.missingIsAbsent = (await source.get(cb)) == null;
    if (out.readBack && !out.missingIsAbsent) out.why = "the store answered for a block it was never given";
  } catch (e) { out.why = String(e.message ?? e).slice(0, 200); }
  if (out.wrote && typeof source.remove === "function") { try { await source.remove(ca); out.removed = true; } catch { out.removed = false; } }
  out.proved = out.wrote && out.readBack && out.missingIsAbsent;
  return out;
}
