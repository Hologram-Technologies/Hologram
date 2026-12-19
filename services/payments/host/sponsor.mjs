// The host's half of holohub's free allowance. It lays out the two questions the rules app answers (may this reply
// be sponsored; may this child key be cut) and records each sponsored reply as a κ-named receipt. It decides
// nothing. The sponsor key itself never leaves the issuing server; a child key's secret never enters a receipt or any
// block, only its id's κ.
import { block } from './objects.mjs';
import { kappa as kappaOf } from '../../../hosts/web/hash.mjs';

const u64 = n => { const v = BigInt(n); if (v < 0n || v >= 1n << 64n) throw new RangeError(`out of range: ${n}`); const b = new Uint8Array(8); new DataView(b.buffer).setBigUint64(0, v); return b; };
const join = parts => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let i = 0; for (const p of parts) { out.set(p, i); i += p.length; } return out; };

export const SPONSOR_RECEIPT = 'hologram.sponsor.receipt/1';

/** 58 bytes: may this reply be sponsored. Costs in USDC base units; `recent` is this visitor's requests in the last minute. */
export const sponsorQuestion = ({ verified, recent, perMinute, visitorSpent, cost, perVisitor, poolSpent, perDay }) =>
  join([Uint8Array.of(0x73, verified ? 1 : 0), ...[recent, perMinute, visitorSpent, cost, perVisitor, poolSpent, perDay].map(u64)]);

/** 49 bytes: may this child key be cut. `life` in seconds. */
export const keyQuestion = ({ cap, life, visitorSpent, perVisitor, maxCap, maxLife }) =>
  join([Uint8Array.of(0x6b), ...[cap, life, visitorSpent, perVisitor, maxCap, maxLife].map(u64)]);

/** The receipt of one sponsored reply: who, which provider row and model, what it cost, which key, never the key. */
export const sponsorReceipt = ({ visitor, row, model, cost, keyId, day }) => block({
  kind: SPONSOR_RECEIPT, visitor, row, model, cost, key: kappaOf(new TextEncoder().encode(String(keyId))), day,
});
