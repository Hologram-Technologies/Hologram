#!/usr/bin/env node
// pointer.mjs: finds, checks and passes on the signed pointer to the current skills index on the BitTorrent Mainline
// DHT (a BEP 44 mutable item; ../kappa-pointer.mjs checks it). It holds no key and signs nothing.
//
//   node pointer.mjs get <publisher key hex>     look the pointer up once, check it, print { key, seq, index, record }
//   node pointer.mjs keep <publisher key hex>    look it up, then put the same signed record again every hour
//
// Both join the public Mainline DHT, which shows this machine's IP address to the DHT nodes it talks to; each says so
// before it starts. `keep` runs only when the person starts it. A record under any other key than the one named, or
// one whose signature fails, is ignored. For tests, DHT_BOOTSTRAP (host:port, comma separated) and DHT_HOST replace
// the public bootstrap nodes and the bound address.
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { checkPointer, bytesHex } from "../kappa-pointer.mjs";

const HOUR = 60 * 60 * 1000;
export const targetOf = (keyHex) => createHash("sha1").update(Buffer.from(keyHex, "hex")).digest();
const recordOf = (got) => ({ key: bytesHex(got.k), seq: got.seq, value: Buffer.from(got.v).toString("utf8"), sig: bytesHex(got.sig) });

/**
 * A DHT node, public unless `bootstrap` names others. The DHT library is loaded here, only when a node is opened: the
 * bridge starts, pairs and serves with no DHT code loaded and no network beyond 127.0.0.1.
 */
export async function openNode({ bootstrap = null, host = undefined } = {}) {
  const { default: DHT } = await import("bittorrent-dht");
  return new DHT({ ...(bootstrap ? { bootstrap } : {}), ...(host ? { host } : {}), verify: () => true });
}
export const ready = (dht, host) => new Promise((done) => (host ? dht.listen(0, host, () => done()) : dht.once("ready", done)));

/** The pointer under `key`, checked, or null when none is found or it does not check. */
export async function getPointer(dht, key) {
  const got = await new Promise((done, fail) => dht.get(targetOf(key), (e, r) => (e ? fail(e) : done(r)))).catch(() => null);
  if (!got || bytesHex(got.k) !== key) return null;
  const record = recordOf(got);
  try { return { ...(await checkPointer(record)), record }; } catch { return null; }
}

/** Put a checked record again as it is (BEP 44 lets any node do this without the key). Gives how many nodes took it. */
export async function republish(dht, record) {
  await checkPointer(record);
  return new Promise((done, fail) => dht.put({ k: Buffer.from(record.key, "hex"), v: Buffer.from(record.value, "utf8"), seq: record.seq, sig: Buffer.from(record.sig, "hex") }, (e, h, n) => (e ? fail(e) : done(n))));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [command, key] = process.argv.slice(2);
  if (!["get", "keep"].includes(command) || !/^[0-9a-f]{64}$/.test(key ?? "")) { console.error("usage: pointer.mjs get|keep <publisher key, 64 hex>"); process.exit(2); }
  const bootstrap = process.env.DHT_BOOTSTRAP ? process.env.DHT_BOOTSTRAP.split(",") : null;
  console.error(bootstrap ? `joining the DHT nodes named in DHT_BOOTSTRAP` : "joining the public BitTorrent Mainline DHT: its nodes will see this machine's IP address");
  const dht = await openNode({ bootstrap, host: process.env.DHT_HOST });
  await ready(dht, process.env.DHT_HOST);
  const found = await getPointer(dht, key);
  console.log(JSON.stringify(found));
  if (command === "get" || !found) { dht.destroy(); process.exit(found ? 0 : 1); }
  let last = found.record;
  const keep = async () => { const now = await getPointer(dht, key); if (now && now.seq >= last.seq) last = now.record; const n = await republish(dht, last).catch(() => 0); console.error(`kept seq ${last.seq} on ${n} nodes`); };
  await keep();
  setInterval(keep, HOUR);
}
