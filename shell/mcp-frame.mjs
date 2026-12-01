// The bridge's signed frames (docs/CURSOR-PARITY.md 6.5; Foundry FA-97's framing, Holospace's own label).
//
// What is signed is `holospace/mcp-bridge/1\n<kind>\n<canonical JSON of the body>`, by ECDSA P-256 with SHA-256, so a
// frame cannot be moved to another kind or have a field changed. A key is known by its fingerprint: the SHA-256 of its
// raw public key, all 64 hex digits, compared whole (never a short form). Both ends use this module; it runs the same
// in a browser and in Node (WebCrypto).
import { canonical } from "./agent-context.mjs";

export const PROTOCOL = "holospace/mcp-bridge/1";
export const WINDOW_MS = 60000;
export const NONCE = /^[0-9a-f]{32}$/;
const enc = new TextEncoder();
const ALG = { name: "ECDSA", namedCurve: "P-256" };
const SIGN = { name: "ECDSA", hash: "SHA-256" };

export const b64 = (bytes) => { let s = ""; for (const b of bytes) s += String.fromCharCode(b); return btoa(s); };
export const unb64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
const hex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");

export const newKeyPair = (crypto = globalThis.crypto) => crypto.subtle.generateKey(ALG, false, ["sign", "verify"]);
export async function rawPublic(publicKey, crypto = globalThis.crypto) { return new Uint8Array(await crypto.subtle.exportKey("raw", publicKey)); }
export async function fingerprint(raw, crypto = globalThis.crypto) { return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", raw))); }
export const importPublic = (raw, crypto = globalThis.crypto) => crypto.subtle.importKey("raw", raw, ALG, true, ["verify"]);
export const nonce = (crypto = globalThis.crypto) => hex(crypto.getRandomValues(new Uint8Array(16)));

const signed = (kind, body) => enc.encode(`${PROTOCOL}\n${kind}\n${canonical(body)}`);
export async function sign(privateKey, kind, body, crypto = globalThis.crypto) {
  return b64(new Uint8Array(await crypto.subtle.sign(SIGN, privateKey, signed(kind, body))));
}
export async function verify(publicKey, kind, body, signature, crypto = globalThis.crypto) {
  try { return await crypto.subtle.verify(SIGN, publicKey, unb64(signature), signed(kind, body)); } catch { return false; }
}
