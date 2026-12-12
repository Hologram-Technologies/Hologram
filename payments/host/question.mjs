// The host's half of a payment question: it lays out facts the rules app reads and asks the
// built app for the answer. It decides nothing. The layout is the one app/src/App.lex.tex reads.
// Signature checks happen here, in the host, because LexLean has no signature primitive; their
// results enter as one byte, and the app refuses when either is missing (PAY-04).

const SIZE = 427;

/** 32 bytes from a hex digest (64 hex digits) or a 20-byte address, left-padded the way Ethereum's ABI pads. */
export function word32(hex) {
  const h = String(hex).replace(/^(0x|blake3:|sha256:)/, '');
  if (!/^[0-9a-f]*$/i.test(h) || (h.length !== 64 && h.length !== 40)) throw new TypeError(`not a 32-byte digest or 20-byte address: ${hex}`);
  const out = new Uint8Array(32);
  out.set(h.match(/../g).map(x => parseInt(x, 16)), 32 - h.length / 2);
  return out;
}

function u64(n) {
  const v = BigInt(n);
  if (v < 0n || v >= 1n << 64n) throw new RangeError(`out of range for 8 bytes: ${n}`);
  const out = new Uint8Array(8);
  new DataView(out.buffer).setBigUint64(0, v);
  return out;
}

const join = parts => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let i = 0; for (const p of parts) { out.set(p, i); i += p.length; } return out; };

export const offerBytes = o => join([word32(o.seller), word32(o.payTo), u64(o.price), u64(o.validUntil)]);
export const requestBytes = r => join([word32(r.offer), word32(r.service), word32(r.payer), u64(r.amount), u64(r.expires)]);
export const authorizationBytes = a => join([word32(a.to), u64(a.value), word32(a.nonce), u64(a.validBefore)]);
const ZERO = '0'.repeat(64);

/** The 427-byte question. Amounts are in USDC base units (6 decimals); times in seconds. */
export function question({ signed, policy, spent, now, offer, offerKappa, request, requestKappa, authorization }) {
  const bytes = join([
    Uint8Array.of(0x70, (signed.offer ? 1 : 0) | (signed.request ? 2 : 0)),
    u64(policy.perPayment), u64(policy.perDay), u64(policy.perSeller), u64(policy.askAbove),
    Uint8Array.of(policy.active ? 1 : 0), word32(policy.onlySeller ?? ZERO),
    u64(spent.today), u64(spent.seller), u64(now),
    offerBytes(offer), word32(offerKappa), requestBytes(request), word32(requestKappa), authorizationBytes(authorization),
  ]);
  if (bytes.length !== SIZE) throw new Error(`question is ${bytes.length} bytes, not ${SIZE}`);
  return bytes;
}

/**
 * 87 bytes: may this card session deliver. The host reports what Stripe said, as facts; the app decides.
 * `sessionRequest` is the session's client_reference_id; anything that is not a κ is laid out as zeros,
 * which never equals a request κ. Cents are whole US cents; price is USDC base units.
 */
export function cardQuestion({ known, paid, used, sessionRequest, requestKappa, currency, cents, price }) {
  let named;
  try { named = word32(sessionRequest); } catch { named = new Uint8Array(32); }
  const cur = new TextEncoder().encode(String(currency ?? ''));
  return join([Uint8Array.of(0x63, known ? 1 : 0, paid ? 1 : 0, used ? 1 : 0), named, word32(requestKappa),
    cur.length === 3 ? cur : new Uint8Array(3), u64(Number.isSafeInteger(cents) && cents >= 0 ? cents : 0), u64(price)]);
}

/** 18 bytes: may a card checkout open. The host proposes the cents (price / 10 000, rounded down); the app checks them. */
export const checkoutQuestion = ({ enabled, price }) =>
  join([Uint8Array.of(0x6f, enabled ? 1 : 0), u64(Math.floor(price / 10_000)), u64(price)]);

/** 65 bytes: does this payment's request name this call. `service` is the request's service κ; `called` the κ of the body sent. (CRD-07) */
export const callQuestion = ({ service, called }) => join([Uint8Array.of(0x76), word32(service), word32(called)]);

/** Ask the loaded rules app. Its answer is the decision; no answer is a refusal. */
export async function ask(app, bytes) {
  try { return new TextDecoder().decode(await app.dispatch(bytes)); }
  catch { return 'refuse: no answer'; }
}
