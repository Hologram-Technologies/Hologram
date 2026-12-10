// addons.mjs: a client of the open add-on protocol (a manifest at .../manifest.json and resources at
// /{resource}/{type}/{id}[/{extra}].json). Fixed code: it fetches and keeps; it decides nothing about which add-on is
// asked (the model's `asks` does) or what is offered first (the model's `ranked`).
// Every answer is kept on the device as a record under the BLAKE3 address of its canonical text, and the request's
// address on the network is remembered as a name for it. A later ask is answered from the device at once and refreshed
// from the network underneath; `onFresh` is called only when the fresh answer has another address.
// No request carries a cookie or a referrer. An http address is asked as https or not at all.
import { keepNamed, recordNamed, named, name, getRecord, putRecord, addressOf } from "./store.mjs";

const LIST = "addons";                    // name of the record that lists the installed add-ons, in the person's order
export const stat = { asked: 0, fromDevice: 0, fromNetwork: 0, failed: 0, bytes: 0, changed: 0 };
const secure = (u) => { const url = new URL(String(u).trim().replace(/^stremio:\/\//i, "https://")); const local = ["localhost", "127.0.0.1"].includes(url.hostname); if (url.protocol === "http:" && !local) url.protocol = "https:"; if (url.protocol !== "https:" && !(local && url.protocol === "http:")) throw new Error("only https addresses are asked"); return url; };
export const secureUrl = (u) => { try { return secure(u).href; } catch { return null; } };
const baseOf = (manifestUrl) => manifestUrl.replace(/\/manifest\.json(\?.*)?$/, "");

async function fetchJson(url, ms = 12000) {
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), ms);
  try {
    const answer = await fetch(url, { credentials: "omit", referrerPolicy: "no-referrer", signal: stop.signal, cache: "no-cache" });
    if (!answer.ok) throw new Error(`status ${answer.status}`);
    const text = await answer.text(); stat.bytes += text.length;
    return JSON.parse(text);
  } finally { clearTimeout(timer); }
}

/** What a manifest declares, as the model's rule reads it: one row per resource with its own types and id prefixes. */
export function needsOf(manifest) {
  const types = Array.isArray(manifest.types) ? manifest.types : [], prefixes = Array.isArray(manifest.idPrefixes) ? manifest.idPrefixes : [];
  const rows = [];
  for (const r of Array.isArray(manifest.resources) ? manifest.resources : []) {
    if (typeof r === "string") rows.push({ name: r, types, prefixes });
    else if (r && typeof r.name === "string") rows.push({ name: r.name, types: Array.isArray(r.types) ? r.types : types, prefixes: Array.isArray(r.idPrefixes) ? r.idPrefixes : [] });
  }
  // a catalogue is asked for whenever it is listed, whatever `resources` says for other things
  const listed = [...new Set((manifest.catalogs ?? []).map((c) => c.type))];
  if (listed.length && !rows.some((r) => r.name === "catalog")) rows.push({ name: "catalog", types: listed, prefixes: [] });
  return rows.map((r) => ({ name: r.name, types: r.types.filter((t) => typeof t === "string"), prefixes: r.prefixes.filter((p) => typeof p === "string" && p !== "") }));
}
const sound = (m) => m && typeof m.id === "string" && typeof m.name === "string" && typeof m.version === "string" && Array.isArray(m.resources) && Array.isArray(m.types);

export async function installed() { return (await recordNamed(LIST))?.addons ?? []; }
const keepList = (addons) => keepNamed(LIST, { profile: "hologram/video-addons/1", addons });
/** Reads a manifest and adds the add-on to the end of the list. Answers { address, manifest }. */
export async function install(address) {
  const url = secure(address).href; if (!/\/manifest\.json(\?.*)?$/.test(url)) throw new Error("the address must end in /manifest.json");
  const manifest = await fetchJson(url);
  if (!sound(manifest)) throw new Error("this is not an add-on manifest (id, name, version, resources and types are required)");
  const at = await putRecord(manifest), list = (await installed()).filter((a) => a.url !== url && a.id !== manifest.id);
  list.push({ url, id: manifest.id, manifest: at });
  await keepList(list);
  return { address: at, manifest };
}
export async function remove(url) { await keepList((await installed()).filter((a) => a.url !== url)); }
export async function move(url, by) { const list = await installed(), i = list.findIndex((a) => a.url === url), j = i + by; if (i < 0 || j < 0 || j >= list.length) return; [list[i], list[j]] = [list[j], list[i]]; await keepList(list); }
/** The installed add-ons with their manifests read from the device and checked by address. */
export async function loaded() {
  const out = [];
  for (const a of await installed()) { const manifest = await getRecord(a.manifest); if (sound(manifest)) out.push({ url: a.url, base: baseOf(a.url), address: a.manifest, manifest, needs: needsOf(manifest) }); }
  return out;
}
/** Reads each manifest again; a changed one gets a new address. Answers how many changed. */
export async function refreshManifests() {
  const list = await installed(); let changed = 0;
  await Promise.all(list.map(async (a) => { try { const m = await fetchJson(a.url); if (sound(m)) { const at = addressOf(m); if (at !== a.manifest) { a.manifest = await putRecord(m); a.id = m.id; changed++; } } } catch {} }));
  if (changed) await keepList(list);
  return changed;
}

const extraText = (extra) => Object.entries(extra ?? {}).filter(([, v]) => v !== undefined && v !== null && v !== "").map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join("&");
export const resourceUrl = (addon, resource, type, id, extra) => { const e = extraText(extra); return `${addon.base}/${resource}/${encodeURIComponent(type)}/${encodeURIComponent(id)}${e ? `/${e}` : ""}.json`; };

/** One resource of one add-on. Answers { record, address, from: "device" | "network" } or null. With a kept answer the
 *  network is read underneath and `onFresh(record, address)` is called if the answer changed. */
export async function ask(addon, resource, type, id, extra, onFresh) {
  const url = resourceUrl(addon, resource, type, id, extra), key = `ask:${url}`;
  stat.asked++;
  const fresh = async () => {
    try { const record = await fetchJson(url); if (!record || typeof record !== "object") throw new Error("not an object"); const before = named(key), address = await putRecord(record); name(key, address); stat.fromNetwork++; return { record, address, from: "network", changed: before !== address }; }
    catch (error) { stat.failed++; return { failed: String(error.message ?? error) }; }
  };
  const kept = await recordNamed(key);
  if (kept) {
    stat.fromDevice++;
    fresh().then((f) => { if (f.record && f.changed) { stat.changed++; onFresh?.(f.record, f.address); } });
    return { record: kept, address: named(key), from: "device" };
  }
  const f = await fresh();
  return f.record ? f : null;
}
