// The device's half of a Privy wallet whose only owner is the person's Prism ID device key. Privy accepts a P-256
// public key as a wallet's owner and acts on a request only when the owner signs it: ECDSA P-256 with SHA-256, DER,
// base64, over the RFC 8785 JSON of {version, method, url, body, headers} (docs.privy.io, "direct implementation").
// That key is the device's Prism ID signing key, which never leaves the device, so no relay and no Privy staff can
// sign for the person. Runs unchanged in a browser and in Node (WebCrypto only).

export const PRIVY_API = 'https://api.privy.io';
const subtle = globalThis.crypto.subtle;
const SIGN = { name: 'ECDSA', hash: 'SHA-256' };

/** RFC 8785: keys sorted by UTF-16 code units, ECMAScript number and string forms, no whitespace. */
export function jcs(value) {
  if (value === null || typeof value === 'boolean') return JSON.stringify(value);
  if (typeof value === 'number') { if (!Number.isFinite(value)) throw new TypeError('JCS has no form for ' + value); return JSON.stringify(value); }
  if (typeof value === 'string') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(jcs).join(',') + ']';
  if (typeof value === 'object') return '{' + Object.keys(value).filter(k => value[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + jcs(value[k])).join(',') + '}';
  throw new TypeError('JCS has no form for ' + typeof value);
}

/** What the owner signs. Only Privy's own headers enter it, and the optional ones only when the request sends them. */
export function payloadFor({ method = 'POST', url, body, appId, idempotencyKey, expiry }) {
  const headers = { 'privy-app-id': appId };
  if (idempotencyKey !== undefined) headers['privy-idempotency-key'] = idempotencyKey;
  if (expiry !== undefined) headers['privy-request-expiry'] = String(expiry);
  return { version: 1, method, url: url.replace(/\/$/, ''), body, headers };
}

const b64 = bytes => btoa(String.fromCharCode(...bytes));
const unb64 = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));

// WebCrypto gives r‖s; Privy, like every example on its page, takes ASN.1 DER.
function derInteger(bytes) {
  let i = 0; while (i < bytes.length - 1 && bytes[i] === 0) i++;
  const v = bytes.slice(i); const body = v[0] & 0x80 ? [0, ...v] : [...v];
  return [0x02, body.length, ...body];
}
export function rawToDer(raw) { const r = derInteger(raw.slice(0, 32)), s = derInteger(raw.slice(32)); return new Uint8Array([0x30, r.length + s.length, ...r, ...s]); }

/** The `privy-authorization-signature` header value for one request. */
export async function authorize(signingKey, request) {
  const raw = new Uint8Array(await subtle.sign(SIGN, signingKey, new TextEncoder().encode(jcs(payloadFor(request)))));
  return b64(rawToDer(raw));
}

/** The owner key as Privy is given it: base64 DER SubjectPublicKeyInfo, from the device record's public JWK. */
export async function ownerPublicKey(jwk) {
  const key = await subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y }, { name: 'ECDSA', namedCurve: 'P-256' }, true, ['verify']);
  return b64(new Uint8Array(await subtle.exportKey('spki', key)));
}

/** EIP-3009 TransferWithAuthorization as EIP-712 typed data: the one thing a payer's wallet is asked to sign for x402. */
export function transferTypedData({ from, to, value, validAfter = '0', validBefore, nonce }, { chainId = 84532, asset = '0x036CbD53842c5426634e7929541eC2318f3dCF7e', name = 'USDC', version = '2' } = {}) {
  return {
    domain: { name, version, chainId, verifyingContract: asset },
    types: {
      EIP712Domain: [{ name: 'name', type: 'string' }, { name: 'version', type: 'string' }, { name: 'chainId', type: 'uint256' }, { name: 'verifyingContract', type: 'address' }],
      TransferWithAuthorization: [{ name: 'from', type: 'address' }, { name: 'to', type: 'address' }, { name: 'value', type: 'uint256' },
        { name: 'validAfter', type: 'uint256' }, { name: 'validBefore', type: 'uint256' }, { name: 'nonce', type: 'bytes32' }],
    },
    primary_type: 'TransferWithAuthorization',
    message: { from, to, value: String(value), validAfter: String(validAfter), validBefore: String(validBefore), nonce },
  };
}

/** A signed request to sign typed data with wallet `walletId`, ready for the relay to forward unchanged. */
export async function signTypedDataRequest(signingKey, { appId, walletId, typedData, expiry }) {
  const url = `${PRIVY_API}/v1/wallets/${walletId}/rpc`;
  const body = { method: 'eth_signTypedData_v4', params: { typed_data: typedData } };
  return { url, body, expiry, signature: await authorize(signingKey, { url, body, appId, expiry }) };
}

/** A signed request to create a wallet owned by this key. Privy does not ask for the owner's signature here; the relay
 *  does, so nobody can make wallets in holohub's name for keys they do not hold. */
export async function createWalletRequest(signingKey, { appId, jwk }) {
  const url = `${PRIVY_API}/v1/wallets`;
  const body = { chain_type: 'ethereum', owner: { public_key: await ownerPublicKey(jwk) } };
  return { url, body, signature: await authorize(signingKey, { url, body, appId }) };
}

export { b64, unb64 };
