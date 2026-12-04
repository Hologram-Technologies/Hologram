// A person's account on this computer: their Prism ID, unlocked by the device's own fingerprint, face or PIN. No
// email, no password, no server, and no company's cloud in between.
//
// The account is the Prism ID this site's pages share (the frame's, in this origin's IndexedDB `prism-id`): keys the
// browser makes and never exports, a signed log of the id's devices, and a recovery kit. This site gets a persona of
// the id (Prism ID's ensurePersona), and the persona's device here is bound to a passkey made on this device's own
// secure hardware (`presence`). Unlocking is that device signing one action, "hologram/unlock/1", which only the
// person's verified fingerprint, face or PIN approves: the passkey's assertion covers exactly that action, and Prism
// ID's verifyAction with requirePresence checks it, as anyone shown the action could.
//
// Nothing about the account depends on a passkey being synced anywhere: the id lives in the person's own devices,
// joins another device by Prism ID's link (a QR code and six digits), and comes back from its recovery kit.
// What this page keeps in localStorage is public: the account's name, its Prism ID and its passkey's id.

const RECORD = "holo.account";
const SESSION = "holo.unlocked";
const ACTION = "hologram/unlock/1";
const ONE_PAPER_SHARE = { threshold: 1, guardians: [{ paper: true }] };
const enc = new TextEncoder();
const dec = new TextDecoder();

let module = null;
/** Prism ID itself, the module the frame pins (frame/source/identity/prism-id.mjs, from stitch, stitch.lock). */
export const prismId = () => (module ??= import("./frame/source/identity/prism-id.mjs").catch((error) => { module = null; throw error; }));

export const b64u = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export const unb64u = (text) => Uint8Array.from(atob(String(text).replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

/** A person's name as kept in the passkey's user handle: 16 random bytes, then the name (at most 48 bytes of it). */
export function userHandle(name, random = crypto.getRandomValues(new Uint8Array(16))) {
  const text = enc.encode(name);
  let cut = Math.min(text.length, 48);
  while (cut > 0 && (text[cut] & 0xc0) === 0x80) cut -= 1; // never split a character
  const out = new Uint8Array(16 + cut);
  out.set(random.slice(0, 16));
  out.set(text.slice(0, cut), 16);
  return out;
}
export const nameOfHandle = (handle) => dec.decode(new Uint8Array(handle).slice(16)) || "Account";

/** A soft colour for the account's avatar, from its Prism ID. */
export const hueOf = (prism) => (Number.parseInt(String(prism).replace(/^sha256:/, "").slice(0, 2), 16) * 360 / 256) | 0;
export const initials = (name) => (String(name).trim().split(/\s+/).map((w) => [...w][0] ?? "").slice(0, 2).join("") || "·").toUpperCase();

// This origin's Prism ID store, shared with the frame: "self" is the device and its view of the id, "kit" the
// recovery kit until it is saved. IndexedDB keeps CryptoKeys as they are, so a non-extractable key stays one.
const store = (mode, work) => new Promise((done, fail) => {
  const open = indexedDB.open("prism-id", 1);
  open.onupgradeneeded = () => open.result.createObjectStore("prism");
  open.onerror = () => fail(open.error);
  open.onsuccess = () => {
    const tx = open.result.transaction("prism", mode);
    const request = work(tx.objectStore("prism"));
    tx.oncomplete = () => (open.result.close(), done(request?.result));
    tx.onerror = () => (open.result.close(), fail(tx.error));
  };
});
const loadDevice = () => store("readonly", (s) => s.get("self")).catch(() => null);
const saveDevice = (held) => store("readwrite", (s) => s.put(held, "self"));
export const loadKit = () => store("readonly", (s) => s.get("kit")).catch(() => null);
export const forgetKit = () => store("readwrite", (s) => s.delete("kit"));

export const saved = (storage = globalThis.localStorage) => { try { return JSON.parse(storage.getItem(RECORD) ?? "null"); } catch { return null; } };
const keep = (record) => { try { localStorage.setItem(RECORD, JSON.stringify(record)); } catch { /* shown, not kept */ } };

/** Whether this device can unlock an account with its own fingerprint, face or PIN. */
export async function support() {
  const webauthn = typeof globalThis.PublicKeyCredential === "function" && globalThis.isSecureContext && location.protocol === "https:";
  const platform = webauthn ? await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable().catch(() => false) : false;
  return { webauthn, platform };
}

/** A passkey's P-256 public key as the JWK Prism ID binds ({kty, crv, x, y}). */
export async function credentialKey(spki) {
  const key = await crypto.subtle.importKey("spki", spki, { name: "ECDSA", namedCurve: "P-256" }, true, ["verify"]);
  const { kty, crv, x, y } = await crypto.subtle.exportKey("jwk", key);
  return { kty, crv, x, y };
}

/** The person's approval of one action: the passkey's assertion over the challenge Prism ID gives. */
const approve = (credential) => async (challenge) => {
  const answer = await navigator.credentials.get({ publicKey: {
    challenge, rpId: location.hostname, userVerification: "required", timeout: 120_000,
    allowCredentials: credential ? [{ type: "public-key", id: unb64u(credential) }] : [],
  } });
  return { authenticatorData: b64u(answer.response.authenticatorData), clientDataJSON: b64u(answer.response.clientDataJSON), signature: b64u(answer.response.signature) };
};

/** Sign the unlock action with this site's persona, approved by the person, and check it as anyone would. */
async function signIn(Prism, held, record) {
  const audience = location.origin;
  const envelope = await Prism.signPersonaAction(held, audience, ACTION, { name: record.name }, { now: Date.now(), presence: approve(record.credential) });
  const { persona, records } = await Prism.personaFor(held, audience);
  const verdict = await Prism.verifyAction(persona, await Prism.logFromRecords(records), envelope, { audience, now: Date.now(), requirePresence: true });
  if (!verdict.allowed) throw Object.assign(new Error("Your device didn't confirm it's you. Try again."), { code: "account.refused" });
  try { sessionStorage.setItem(SESSION, record.prism); } catch { /* this tab asks again */ }
  return { account: record, envelope, persona };
}

/**
 * Make an account: a passkey on this device's own hardware, then this site's persona of the person's Prism ID (made
 * now if this browser has none) bound to it, then the first unlock. Gives the account.
 */
export async function create(name) {
  const clean = String(name).trim().replace(/\s+/g, " ").slice(0, 60);
  if (!clean) throw Object.assign(new Error("Type your name."), { code: "account.name" });
  if (location.protocol !== "https:") throw Object.assign(new Error("Accounts need a secure page (https)."), { code: "account.insecure" });
  const Prism = await prismId();
  // This browser's id already has this site's persona: its passkey is here, so this is an unlock, not a new account.
  const existing = await loadDevice();
  if (existing?.personaDevices?.has?.(location.origin)) {
    const record = saved()?.prism === existing.prism ? saved() : { v: 2, prism: existing.prism, name: clean, credential: null, hue: hueOf(existing.prism), created: Date.now() };
    keep(record);
    return signIn(Prism, existing, record);
  }
  const credential = await navigator.credentials.create({ publicKey: {
    challenge: crypto.getRandomValues(new Uint8Array(32)),
    rp: { name: "Hologram", id: location.hostname },
    user: { id: userHandle(clean), name: clean, displayName: clean },
    // Prism ID binds a P-256 credential key.
    pubKeyCredParams: [{ type: "public-key", alg: -7 }],
    authenticatorSelection: { authenticatorAttachment: "platform", residentKey: "preferred", userVerification: "required" },
    attestation: "none",
    timeout: 120_000,
  } });
  const key = await credentialKey(credential.response.getPublicKey());
  let held = existing;
  if (!held) {
    // A new Prism ID, as the frame makes one: its device here, and a recovery kit waiting to be saved.
    const made = await Prism.createRecovery(await Prism.createPrism({ deviceClass: "browser", protection: "software" }), ONE_PAPER_SHARE);
    held = made.session;
    await saveDevice(held);
    await store("readwrite", (s) => s.put({ kind: "prism/recovery-kit/1", prism: held.prism, share: made.shares[0], records: [...held.log.values()] }, "kit"));
  }
  held = await Prism.ensurePersona(held, location.origin, { presence: { rp: location.hostname, origin: location.origin, key } });
  await saveDevice(held);
  const record = { v: 2, prism: held.prism, name: clean, credential: b64u(credential.rawId), hue: hueOf(held.prism), created: Date.now() };
  keep(record);
  return signIn(Prism, held, record);
}

/** Unlock the account this browser holds: the person approves, the persona's device signs, Prism ID checks. */
export async function unlock() {
  const record = saved();
  if (!record) throw Object.assign(new Error("There's no account on this device yet."), { code: "account.none" });
  const Prism = await prismId();
  const held = await loadDevice();
  if (!held || held.prism !== record.prism) throw Object.assign(new Error("This browser no longer holds your account. Use your recovery kit, or add this device from another one."), { code: "account.lost" });
  return signIn(Prism, held, record);
}

/** Whether this tab already unlocked the account (a new tab asks again, as a computer does after it starts). */
export const unlockedHere = () => { try { return Boolean(saved()) && sessionStorage.getItem(SESSION) === saved()?.prism; } catch { return false; } };
export const lock = () => { try { sessionStorage.removeItem(SESSION); } catch { /* nothing kept */ } };

/** The recovery kit, as a file to keep somewhere safe, while this browser still holds it. */
export async function recoveryKit() {
  const kit = await loadKit();
  if (!kit) return null;
  return new Blob([JSON.stringify(kit, null, 1)], { type: "application/json" });
}
