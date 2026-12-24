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

/** 35 bytes: may this voucher pay this call. Running totals, deposit and unit price in USDC base units. (SES-01..04) */
export const voucherQuestion = ({ known, signed, cumulative, previous, deposit, unit }) =>
  join([Uint8Array.of(0x75, known ? 1 : 0, signed ? 1 : 0), ...[cumulative, previous, deposit, unit].map(u64)]);

/** 27 bytes: may this session close with this refund. (SES-05, SES-06) */
export const closeQuestion = ({ known, signed, last, deposit, refund }) =>
  join([Uint8Array.of(0x78, known ? 1 : 0, signed ? 1 : 0), ...[last, deposit, refund].map(u64)]);

/** Funding rails the platform fee knows. */
export const RAIL = Object.freeze({ card: 1, usdc: 2, byok: 3 });

/** 26 bytes: is this the platform fee for funding `amount` on `rail`, with `used` own-key use this month. (FEE-01..04) */
export const fundingQuestion = ({ rail, used = 0, amount, fee }) => join([Uint8Array.of(0x66, rail), ...[used, amount, fee].map(u64)]);

/** 10 bytes: what a call is billed, by whether it completed. (FEE-05) */
export const billingQuestion = ({ completed, price }) => join([Uint8Array.of(0x7a, completed ? 1 : 0), u64(price)]);

/**
 * The platform fee as a number to propose; the rules app decides whether it is the fee (fundingQuestion). Rounded up
 * to a base unit. Card: 5.5%, never below 0.80. USDC: 5%. Own keys: free to 25,000 a month, 5% of the part above.
 */
export function platformFee({ rail, amount, used = 0 }) {
  const up = (n, perMille) => Number((BigInt(n) * BigInt(perMille) + 999n) / 1000n);
  if (rail === RAIL.card) return Math.max(800_000, up(amount, 55));
  if (rail === RAIL.usdc) return up(amount, 50);
  if (rail === RAIL.byok) { const A = 25_000_000_000; return used + amount <= A ? 0 : up(used >= A ? amount : used + amount - A, 50); }
  throw new Error('unknown rail');
}

/** Ask the loaded rules app. Its answer is the decision; no answer is a refusal. */
/** 59 bytes: what the wallet itself holds before money moves (Accounts.Wallet): the asker's cap, the funds, the daily limit counting money held in sessions, and the asker's wish for the person's yes. */
export function walletQuestion({ cap, mustAsk = false, price, balance, cost, spent, held, perDay }) {
  const bytes = join([Uint8Array.of(0x77, cap === undefined ? 0 : 1, mustAsk ? 1 : 0), u64(price), u64(cap ?? 0), u64(balance), u64(cost), u64(spent), u64(held), u64(perDay)]);
  if (bytes.length !== 59) throw new Error(`wallet question is ${bytes.length} bytes, not 59`);
  return bytes;
}

/** 33 bytes: is `price` exactly `units` times `rate`, for a size from 1 to `most` (Accounts.Meter, MET-01..03). */
export const meterQuestion = ({ units, rate, price, most }) => join([Uint8Array.of(0x6d), u64(units), u64(rate), u64(price), u64(most)]);

/** 5 bytes: may the device key sign this (Accounts.Sign, SIG-01..04). action: 1 terms.set, 2 terms.withdraw, 3 terms.match,
 *  4 q.grant.person, 5 q.change, 6 q.undo; granted: the person holds a Q grant they signed on this frame's sheet. */
export const signQuestion = ({ parent, action, yes, granted }) => Uint8Array.of(0x67, parent ? 1 : 0, action, yes ? 1 : 0, granted ? 1 : 0);

/** Q's wallet skills (Skills.Wallet, QAG-01..09), by name. 1-5 and 17 read, 6-9 spend, 10-12 change, 13-16 loosen and 19-21 the
 *  person's own (Q never). 18 is send: the model judges it (always the person's fresh yes), and no page names it yet. */
export const SKILL = { balance: 1, 'spent.today': 2, limits: 3, history: 4, 'seller.terms': 5, pay: 6, 'add.funds': 7, 'session.open': 8, 'session.voucher': 9,
  'session.close': 10, 'limit.tighten': 11, 'seller.remove': 12, 'limit.loosen': 13, 'seller.allow': 14, 'spend.add': 15, 'policy.on': 16,
  'address.view': 17, 'wallet.make': 19, 'seed.show': 20, 'seed.export': 21 };

/** 64 bytes: may Q do this wallet skill. Only skill and tainted come from Q; the frame fills the rest from its own state. */
// A skill or level outside 0..255 is written as its low byte; the model answers anything unlisted with "not a wallet skill".
export const skillQuestion = ({ skill, level, signed, consent, tainted, active, sellerAllowed, amount, perPayment, spentToday, perDay, spentSeller, perSeller, askAbove }) =>
  join([Uint8Array.of(0x71, skill, level, Number(signed), Number(consent), Number(tainted), Number(active), Number(sellerAllowed)),
    u64(amount), u64(perPayment), u64(spentToday), u64(perDay), u64(spentSeller), u64(perSeller), u64(askAbove)]);

/** 6 bytes: may this passkey answer unlock the dashboard (Accounts.Unlock, PSK-01). Each is the frame's own check of one fact. */
export const unlockQuestion = ({ signature, challenge, origin, party, present }) => Uint8Array.of(0x6c, signature ? 1 : 0, challenge ? 1 : 0, origin ? 1 : 0, party ? 1 : 0, present ? 1 : 0);

/** 17 bytes: is a session last used at `used` (seconds) due to close at `now` (seconds). */
export const idleQuestion = ({ now, used }) => join([Uint8Array.of(0x69), u64(now), u64(used)]);

export async function ask(app, bytes) {
  try { return new TextDecoder().decode(await app.dispatch(bytes)); }
  catch { return 'refuse: no answer'; }
}
