// Sign in with a wallet (EIP-4361), as a way to reach a Prism ID, never in place of one.
//
// This file only does what a rule cannot: it finds the browser's wallets (EIP-6963, then window.ethereum), asks one to
// sign a message, and recovers which address signed it (secp256k1, keccak-256). Whether that admits anyone, links a
// wallet or is refused is the Dashboard's Entry.lex.tex (walletDecision, with its proofs); this file decides nothing.
//
// The curve is secp256k1's public parameters on noble's generic code, already vendored here: no new dependency.
// Served, this file sits at /dashboard/ beside /hosts/web/; read from the checkout (tests), it sits in services/dashboard/web/.
const NOBLE = new URL(import.meta.url.startsWith("file:") ? "../../../hosts/web/" : "../shell/", import.meta.url).href + "messenger/engine/c83aa00fc1594820281c4af9132387b8f9364f306aa316acac1e39337ea455f3/vendor/noble";
const [{ weierstrass, ecdsa }, { keccak_256 }, { sha256 }] = await Promise.all([
  import(`${NOBLE}/curves/abstract/weierstrass.js`),
  import(`${NOBLE}/hashes/sha3.js`),
  import(`${NOBLE}/hashes/sha2.js`),
]);

const secp256k1 = ecdsa(weierstrass({
  p: BigInt("0xfffffffffffffffffffffffffffffffffffffffffffffffffffffffefffffc2f"),
  n: BigInt("0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141"),
  h: 1n,
  a: 0n,
  b: 7n,
  Gx: BigInt("0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798"),
  Gy: BigInt("0x483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8"),
}), sha256);

const enc = new TextEncoder();
const hex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
const unhex = (text) => Uint8Array.from(String(text).replace(/^0x/, "").match(/../g) ?? [], (h) => Number.parseInt(h, 16));

/** The address of an uncompressed public key: the last 20 bytes of its keccak-256. */
export const addressOf = (publicKey) => `0x${hex(keccak_256(publicKey.subarray(1)).subarray(12))}`;

/** The address that made a personal_sign signature over this text (lowercase), or "" when it is not a signature. */
export function signerOf(text, signature) {
  try {
    const bytes = enc.encode(text);
    const digest = keccak_256(new Uint8Array([...enc.encode(`\x19Ethereum Signed Message:\n${bytes.length}`), ...bytes]));
    const sig = unhex(signature);
    if (sig.length !== 65) return "";
    const v = sig[64] >= 27 ? sig[64] - 27 : sig[64];
    if (v !== 0 && v !== 1) return "";
    const recovered = new Uint8Array([v, ...sig.subarray(0, 64)]);
    // The point comes back compressed; an address is made from the full point.
    return addressOf(secp256k1.Signature.fromBytes(recovered, "recovered").recoverPublicKey(digest).toBytes(false));
  } catch { return ""; }
}

/** For tests: sign as personal_sign does, with a known secret key. */
export function signAs(secret, text) {
  const bytes = enc.encode(text);
  const digest = keccak_256(new Uint8Array([...enc.encode(`\x19Ethereum Signed Message:\n${bytes.length}`), ...bytes]));
  const sig = secp256k1.sign(digest, unhex(secret), { prehash: false, format: "recovered" });
  return `0x${hex(sig.subarray(1))}${(sig[0] + 27).toString(16)}`;
}
export const addressOfSecret = (secret) => addressOf(secp256k1.getPublicKey(unhex(secret), false));

/** EIP-4361's text, exactly as the rule reads it back. */
export const message4361 = ({ host, origin, address, chainId, nonce, issuedAt }) =>
  `${host} wants you to sign in with your Ethereum account:\n${address}\n\nLink this wallet to your Prism ID. This costs nothing and moves no money.\n\nURI: ${origin}/dashboard/\nVersion: 1\nChain ID: ${chainId}\nNonce: ${nonce}\nIssued At: ${issuedAt}`;

/** The browser's wallets: each announces itself (EIP-6963); an older one only sets window.ethereum. */
export function wallets(wait = 250) {
  return new Promise((resolve) => {
    const found = new Map();
    const on = (event) => { const { info, provider } = event.detail ?? {}; if (info?.uuid && provider) found.set(info.uuid, { name: info.name, icon: info.icon, provider }); };
    addEventListener("eip6963:announceProvider", on);
    dispatchEvent(new Event("eip6963:requestProvider"));
    setTimeout(() => {
      removeEventListener("eip6963:announceProvider", on);
      const list = [...found.values()];
      if (!list.length && globalThis.ethereum) list.push({ name: "Browser wallet", icon: "", provider: globalThis.ethereum });
      resolve(list);
    }, wait);
  });
}

// One sign-in code per attempt, kept only in this tab, good for five minutes and only once.
const CODE = "holohub-wallet-code";
export function newCode() {
  const code = hex(crypto.getRandomValues(new Uint8Array(12)));
  sessionStorage.setItem(CODE, JSON.stringify({ code, at: Date.now(), used: false }));
  return code;
}
export function codeFacts() {
  try { const c = JSON.parse(sessionStorage.getItem(CODE) ?? "null"); return c ? { code: c.code, age: Math.floor((Date.now() - c.at) / 1000), used: c.used } : null; } catch { return null; }
}
export const useCode = () => { const c = JSON.parse(sessionStorage.getItem(CODE) ?? "null"); if (c) sessionStorage.setItem(CODE, JSON.stringify({ ...c, used: true })); };

/** Ask a wallet to sign the message. Returns everything the rule needs to read. */
export async function askToSign(provider, { host = location.host, origin = location.origin } = {}) {
  const [address] = await provider.request({ method: "eth_requestAccounts" });
  const chainId = Number.parseInt(await provider.request({ method: "eth_chainId" }), 16);
  const text = message4361({ host, origin, address: checksum(address), chainId, nonce: newCode(), issuedAt: new Date().toISOString() });
  const signature = await provider.request({ method: "personal_sign", params: [`0x${hex(enc.encode(text))}`, address] });
  return { text, signer: signerOf(text, signature), signature };
}

/** EIP-55: the mixed-case form wallets show. */
export function checksum(address) {
  const lower = String(address).toLowerCase().replace(/^0x/, "");
  const h = hex(keccak_256(enc.encode(lower)));
  return `0x${[...lower].map((c, i) => (Number.parseInt(h[i], 16) >= 8 ? c.toUpperCase() : c)).join("")}`;
}

// The wallets linked on this device, each to one Prism ID, with the signed message that proves it.
const LINKS = "holohub-wallet-links";
export const links = () => { try { return JSON.parse(localStorage.getItem(LINKS) ?? "[]"); } catch { return []; } };
export const linkedTo = (address, prism) => links().some((l) => l.address === String(address).toLowerCase() && l.prism === prism);
export function link(address, prism, text, signature) {
  const rest = links().filter((l) => !(l.address === address.toLowerCase() && l.prism === prism));
  localStorage.setItem(LINKS, JSON.stringify([...rest, { address: address.toLowerCase(), prism, text, signature, at: Math.floor(Date.now() / 1000) }]));
}
export const unlink = (address, prism) => localStorage.setItem(LINKS, JSON.stringify(links().filter((l) => !(l.address === String(address).toLowerCase() && l.prism === prism))));
