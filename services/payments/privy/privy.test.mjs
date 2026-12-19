// node --test privy/privy.test.mjs. Stand-in Privy and stand-in app secret only; nothing leaves the machine.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as pid from '../../../hosts/web/frame/source/identity/prism-id.mjs';
import { jcs, createWalletRequest, signTypedDataRequest, transferTypedData, rawToDer } from './authorize.mjs';
import { createRelay, fromHere, toHere } from './relay.mjs';
import { standInPrivy } from './stand-in.mjs';

const appId = 'stand-in-app', appSecret = 'stand-in-secret-not-real';
const enc = v => new TextEncoder().encode(JSON.stringify(v));

async function setup() {
  const privy = standInPrivy({ appId, appSecret });
  const relay = createRelay({ appId, appSecret, fetch: privy.fetch });
  const session = await pid.createPrism({});
  const key = session.device.signingKey, jwk = session.device.record.sign;
  const created = await relay.handle({ method: 'POST', url: '/privy/wallets', body: enc(await createWalletRequest(key, { appId, jwk })) });
  return { privy, relay, session, key, jwk, created, wallet: JSON.parse(created.body) };
}
const transfer = (wallet, change = {}) => transferTypedData({ from: wallet.address, to: '0x' + '7a'.repeat(20), value: 10_000, validBefore: 1_900_000_000, nonce: '0x' + 'b2'.repeat(32), ...change });
const rpc = (s, sent) => s.relay.handle({ method: 'POST', url: `/privy/wallets/${s.wallet.id}/rpc`, body: enc(sent) });

test('RFC 8785 canonical JSON, on the RFC\'s own example', () => {
  const v = JSON.parse('{"numbers":[333333333.33333329,1E30,4.50,2e-3,0.000000000000000000000000001],"string":"\\u20ac$\\u000F\\u000aA\'\\u0042\\u0022\\u005c\\\\\\"\\/","literals":[null,true,false]}');
  assert.equal(jcs(v), '{"literals":[null,true,false],"numbers":[333333333.3333333,1e+30,4.5,0.002,1e-27],"string":"€$\\u000f\\nA\'B\\"\\\\\\\\\\"/"}');
});

test('DER keeps a leading zero only where the high bit needs it', () => {
  const raw = new Uint8Array(64); raw[0] = 0x80; raw[33] = 0x01;
  assert.deepEqual([...rawToDer(raw)].slice(0, 6), [0x30, 0x44, 0x02, 0x21, 0x00, 0x80]);
});

test('a wallet is made with the device key as its only owner, and the relay hands back only id and address', async () => {
  const s = await setup();
  assert.equal(s.created.status, 200);
  assert.deepEqual(Object.keys(s.wallet).sort(), ['address', 'id']);
  assert.ok(!s.created.body.includes(appSecret));
});

test('the device signs a USDC transfer; the relay forwards it unchanged; Privy accepts the owner signature', async () => {
  const s = await setup();
  const r = await rpc(s, await signTypedDataRequest(s.key, { appId, walletId: s.wallet.id, typedData: transfer(s.wallet), expiry: Date.now() + 60_000 }));
  assert.equal(r.status, 200, r.body);
  assert.match(JSON.parse(r.body).signature, /^0x[0-9a-f]{130}$/);
  assert.equal(s.privy.seen.at(-1).body, JSON.stringify((await signTypedDataRequest(s.key, { appId, walletId: s.wallet.id, typedData: transfer(s.wallet) })).body), 'body reaches Privy byte for byte');
});

const wrong = [
  ['the relay changes the amount after the device signed', async s => { const sent = await signTypedDataRequest(s.key, { appId, walletId: s.wallet.id, typedData: transfer(s.wallet) }); sent.body.params.typed_data.message.value = '99999999'; return rpc(s, sent); }, 403],
  ['another device signs for this wallet', async s => { const other = await pid.createPrism({}); return rpc(s, await signTypedDataRequest(other.device.signingKey, { appId, walletId: s.wallet.id, typedData: transfer(s.wallet) })); }, 403],
  ['a signed request past its expiry', async s => rpc(s, await signTypedDataRequest(s.key, { appId, walletId: s.wallet.id, typedData: transfer(s.wallet), expiry: Date.now() - 1 })), 502],
  ['a transaction instead of a transfer authorization', async s => { const sent = await signTypedDataRequest(s.key, { appId, walletId: s.wallet.id, typedData: transfer(s.wallet) }); sent.body.method = 'eth_sendTransaction'; return rpc(s, sent); }, 400],
  ['a permit instead of a transfer authorization', async s => rpc(s, await signTypedDataRequest(s.key, { appId, walletId: s.wallet.id, typedData: { ...transfer(s.wallet), primary_type: 'Permit' } })), 400],
  ['a token that is not USDC', async s => { const t = transfer(s.wallet); t.domain.verifyingContract = '0x' + 'ee'.repeat(20); return rpc(s, await signTypedDataRequest(s.key, { appId, walletId: s.wallet.id, typedData: t })); }, 400],
  ['a wallet made for a key its creator does not hold', async s => { const other = await pid.createPrism({}); const sent = await createWalletRequest(s.key, { appId, jwk: other.device.record.sign }); return s.relay.handle({ method: 'POST', url: '/privy/wallets', body: enc(sent) }); }, 403],
];
for (const [name, run, status] of wrong) test(`wrong on purpose: ${name}`, async () => {
  const s = await setup(); const before = s.privy.seen.length;
  const r = await run(s);
  assert.equal(r.status, status, r.body);
  if (status === 400 || name.startsWith('a wallet made')) assert.equal(s.privy.seen.length, before, 'refused before Privy is called');
});

test('a relay with the wrong secret is refused by Privy', async () => {
  const privy = standInPrivy({ appId, appSecret });
  const relay = createRelay({ appId, appSecret: 'wrong', fetch: privy.fetch });
  const session = await pid.createPrism({});
  const r = await relay.handle({ method: 'POST', url: '/privy/wallets', body: enc(await createWalletRequest(session.device.signingKey, { appId, jwk: session.device.record.sign })) });
  assert.equal(r.status, 502);
});

const ask = (host, origin) => ({ headers: { host, origin } });

test('a local server answers only its own names', () => {
  for (const host of ['localhost:8793', '127.0.0.1:8793']) { assert.equal(toHere(ask(host), 8793), true, host); assert.equal(fromHere(ask(host), 8793), true, host); }
  for (const host of [undefined, '', 'localhost', 'evil.example', 'evil.example:8793', 'localhost.evil.example:8793', '127.0.0.1:8794']) {
    assert.equal(toHere(ask(host), 8793), false, String(host)); assert.equal(fromHere(ask(host), 8793), false, String(host));
  }
});

test('a page of another site is refused, and a page named on purpose is not', () => {
  for (const own of ['http://localhost:8793', 'http://127.0.0.1:8793']) assert.equal(fromHere(ask('localhost:8793', own), 8793), true, own);
  for (const other of ['https://evil.example', 'null', 'https://localhost:8793', 'http://localhost', 'http://localhost:8794', 'http://localhost:8793.evil.example']) assert.equal(fromHere(ask('localhost:8793', other), 8793), false, other);
  assert.equal(fromHere(ask('localhost:8792', 'http://localhost:8791'), 8792, ['http://localhost:8791']), true);
  assert.equal(fromHere(ask('evil.example', 'http://localhost:8791'), 8792, ['http://localhost:8791']), false, 'the host is still asked');
});

// Read as text, never started, so no key is needed. The guard is matched as it is spelled: a failure here means that
// it is gone, or only that its line was rewritten.
test('every local server asks first, for its own port, and reads no file a request names', () => {
  const guard = /createServer\(async \(req, res\) => \{\n(?:  \/\/ .*\n)?  if \(!((?:from|to)Here\(req, .+?\))\) \{ res\.writeHead\(403\)\.end\(\); return; \}\n/g;
  for (const [file, asks, reads] of [
    ['pay/server', ['fromHere(req, PORT)'], ['readFile(termsHolo()']],
    ['stress/server', ['fromHere(req, PORT)'], []],
    ['site/server', ['toHere(req, 8806)', 'fromHere(req, 8805)'], ['readFile(new URL'] /* three fixed names */],
    ['privy/serve', ['fromHere(req, PORT, [ORIGIN])'], []],
  ]) {
    const text = readFileSync(new URL(`../${file}.mjs`, import.meta.url), 'utf8');
    assert.deepEqual([...text.matchAll(guard)].map(m => m[1]), asks, file);
    assert.equal(text.match(/createServer\(/g).length, asks.length, file);
    const served = text.slice(text.indexOf('createServer(async'));
    assert.deepEqual(served.match(/\b(?:readFile|readFileSync|createReadStream|open)\((?:[^()]|\(\))*/g) ?? [], reads, file);
  }
});
