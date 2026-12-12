// node --test privy/settle.test.mjs. A stand-in node and a stand-in Privy; nothing leaves the machine.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createSettler, transferCall } from './settle.mjs';

const NOW = 1_800_000_000, asset = '0x036CbD53842c5426634e7929541eC2318f3dCF7e';
const wallet = { id: 'sellerwallet', address: '0x' + '2a'.repeat(20) };
const requirements = { scheme: 'exact', network: 'eip155:84532', amount: '10000', asset, payTo: wallet.address, maxTimeoutSeconds: 300 };
const payload = (change = {}) => ({ x402Version: 2, payload: { signature: '0x' + 'ab'.repeat(64) + '1b',
  authorization: { from: '0x' + '90'.repeat(20), to: wallet.address, value: '10000', validAfter: '0', validBefore: String(NOW + 300), nonce: '0x' + 'd3'.repeat(32), ...change } } });

function world({ callReverts, mined = '0x1', privyStatus = 200 } = {}) {
  const calls = [];
  const fetch = async (url, { body }) => {
    const sent = JSON.parse(body); calls.push({ url, sent });
    const json = v => new Response(JSON.stringify(v), { status: url.includes('privy') ? privyStatus : 200 });
    if (url.includes('privy')) return json(privyStatus === 200 ? { method: 'eth_sendTransaction', data: { hash: '0x' + 'cc'.repeat(32) } } : { error: 'Insufficient funds for gas.' });
    if (sent.method === 'eth_call') return json(callReverts ? { error: { message: 'execution reverted', data: '0x08c379a0' + '0'.repeat(62) + '20' + '0'.repeat(62) + '1e' + Buffer.from('FiatTokenV2: invalid signature').toString('hex').padEnd(64, '0') } } : { result: '0x' });
    return json({ result: { status: mined } });
  };
  return { calls, facilitator: createSettler({ appId: 'a', appSecret: 's', wallet, asset, fetch, clock: () => NOW * 1000, poll: 1 }) };
}

test('the call data is transferWithAuthorization with v, r and s split from the signature', () => {
  const data = transferCall(payload().payload);
  assert.equal(data.slice(0, 10), '0xe3ee160e');
  assert.equal(data.length, 10 + 9 * 64);
  assert.equal(data.slice(10 + 6 * 64, 10 + 7 * 64), '0'.repeat(62) + '1b');
});

test('a valid authorization is dry-run, then sent from the seller wallet and confirmed mined', async () => {
  const w = world();
  assert.deepEqual(await w.facilitator('/verify', { paymentPayload: payload(), paymentRequirements: requirements }), { isValid: true, payer: '0x' + '90'.repeat(20) });
  const s = await w.facilitator('/settle', { paymentPayload: payload(), paymentRequirements: requirements });
  assert.equal(s.success, true); assert.equal(s.transaction, '0x' + 'cc'.repeat(32));
  const privy = w.calls.find(c => c.url.includes('privy'));
  assert.equal(privy.url, 'https://api.privy.io/v1/wallets/sellerwallet/rpc');
  assert.equal(privy.sent.method, 'eth_sendTransaction'); assert.equal(privy.sent.params.transaction.to, asset);
  assert.equal(privy.sent.sponsor, undefined, 'the seller pays its own gas unless sponsorship is asked for');
});

test('a sponsored send answered with a Privy transaction id is followed to its hash, then to its receipt', async () => {
  let looks = 0;
  const fetch = async (url, init) => {
    if (url.endsWith('/rpc')) return new Response(JSON.stringify({ method: 'eth_sendTransaction', data: { transaction_id: 'c58f' } }));
    if (url.includes('/v1/transactions/c58f')) return new Response(JSON.stringify(++looks < 3 ? { status: 'pending' } : { status: 'confirmed', transaction_hash: '0x' + 'dd'.repeat(32) }));
    return new Response(JSON.stringify({ result: { status: '0x1' } }));
  };
  const f = createSettler({ appId: 'a', appSecret: 's', wallet, asset, sponsor: true, fetch, clock: () => NOW * 1000, poll: 1 });
  const s = await f('/settle', { paymentPayload: payload(), paymentRequirements: requirements });
  assert.equal(s.success, true); assert.equal(s.transaction, '0x' + 'dd'.repeat(32)); assert.equal(looks, 3);
});

test('with sponsorship, Privy is asked to pay the gas', async () => {
  const calls = [];
  const fetch = async (url, { body }) => { calls.push({ url, sent: JSON.parse(body) }); return new Response(JSON.stringify(url.includes('privy') ? { data: { hash: '0x' + 'cc'.repeat(32) } } : { result: { status: '0x1' } })); };
  const f = createSettler({ appId: 'a', appSecret: 's', wallet, asset, sponsor: true, fetch, clock: () => NOW * 1000, poll: 1 });
  assert.equal((await f('/settle', { paymentPayload: payload(), paymentRequirements: requirements })).success, true);
  assert.equal(calls.find(c => c.url.includes('privy')).sent.sponsor, true);
});

for (const [name, change, why] of [['pays someone else', { to: '0x' + 'ee'.repeat(20) }, 'authorization pays someone else'],
  ['another amount', { value: '9999' }, 'authorization is for another amount'], ['expires now', { validBefore: String(NOW + 3) }, 'authorization expires too soon to settle'],
  ['not yet valid', { validAfter: String(NOW + 60) }, 'authorization is not valid yet']]) {
  test(`wrong on purpose: ${name} is refused before the chain is asked`, async () => {
    const w = world();
    assert.equal((await w.facilitator('/verify', { paymentPayload: payload(change), paymentRequirements: requirements })).invalidReason, why);
    assert.equal((await w.facilitator('/settle', { paymentPayload: payload(change), paymentRequirements: requirements })).success, false);
    assert.equal(w.calls.length, 0);
  });
}

test('wrong on purpose: a signature the contract refuses is invalid, with the contract\'s reason', async () => {
  const r = await world({ callReverts: true }).facilitator('/verify', { paymentPayload: payload(), paymentRequirements: requirements });
  assert.deepEqual(r, { isValid: false, invalidReason: 'FiatTokenV2: invalid signature', payer: '0x' + '90'.repeat(20) });
});

test('wrong on purpose: a transaction that reverts on chain is not a settlement', async () => {
  assert.equal((await world({ mined: '0x0' }).facilitator('/settle', { paymentPayload: payload(), paymentRequirements: requirements })).errorReason, 'reverted on chain');
  assert.equal((await world({ privyStatus: 400 }).facilitator('/settle', { paymentPayload: payload(), paymentRequirements: requirements })).errorReason, 'privy: Insufficient funds for gas.');
});
