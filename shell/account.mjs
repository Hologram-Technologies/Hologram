// A person's account on this computer, as a passkey: no email, no password, and no server of ours.
//
// Creating an account asks for a name, then for the device's own unlock (Windows Hello, Touch ID, Face ID, a phone's
// fingerprint). The passkey's PRF extension gives a secret that only that unlock releases; the account's signing key
// (Ed25519) and its sealing key (AES-GCM) are derived from it on every unlock and never stored. Because the platform
// syncs passkeys between a person's devices (iCloud Keychain, Google Password Manager, Windows), the same passkey on
// another device derives the same keys: the account is there, with nothing to link and nothing to recover.
//
// A browser whose passkeys give no PRF secret still gets an account, kept on this device: its key is made here, kept
// unexportable in IndexedDB, and used only after the device's unlock. The account says which it is (`synced`).
//
// The same approach as Hologram OS's sign-in (usr/lib/holo/holo-webauthn.mjs): a fixed PRF label, user verification
// required. What this page keeps in localStorage is public: the account's name, its passkey's id and its public key.

const RECORD = "holo.account";
const SESSION = "holo.unlocked";
const PRF_LABEL = new TextEncoder().encode("hologram:account:prf:v1");
const enc = new TextEncoder();
const dec = new TextDecoder();

export const b64u = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export const unb64u = (text) => Uint8Array.from(atob(String(text).replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

/** What the device's unlock is called here, as its owner knows it. */
export function unlockName(platform = globalThis.navigator?.userAgentData?.platform ?? globalThis.navigator?.platform ?? "", agent = globalThis.navigator?.userAgent ?? "") {
  if (/iPhone|iPad|iPod/i.test(agent)) return "Face ID";
  if (/Mac/i.test(platform) || /Macintosh/i.test(agent)) return "Touch ID";
  if (/Win/i.test(platform)) return "Windows Hello";
  if (/Android/i.test(agent)) return "your fingerprint";
  return "your device";
}

/** A person's name as kept in the passkey: 16 random bytes, then the name (at most 48 bytes of it), as user.id. */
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

/** A soft colour for the account's avatar, from its public key. */
export const hueOf = (publicKey) => (new Uint8Array(publicKey)[0] * 360 / 256) | 0;
export const initials = (name) => (String(name).trim().split(/\s+/).map((w) => [...w][0] ?? "").slice(0, 2).join("") || "·").toUpperCase();

/** The account's keys from its PRF secret: an Ed25519 signing key and an AES-GCM sealing key, the same on any device. */
export async function keysOf(secret) {
  const base = await crypto.subtle.importKey("raw", secret, "HKDF", false, ["deriveBits", "deriveKey"]);
  const info = (label) => ({ name: "HKDF", hash: "SHA-256", salt: PRF_LABEL, info: enc.encode(label) });
  const seed = new Uint8Array(await crypto.subtle.deriveBits(info("signing key"), base, 256));
  // PKCS #8 for an Ed25519 private key is a fixed header and the 32-byte seed (RFC 8410).
  const pkcs8 = new Uint8Array([0x30, 0x2e, 0x02, 0x01, 0x00, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x04, 0x22, 0x04, 0x20, ...seed]);
  const signing = await crypto.subtle.importKey("pkcs8", pkcs8, { name: "Ed25519" }, true, ["sign"]);
  const jwk = await crypto.subtle.exportKey("jwk", signing);
  const privateKey = await crypto.subtle.importKey("pkcs8", pkcs8, { name: "Ed25519" }, false, ["sign"]);
  const sealing = await crypto.subtle.deriveKey(info("sealing key"), base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  return { privateKey, publicKey: unb64u(jwk.x), sealing };
}

const prfOf = (credential) => {
  const out = credential?.getClientExtensionResults?.().prf;
  return out?.results?.first ? new Uint8Array(out.results.first) : null;
};

// This device's own key, for a browser whose passkeys give no PRF secret: unexportable, in IndexedDB.
const DB = "holo-account";
const idb = (mode, fn) => new Promise((resolve, reject) => {
  const open = indexedDB.open(DB, 1);
  open.onupgradeneeded = () => open.result.createObjectStore("keys");
  open.onerror = () => reject(open.error);
  open.onsuccess = () => {
    const tx = open.result.transaction("keys", mode);
    const req = fn(tx.objectStore("keys"));
    tx.oncomplete = () => { open.result.close(); resolve(req?.result); };
    tx.onerror = () => reject(tx.error);
  };
});

export const saved = (storage = globalThis.localStorage) => { try { return JSON.parse(storage.getItem(RECORD) ?? "null"); } catch { return null; } };
const keep = (record, storage = globalThis.localStorage) => { try { storage.setItem(RECORD, JSON.stringify(record)); } catch { /* shown, not kept */ } };

/** Whether this browser can make an account here at all, and whether a platform unlock is there. */
export async function support() {
  const webauthn = typeof globalThis.PublicKeyCredential === "function" && globalThis.isSecureContext;
  const platform = webauthn ? await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable().catch(() => false) : false;
  return { webauthn, platform };
}

const publicKeyOptions = () => ({ challenge: crypto.getRandomValues(new Uint8Array(32)), rpId: location.hostname, userVerification: "required", timeout: 120_000 });

/** Make an account: a passkey for `name`, then its keys. Gives the account and its session. */
export async function create(name) {
  const clean = String(name).trim().replace(/\s+/g, " ").slice(0, 60);
  if (!clean) throw Object.assign(new Error("Type your name."), { code: "account.name" });
  const handle = userHandle(clean);
  const credential = await navigator.credentials.create({ publicKey: {
    ...publicKeyOptions(),
    rp: { name: "Hologram", id: location.hostname },
    user: { id: handle, name: clean, displayName: clean },
    pubKeyCredParams: [{ type: "public-key", alg: -8 }, { type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
    authenticatorSelection: { residentKey: "required", requireResidentKey: true, userVerification: "required" },
    extensions: { prf: { eval: { first: PRF_LABEL } } },
  } });
  const id = b64u(credential.rawId);
  // Some authenticators answer PRF only when the passkey is used, not when it is made: one unlock finds out.
  let secret = prfOf(credential);
  if (!secret && credential.getClientExtensionResults?.().prf?.enabled !== false) {
    const used = await navigator.credentials.get({ publicKey: { ...publicKeyOptions(), allowCredentials: [{ type: "public-key", id: credential.rawId }], extensions: { prf: { eval: { first: PRF_LABEL } } } } }).catch(() => null);
    secret = prfOf(used);
  }
  return finish({ id, name: clean, secret });
}

async function finish({ id, name, secret }) {
  let keys;
  if (secret) keys = await keysOf(secret);
  else {
    // This device only: a key made here, kept where script cannot export it.
    const pair = await crypto.subtle.generateKey({ name: "Ed25519" }, false, ["sign", "verify"]);
    await idb("readwrite", (store) => store.put(pair, id));
    const raw = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
    keys = { privateKey: pair.privateKey, publicKey: raw, sealing: null };
  }
  const record = { v: 1, credential: id, name, publicKey: b64u(keys.publicKey), synced: Boolean(secret), hue: hueOf(keys.publicKey), created: saved()?.credential === id ? saved().created : Date.now() };
  keep(record);
  try { sessionStorage.setItem(SESSION, id); } catch { /* this tab asks again */ }
  return { account: record, keys };
}

/**
 * Unlock: the device's unlock for the passkey this browser knows, or, with `any`, for whichever passkey the person
 * picks (one made on another of their devices and synced here). Gives the account and its keys.
 */
export async function unlock({ any = false } = {}) {
  const known = saved();
  const allow = !any && known ? [{ type: "public-key", id: unb64u(known.credential) }] : [];
  const credential = await navigator.credentials.get({ publicKey: { ...publicKeyOptions(), allowCredentials: allow, extensions: { prf: { eval: { first: PRF_LABEL } } } } });
  const id = b64u(credential.rawId);
  const secret = prfOf(credential);
  const handle = credential.response.userHandle;
  const name = handle ? nameOfHandle(handle) : known?.credential === id ? known.name : "Account";
  if (!secret) {
    // A passkey without PRF opens only the account this device made with it.
    if (known?.credential !== id || known.synced) throw Object.assign(new Error("This passkey can't open your account in this browser. Try another browser, or continue as a guest."), { code: "account.prf" });
    const pair = await idb("readonly", (store) => store.get(id));
    if (!pair) throw Object.assign(new Error("This browser no longer holds this account's key."), { code: "account.lost" });
    try { sessionStorage.setItem(SESSION, id); } catch { /* asks again */ }
    return { account: known, keys: { privateKey: pair.privateKey, publicKey: unb64u(known.publicKey), sealing: null } };
  }
  return finish({ id, name, secret });
}

/** Whether this tab already unlocked the account (it asks again in a new tab, as a computer does after sign-out). */
export const unlockedHere = () => { try { return Boolean(saved()) && sessionStorage.getItem(SESSION) === saved()?.credential; } catch { return false; } };
export const lock = () => { try { sessionStorage.removeItem(SESSION); } catch { /* nothing kept */ } };

/** Forget the account in this browser. The passkey stays with the device; signing in again finds it. */
export function signOut() {
  const known = saved();
  lock();
  try { localStorage.removeItem(RECORD); } catch { /* nothing kept */ }
  if (known && !known.synced) idb("readwrite", (store) => store.delete(known.credential)).catch(() => {});
}
