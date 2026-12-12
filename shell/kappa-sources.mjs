// kappa-sources.mjs: one get(cid) over several block sources, where only correct bytes ever come back.
//
// A source is { name, get(cid, signal) -> Uint8Array | null }: null means "not held here". Sources are asked in the
// order given. If no answer has come `hedge` ms after a source was asked, the next one is asked too; the first bytes
// whose BLAKE3 equals the CID's digest are returned and every other request is cancelled. A source that sends wrong
// bytes is struck: it is never asked again by this instance, and its bytes are never passed on. Nothing else changes
// the order. Gives { get, struck, sources }.
//
// arrange(sources, { order, only, ignore }) puts sources in the order they are asked. A person's own `order` (names or
// kinds) comes first. The rest follow KIND_ORDER: what the device already holds, then holders nobody owns and nobody
// charges for (iroh, the Mainline DHT, IPFS, networks with their own ids), then a kappa-registry, then stores that bill by the byte (S3). The order
// is fixed by kind. Nothing here measures a source or remembers how it did; the hedge delay is what makes a slow
// source cost little.
import { blake3, toHex } from "./hash.mjs";
import { labelOfCid } from "./kappa-cid.mjs";

export const KIND_ORDER = Object.freeze(["held", "iroh", "mainline-dht", "ipfs-gateway", "ipfs-routing", "mapped", "kappa-registry", "s3"]);
const kindOf = (s) => s.kind ?? "other";

/** Sources in asking order. `only` and `ignore` are lists of names or kinds; `order` puts the named ones first. */
export function arrange(sources, { order = [], only = null, ignore = [] } = {}) {
  const named = (list, s) => list.includes(s.name) || list.includes(kindOf(s));
  const rank = (s) => {
    const first = order.findIndex((o) => o === s.name || o === kindOf(s));
    if (first >= 0) return first;
    const k = KIND_ORDER.indexOf(kindOf(s));
    return order.length + (k >= 0 ? k : KIND_ORDER.length);
  };
  return sources.filter((s) => (!only || named(only, s)) && !named(ignore, s))
    .map((s, i) => [rank(s), i, s]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2]);
}
const WIRE = 262272; // the most bytes one block has: a full payload and its framing

export function openSources(sources, { hedge = 25, timeout = 10000 } = {}) {
  const struck = new Set();
  async function get(cid) {
    const want = labelOfCid(String(cid)).label.slice("blake3:".length);
    const order = sources.filter((s) => !struck.has(s.name)), ctl = new AbortController();
    return new Promise((resolve) => {
      let open = 0, next = 0, done = false;
      const timers = [];
      const finish = (v) => { if (done) return; done = true; timers.forEach(clearTimeout); ctl.abort(); resolve(v); };
      const launch = () => {
        if (done || next >= order.length) return;
        const s = order[next++]; open += 1;
        Promise.resolve().then(() => s.get(String(cid), ctl.signal)).then((bytes) => {
          if (done || !bytes) return;
          if (bytes.length > WIRE || toHex(blake3(bytes)) !== want) { struck.add(s.name); return; }
          finish(bytes);
        }, () => {}).finally(() => {
          open -= 1;
          if (done || open) return;
          if (next < order.length) launch(); else finish(null);
        });
        if (next < order.length) timers.push(setTimeout(launch, hedge));
      };
      if (!order.length) { resolve(null); return; }
      launch(); timers.push(setTimeout(() => finish(null), timeout));
    });
  }
  /** What this instance reads from, in order: [{ name, kind, struck }]. kind is the source's own word, or "other". */
  const list = () => sources.map((s) => ({ name: s.name, kind: s.kind ?? "other", struck: struck.has(s.name) }));
  return { get, struck: () => [...struck], sources: list };
}

/** A source over an IPFS trustless gateway (GET <base>/ipfs/<cid>?format=raw). Any non-200 answer is "not held". */
export const gatewaySource = (name, base, fetcher = fetch) => ({
  name, kind: "ipfs-gateway",
  async get(cid, signal) {
    const r = await fetcher(`${base}/ipfs/${cid}?format=raw`, { headers: { accept: "application/vnd.ipld.raw" }, signal });
    return r.status === 200 ? new Uint8Array(await r.arrayBuffer()) : null;
  },
});

// A host a router names is never this machine or a private network: no IP literal, no single-label name, and none of
// the names reserved for local use. A public name that resolves to a private address cannot be seen from a page; the
// block is still checked against its κ, so such a host can only waste one request.
const NOT_PUBLIC = /^(localhost|.*\.(localhost|local|internal|home\.arpa|lan))$|^[^.]+$|^[0-9.]+$/i;

/** The HTTPS base a provider record's multiaddr names for a trustless gateway, or null: /dns4|dns6|dns/<host>/tcp/<port>/https and /tls/http forms, on a public name only. */
export function httpsBaseOf(addr) {
  const m = /^\/dns[46]?\/([a-z0-9.-]+)\/tcp\/(\d+)\/(?:https|tls\/http)$/i.exec(String(addr));
  if (!m || NOT_PUBLIC.test(m[1])) return null;
  return m[2] === "443" ? `https://${m[1]}` : `https://${m[1]}:${m[2]}`;
}

/**
 * A source over the IPFS DHT and its indexers, read through a Delegated Routing V1 HTTP router (GET
 * <router>/routing/v1/providers/<cid>), which a browser can reach where it cannot reach the DHT itself. Every lookup tells
 * the router which CID is being read, so this source is for public objects only: a caller reading a private vault leaves
 * it out (a sealed block's bytes stay sealed, but which blocks a person reads would not). At most `limit` holders of one
 * lookup are tried, each over HTTPS on a public name. Of the holders the router names, those that serve a
 * trustless gateway over HTTPS are asked for the block. A holder that answered once is asked first for the next block,
 * so one lookup serves a whole object; the router is asked again only when none of them holds it. Which holder answers
 * is never trusted: openSources checks every block against its κ.
 */
export const routingSource = (name, router, fetcher = fetch, { limit = 5 } = {}) => {
  const known = [];
  const ask = async (base, cid, signal) => {
    const r = await fetcher(`${base}/ipfs/${cid}?format=raw`, { headers: { accept: "application/vnd.ipld.raw" }, signal });
    return r.status === 200 ? new Uint8Array(await r.arrayBuffer()) : null;
  };
  const first = async (bases, cid, signal) => {
    for (const base of bases) {
      try { const bytes = await ask(base, cid, signal); if (bytes) return { base, bytes }; } catch { if (signal?.aborted) throw signal.reason; }
    }
    return null;
  };
  return {
    name, kind: "ipfs-routing",
    async get(cid, signal) {
      const hit = await first(known, cid, signal);
      if (hit) return hit.bytes;
      const r = await fetcher(`${router}/routing/v1/providers/${cid}`, { headers: { accept: "application/json" }, signal });
      if (r.status !== 200) return null;
      const { Providers = [] } = await r.json();
      const bases = [...new Set(Providers.flatMap((p) => (p.Addrs ?? []).map(httpsBaseOf)).filter(Boolean))]
        .filter((b) => !known.includes(b)).slice(0, limit);
      const found = await first(bases, cid, signal);
      if (!found) return null;
      known.unshift(found.base);
      return found.bytes;
    },
  };
};

/** A source over a Map or any { get(cid) } of blocks held in memory or on disk. */
export const heldSource = (name, held) => ({ name, kind: "held", get: async (cid) => (await held.get(cid)) ?? null });
