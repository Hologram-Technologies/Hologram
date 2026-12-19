// node --test host/question.test.mjs  (PRISM_CODE names prism-code's src/index.mjs when it is not installed)
// Builds questions from objects, not from tools/vectors.py's bytes, so the layout is checked from the other side.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { question, ask, word32 } from './question.mjs';

const { load } = await import(process.env.PRISM_CODE ? pathToFileURL(process.env.PRISM_CODE).href : 'prism-code');
const app = await load(fileURLToPath(new URL('../../../model/network/hub/app/.prism/build/accounts.holo', import.meta.url)));

const d = s => s.repeat(32).slice(0, 64);
const NOW = 1_800_000_000;
const OFFER_K = d('a1'), REQUEST_K = d('b2');
const seller = d('5e'), payTo = '0x' + '7a'.repeat(20);
const base = () => ({
  signed: { offer: true, request: true },
  policy: { perPayment: 50_000, perDay: 100_000, perSeller: 100_000, askAbove: 20_000, active: true },
  spent: { today: 0, seller: 0 }, now: NOW,
  offer: { seller, payTo, price: 10_000, validUntil: NOW + 600 }, offerKappa: OFFER_K,
  request: { offer: OFFER_K, service: d('c3'), payer: '0x' + '11'.repeat(20), amount: 10_000, expires: NOW + 300 }, requestKappa: REQUEST_K,
  authorization: { to: payTo, value: 10_000, nonce: REQUEST_K, validBefore: NOW + 300 },
});
const with_ = (f) => { const q = base(); f(q); return q; };
const answer = q => ask(app, question(q));

test('the app identities verify', () => assert.equal(app.identities.verified, true));

const cases = [
  ['pays within every limit', q => q, 'pay'],
  ['asks above the threshold', q => { q.offer.price = q.request.amount = q.authorization.value = 30_000; }, 'ask'],
  ['refuses past the daily limit', q => { q.spent.today = 95_000; }, 'refuse: policy'],
  ['refuses a seller the policy does not name', q => { q.policy.onlySeller = d('99'); }, 'refuse: policy'],
  ['pays the seller the policy names', q => { q.policy.onlySeller = seller; }, 'pay'],
  ['refuses an unverified request signature', q => { q.signed.request = false; }, 'refuse: unsigned'],
  ['refuses a request for another offer', q => { q.request.offer = d('dd'); }, 'refuse: offer'],
  ['refuses after the request expires', q => { q.now = NOW + 301; }, 'refuse: offer'],
  ['refuses paying another address', q => { q.authorization.to = '0x' + 'ee'.repeat(20); }, 'refuse: authorization'],
  ['refuses a nonce that is not the request kappa', q => { q.authorization.nonce = d('ff'); }, 'refuse: authorization'],
];
for (const [name, f, expected] of cases) test(name, async () => assert.equal(await answer(with_(f)), expected));

test('a malformed question is refused by the app, not the host', async () => {
  assert.equal(await ask(app, question(base()).slice(1)), 'refuse: malformed');
});

test('the host refuses to lay out what does not fit', () => {
  assert.throws(() => word32('0x1234'), TypeError);
  assert.throws(() => question(with_(q => { q.spent.today = -1; })), RangeError);
});
