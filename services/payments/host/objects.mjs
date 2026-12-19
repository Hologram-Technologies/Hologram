// Payment objects as Hologram blocks: each is one canonical DAG-CBOR { data } block (Storage's wrap), named by
// the BLAKE3 hash of the block. Signatures are Prism ID actions beside the block, never inside it (Containers
// AUTH-05), one action name per kind, and each signed action names its signer's log root as `log`, so it can be
// checked later at that head.
import { wrap } from '../../../hosts/web/kappa-blocks.mjs';
import { blake3, toHex } from '../../../hosts/web/hash.mjs';

export const USDC_BASE_SEPOLIA = '0x036CbD53842c5426634e7929541eC2318f3dCF7e';
export const BASE_SEPOLIA = 'eip155:84532';
export const KIND = Object.freeze({ offer: 'hologram.offer/1', request: 'hologram.payrequest/1', receipt: 'hologram.receipt/1', session: 'hologram.session/1', voucher: 'hologram.voucher/1', close: 'hologram.close/1' });

/** The block and its κ ("blake3:" and 64 hex digits). */
export function block(value) {
  const bytes = wrap(value);
  return { bytes, kappa: `blake3:${toHex(blake3(bytes))}` };
}

const address = a => { if (!/^0x[0-9a-fA-F]{40}$/.test(a)) throw new TypeError(`not an address: ${a}`); return a.toLowerCase(); };
const whole = (n, what) => { if (!Number.isSafeInteger(n) || n < 0) throw new RangeError(`${what} must be a whole number`); return n; };
const digest = (k, what) => { if (!/^(blake3|sha256):[0-9a-f]{64}$/.test(k)) throw new TypeError(`${what} must be a digest`); return k; };

export const offer = ({ seller, payTo, price, validUntil, resource }) => block({
  kind: KIND.offer, seller: digest(seller, 'seller'), payTo: address(payTo), network: BASE_SEPOLIA, asset: address(USDC_BASE_SEPOLIA),
  price: whole(price, 'price'), validUntil: whole(validUntil, 'validUntil'), resource: digest(resource, 'resource'),
});

// A request's κ is its on-chain one-time number, so two payments must never share one: a random salt makes each
// request its own object even when the same payer buys the same thing at the same price in the same second.
const salt = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
export const request = ({ offer: offerKappa, service, payer, amount, expires, salt: given = salt() }) => block({
  kind: KIND.request, offer: digest(offerKappa, 'offer'), service: digest(service, 'service'), payer: address(payer),
  amount: whole(amount, 'amount'), expires: whole(expires, 'expires'), salt: String(given),
});

/** A signature envelope as an object of its own: its bytes and their κ, so a header names it instead of carrying it. */
export function envelopeObject(envelope) {
  const bytes = new TextEncoder().encode(JSON.stringify(envelope));
  return { bytes, kappa: `blake3:${toHex(blake3(bytes))}` };
}

export const receipt = ({ request: requestKappa, offer: offerKappa, service, result, seller, amount, transaction }) => block({
  kind: KIND.receipt, request: digest(requestKappa, 'request'), offer: digest(offerKappa, 'offer'), service: digest(service, 'service'),
  result: digest(result, 'result'), seller: digest(seller, 'seller'), amount: whole(amount, 'amount'), transaction: String(transaction),
});

/** Sign an object's κ as a Prism ID action of its kind, naming the signer's log root. */
export async function sign(pid, session, kind, kappa, audience, now) {
  // Inside the payload until Hologram re-syncs Prism ID with afflom/stitch#6, which adds a top-level log field.
  return pid.signAction(session, kind, { kappa, log: await pid.logRoot(session.log) }, { now, audience });
}

/** The transfer nonce: the request's κ digest as the 32-byte EIP-3009 nonce, so the chain refuses a second use. */
export const nonceOf = requestKappa => '0x' + digest(requestKappa, 'request').slice(-64);
