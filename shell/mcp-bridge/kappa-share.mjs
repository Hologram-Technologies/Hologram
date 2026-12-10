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
import { fromBlocks } from "../kappa-blocks.mjs";
import { openNode, ready } from "./pointer.mjs";

const HEX = /^[0-9a-f]{64}$/;
const MOST = 16 * 1024 * 1024;
const refuse = (code, message) => { throw Object.assign(new Error(message), { code }); };
/** The DHT key an object is announced under: the first 20 bytes of its BLAKE3 digest. */
export const infoHashOf = (label) => Buffer.from(asLabel(label).slice("blake3:".length, "blake3:".length + 40), "hex");
const labelOfBytes = (bytes) => `blake3:${toHex(blake3(bytes))}`;

/** Serve `objects` (Map hex -> bytes) on host:port: GET /kappa/<hex> gives the bytes. Gives { port, close }. */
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
    const bytes = hex ? objects.get(hex) : null;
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
/** A whole object by the CID of its first block: each block pulled by CID through the DHT and checked. */
export const pullObject = (dht, root, options) => fromBlocks(root, (cid) => pullBlock(dht, cid, options));

/** The bytes of `κ`, from whoever the DHT says holds them, checked against the κ; refused when no holder gives them. */
// reach(host:port) gives the address to fetch from; a test on one machine maps its own public address to 127.0.0.1.
export async function pull(dht, kappa, { wait = 8000, path = null, reach = (at) => at } = {}) {
  await hashReady;
  const label = asLabel(kappa), hex = label.slice("blake3:".length);
  const peers = new Set();
  const onPeer = (peer, infoHash) => { if (infoHash.equals(infoHashOf(label))) peers.add(`${peer.host}:${peer.port}`); };
  dht.on("peer", onPeer);
  await new Promise((done) => dht.lookup(infoHashOf(label), () => done()));
  const until = Date.now() + wait;
  while (!peers.size && Date.now() < until) await new Promise((r) => setTimeout(r, 100));
  dht.removeListener("peer", onPeer);
  const tried = [];
  for (const at of peers) {
    try {
      const r = await fetch(`http://${reach(at)}${path ?? `/kappa/${hex}`}`, { signal: AbortSignal.timeout(10000) });
      if (!r.ok) { tried.push(`${at}: ${r.status}`); continue; }
      const bytes = new Uint8Array(await r.arrayBuffer());
      if (bytes.length > MOST) { tried.push(`${at}: too big`); continue; }
      if (labelOfBytes(bytes) !== label) { tried.push(`${at}: bytes are not this κ`); continue; }
      return { bytes, from: at, holders: peers.size };
    } catch (error) { tried.push(`${at}: ${error.message}`); }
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
  const announceAll = () => announce(dht, [...objects.keys()].map((h) => `blake3:${h}`), served.port).catch(() => {});
  async function hold(bytes) {
    const hex = toHex(blake3(bytes));
    if (objects.has(hex)) return `blake3:${hex}`;
    objects.set(hex, bytes);
    await announce(dht, [`blake3:${hex}`], served.port);
    return `blake3:${hex}`;
  }
  const keepPointer = async (record) => { pointers.set(record.key, record); return republish ? republish(dht, record) : 0; };
  const timer = setInterval(() => { announceAll(); if (republish) for (const r of pointers.values()) republish(dht, r).catch(() => {}); }, every);
  timer.unref?.();
  return { port: served.port, hold, held: () => objects.size, keepPointer, close: async () => { clearInterval(timer); await served.close(); } };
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
