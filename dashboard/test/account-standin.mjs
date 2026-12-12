// TEST ONLY. Served by test/serve.mjs in place of web/account.mjs, never by the real page.
//
// Passkeys need https and a device authenticator, which a local test page has neither of. This stand-in keeps the
// real Prism ID (shell's prism-id.mjs) and its real check, verifyAction with requirePresence, and replaces only the
// authenticator: a software P-256 key on this page signs the approval with the user-present and user-verified flags.
import * as Prism from "/shell/frame/source/identity/prism-id.mjs";

const RECORD = "holo.account";
const SESSION = "holo.unlocked";
const ACTION = "hologram/unlock/1";
// Prism ID binds passkeys to https origins only; the test page signs as this made-up one.
const ORIGIN = "https://dashboard.test";
const RP = "dashboard.test";
const enc = new TextEncoder();
const b64u = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

const db = () => new Promise((resolve, reject) => {
  const open = indexedDB.open("holohub-dashboard-test", 1);
  open.onupgradeneeded = () => open.result.createObjectStore("held");
  open.onsuccess = () => resolve(open.result);
  open.onerror = () => reject(open.error);
});
const io = async (mode, fn) => { const d = await db(); return new Promise((resolve, reject) => { const t = d.transaction("held", mode); const r = fn(t.objectStore("held")); t.oncomplete = () => resolve(r?.result); t.onerror = () => reject(t.error); }); };

function der(raw) {
  const int = (bytes) => { let b = [...bytes]; while (b.length > 1 && b[0] === 0 && !(b[1] & 0x80)) b.shift(); if (b[0] & 0x80) b = [0, ...b]; return [0x02, b.length, ...b]; };
  const body = [...int(raw.slice(0, 32)), ...int(raw.slice(32))];
  return new Uint8Array([0x30, body.length, ...body]);
}

const presence = (pair) => async (challenge) => {
  const clientData = enc.encode(JSON.stringify({ type: "webauthn.get", challenge: b64u(challenge), origin: ORIGIN }));
  const rp = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(RP)));
  const authData = new Uint8Array([...rp, 0x05, 0, 0, 0, 1]);
  const signed = new Uint8Array([...authData, ...new Uint8Array(await crypto.subtle.digest("SHA-256", clientData))]);
  const raw = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, pair.privateKey, signed));
  return { authenticatorData: b64u(authData), clientDataJSON: b64u(clientData), signature: b64u(der(raw)) };
};

export const saved = () => { try { return JSON.parse(localStorage.getItem(RECORD) ?? "null"); } catch { return null; } };
export const unlockedHere = () => Boolean(saved()) && sessionStorage.getItem(SESSION) === saved()?.prism;
export const lock = () => sessionStorage.removeItem(SESSION);
export const support = async () => ({ webauthn: true, platform: true });

async function signIn(held, pair, record) {
  const audience = ORIGIN;
  const envelope = await Prism.signPersonaAction(held, audience, ACTION, { name: record.name }, { now: Date.now(), presence: presence(pair) });
  const { persona, records } = await Prism.personaFor(held, audience);
  const verdict = await Prism.verifyAction(persona, await Prism.logFromRecords(records), envelope, { audience, now: Date.now(), requirePresence: true });
  if (!verdict.allowed) throw new Error("Your device didn't confirm it's you. Try again.");
  sessionStorage.setItem(SESSION, record.prism);
  return { account: record, envelope };
}

export async function create(name) {
  const clean = String(name ?? "").trim().slice(0, 60);
  if (!clean) throw new Error("Type your name.");
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, false, ["sign", "verify"]);
  const spki = await crypto.subtle.exportKey("spki", pair.publicKey);
  const { kty, crv, x, y } = await crypto.subtle.exportKey("jwk", await crypto.subtle.importKey("spki", spki, { name: "ECDSA", namedCurve: "P-256" }, true, ["verify"]));
  let held = (await Prism.createRecovery(await Prism.createPrism({ deviceClass: "browser", protection: "software" }), { threshold: 1, guardians: [{ paper: true }] })).session;
  held = await Prism.ensurePersona(held, ORIGIN, { presence: { rp: RP, origin: ORIGIN, key: { kty, crv, x, y } } });
  const record = { v: 2, prism: held.prism, name: clean, credential: "test", created: Date.now() };
  await io("readwrite", (s) => s.put({ held, pair }, "me"));
  localStorage.setItem(RECORD, JSON.stringify(record));
  return signIn(held, pair, record);
}

export async function unlock() {
  const record = saved();
  if (!record) throw new Error("There's no account on this device yet.");
  const me = await io("readonly", (s) => s.get("me"));
  if (!me) throw new Error("This browser no longer holds your account.");
  return signIn(me.held, me.pair, record);
}

// TEST ONLY: the steps that cross the relay network (adding a device, joining, recovering) can't run on a local test
// page, so these stand-ins answer as the network would, to walk the screens. The real page uses shell/account.mjs.
const KIT = "holohub-dashboard-test.kit";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export const joinOf = (hash) => new URLSearchParams(String(hash ?? "").replace(/^#/, "")).get("join");
export const loadKit = async () => (localStorage.getItem(KIT) === "saved" ? null : saved() ? { kind: "prism/recovery-kit/1" } : null);
export const forgetKit = async () => localStorage.setItem(KIT, "saved");
export async function recoveryKit() {
  return new File([JSON.stringify({ kind: "prism/recovery-kit/1", prism: saved()?.prism, records: [], share: { threshold: 1 } })], "recovery-kit.json", { type: "application/json" });
}
export async function offerDevice({ onRequest = () => {} } = {}) {
  let stopped = false;
  setTimeout(() => { if (!stopped) onRequest(); }, 2500);
  return { link: `prism-link:test-${Math.random().toString(36).slice(2, 10)}`, stop: () => { stopped = true; }, accept: async (code) => { if (!/^\d{6}$/.test(String(code).trim())) throw Object.assign(new Error("Those digits don't match. Check your other device and try again."), { code: "account.digits" }); await wait(400); } };
}
export async function join(link, name, { onCode = () => {} } = {}) {
  if (!String(link).startsWith("prism-link:") && !joinOf(new URL(link, location.href).hash)) throw Object.assign(new Error("That isn't a link from your other device."), { code: "account.link" });
  onCode("482 913");
  await wait(2500);
  return create(name || "You");
}
export async function restore(kitText, name, { onHelp = () => {} } = {}) {
  let kit = null; try { kit = JSON.parse(kitText); } catch { /* not a kit */ }
  if (kit?.kind !== "prism/recovery-kit/1") throw Object.assign(new Error("That isn't a recovery kit."), { code: "account.kit" });
  if (kit.share?.threshold === 2) onHelp({ link: "prism-help:test", code: "61 07 22" });
  await wait(1200);
  return create(name || "You");
}
