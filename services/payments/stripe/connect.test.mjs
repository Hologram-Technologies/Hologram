import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { createConnect } from './connect.mjs';
import { ask } from '../host/question.mjs';

// Whether a checkout may open is the built rules app's answer, so the tests ask the real holo.
const { load } = await import(process.env.PRISM_CODE ? pathToFileURL(process.env.PRISM_CODE).href : 'prism-code');
const app = await load(fileURLToPath(new URL('../../../model/network/hub/app/.prism/build/accounts.holo', import.meta.url)));
const decide = bytes => ask(app, bytes);

const SELLER = 'sha256:' + 'aa'.repeat(32);
const REQ = 'blake3:' + 'bb'.repeat(32);

// A stand-in Stripe that answers like the platform API and records every call.
function standIn({ chargesEnabled = true, sessionStatus = 'paid' } = {}) {
  const calls = [], accounts = new Map();
  const fetch = async (url, init = {}) => {
    const path = url.replace('https://api.stripe.com', ''), v2 = path.startsWith('/v2/');
    const form = v2 ? null : new URLSearchParams(init.body ?? ''), body = v2 ? JSON.parse(init.body) : null;
    calls.push({ method: init.method, path, form, body, account: init.headers['stripe-account'] });
    const key = v2 ? 'Bearer sk_test_platform' : 'Basic ' + btoa('sk_test_platform:');
    if (init.headers.authorization !== key || (v2 && !init.headers['stripe-version'])) return new Response('{"error":{"code":"api_key_invalid"}}', { status: 401 });
    const json = v => new Response(JSON.stringify(v), { status: 200 });
    if (path === '/v1/account') return json({ id: 'acct_platform', country: 'GB' });
    if (path === '/v2/core/accounts' && init.method === 'POST') { const id = 'acct_' + (accounts.size + 1); accounts.set(id, body.metadata.prism); return json({ id }); }
    if (path === '/v2/core/account_links') return json({ url: `https://connect.stripe.com/setup/s/${body.account}` });
    if (path.startsWith('/v1/accounts/')) return json({ id: path.split('/').pop(), charges_enabled: chargesEnabled, details_submitted: chargesEnabled });
    if (path === '/v1/checkout/sessions') return json({ id: 'cs_test_1', url: 'https://checkout.stripe.com/c/pay/cs_test_1' });
    if (path.startsWith('/v1/checkout/sessions/')) return json({ id: 'cs_test_1', payment_status: sessionStatus, client_reference_id: REQ, amount_total: 50, currency: 'usd', payment_intent: 'pi_1' });
    throw new Error('unexpected ' + path);
  };
  return { fetch, calls };
}
function connect(s, options = {}) {
  const held = new Map();
  return createConnect({ secretKey: 'sk_test_platform', store: { get: p => held.get(p), set: (p, a) => held.set(p, a) },
    verifySeller: async proof => (proof === 'good' ? SELLER : null), decide, fetch: s.fetch, ...options });
}
const urls = { returnUrl: 'http://localhost/r', refreshUrl: 'http://localhost/f' };

test('a seller proven by Prism ID gets one Stripe account, made once and kept', async () => {
  const s = standIn(), c = connect(s);
  const first = await c.onboard({ proof: 'good', ...urls });
  assert.deepEqual(first, { status: 200, value: { url: 'https://connect.stripe.com/setup/s/acct_1' } });
  await c.onboard({ proof: 'good', ...urls });
  const made = s.calls.filter(x => x.path === '/v2/core/accounts');
  assert.equal(made.length, 1);
  assert.equal(made[0].body.metadata.prism, SELLER);
  assert.equal(made[0].body.identity.country, 'gb');
  assert.equal(made[0].body.configuration.merchant.capabilities.card_payments.requested, true);
  assert.deepEqual((await c.status(SELLER)).value, { connected: true, chargesEnabled: true, detailsSubmitted: true, ready: true });
});

test('nobody connects a Stripe account in a Prism ID they cannot prove', async () => {
  const s = standIn();
  assert.deepEqual(await connect(s).onboard({ proof: 'forged', ...urls }), { status: 401, value: { refused: 'seller unverified' } });
  assert.equal(s.calls.length, 0);
});

test('checkout is a direct charge on the seller account, in cents, naming the request', async () => {
  const s = standIn(), c = connect(s);
  await c.onboard({ proof: 'good', ...urls });
  const r = await c.checkout({ seller: SELLER, requestKappa: REQ, resource: 'blake3:' + 'cc'.repeat(32), price: 500_000, successUrl: 'http://localhost/ok', cancelUrl: 'http://localhost/no' });
  assert.deepEqual(r, { status: 200, value: { id: 'cs_test_1', url: 'https://checkout.stripe.com/c/pay/cs_test_1' } });
  const made = s.calls.find(x => x.path === '/v1/checkout/sessions');
  assert.equal(made.account, 'acct_1');
  assert.equal(made.form.get('client_reference_id'), REQ);
  assert.equal(made.form.get('line_items[0][price_data][unit_amount]'), '50');
  assert.equal(made.form.get('line_items[0][price_data][currency]'), 'usd');
  assert.deepEqual(await c.paid(SELLER, 'cs_test_1'), { paid: true, request: REQ, cents: 50, currency: 'usd', payment: 'pi_1' });
  assert.equal(s.calls.at(-1).account, 'acct_1', 'the session is read on the seller account');
});

test('refusals are typed: not set up, bad request, seller not connected or not enabled, below minimum, not whole cents', async () => {
  const base = { seller: SELLER, requestKappa: REQ, resource: 'r', successUrl: 'u', cancelUrl: 'u' };
  assert.deepEqual((await connect(standIn(), { secretKey: undefined }).checkout({ ...base, price: 500_000 })).value, { refused: 'stripe: not set up' });
  assert.deepEqual((await connect(standIn()).checkout({ ...base, price: 1.5 })).value, { refused: 'bad request' });
  assert.deepEqual((await connect(standIn()).checkout({ ...base, requestKappa: 'nope', price: 500_000 })).value, { refused: 'bad request' });
  assert.deepEqual((await connect(standIn()).checkout({ ...base, price: 500_000 })).value, { refused: 'card: seller does not accept cards' });
  const on = connect(standIn());
  await on.onboard({ proof: 'good', ...urls });
  assert.deepEqual((await on.checkout({ ...base, price: 490_000 })).value, { refused: 'card: below minimum' });
  assert.deepEqual((await on.checkout({ ...base, price: 500_001 })).value, { refused: 'card: amount not whole cents' });
  const s = standIn({ chargesEnabled: false }), c = connect(s);
  await c.onboard({ proof: 'good', ...urls });
  assert.deepEqual((await c.checkout({ ...base, price: 500_000 })).value, { refused: 'card: seller does not accept cards' });
  assert.ok(!s.calls.some(x => x.path === '/v1/checkout/sessions'));
  assert.equal(await connect(standIn()).paid(SELLER, 'cs_test_1'), null, 'no account, no answer');
});
