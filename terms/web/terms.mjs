// Your terms: the one call every app and provider path makes before it acts for the person.
//
// It decides nothing. Every decision is the checked terms app's answer (terms.holo, LexLean, 10 theorems proved by
// Lean's kernel). What stays here, outside LexLean, and why:
// - loading and running the holo (its own BLAKE3 identities checked by the reader);
// - Prism ID: signing and verifying records is the device key's job (prism-id.mjs), never the model's;
// - keeping the person's records on this device (IndexedDB) and reading a party's agreement from its row;
// - reshaping records into the one line of numbers the app reads: transport framing, no decisions.
//
// Contract hologram.terms/1 (holohub-terms.md):
//   const r = await check({ kind: "infer", party: { name, terms } });  // r = { go, code, reason }
//   party.terms is { agreement: { prism, records, envelope } } when the party signed the person's terms,
//   { policy: { train, keep, log, share, track, copy } } when it only publishes a data policy, or absent.
import { load } from "./vendor/prism-code/src/browser.mjs";
import { blake3Hex } from "./vendor/prism-code/src/blake3.mjs";
import { createPrism, signAction, verifyAction, logFromRecords } from "./vendor/prism-id.mjs";

export const AUDIENCE = "holohub.io";
const YEAR = 366 * 86400 * 1000;
const KINDS = { pay: 0, store: 1, infer: 2, "q-read": 3, "q-act": 4 };
export const CHOICES = ["train", "keep", "log", "share", "track", "copy", "published", "unstated"];
export const DEFAULTS = Object.freeze({ train: 0, keep: 0, log: 0, share: 0, track: 0, copy: 1, published: 1, unstated: 1 });
const PRACTICES = ["train", "keep", "log", "share", "track", "copy"];
const enc = new TextEncoder();
const dec = new TextDecoder();

// ---------------------------------------------------------------- the checked app
let app = null;
const holo = () => (app ??= load(new URL("./terms.holo", import.meta.url).href).then((a) => {
  if (!a.identities?.verified) throw new Error("unverified");
  return a;
}).catch((error) => { app = null; throw error; }));
export async function ask(text) {
  return dec.decode(await (await holo()).dispatch(enc.encode(text)));
}

// ---------------------------------------------------------------- the person's records, on this device
// One Prism ID on holohub: the same device key Q uses (its store "holohub-q", key "session").
const open = (name, store) => new Promise((ok, no) => {
  const r = indexedDB.open(name, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(store);
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});
const kv = (name) => {
  const db = open(name, "kv");
  return {
    get: async (k) => { const d = await db; return new Promise((ok, no) => { const t = d.transaction("kv", "readonly"); const r = t.objectStore("kv").get(k); t.oncomplete = () => ok(r.result); t.onerror = () => no(t.error); }); },
    put: async (k, v) => { const d = await db; return new Promise((ok, no) => { const t = d.transaction("kv", "readwrite"); t.objectStore("kv").put(v, k); t.oncomplete = () => ok(); t.onerror = () => no(t.error); }); },
  };
};
const ids = kv("holohub-q");
const store = kv("holohub-terms");

export async function prismId({ create = false } = {}) {
  let s = (await ids.get("session")) ?? null;
  if (!s && create) { s = await createPrism({ deviceClass: "browser", protection: "software" }); await ids.put("session", s); }
  return s;
}

export const kappaOf = (text) => `blake3:${blake3Hex(enc.encode(text))}`;
// The 48-bit tag of a κ the check compares; the full κ is compared here too, before the tag is used.
const tagOf = (kappa) => (/^blake3:[0-9a-f]{64}$/.test(kappa) ? Number.parseInt(kappa.slice(7, 19), 16) : 0);
const fields = (record) => Object.fromEntries(record.split("\n").filter(Boolean).map((l) => { const i = l.indexOf(" "); return [l.slice(0, i), l.slice(i + 1)]; }));
const bit = (word) => (word === "yes" ? 1 : 0);

/** The person's terms as they stand: choices, version, κ, whether the signature checks, and whether withdrawn. */
export async function current() {
  const s = await prismId();
  const kept = await store.get("terms");
  const withdrawn = await store.get("withdrawn");
  if (!s || !kept) return { signedIn: Boolean(s), set: false, version: 0, choices: { ...DEFAULTS }, kappa: "", signed: false, withdrawn: false };
  const ok = await verifyAction(s.prism, s.log, kept.envelope, { audience: AUDIENCE, now: Date.now(), window: YEAR });
  const p = kept.envelope.body.payload;
  const signed = ok.allowed && kept.envelope.body.action === "terms.set" && p.kappa === kappaOf(p.record) && p.record === kept.record;
  const f = fields(kept.record);
  // A record from before a choice existed takes that choice's default.
  const choices = Object.fromEntries(CHOICES.map((c) => [c, f[c] === undefined ? DEFAULTS[c] : bit(f[c])]));
  let out = false;
  if (withdrawn) {
    const w = await verifyAction(s.prism, s.log, withdrawn.envelope, { audience: AUDIENCE, now: Date.now(), window: YEAR });
    out = w.allowed && withdrawn.envelope.body.action === "terms.withdraw" && Number(fields(withdrawn.record).version) === Number(f.version);
  }
  return { signedIn: true, set: true, version: Number(f.version), choices, kappa: kept.kappa, record: kept.record, at: Number(f.at), signed, withdrawn: out };
}

/** Sign and keep new terms. Each save is a new version with a new κ, so earlier agreements no longer cover it. */
export async function setTerms(choices) {
  const s = await prismId({ create: true });
  const before = await current();
  const version = before.set ? before.version + 1 : 1;
  const at = Math.floor(Date.now() / 1000);
  const record = await ask(`2 ${version} ${CHOICES.map((c) => (choices[c] ? 1 : 0)).join(" ")} ${at}`);
  if (record.startsWith("refused")) throw new Error(record);
  const kappa = kappaOf(record);
  const envelope = await signAction(s, "terms.set", { kappa, record }, { now: Date.now(), audience: AUDIENCE });
  await store.put("terms", { record, kappa, envelope });
  await store.put("withdrawn", null);
  return current();
}

/** Withdraw: a signed record naming the version withdrawn. Every later check refuses until new terms are signed. */
export async function withdraw() {
  const s = await prismId({ create: true });
  const now = await current();
  if (!now.set) return now;
  const record = await ask(`3 ${now.version} ${Math.floor(Date.now() / 1000)}`);
  const envelope = await signAction(s, "terms.withdraw", { kappa: kappaOf(record), record }, { now: Date.now(), audience: AUDIENCE });
  await store.put("withdrawn", { record, envelope });
  return current();
}

/** The agreement record text a party signs, from the app (mode 4). basis: 2 signed, 1 published policy matched. */
export async function agreementText(basis, terms, name, practices) {
  return ask(`4 ${basis} ${terms.version} ${PRACTICES.map((p) => (practices[p] ? 1 : 0)).join(" ")} ${Math.floor(Date.now() / 1000)}\n${terms.kappa} ${name}`);
}

// ---------------------------------------------------------------- a party's agreement, as the check reads it
async function agreementOf(party, terms) {
  const name = String(party?.name ?? "").toLowerCase();
  const t = party?.terms;
  const none = { basis: 0, valid: 0, version: 0, tag: 0, practices: {} };
  if (t?.agreement) {
    // Signed by the party's own Prism ID: the record must name the κ it signed, and its κ must be what was signed.
    // The party sends its identity history as a list of records; the device rebuilds and checks it.
    const { prism, records, envelope } = t.agreement;
    const log = await logFromRecords(records ?? []).catch(() => new Map());
    const v = await verifyAction(prism, log, envelope, { audience: AUDIENCE, now: Date.now(), window: YEAR }).catch(() => ({ allowed: false }));
    const p = envelope?.body?.payload ?? {};
    const f = fields(String(p.record ?? ""));
    const named = String(p.record ?? "").split("\n").find((l) => l.startsWith("terms and party ")) ?? "";
    const [kappa, who] = named.slice("terms and party ".length).split(" ");
    const valid = v.allowed && envelope.body.action === "terms.agree" && p.kappa === kappaOf(p.record) && who === name && f.basis === "signed" ? 1 : 0;
    const practices = Object.fromEntries(PRACTICES.map((x) => [x, bit(f[x])]));
    await keepAgreement(name, { basis: "signed", record: p.record, kappa: p.kappa, at: Number(f.at), prism });
    return { basis: 2, valid, version: Number(f.version) || 0, tag: kappa === terms.kappa || tagOf(kappa) !== tagOf(terms.kappa) ? tagOf(kappa) : tagOf(kappa) ^ 1, practices };
  }
  if (t?.policy) {
    // Only a published policy: the device writes the match as an agreement record, signed by the person, so the
    // person holds a record of what the party said it does and when; the check still decides.
    const s = await prismId();
    if (!s || !terms.set) return { ...none, basis: 1 };
    const practices = Object.fromEntries(PRACTICES.map((x) => [x, t.policy[x] ? 1 : 0]));
    const record = await agreementText(1, terms, name, practices);
    if (record.startsWith("refused")) return none;
    const kappa = kappaOf(record);
    const envelope = await signAction(s, "terms.match", { kappa, record }, { now: Date.now(), audience: AUDIENCE });
    const v = await verifyAction(s.prism, s.log, envelope, { audience: AUDIENCE, now: Date.now(), window: YEAR });
    await keepAgreement(name, { basis: "published", record, kappa, at: Number(fields(record).at) });
    return { basis: 1, valid: v.allowed ? 1 : 0, version: terms.version, tag: tagOf(terms.kappa), practices };
  }
  return none;
}

async function keepAgreement(name, entry) {
  const all = (await store.get("agreements")) ?? {};
  const old = all[name];
  if (!old || old.kappa !== entry.kappa) all[name] = { ...entry, first: old?.first ?? entry.at };
  await store.put("agreements", all);
}
export const agreements = async () => (await store.get("agreements")) ?? {};

/** The check. Every enforcement point calls this, and acts only when go is true. */
export async function check({ kind, party }) {
  const terms = await current();
  const a = await agreementOf(party, terms);
  const c = terms.choices;
  const line = [1, KINDS[kind] ?? 9, terms.withdrawn ? 1 : 0, terms.set && terms.signed ? 1 : 0, terms.version, tagOf(terms.kappa),
    a.basis, a.valid, a.version, a.tag,
    ...["keep", "log", "train", "share", "track", "copy"].map((x) => a.practices[x] ?? 0),
    c.keep, c.log, c.train, c.share, c.track, c.copy, c.published, c.unstated ?? 1].join(" ");
  const out = await ask(line);
  const [code, ...rest] = out.split("\n");
  const n = Number(code);
  const name = String(party?.label ?? party?.name ?? "This provider");
  const reason = rest.join("\n").replaceAll("{0}", name);
  // 0: agreed. 15: no terms stated, and the person allows that; it acts, but is never shown as agreed.
  return { go: n === 0 || n === 15, unstated: n === 15, code: Number.isInteger(n) ? n : 14, reason: Number.isInteger(n) ? reason : "That check could not be read." };
}
