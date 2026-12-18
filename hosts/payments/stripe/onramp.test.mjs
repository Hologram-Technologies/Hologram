import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createOnramp, sessionForm } from './onramp.mjs';

const WALLET = { id: 'abcdefghij0123456789abcd', address: '0xB0235f6dAe36771b1dF2CBa486BC86C20326aA35', chain_type: 'ethereum' };
const keys = { secretKey: 'sk_test_standin', publishableKey: 'pk_test_standin', appId: 'app', appSecret: 'secret' };

// A stand-in for Privy and Stripe that records every call and answers like each service.
function standIn({ stripeStatus = 200, stripeError } = {}) {
  const calls = [];
  const fetch = async (url, init = {}) => {
    calls.push({ url, init });
    if (url.startsWith('https://api.privy.io/v1/wallets/')) {
      const id = url.split('/').pop();
      return new Response(JSON.stringify(id === WALLET.id ? WALLET : { error: 'not found' }), { status: id === WALLET.id ? 200 : 404 });
    }
    if (url === 'https://api.stripe.com/v1/crypto/onramp_sessions') {
      if (init.headers.authorization !== 'Basic ' + btoa('sk_test_standin:')) return new Response('{"error":{"type":"invalid_request_error","code":"api_key_invalid"}}', { status: 401 });
      if (stripeStatus !== 200) return new Response(JSON.stringify({ error: { code: stripeError } }), { status: stripeStatus });
      return new Response(JSON.stringify({ id: 'cos_1', client_secret: 'cos_1_secret_x', status: 'initialized' }), { status: 200 });
    }
    throw new Error('unexpected call ' + url);
  };
  return { fetch, calls };
}

test('the session is USDC on Base only, to the wallet address Privy holds, locked', async () => {
  const s = standIn();
  const r = await createOnramp({ ...keys, fetch: s.fetch }).handle({ walletId: WALLET.id, amount: '10', ip: '203.0.113.7' });
  assert.deepEqual(r, { status: 200, value: { clientSecret: 'cos_1_secret_x', address: WALLET.address } });
  const form = new URLSearchParams(s.calls[1].init.body);
  assert.equal(form.get('wallet_addresses[ethereum]'), WALLET.address);
  assert.equal(form.get('lock_wallet_address'), 'true');
  assert.deepEqual(form.getAll('destination_networks[]'), ['base']);
  assert.deepEqual(form.getAll('destination_currencies[]'), ['usdc']);
  assert.equal(form.get('source_amount'), '10');
  assert.equal(form.get('customer_ip_address'), '203.0.113.7');
});

test('the page never chooses the address: an address in the request is ignored', async () => {
  const s = standIn();
  await createOnramp({ ...keys, fetch: s.fetch }).handle({ walletId: WALLET.id, address: '0x' + '11'.repeat(20) });
  assert.equal(new URLSearchParams(s.calls[1].init.body).get('wallet_addresses[ethereum]'), WALLET.address);
});

test('refusals are typed and reach Stripe never', async () => {
  for (const [opts, request, status, refused] of [
    [{ ...keys, secretKey: undefined }, { walletId: WALLET.id }, 503, 'stripe: not set up'],
    [keys, { walletId: '../x' }, 400, 'bad request'],
    [keys, { walletId: WALLET.id, amount: '1e9' }, 400, 'bad request'],
    [keys, { walletId: 'zzzzzzzzzzzzzzzzzzzzzzzz' }, 404, 'wallet unknown'],
  ]) {
    const s = standIn();
    assert.deepEqual(await createOnramp({ ...opts, fetch: s.fetch }).handle(request), { status, value: { refused } });
    assert.ok(!s.calls.some(c => c.url.includes('stripe.com')), refused);
  }
});

test("Stripe's refusal is passed on by its code", async () => {
  const s = standIn({ stripeStatus: 400, stripeError: 'crypto_onramp_unsupported_country' });
  assert.deepEqual(await createOnramp({ ...keys, fetch: s.fetch }).handle({ walletId: WALLET.id }), { status: 400, value: { refused: 'stripe: crypto_onramp_unsupported_country' } });
  const wrongKey = standIn();
  assert.deepEqual(await createOnramp({ ...keys, secretKey: 'sk_test_other', fetch: wrongKey.fetch }).handle({ walletId: WALLET.id }), { status: 401, value: { refused: 'stripe: api_key_invalid' } });
});

test('config tells the page whether card top-ups are ready, and never carries the secret', () => {
  assert.deepEqual(createOnramp(keys).config(), { ready: true, publishableKey: 'pk_test_standin' });
  assert.deepEqual(createOnramp({ ...keys, secretKey: undefined, publishableKey: undefined }).config(), { ready: false, publishableKey: null });
  assert.ok(!JSON.stringify(createOnramp(keys).config()).includes('sk_'));
  assert.equal(sessionForm({ address: WALLET.address }).has('source_amount'), false);
});
