// vault.mjs: where the wallet's secret rests in a browser tab, and the one way it is released.
// ONE LOGIN: the wallet has no passkey of its own. It is locked by the person's Prism ID passkey, the same one that
// signs them in to every Hologram experience (the site's account.mjs keeps that passkey's id and the Prism ID in
// localStorage under "holo.account"; both are public). With no Hologram account on this device there is no wallet:
// the person signs in first.
// The secret (32 random bytes, the BIP-39 entropy) is kept encrypted in this origin's IndexedDB, bound to the Prism ID
// it belongs to. The key that opens it exists only for a moment after the device's own check of the person
// (fingerprint, face or device PIN): it is the Prism ID passkey's PRF answer over a wallet-only salt, so it is a
// different secret from the one sign-in uses for the recovery kit. Nothing is typed and nothing is sent anywhere.
// Each release is also an approval: the passkey signs a challenge, and the challenge is the address of the request
// being approved, so one touch cannot be reused for another request.
//
// NOT DONE, said plainly:
// - This reads the sign-in record and asks the passkey directly. It does not go through account.mjs, and the approval
//   is not yet written to the Prism ID device log as a signed action. Both are for whoever owns sign-in to accept.
// - The secret is on this device only. Carrying it to the person's other devices (Prism ID join) and into the
//   recovery kit is not built; until it is, losing this device loses the wallet unless the recovery words were kept.
// - WebAuthn can only be called from the page, not from a worker, so the opened secret passes through the page's own
//   memory on its way to the signer. On one shared origin that is the weak point of the tab host.
// - Never run with a real passkey by the session that wrote it: an agent may not pass a device's check of a person.
const SALT = new TextEncoder().encode("hologram/wallet/1".padEnd(32, "\0")), INFO = new TextEncoder().encode("hologram/wallet/wrap/1");
const DB = "hologram-wallet", STORE = "vault", RECORD = "holo.account";
const enc = new TextEncoder(), random = (n) => crypto.getRandomValues(new Uint8Array(n));
const hexBytes = (hex) => Uint8Array.from(hex.match(/../g).map((b) => parseInt(b, 16)));
const unb64u = (text) => Uint8Array.from(atob(String(text).replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const fail = (code, message) => Object.assign(new Error(message), { code });

const db = () => new Promise((yes, no) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(STORE); r.onsuccess = () => yes(r.result); r.onerror = () => no(r.error); });
const tx = async (mode, f) => { const d = await db(); try { return await new Promise((yes, no) => { const t = d.transaction(STORE, mode), q = f(t.objectStore(STORE)); t.oncomplete = () => yes(q?.result); t.onerror = t.onabort = () => no(t.error); }); } finally { d.close(); } };

/** The Hologram account signed in on this device: { prism, credential, name }, or null. Public facts only. */
export function account() {
  try { const r = JSON.parse(localStorage.getItem(RECORD) ?? "null"); return r && typeof r.prism === "string" && typeof r.credential === "string" && r.credential ? { prism: r.prism, credential: r.credential, name: String(r.name ?? "") } : null; } catch { return null; }
}

/** Can this device guard a wallet? "" when it can; else a stable code: wallet.signin (no Hologram account here) or wallet.nodevice. */
export async function able() {
  if (!globalThis.isSecureContext || !globalThis.PublicKeyCredential || !navigator.credentials) return "wallet.nodevice";
  return account() ? "" : "wallet.signin";
}

/** The public part kept for the signed-in account: the wallet's addresses. Never a secret. Null when it has no wallet here. */
export const held = async () => { const a = account(); if (!a) return null; const r = await tx("readonly", (s) => s.get(a.prism)); return r ? { prism: a.prism, addresses: r.addresses ?? {}, made: r.made } : null; };

const wrapKey = async (prf) => crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: new Uint8Array(32), info: INFO }, await crypto.subtle.importKey("raw", prf, "HKDF", false, ["deriveKey"]), { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);

/** One device check of the person with their Prism ID passkey. The challenge is what they are approving. */
async function touch(a, challenge) {
  const got = await navigator.credentials.get({ publicKey: { challenge, rpId: location.hostname, allowCredentials: [{ type: "public-key", id: unb64u(a.credential) }], userVerification: "required", timeout: 120000, hints: ["client-device"], extensions: { prf: { eval: { first: SALT } } } } });
  const prf = got?.getClientExtensionResults?.().prf?.results?.first;
  if (!prf) throw fail("wallet.noprf", "this passkey gives no secret");
  try { return await wrapKey(prf); } finally { new Uint8Array(prf).fill(0); }
}

/** Makes the signed-in account's wallet on this device: one touch, a fresh secret sealed under it.
 *  `use(secret)` is called once with the bytes and must return the wallet's public addresses; the bytes are overwritten after. */
export async function make(use, given = null) {
  const a = account(); if (!a) throw fail("wallet.signin", "sign in to Hologram first");
  if (await held()) throw fail("wallet.exists", "this account already has a wallet on this device");
  if (given != null && (!(given instanceof Uint8Array) || (given.length !== 32 && given.length !== 16))) throw fail("wallet.words", "not a wallet secret");
  const key = await touch(a, random(32)), secret = given ?? random(32), iv = random(12);   // given: a wallet restored from its recovery words
  try {
    const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: enc.encode(a.prism) }, key, secret));
    const addresses = await use(secret);   // derive first: nothing is kept unless the signer can use the secret
    await tx("readwrite", (s) => s.put({ iv, sealed, addresses, made: Date.now() }, a.prism));
    return addresses;
  } finally { secret.fill(0); }
}

/** Opens the secret for one use, after a device check bound to `digest` (a `blake3:` address of what is approved).
 *  `use(secret)` gets the bytes once; they are overwritten when it returns, whatever happens. */
export async function open(digest, use) {
  const a = account(); if (!a) throw fail("wallet.signin", "sign in to Hologram first");
  const r = await tx("readonly", (s) => s.get(a.prism)); if (!r) throw fail("wallet.none", "no wallet on this device");
  if (!/^blake3:[0-9a-f]{64}$/.test(digest)) throw fail("wallet.changed", "nothing to approve");
  const key = await touch(a, hexBytes(digest.slice(7)));
  const secret = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: r.iv, additionalData: enc.encode(a.prism) }, key, r.sealed));
  try { return await use(secret); } finally { secret.fill(0); }
}

/** A device's refusal as one of the model's stable codes. */
export const codeOf = (error) => error?.code ?? (error?.name === "NotAllowedError" ? "wallet.cancelled" : `device.${error?.name ?? "failed"}`);
