// node payments/privy/live-pay.mjs <prism-code src/index.mjs>
// One real test payment on Base Sepolia, end to end: a payer whose Privy wallet is owned by its Prism ID device key
// buys a κ-named file from the seller for 0.01 test USDC, through the relay, the rules app, the seller's checks and
// the public x402 facilitator, which settles on chain. The payer's key lives only in this process: fund the address
// it prints while it runs. The seller is paid into an app-owned Privy wallet, so the test USDC stays recoverable.
import { readFileSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import * as pid from '../../shell/frame/source/identity/prism-id.mjs';
import { unwrap } from '../../shell/kappa-blocks.mjs';
import { kappa as kappaOf } from '../../shell/hash.mjs';
import { createSeller } from '../seller/seller.mjs';
import { request as makeRequest, sign, nonceOf, envelopeObject, KIND, USDC_BASE_SEPOLIA } from '../host/objects.mjs';
import { createRelay } from './relay.mjs';
import { createWalletRequest, signTypedDataRequest, transferTypedData, PRIVY_API } from './authorize.mjs';

const FACILITATOR = 'https://x402.org/facilitator', RPC = 'https://sepolia.base.org', PRICE = 10_000;
const env = Object.fromEntries(readFileSync(new URL('../.env.local', import.meta.url), 'utf8').split(/\r?\n/).filter(l => l.includes('=')).map(l => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]));
const appId = env.PRIVY_APP_ID, relay = createRelay({ appId, appSecret: env.PRIVY_APP_SECRET });
const { load } = await import(pathToFileURL(process.argv[2]).href);
const app = await load(fileURLToPath(new URL('../app/.prism/build/payments.holo', import.meta.url)));
const enc = v => new TextEncoder().encode(JSON.stringify(v));
const b64 = v => Buffer.from(JSON.stringify(v)).toString('base64');
const unb64 = s => JSON.parse(Buffer.from(s, 'base64').toString('utf8'));
const say = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

const balance = async address => {
  const r = await (await fetch(RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to: USDC_BASE_SEPOLIA, data: '0x70a08231' + address.slice(2).toLowerCase().padStart(64, '0') }, 'latest'] }) })).json();
  return BigInt(r.result ?? '0x0');
};

// Payer: Prism ID device key → Privy wallet, through the relay.
const payer = await pid.createPrism({});
const made = await relay.handle({ method: 'POST', url: '/privy/wallets', body: enc(await createWalletRequest(payer.device.signingKey, { appId, jwk: payer.device.record.sign })) });
if (made.status !== 200) { say('wallet refused', made.body); process.exit(1); }
const wallet = JSON.parse(made.body), from = wallet.address.toLowerCase();

// Seller's payTo: an app-owned Privy wallet (no owner key), made directly with the app secret; test-only.
const sellerWallet = await (await fetch(`${PRIVY_API}/v1/wallets`, { method: 'POST', headers: { authorization: 'Basic ' + Buffer.from(`${appId}:${env.PRIVY_APP_SECRET}`).toString('base64'), 'privy-app-id': appId, 'content-type': 'application/json' }, body: JSON.stringify({ chain_type: 'ethereum' }) })).json();
const payTo = sellerWallet.address.toLowerCase();
say('PAYER ADDRESS', wallet.address, '(fund this with Base Sepolia USDC)');
say('seller payTo', sellerWallet.address);

const facilitator = async (path, body) => {
  const r = await fetch(FACILITATOR + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const value = await r.json().catch(() => ({ error: `HTTP ${r.status}` }));
  say('facilitator', path, r.status, JSON.stringify(value));
  return value;
};
const sellerSession = await pid.createPrism({});
const seller = await createSeller({ pid, session: sellerSession, app, file: new TextEncoder().encode(`a file sold on Base Sepolia at ${new Date().toISOString()}`), payTo, price: PRICE, facilitator, ttl: 3600 });

const deadline = Date.now() + 40 * 60_000;
let held = 0n;
while ((held = await balance(from)) < BigInt(PRICE)) {
  if (Date.now() > deadline) { say('no funds after 40 minutes; stopping'); process.exit(2); }
  await new Promise(r => setTimeout(r, 10_000));
}
say('funded', held.toString(), 'base units');

const url = `/blocks/${seller.resource}`;
const required = unb64((await seller.handle({ url, headers: {} })).headers['PAYMENT-REQUIRED']);
const now = Math.floor(Date.now() / 1000);
const req = makeRequest({ offer: seller.offer.kappa, service: seller.resource, payer: from, amount: PRICE, expires: now + 300 });
const envelope = await sign(pid, payer, KIND.request, req.kappa, sellerSession.prism, Date.now());
await seller.handle({ method: 'PUT', url: `/records/${envelope.body.payload.log}`, headers: {}, body: enc([...payer.log.values()]) });
const o = envelopeObject(envelope);
await seller.handle({ method: 'PUT', url: `/objects/${o.kappa}`, headers: {}, body: o.bytes });
const authorization = { from, to: payTo, value: String(PRICE), validAfter: '0', validBefore: String(now + 300), nonce: nonceOf(req.kappa) };
const signed = await relay.handle({ method: 'POST', url: `/privy/wallets/${wallet.id}/rpc`, body: enc(await signTypedDataRequest(payer.device.signingKey, { appId, walletId: wallet.id, typedData: transferTypedData(authorization), expiry: Date.now() + 60_000 })) });
if (signed.status !== 200) { say('Privy refused', signed.body); process.exit(1); }
const sent = { x402Version: 2, resource: required.resource, accepted: required.accepts[0], payload: { signature: JSON.parse(signed.body).signature, authorization },
  extensions: { [KIND.request]: { block: Buffer.from(req.bytes).toString('base64'), signature: o.kappa } } };
const paid = await seller.handle({ url, headers: { 'payment-signature': b64(sent) } });
say('seller answered', paid.status, paid.headers['PAYMENT-REQUIRED'] ? unb64(paid.headers['PAYMENT-REQUIRED']).error : '');
if (paid.status !== 200) process.exit(1);
const settled = unb64(paid.headers['PAYMENT-RESPONSE']);
const receiptSent = unb64(paid.headers['HOLOGRAM-RECEIPT']);
const receiptBytes = new Uint8Array(Buffer.from(receiptSent.block, 'base64'));
const receipt = unwrap(receiptBytes);
say('TRANSACTION', settled.transaction, `https://sepolia.basescan.org/tx/${settled.transaction}`);
say('receipt', kappaOf(receiptBytes), 'request matches:', receipt.request === req.kappa, 'transaction matches:', receipt.transaction === settled.transaction);
say('file', new TextDecoder().decode(paid.body));
await new Promise(r => setTimeout(r, 8_000));
say('balances after: payer', (await balance(from)).toString(), 'seller', (await balance(payTo)).toString());
