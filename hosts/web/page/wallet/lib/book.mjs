// book.mjs: what the wallet remembers on this device besides its sealed secret: the people the person sends to and
// what this wallet sent. Public facts only, kept in this origin's IndexedDB beside the vault, under the Prism ID they
// belong to. Nothing here is a key and nothing here leaves the device.
// What this device sent is noted here. What came in is asked of each network by the host (lib/host.mjs, incoming) and
// is not kept. What another device sent is not shown.
import { account } from "./vault.mjs";
const DB = "hologram-wallet", STORE = "vault", MOST = 200;
const db = () => new Promise((yes, no) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(STORE); r.onsuccess = () => yes(r.result); r.onerror = () => no(r.error); });
const tx = async (mode, f) => { const d = await db(); try { return await new Promise((yes, no) => { const t = d.transaction(STORE, mode), q = f(t.objectStore(STORE)); t.oncomplete = () => yes(q?.result); t.onerror = t.onabort = () => no(t.error); }); } finally { d.close(); } };
const keyOf = () => { const a = account(); return a ? `${a.prism}/book` : null; };
const clean = (b) => ({ people: Array.isArray(b?.people) ? b.people : [], sent: Array.isArray(b?.sent) ? b.sent : [] });

/** { people: [{ name, addresses: [{ network, address }] }], sent: [{ asset, units, to, network, when, id }] }, newest sent first. */
export async function read() { try { return await kept(); } catch { return clean(null); } }
// What a change starts from. A read that fails is an error here, never an empty book: the change would save the empty one.
const kept = async () => clean(await tx("readonly", (s) => s.get(keyOf())));
const write = async (b) => { const k = keyOf(); if (!k) return; await tx("readwrite", (s) => s.put(b, k)); };

/** Is this address already saved, on this network? */
export const knows = (book, network, address) => book.people.some((p) => p.addresses.some((x) => x.network === network && x.address === address));

/** Saves an address under a name. The same name twice is one person with two addresses. */
export async function keep(name, network, address) {
  const b = await kept(), n = String(name).trim().slice(0, 40); if (!n || knows(b, network, address)) return b;
  const same = b.people.find((p) => p.name.toLowerCase() === n.toLowerCase());
  if (same) same.addresses.push({ network, address }); else b.people.push({ name: n, addresses: [{ network, address }] });
  await write(b); return b;
}

/** Forgets a person: their name and every address saved under it. What was sent to them stays in Activity. */
export async function forget(name) { const b = await kept(), n = String(name).trim().toLowerCase(); b.people = b.people.filter((p) => p.name.toLowerCase() !== n); await write(b); return b; }

/** Notes one transfer this device handed to a network. */
export async function sent(entry) {
  const b = await kept(); b.sent.unshift({ way: entry.way === "in" ? "in" : "out", asset: String(entry.asset), units: String(entry.units), to: String(entry.to), network: String(entry.network), when: Date.now(), id: String(entry.id ?? "") });
  b.sent.length = Math.min(b.sent.length, MOST); await write(b); return b;
}
