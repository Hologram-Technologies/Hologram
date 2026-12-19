#!/usr/bin/env node
// kappa-share.mjs: push and pull κ-addressed objects through the BitTorrent Mainline DHT, with no registry in between.
// A device that holds an object serves its bytes over HTTP and announces it on the DHT (BEP 5) under the first 20 bytes
// of its BLAKE3 digest; a device that wants it asks the DHT who holds it, fetches from them, and keeps the bytes only if
// they hash to the κ asked for. A κ may be given as a label (blake3:<hex>) or as a CIDv1 (../kappa-cid.mjs).
//
//   node kappa-share.mjs serve <dir> [port]   serve the files in <dir> named <hex>, and announce each on the DHT
//   node kappa-share.mjs pull <κ> [out]       find holders on the DHT, fetch, check, write to [out] or stdout
//
// Both join the public Mainline DHT, which shows this machine's IP address to its nodes, and serve also lets anyone who
// finds it fetch the objects in <dir>; each says so first, and runs only when the person starts it. The DHT library is
// loaded only here. For tests, DHT_BOOTSTRAP and DHT_HOST name local nodes instead of the public ones.
import { createServer } from "node:http";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { blake3, ready as hashReady, toHex } from "../hash.mjs";
import { asLabel, labelOfCid } from "../kappa-cid.mjs";
import { fromTree, blocksOf } from "../kappa-tree.mjs";
import { unixfsOf } from "../kappa-unixfs.mjs";
import { decode } from "../kappa-blocks.mjs";
import { fromBlocks } from "../kappa-blocks.mjs";
import { openNode, ready } from "./pointer.mjs";

const HEX = /^[0-9a-f]{64}$/;
const MOST = 16 * 1024 * 1024;
const refuse = (code, message) => { throw Object.assign(new Error(message), { code }); };
/** The DHT key an object is announced under: the first 20 bytes of its BLAKE3 digest. */
export const infoHashOf = (label) => Buffer.from(asLabel(label).slice("blake3:".length, "blake3:".length + 40), "hex");
const labelOfBytes = (bytes) => `blake3:${toHex(blake3(bytes))}`;

/** Serve `objects` (Map hex -> bytes, or a function giving them) on host:port: GET /kappa/<hex> gives the bytes. Gives { port, close }. */
export async function serveObjects(objects, { host = "0.0.0.0", port = 0 } = {}) {
  const server = createServer((q, r) => {
    // GET /ipfs/<cid>?format=raw gives a block by its CID, as an IPFS trustless gateway does.
    const m = /^\/kappa\/([0-9a-f]{64})$/.exec(q.url ?? "");
    // The trustless gateway form: ?format=raw, or Accept: application/vnd.ipld.raw; GET and HEAD.
    const raw = /(^|[,\s])application\/vnd\.ipld\.raw([;,\s]|$)/.test(q.headers.accept ?? "");
    const c = /^\/ipfs\/(baf[a-z2-7]+)(\?format=raw)?$/.exec(q.url ?? "");
    if (c && !c[2] && !raw) { r.writeHead(406).end(); return; }
    let hex = m?.[1] ?? null;
    if (c) { try { hex = labelOfCid(c[1]).label.slice(7); } catch { hex = null; } }
    const held = hex ? objects.get(hex) : null, bytes = typeof held === "function" ? held() : held;
    if (!["GET", "HEAD"].includes(q.method) || !bytes) { r.writeHead(404).end(); return; }
    const type = c ? "application/vnd.ipld.raw" : "application/octet-stream";
    r.writeHead(200, { "content-type": type, "content-length": bytes.length, ...(c ? { "cache-control": "public, max-age=29030400, immutable", "x-content-type-options": "nosniff", etag: `"${c[1]}.raw"` } : {}) });
    r.end(q.method === "HEAD" ? undefined : bytes);
  });
  await new Promise((done) => server.listen(port, host, done));
  return { port: server.address().port, close: () => new Promise((done) => server.close(done)) };
}

/** Announce each label on the DHT as held at `port` of this machine. */
export async function announce(dht, labels, port) {
  for (const label of labels) await new Promise((done, fail) => dht.announce(infoHashOf(label), port, (e) => (e ? fail(e) : done())));
}

/** A block by its CID, fetched on the gateway path from whoever the DHT says holds it, checked against its digest. */
export const pullBlock = async (dht, cid, options) => (await pull(dht, cid, { ...options, path: `/ipfs/${cid}?format=raw` })).bytes;
/** Like pullBlock, and keeps who served it in `known`, so the next blocks of the same object are asked of them first. */
export const pullBlockFrom = async (dht, cid, known, options) => { const got = await pull(dht, cid, { ...options, known, path: `/ipfs/${cid}?format=raw` }); known.add(got.from); return got.bytes; };
/** A whole object by the CID of its first block: each block pulled by CID through the DHT and checked. */
// A device that held one block of an object usually holds the rest, so each next block is first asked of the holders
// that served the ones before it, and the DHT is asked only when none of them has it.
export const pullObject = (dht, root, options) => { const known = new Set(); return fromBlocks(root, (cid) => pullBlockFrom(dht, cid, known, options)); };

/**
 * The bytes of a block from one source, checked against its CID; throws if it does not give them in `ms`. A source is
 * a holder's host:port, or the base URL of anything that answers the IPFS trustless-gateway path /ipfs/<cid>?format=raw:
 * a public IPFS gateway, a Storj or S3 bucket shared as a static site with blocks at ipfs/<cid>, any HTTPS mirror. No
 * source is trusted: what it gives is checked against the CID.
 */
export async function fetchDirect(at, cid, { reach = (x) => x, ms = 30000 } = {}) {
  const label = asLabel(cid);
  const base = /^https?:\/\//.test(at) ? at.replace(/\/+$/, "") : `http://${reach(at)}`;
  const r = await fetch(`${base}/ipfs/${cid}?format=raw`, { signal: AbortSignal.timeout(ms), headers: { accept: "application/vnd.ipld.raw" } });
  if (!r.ok) { const wait = Number(r.headers.get("retry-after")); throw Object.assign(new Error(`${at}: ${r.status}`), { status: r.status, retryAfter: Number.isFinite(wait) ? wait * 1000 : null }); }
  const bytes = new Uint8Array(await r.arrayBuffer());
  if (bytes.length > MOST || labelOfBytes(bytes) !== label) throw new Error(`${at}: bytes are not this κ`);
  return bytes;
}

/**
 * An object read through its block list (kappa-tree.mjs), `parallel` blocks at a time, spread over every holder found so far.
 * Each block goes to the least busy holder that has not failed it, at most `perHolder` requests to one holder at a
 * time, then to the next; the DHT is looked up only when no known holder gives it, and whoever it finds joins the set.
 * So the blocks in flight grow with the holders: n holders serve n × perHolder at once.
 * Gives the bytes from `start` to `end` (default: all), each block checked. keep(bytes, cid, kind), if given, gets
 * every block fetched (kind "block" or "node"): chain blocks as they come, and the index nodes only once the whole
 * object is held, so a device that keeps and announces them is never pointed to before it can serve every block.
 * A source that answers "too many requests" or "unavailable" (429, 502, 503, 504) or does not answer in time is not
 * dropped at once: its limit of requests in flight is halved, it is left alone for its Retry-After (at most 30 s) or a
 * doubling pause (0.5 s up to 10 s), each with random spread so many readers do not ask again in step, and the block is
 * asked again. A source is dropped for a block after `retries` such answers (default 6), and a block given by no source
 * within `maxWait` (default 60 s) is refused. Each answer a source gives raises its limit by one, back up to perHolder.
 */
// sources: base URLs (gateways, buckets, mirrors) to use beside the holders the DHT finds; all are asked in turn.
export async function pullTree(dht, root, { parallel = 64, perHolder = 16, start, end, holders = new Set(), sources = [], keep = null, retries = 6, maxWait = 60000, ...options } = {}) {
  for (const s of sources) holders.add(s);
  const busy = new Map(), load = (h) => busy.get(h) ?? 0, nodes = [];
  const cap = new Map(), limit = (h) => cap.get(h) ?? perHolder, resting = new Map(), strikes = new Map();
  const later = (e) => [429, 502, 503, 504].includes(e?.status) || e?.name === "TimeoutError";
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let waiters = [];
  const freed = () => { const w = waiters; waiters = []; for (const f of w) f(); };
  const get = async (cid, kind) => {
    const failed = new Set(), tries = new Map(), until = Date.now() + maxWait;
    for (;;) {
      const live = [...holders].filter((h) => !failed.has(h));
      if (!live.length || Date.now() > until) break;
      const now = Date.now(), free = live.filter((h) => (resting.get(h) ?? 0) <= now);
      if (!free.length) { await sleep(Math.max(20, Math.min(until, ...live.map((h) => resting.get(h))) - now)); continue; }
      const h = free.reduce((x, y) => (load(y) / limit(y) < load(x) / limit(x) ? y : x));
      if (load(h) >= limit(h)) { await new Promise((r) => waiters.push(r)); continue; }
      busy.set(h, load(h) + 1);
      try {
        const bytes = await fetchDirect(h, cid, { reach: options.reach });
        cap.set(h, Math.min(perHolder, limit(h) + 1)); strikes.set(h, 0);
        return kept(cid, bytes, kind);
      } catch (e) {
        const t = (tries.get(h) ?? 0) + 1; tries.set(h, t);
        if (!later(e) || t >= retries) failed.add(h);
        else {
          const k = (strikes.get(h) ?? 0) + 1; strikes.set(h, k); cap.set(h, Math.max(1, limit(h) >> 1));
          const pause = e.retryAfter !== null && e.retryAfter !== undefined ? Math.min(30000, e.retryAfter) : Math.min(10000, 250 * 2 ** k);
          resting.set(h, Math.max(resting.get(h) ?? 0, Date.now() + pause * (0.75 + Math.random() / 2) + Math.random() * 100));
        }
      } finally { busy.set(h, load(h) - 1); freed(); }
    }
    if (!dht) refuse("kappa.unfound", `no source gave ${cid}`);
    const got = await pull(dht, cid, { ...options, path: `/ipfs/${cid}?format=raw` });
    holders.add(got.from); freed();
    return kept(cid, got.bytes, kind);
  };
  const kept = async (cid, bytes, kind) => {
    if (keep) { if (kind === "block") await keep(bytes, cid, kind); else nodes.push([bytes, cid]); }
    return bytes;
  };
  const bytes = await fromTree(root, get, { parallel, start, end });
  if (keep && start === undefined && end === undefined) for (const [b, c] of nodes) await keep(b, c, "node");
  return bytes;
}

/** The bytes of `κ`, from whoever the DHT says holds them, checked against the κ; refused when no holder gives them. */
// reach(host:port) gives the address to fetch from; a test on one machine maps its own public address to 127.0.0.1.
// known: holders to ask first, with no DHT lookup (those that served this object's other blocks).
export async function pull(dht, kappa, { wait = 8000, path = null, reach = (at) => at, known = null, knownWait = 3000 } = {}) {
  await hashReady;
  const label = asLabel(kappa), hex = label.slice("blake3:".length);
  const fetchFrom = async (at, ms) => {
    const r = await fetch(`http://${reach(at)}${path ?? `/kappa/${hex}`}`, { signal: AbortSignal.timeout(ms) });
    if (!r.ok) throw new Error(String(r.status));
    const bytes = new Uint8Array(await r.arrayBuffer());
    if (bytes.length > MOST) throw new Error("too big");
    if (labelOfBytes(bytes) !== label) throw new Error("bytes are not this κ");
    return bytes;
  };
  for (const at of [...(known ?? [])].slice(-3).reverse()) { try { return { bytes: await fetchFrom(at, knownWait), from: at, holders: 1, direct: true }; } catch {} }
  const peers = new Set();
  const onPeer = (peer, infoHash) => { if (infoHash.equals(infoHashOf(label))) peers.add(`${peer.host}:${peer.port}`); };
  dht.on("peer", onPeer);
  // A lookup can end with no peers when replies are slow (a busy device, a lossy path), so it is asked again until
  // someone answers or the wait is over.
  const until = Date.now() + wait;
  while (!peers.size && Date.now() < until) {
    await new Promise((done) => dht.lookup(infoHashOf(label), () => done()));
    const round = Math.min(until, Date.now() + 1000);
    while (!peers.size && Date.now() < round) await new Promise((r) => setTimeout(r, 50));
  }
  dht.removeListener("peer", onPeer);
  const tried = [];
  for (const at of peers) {
    try { return { bytes: await fetchFrom(at, 10000), from: at, holders: peers.size }; } catch (error) { tried.push(`${at}: ${error.message}`); }
  }
  refuse("kappa.unfound", peers.size ? `no holder gave bytes of ${label} (${tried.join("; ")})` : `no holder of ${label} was found`);
}

/**
 * A holder: a device that keeps serving every block it holds, its own or pulled from others, and announces each on the
 * DHT again before announces lapse, so an object stays reachable while any device that read it is online, not only
 * while its publisher is. `hold(bytes)` keeps one more block (checked: it is named by its own digest). `keepPointer`
 * puts signed pointers again as they are (BEP 44 lets any node do this without the key), before they lapse.
 * Gives { port, hold, held, keepPointer, close }.
 */
export async function openHolder(dht, { host = "0.0.0.0", port = 0, every = 15 * 60 * 1000, republish = null } = {}) {
  await hashReady;
  const objects = new Map(), pointers = new Map();
  const served = await serveObjects(objects, { host, port });
  const quietly = new Set();
  const announceAll = () => announce(dht, [...objects.keys()].filter((h) => !quietly.has(h)).map((h) => `blake3:${h}`), served.port).catch(() => {});
  const pending = new Set();
  // quiet: served but not announced. A tree's leaves are found through the holders of its index nodes, so a holder
  // announces those only, and the DHT carries one announce per 4096 leaves rather than one per leaf.
  async function hold(bytes, { quiet = false } = {}) {
    const hex = toHex(blake3(bytes));
    if (objects.has(hex)) return `blake3:${hex}`;
    objects.set(hex, bytes);
    if (quiet) quietly.add(hex);
    // Announced in the background: the block is already served, and readers who know this holder ask it directly.
    else { const p = announce(dht, [`blake3:${hex}`], served.port).catch(() => {}).finally(() => pending.delete(p)); pending.add(p); }
    return `blake3:${hex}`;
  }
  // The UnixFS view of an object this holder keeps whole (its block list and every chain block): dag-pb nodes are kept
  // and announced; the raw leaves are served by cutting them out of the chain blocks already kept, never stored twice.
  async function holdView(list) {
    const local = async (cid) => { const b = objects.get(asLabel(cid).slice(7)); return typeof b === "function" ? b() : b ?? null; };
    const { blocks } = await blocksOf(list, local);
    const payloads = [];
    for (const b of blocks) { const bytes = await local(b.cid); if (!bytes) refuse("kappa.unfound", `block ${b.cid} is not held here`); payloads.push(decode(bytes).data); }
    const view = unixfsOf(payloads);
    for (const [i, leaf] of view.leaves.entries()) { if (!objects.has(leaf.hex)) { const block = blocks[i].cid; objects.set(leaf.hex, () => { const b = objects.get(asLabel(block).slice(7)); return b ? decode(typeof b === "function" ? b() : b).data : null; }); quietly.add(leaf.hex); } }
    for (const bytes of view.nodes.values()) await hold(bytes);
    if (!view.nodes.size) { /* a one-block object: its root is its raw leaf, announced so it can be found */ const hex = view.leaves[0].hex; quietly.delete(hex); announce(dht, [`blake3:${hex}`], served.port).catch(() => {}); }
    return view.root;
  }
  const keepPointer = async (record) => { pointers.set(record.key, record); return republish ? republish(dht, record) : 0; };
  const timer = setInterval(() => { announceAll(); if (republish) for (const r of pointers.values()) republish(dht, r).catch(() => {}); }, every);
  timer.unref?.();
  return { port: served.port, hold, holdView, held: () => objects.size, announced: async () => { while (pending.size) await Promise.all([...pending]); }, keepPointer, close: async () => { clearInterval(timer); await served.close(); } };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [command, a, b] = process.argv.slice(2);
  const bootstrap = process.env.DHT_BOOTSTRAP ? process.env.DHT_BOOTSTRAP.split(",") : null;
  if (command === "serve" && a) {
    await hashReady;
    const objects = new Map();
    for (const name of await readdir(a)) { if (!HEX.test(name)) continue; const bytes = await readFile(join(a, name)); if (labelOfBytes(bytes).slice(7) === name) objects.set(name, bytes); }
    console.error(bootstrap ? "joining the DHT nodes in DHT_BOOTSTRAP" : `joining the public BitTorrent Mainline DHT, and serving ${objects.size} objects to anyone who finds them: its nodes will see this machine's IP address`);
    const served = await serveObjects(objects, { host: process.env.DHT_HOST ?? "0.0.0.0", port: Number(b ?? 0) });
    const dht = await openNode({ bootstrap, host: process.env.DHT_HOST }); await ready(dht, process.env.DHT_HOST);
    await announce(dht, [...objects.keys()].map((h) => `blake3:${h}`), served.port);
    console.error(`announced ${objects.size} objects, served on port ${served.port}`);
  } else if (command === "pull" && a) {
    console.error(bootstrap ? "joining the DHT nodes in DHT_BOOTSTRAP" : "joining the public BitTorrent Mainline DHT: its nodes will see this machine's IP address");
    const dht = await openNode({ bootstrap, host: process.env.DHT_HOST }); await ready(dht, process.env.DHT_HOST);
    try { const got = await pull(dht, a); if (b) await writeFile(b, got.bytes); else process.stdout.write(got.bytes); console.error(`pulled ${got.bytes.length} bytes from ${got.from}, checked`); }
    catch (error) { console.error(error.message); process.exitCode = 1; }
    dht.destroy();
  } else { console.error("usage: kappa-share.mjs serve <dir> [port] | pull <κ> [out]"); process.exit(2); }
}
