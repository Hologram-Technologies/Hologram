// kappa-catalogue.mjs: every storage provider a person can use, centralized and decentralized, in one list, and one
// way to open any of them as a block source.
//
// Offered order (kappa-rules offeredBefore): free with no account first, then a free tier, then a trial, then paid; within
// each, a decentralized network before one company; then by label. The order is fixed from the recorded facts below and
// kappa-provider-facts.mjs, never measured, and a person's own order wins. Reading order is separate and by kind
// (kappa-sources.mjs KIND_ORDER).
//
// Secure is a rule for every row, not a rank: whatever a provider returns is checked against its address and a wrong
// holder is struck (openSources); keys are given to a signer, never typed into a page that shows the bytes; anything
// personal is sealed on the device first (kappa-private.mjs), so a provider holds only what it cannot read.
//
// `network`: "decentralized" when the bytes are kept by a network of independent holders (IPFS, Storj, Filecoin, the
// Mainline DHT, this device); "one company" otherwise. A company that serves a decentralized network through its own
// servers (Filebase, holohub.io) is decentralized for the bytes and one company for the service: `via` says so.
// `free`: "no account" | "free tier" | "trial" | "paid". `does`: "read" | "read, write" | "pointers".
import { PROVIDERS, providerSource, s3Source, pinSource, registrySource, rangedSource, httpRange } from "./kappa-providers.mjs";
import { PROVIDER_FACTS } from "./kappa-provider-facts.mjs";
import { gatewaySource } from "./kappa-sources.mjs";

const refuse = (code, message) => { throw Object.assign(new Error(message), { code }); };
const FREE = ["no account", "free tier", "trial", "paid"];
const NETWORK = ["decentralized", "one company"];

const own = (id, label, network, free, does, via, needs) => Object.freeze({ id, label, network, free, does, via, needs: Object.freeze(needs) });
// Rows that need no provider account. `needs` lists what a person or the app gives.
const OPEN = [
  own("device", "This device", "decentralized", "no account", "read, write", "the browser's own storage", []),
  own("holohub-ipfs", "holohub.io IPFS", "decentralized", "no account", "read", "IPFS blocks served by holohub.io", []),
  own("ipfs-gateway", "Any IPFS gateway", "decentralized", "no account", "read", "a trustless IPFS gateway you name", ["gateway"]),
  own("mainline-dht", "BitTorrent Mainline DHT", "decentralized", "no account", "pointers", "signed pointers no one hosts; needs the desktop app", ["find"]),
  own("kappa-registry", "κ registry", "decentralized", "no account", "read, write", "an OCI registry by κ", ["base", "namespace"]),
  own("hugging-face", "Hugging Face files", "one company", "no account", "read", "byte ranges of public model files", ["table"]),
];
// S3 hosts for decentralized stores reached through an S3 face, checked by an unsigned request on 2026-12-12 (each
// answered as an S3 service: a key or argument error). Others in PROVIDER_FACTS take the endpoint from the person.
const S3_HOST = Object.freeze({ storj: "https://gateway.storjshare.io", "impossible-cloud": "https://eu-central-2.storage.impossibleapi.net" });
const NET = Object.freeze({ storj: "decentralized", "fil-one": "decentralized", akave: "decentralized", filebase: "decentralized", "impossible-cloud": "decentralized" });
const freeOf = (f) => (f.free == null ? "paid" : /^trial/.test(f.free) ? "trial" : "free tier");

const ACCOUNT = Object.entries(PROVIDER_FACTS).map(([id, f]) => own(id, f.label, NET[id] ?? "one company", freeOf(f), "read, write",
  id === "filebase" ? "S3, and IPFS pinning" : f.via === "custom" ? (S3_HOST[id] ? "S3" : "S3, endpoint from you") : "S3",
  ["bucket", "keys", ...(f.via === "custom" && !S3_HOST[id] ? ["endpoint"] : []), ...(f.via === "cloudflare-r2" ? ["account"] : [])]));

// Rows that need no account, in the order they are offered: this device, then the hub, then open networks.
const OPEN_ORDER = ["device", "holohub-ipfs", "kappa-registry", "ipfs-gateway", "mainline-dht", "hugging-face"];

/** Whether row a is offered before row b (kappa-rules offeredBefore). */
export const offeredBefore = (a, b) => {
  const fa = FREE.indexOf(a.free), fb = FREE.indexOf(b.free), na = NETWORK.indexOf(a.network), nb = NETWORK.indexOf(b.network);
  const oa = OPEN_ORDER.indexOf(a.id), ob = OPEN_ORDER.indexOf(b.id);
  return fa < fb || (fa === fb && (na < nb || (na === nb && (oa !== ob ? (oa < 0 ? 1e9 : oa) < (ob < 0 ? 1e9 : ob) : a.label.localeCompare(b.label, "en") < 0))));
};

/** Every provider, in offered order. */
export const CATALOGUE = Object.freeze([...OPEN, ...ACCOUNT, own("custom", "Another S3-compatible store", "one company", "paid", "read, write", "S3, endpoint from you", ["bucket", "keys", "endpoint"])]
  .sort((a, b) => (offeredBefore(a, b) ? -1 : offeredBefore(b, a) ? 1 : 0)));

/** The device's own store as a block source with has/keep: `backing` from backing.mjs (OPFS, IndexedDB, memory). */
export function deviceSource(backing, name = "this device") {
  const path = (cid) => `blocks/${String(cid)}`;
  return {
    name, kind: "held",
    get: async (cid) => backing.get(path(cid)),
    has: async (cid) => backing.has(path(cid)),
    keep: async (cid, bytes) => backing.put(path(cid), bytes),
    put: async (cid, bytes) => backing.put(path(cid), bytes),
    remove: async (cid) => backing.delete(path(cid)),
  };
}

/**
 * Opens catalogue row `id` as a block source. `settings` holds what the row's `needs` names: bucket, accessKeyId and
 * secretAccessKey ("keys"), endpoint, account, region, gateway, base and namespace, find and buckets/channels
 * (mainline-dht is opened by kappa-providers pointerSource, which needs the host's DHT lookup), table and range.
 */
export function openProvider(id, settings = {}) {
  const row = CATALOGUE.find((r) => r.id === id) ?? refuse("catalogue.unknown", `no provider ${id}`);
  const name = settings.name ?? row.label;
  switch (id) {
    case "device": return deviceSource(settings.backing ?? refuse("catalogue.needs", "this device needs a backing"), name);
    case "holohub-ipfs": return gatewaySource(name, "https://holohub.io", settings.fetch);
    case "ipfs-gateway": return gatewaySource(name, settings.gateway ?? refuse("catalogue.needs", "name the gateway"), settings.fetch);
    case "kappa-registry": return registrySource(name, settings);
    case "hugging-face": return rangedSource(name, { table: settings.table, range: settings.range ?? httpRange({ url: settings.url }) });
    case "mainline-dht": refuse("catalogue.host", "the Mainline DHT is opened with pointerSource and the host's lookup");
  }
  const { endpoint: given, ...fixed } = settings; // a provider with its own host takes no endpoint
  // Filebase: reads and writes through S3; with a gateway named, it also pins (one CAR, root checked) for IPFS.
  if (id === "filebase" && settings.gateway) return { ...pinSource(name, { ...fixed, endpoint: PROVIDERS.filebase.endpoint }), ...providerSource("filebase", { ...fixed, name }) };
  if (Object.hasOwn(PROVIDERS, id) && id !== "custom") return providerSource(id, { ...fixed, name });
  const endpoint = S3_HOST[id] ?? given ?? refuse("catalogue.needs", `${row.label} needs its endpoint`);
  return { ...providerSource("custom", { ...fixed, endpoint, name }), provider: id };
}

/** The S3 host a row's blocks go to with the provider's default region, or null when the person gives it. */
export function hostOf(id, { region, account } = {}) {
  if (S3_HOST[id]) return S3_HOST[id];
  const row = PROVIDERS[id];
  if (!row?.endpoint || (row.endpoint.includes("{account}") && !account)) return null;
  return row.endpoint.replace("{region}", region ?? row.region).replace("{account}", account);
}
