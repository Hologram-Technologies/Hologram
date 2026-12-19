// node --test seller/seller.test.mjs  (PRISM_CODE names prism-code's src/index.mjs when it is not installed)
// The facilitator here is a recorder that accepts what it is given: these tests cover the seller's own checks.
// The real facilitator and the chain are exercised only by the stage-1 test payment on Base Sepolia.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL, fileURLToPath } from 'node:url';
import * as pid from '../../../hosts/web/frame/source/identity/prism-id.mjs';
import { unwrap } from '../../../hosts/web/kappa-blocks.mjs';
import { kappa as kappaOf } from '../../../hosts/web/hash.mjs';
import { createSeller } from './seller.mjs';
import { request as makeRequest, block, sign, nonceOf, envelopeObject, KIND } from '../host/objects.mjs';

const { load } = await import(process.env.PRISM_CODE ? pathToFileURL(process.env.PRISM_CODE).href : 'prism-code');
const app = await load(fileURLToPath(new URL('../../../model/network/hub/app/.prism/build/accounts.holo', import.meta.url)));
const b64 = v => Buffer.from(JSON.stringify(v)).toString('base64');
const unb64 = s => JSON.parse(Buffer.from(s, 'base64').toString('utf8'));

const T = 1_800_000_000_000;
const PAY_TO = '0x' + '7a'.repeat(20), PAYER = '0x' + '11'.repeat(20);
const file = new TextEncoder().encode('a file sold for one cent');

async function setup({ facilitatorAnswers = {} } = {}) {
  const sellerSession = await pid.createPrism({});
  const payerSession = await pid.createPrism({});
  const calls = [];
  const facilitator = async (path, body) => { calls.push({ path, body }); return facilitatorAnswers[path] ?? (path === '/verify' ? { isValid: true, payer: PAYER } : { success: true, transaction: '0x' + 'ab'.repeat(32), network: 'eip155:84532', payer: PAYER }); };
  const seller = await createSeller({ pid, session: sellerSession, app, file, payTo: PAY_TO, price: 10_000, facilitator, clock: () => T });
  return { seller, sellerSession, payerSession, calls };
}

/** What a payer sends, with any field changed by `change`. */
async function payment({ seller, sellerSession, payerSession }, change = {}) {
  const first = await seller.handle({ url: `/blocks/${seller.resource}`, headers: {} });
  const required = unb64(first.headers['PAYMENT-REQUIRED']);
  const accepted = required.accepts[0];
  const req = makeRequest({ offer: change.offer ?? seller.offer.kappa, service: seller.resource, payer: PAYER, amount: change.amount ?? 10_000, expires: T / 1000 + 300 });
  const signer = change.signer ?? payerSession;
  const envelope = await sign(pid, signer, KIND.request, req.kappa, sellerSession.prism, T);
  if (!change.withholdRecords) await seller.handle({ method: 'PUT', url: `/records/${envelope.body.payload.log}`, headers: {}, body: new TextEncoder().encode(JSON.stringify([...signer.log.values()])) });
  if (change.forge) envelope.body.payload.kappa = 'blake3:' + 'ee'.repeat(32);
  const authorization = { from: PAYER, to: change.to ?? PAY_TO, value: String(change.value ?? 10_000), validAfter: '0',
    validBefore: String(T / 1000 + 300), nonce: change.nonce ?? nonceOf(req.kappa) };
  const sent = { x402Version: 2, resource: required.resource, accepted, payload: { signature: '0x' + '00'.repeat(65), authorization },
    extensions: { [KIND.request]: { block: Buffer.from(req.bytes).toString('base64'), signature: await putEnvelope(seller, envelope, change) } } };
  const header = b64(sent);
  assert.ok(header.length < 8192, `the payment header stays under common gateway limits (${header.length})`);
  return seller.handle({ url: `/blocks/${seller.resource}`, headers: { 'payment-signature': header } });
}

test('without payment, the seller answers 402 with its signed offer', async () => {
  const { seller, sellerSession } = await setup();
  const r = await seller.handle({ url: `/blocks/${seller.resource}`, headers: {} });
  assert.equal(r.status, 402);
  const required = unb64(r.headers['PAYMENT-REQUIRED']);
  assert.equal(required.accepts[0].amount, '10000');
  const sent = required.extensions[KIND.offer];
  assert.ok(r.headers['PAYMENT-REQUIRED'].length < 8192, 'the header stays under common gateway limits');
  sent.envelope = JSON.parse(new TextDecoder().decode((await seller.handle({ url: `/objects/${sent.signature}`, headers: {} })).body));
  assert.equal(sent.envelope.body.payload.log, sent.log);
  sent.records = JSON.parse((await seller.handle({ url: `/records/${sent.log}`, headers: {} })).body);
  const bytes = new Uint8Array(Buffer.from(sent.block, 'base64'));
  assert.equal(kappaOf(bytes), seller.offer.kappa);
  assert.equal(unwrap(bytes).resource, seller.resource);
  const ok = await pid.verifyAction(sellerSession.prism, await pid.logFromRecords(sent.records), sent.envelope, { audience: 'holohub.payments', now: T });
  assert.equal(ok.allowed, true);
  assert.equal(sent.envelope.body.payload.kappa, seller.offer.kappa);
});

test('a fitting payment is verified, settled and answered with the file and a signed receipt', async () => {
  const s = await setup();
  const r = await payment(s);
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, file);
  assert.deepEqual(s.calls.map(c => c.path), ['/verify', '/settle']);
  const sent = unb64(r.headers['HOLOGRAM-RECEIPT']);
  sent.envelope = JSON.parse(new TextDecoder().decode((await s.seller.handle({ url: `/objects/${sent.signature}`, headers: {} })).body));
  sent.records = JSON.parse((await s.seller.handle({ url: `/records/${sent.log}`, headers: {} })).body);
  const receipt = unwrap(new Uint8Array(Buffer.from(sent.block, 'base64')));
  assert.equal(receipt.offer, s.seller.offer.kappa);
  assert.equal(receipt.result, s.seller.resource);
  assert.equal(receipt.amount, 10_000);
  assert.equal(receipt.transaction, '0x' + 'ab'.repeat(32));
  const ok = await pid.verifyAction(s.sellerSession.prism, await pid.logFromRecords(sent.records), sent.envelope, { audience: s.payerSession.prism, now: T });
  assert.equal(ok.allowed, true);
});

for (const [name, change, answer] of [
  ['a request for another offer', { offer: 'blake3:' + 'dd'.repeat(32) }, 'refuse: offer'],
  ['a request for another amount', { amount: 9_999, value: 9_999 }, 'refuse: offer'],
  ['an authorisation to another address', { to: '0x' + 'ee'.repeat(20) }, 'refuse: authorization'],
  ['an authorisation for more money', { value: 10_001 }, 'refuse: authorization'],
  ['a nonce that is not the request κ', { nonce: '0x' + 'ff'.repeat(32) }, 'refuse: authorization'],
  ['a request signature over another κ', { forge: true }, 'refuse: unsigned'],
  ['a request whose signer never sent its records', { withholdRecords: true }, 'refuse: records unknown'],
  ['a request whose signature was never sent', { withholdSignature: true }, 'refuse: signature unknown'],
]) {
  test(`wrong on purpose: ${name} is refused before the facilitator is asked`, async () => {
    const s = await setup();
    const r = await payment(s, change);
    assert.equal(r.status, 402);
    assert.equal(unb64(r.headers['PAYMENT-REQUIRED']).error, answer);
    assert.equal(s.calls.length, 0);
  });
}

test('a payment the facilitator refuses is not served', async () => {
  const s = await setup({ facilitatorAnswers: { '/verify': { isValid: false, invalidReason: 'insufficient_funds' } } });
  const r = await payment(s);
  assert.equal(r.status, 402);
  assert.match(unb64(r.headers['PAYMENT-REQUIRED']).error, /insufficient_funds/);
  assert.deepEqual(s.calls.map(c => c.path), ['/verify']);
});

async function putEnvelope(seller, envelope, change) {
  const o = envelopeObject(envelope);
  if (!change.withholdSignature) await seller.handle({ method: 'PUT', url: `/objects/${o.kappa}`, headers: {}, body: o.bytes });
  return o.kappa;
}

test('two payments for the same thing at the same moment are two objects with two one-time numbers', async () => {
  const s = await setup();
  const a = await payment(s), b = await payment(s);
  assert.equal(a.status, 200); assert.equal(b.status, 200);
  assert.notEqual(s.calls[0].body.paymentPayload.payload.authorization.nonce, s.calls[2].body.paymentPayload.payload.authorization.nonce);
});

test('an object is kept only under its own κ', async () => {
  const s = await setup();
  const r = await s.seller.handle({ method: 'PUT', url: `/objects/blake3:${'00'.repeat(32)}`, headers: {}, body: new TextEncoder().encode('{}') });
  assert.equal(r.status, 409);
});

test('a record set is kept only under its own root', async () => {
  const s = await setup();
  const list = [...s.payerSession.log.values()];
  const wrong = await s.seller.handle({ method: 'PUT', url: `/records/sha256:${'00'.repeat(32)}`, headers: {}, body: new TextEncoder().encode(JSON.stringify(list)) });
  assert.equal(wrong.status, 409);
  const root = await pid.logRoot(s.payerSession.log);
  assert.equal((await s.seller.handle({ method: 'PUT', url: `/records/${root}`, headers: {}, body: new TextEncoder().encode(JSON.stringify(list)) })).status, 201);
});

// --- The card rail: Stripe reports the Checkout Session; the seller checks it pays for exactly this request.
async function cardPayment(change = {}) {
  const sellerSession = await pid.createPrism({});
  const payerSession = await pid.createPrism({});
  const facilitated = [];
  let session = null;
  const card = async id => (id === 'cs_test_1' ? session : null);
  let now = T;
  const seller = await createSeller({ pid, session: sellerSession, app, file, payTo: PAY_TO, price: 10_000, facilitator: async p => { facilitated.push(p); return {}; }, card, clock: () => now });
  const req = makeRequest({ offer: seller.offer.kappa, service: seller.resource, payer: PAYER, amount: change.amount ?? 10_000, expires: T / 1000 + (change.life ?? 300) });
  const envelope = await sign(pid, payerSession, KIND.request, req.kappa, sellerSession.prism, T);
  await seller.handle({ method: 'PUT', url: `/records/${envelope.body.payload.log}`, headers: {}, body: new TextEncoder().encode(JSON.stringify([...payerSession.log.values()])) });
  const o = envelopeObject(envelope);
  await seller.handle({ method: 'PUT', url: `/objects/${o.kappa}`, headers: {}, body: o.bytes });
  session = { paid: true, request: req.kappa, cents: 1, currency: 'usd', payment: 'pi_test_1', ...change.session };
  now = T + (change.later ?? 0); // the buyer comes back from Stripe's page this much later
  const pay = () => seller.handle({ url: `/blocks/${seller.resource}`, headers: { 'hologram-card': b64({ session: change.id ?? 'cs_test_1', request: { block: Buffer.from(req.bytes).toString('base64'), signature: o.kappa } }) } });
  const errorOf = r => (r.headers['PAYMENT-REQUIRED'] ? unb64(r.headers['PAYMENT-REQUIRED']).error : null);
  const r = await pay();
  return { r, req, facilitated, error: errorOf(r), again: async () => errorOf(await pay()) };
}

test('a card session paid for this request is answered with the file and a receipt naming the Stripe payment', async () => {
  const { r, req, facilitated } = await cardPayment();
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, file);
  assert.deepEqual(facilitated, [], 'no USDC facilitator is asked for a card payment');
  const receipt = unwrap(new Uint8Array(Buffer.from(unb64(r.headers['HOLOGRAM-RECEIPT']).block, 'base64')));
  assert.equal(receipt.request, req.kappa);
  assert.equal(receipt.transaction, 'stripe:pi_test_1');
});

test('a card paid minutes after the request was signed is still served, until the request expires', async () => {
  // Prism ID's action window is 60 s; a buyer on Stripe's page takes longer. The request's own expiry governs.
  assert.equal((await cardPayment({ life: 540, later: 240_000 })).r.status, 200);
  const late = await cardPayment({ life: 540, later: 560_000 });
  assert.equal(late.r.status, 402);
});

test('wrong on purpose: one paid card session delivers once', async () => {
  const { r, again } = await cardPayment();
  assert.equal(r.status, 200);
  assert.equal(await again(), 'card: session already used');
});

test('wrong on purpose: card sessions that do not pay for exactly this request are refused', async () => {
  const other = 'blake3:' + 'cd'.repeat(32);
  for (const [change, error] of [
    [{ id: 'cs_test_unknown' }, 'card: session unknown'],
    [{ session: { paid: false } }, 'card: not paid'],
    [{ session: { request: other } }, 'card: paid for another request'],
    [{ session: { cents: 50 } }, 'card: amount does not match the offer'],
    [{ session: { currency: 'eur' } }, 'card: amount does not match the offer'],
    [{ amount: 5_000 }, 'refuse: offer'],
  ]) {
    const { r, error: got } = await cardPayment(change);
    assert.equal(r.status, 402, error);
    assert.equal(got, error);
  }
});

test('a seller of calls serves the paid call, and a payment for one call never pays for another', async () => {
  const sellerSession = await pid.createPrism({}), payerSession = await pid.createPrism({});
  const facilitator = async path => (path === '/verify' ? { isValid: true, payer: PAYER } : { success: true, transaction: '0x' + 'cd'.repeat(32) });
  const serve = async body => new TextEncoder().encode('echo:' + new TextDecoder().decode(body));
  const seller = await createSeller({ pid, session: sellerSession, app, serve, name: 'A call', payTo: PAY_TO, price: 10_000, facilitator, clock: () => T });
  const url = `/blocks/${seller.resource}`;
  assert.equal((await seller.handle({ url, headers: {} })).status, 405, 'a call is POSTed');
  const asked = new TextEncoder().encode('hello'), other = new TextEncoder().encode('goodbye');
  const first = await seller.handle({ method: 'POST', url, headers: {}, body: asked });
  const required = unb64(first.headers['PAYMENT-REQUIRED']);
  const send = async body => {
    const req = makeRequest({ offer: seller.offer.kappa, service: kappaOf(asked), payer: PAYER, amount: 10_000, expires: T / 1000 + 300 });
    const envelope = await sign(pid, payerSession, KIND.request, req.kappa, sellerSession.prism, T);
    await seller.handle({ method: 'PUT', url: `/records/${envelope.body.payload.log}`, headers: {}, body: new TextEncoder().encode(JSON.stringify([...payerSession.log.values()])) });
    const o = envelopeObject(envelope);
    await seller.handle({ method: 'PUT', url: `/objects/${o.kappa}`, headers: {}, body: o.bytes });
    const authorization = { from: PAYER, to: PAY_TO, value: '10000', validAfter: '0', validBefore: String(T / 1000 + 300), nonce: nonceOf(req.kappa) };
    const sent = { x402Version: 2, resource: required.resource, accepted: required.accepts[0], payload: { signature: '0x' + '00'.repeat(65), authorization },
      extensions: { [KIND.request]: { block: Buffer.from(req.bytes).toString('base64'), signature: o.kappa } } };
    return seller.handle({ method: 'POST', url, headers: { 'payment-signature': b64(sent) }, body });
  };
  const paid = await send(asked);
  assert.equal(paid.status, 200);
  assert.equal(new TextDecoder().decode(paid.body), 'echo:hello');
  const receipt = unwrap(new Uint8Array(Buffer.from(unb64(paid.headers['HOLOGRAM-RECEIPT']).block, 'base64')));
  assert.equal(receipt.service, kappaOf(asked));
  assert.equal(receipt.result, kappaOf(paid.body));
  const swapped = await send(other);
  assert.equal(swapped.status, 402);
  assert.equal(unb64(swapped.headers['PAYMENT-REQUIRED']).error, 'refuse: request names another call');
});

test('a session: one deposit on chain, then vouchers pay each call; replays, overspends and other payers are refused', async () => {
  const sellerSession = await pid.createPrism({}), payerSession = await pid.createPrism({}), thief = await pid.createPrism({});
  let settled = 0;
  const facilitator = async path => (path === '/verify' ? { isValid: true, payer: PAYER } : (settled++, { success: true, transaction: '0x' + 'ef'.repeat(32) }));
  const serve = async body => new TextEncoder().encode('echo:' + new TextDecoder().decode(body));
  const seller = await createSeller({ pid, session: sellerSession, app, serve, name: 'A call', payTo: PAY_TO, price: 10_000, deposit: 30_000, facilitator, clock: () => T });
  const url = `/blocks/${seller.resource}`;
  const offeredSession = unb64((await seller.handle({ method: 'POST', url, headers: {}, body: new Uint8Array() })).headers['PAYMENT-REQUIRED']).extensions[KIND.session];
  assert.equal(kappaOf(new TextEncoder().encode(offeredSession.terms)), unwrap(new Uint8Array(Buffer.from(offeredSession.block, 'base64'))).resource, 'the terms are what the signed deposit offer names');
  const terms = new TextEncoder().encode(offeredSession.terms);
  const depositRequired = unb64((await seller.handle({ method: 'POST', url: offeredSession.url, headers: {}, body: terms })).headers['PAYMENT-REQUIRED']);
  const depositOffer = unwrap(new Uint8Array(Buffer.from(offeredSession.block, 'base64')));
  const req = makeRequest({ offer: kappaOf(new Uint8Array(Buffer.from(offeredSession.block, 'base64'))), service: kappaOf(terms), payer: PAYER, amount: depositOffer.price, expires: T / 1000 + 300 });
  const putSigned = async (who, kind, k) => {
    const e = await sign(pid, who, kind, k, sellerSession.prism, T);
    await seller.handle({ method: 'PUT', url: `/records/${e.body.payload.log}`, headers: {}, body: new TextEncoder().encode(JSON.stringify([...who.log.values()])) });
    return e;
  };
  const e = await putSigned(payerSession, KIND.request, req.kappa);
  const o = envelopeObject(e);
  await seller.handle({ method: 'PUT', url: `/objects/${o.kappa}`, headers: {}, body: o.bytes });
  const authorization = { from: PAYER, to: PAY_TO, value: String(depositOffer.price), validAfter: '0', validBefore: String(T / 1000 + 300), nonce: nonceOf(req.kappa) };
  const sent = { x402Version: 2, resource: depositRequired.resource, accepted: depositRequired.accepts[0], payload: { signature: '0x' + '00'.repeat(65), authorization },
    extensions: { [KIND.request]: { block: Buffer.from(req.bytes).toString('base64'), signature: o.kappa } } };
  const opened = await seller.handle({ method: 'POST', url: offeredSession.url, headers: { 'payment-signature': b64(sent) }, body: terms });
  assert.equal(opened.status, 200);
  const id = new TextDecoder().decode(opened.body);
  assert.equal(id, req.kappa, 'the session is named by its deposit request');

  const voucher = async (who, cumulative, text = 'hi') => {
    const body = new TextEncoder().encode(text), call = kappaOf(body);
    const made = block({ kind: KIND.voucher, session: id, cumulative, call });
    const envelope = await putSigned(who, KIND.voucher, made.kappa);
    return seller.handle({ method: 'POST', url, headers: { 'hologram-voucher': b64({ session: id, cumulative, call, envelope }) }, body });
  };
  const why = r => unb64(r.headers['PAYMENT-REQUIRED']).error;
  const one = await voucher(payerSession, 10_000);
  assert.equal(one.status, 200, one.status === 402 ? why(one) : "");
  assert.equal(new TextDecoder().decode(one.body), 'echo:hi');
  assert.equal(why(await voucher(payerSession, 10_000)), 'voucher: not above the last');
  assert.equal(why(await voucher(payerSession, 15_000)), 'voucher: short of the price');
  assert.equal(why(await voucher(thief, 20_000)), 'voucher: unsigned');
  assert.equal((await voucher(payerSession, 20_000)).status, 200);
  assert.equal((await voucher(payerSession, 30_000)).status, 200);
  assert.equal(why(await voucher(payerSession, 40_000)), 'voucher: past the deposit');
  assert.equal(settled, 1, 'the chain settled once, for the deposit');
});

test('a session call that fails is billed nothing: the running total stays, and the same voucher total pays the retry', async () => {
  const sellerSession = await pid.createPrism({}), payerSession = await pid.createPrism({});
  const facilitator = async path => (path === '/verify' ? { isValid: true, payer: PAYER } : { success: true, transaction: '0x' + 'ef'.repeat(32) });
  let fail = true;
  const serve = async () => { if (fail) throw new Error('provider down'); return new TextEncoder().encode('ok'); };
  const seller = await createSeller({ pid, session: sellerSession, app, serve, name: 'A call', payTo: PAY_TO, price: 10_000, deposit: 30_000, facilitator, clock: () => T });
  const id = 'blake3:' + 'ab'.repeat(32);
  seller.sessions.set(id, { payer: payerSession.prism, deposit: 30_000, unit: 10_000, last: 0 });
  const url = `/blocks/${seller.resource}`;
  const voucher = async cumulative => {
    const body = new TextEncoder().encode('x'), call = kappaOf(body);
    const made = block({ kind: KIND.voucher, session: id, cumulative, call });
    const e = await sign(pid, payerSession, KIND.voucher, made.kappa, sellerSession.prism, T);
    await seller.handle({ method: 'PUT', url: `/records/${e.body.payload.log}`, headers: {}, body: new TextEncoder().encode(JSON.stringify([...payerSession.log.values()])) });
    return seller.handle({ method: 'POST', url, headers: { 'hologram-voucher': b64({ session: id, cumulative, call, envelope: e }) }, body });
  };
  const failed = await voucher(10_000);
  assert.equal(failed.status, 502);
  assert.equal(failed.headers['HOLOGRAM-BILL'], 'bill: nothing');
  assert.equal(seller.sessions.get(id).last, 0);
  fail = false;
  assert.equal((await voucher(10_000)).status, 200, 'the retry pays with the same total');
  assert.equal(seller.sessions.get(id).last, 10_000);
});

test('a session survives a restart, and closing it returns exactly the unspent rest, once, to its payer only', async () => {
  const sellerSession = await pid.createPrism({}), payerSession = await pid.createPrism({}), thief = await pid.createPrism({});
  const facilitator = async path => (path === '/verify' ? { isValid: true, payer: PAYER } : { success: true, transaction: '0x' + 'ef'.repeat(32) });
  const serve = async () => new TextEncoder().encode('ok');
  let kept = {}; const store = { load: () => structuredClone(kept), save: v => { kept = structuredClone(v); } };
  const refunds = []; const refund = async (to, amount) => { refunds.push([to, amount]); return { transaction: '0x' + 'aa'.repeat(32) }; };
  const make = () => createSeller({ pid, session: sellerSession, app, serve, name: 'A call', payTo: PAY_TO, price: 10_000, deposit: 30_000, facilitator, clock: () => T, store, refund });
  let seller = await make();
  const id = 'blake3:' + 'cd'.repeat(32);
  const root = await pid.logRoot(payerSession.log);
  kept = { [id]: { payer: payerSession.prism, address: PAYER, deposit: 30_000, unit: 10_000, last: 0, log: [root, [...payerSession.log.values()]] } };
  seller = await make();
  const url = `/blocks/${seller.resource}`;
  const signed = async (who, kind, fields) => sign(pid, who, kind, block({ kind, session: id, ...fields }).kappa, sellerSession.prism, T);
  const voucher = async cumulative => {
    const body = new TextEncoder().encode('x'), call = kappaOf(body);
    return seller.handle({ method: 'POST', url, headers: { 'hologram-voucher': b64({ session: id, cumulative, call, envelope: await signed(payerSession, KIND.voucher, { cumulative, call }) }) }, body });
  };
  const close = async (who, last) => seller.handle({ method: 'POST', url, headers: { 'hologram-close': b64({ session: id, last, envelope: await signed(who, KIND.close, { last }) }) }, body: new Uint8Array() });

  assert.equal((await voucher(10_000)).status, 200);
  seller = await make();
  assert.equal((await voucher(20_000)).status, 200, 'the restarted seller still knows the session and the payer');
  assert.equal(kept[id].last, 20_000);
  assert.equal((await close(thief, 20_000)).body, 'close: unsigned');
  assert.equal((await close(payerSession, 10_000)).body, 'close: unsigned', 'a close at a total other than what was served is not the payer\'s word for this session');
  const closed = await close(payerSession, 20_000);
  assert.equal(closed.status, 200);
  assert.deepEqual(JSON.parse(new TextDecoder().decode(closed.body)), { refund: 10_000, transaction: '0x' + 'aa'.repeat(32), spent: 20_000, deposit: 30_000 });
  assert.deepEqual(refunds, [[PAYER, 10_000]]);
  assert.equal((await close(payerSession, 20_000)).body, 'close: session unknown', 'a session closes once');
  assert.equal(why402(await voucher(30_000)), 'voucher: session unknown', 'a closed session pays for nothing more');
  assert.equal(kept[id], undefined);
});
const why402 = r => unb64(r.headers['PAYMENT-REQUIRED']).error;
