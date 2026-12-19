// A local copy of holohub.io's paid surface: node services/payments/site/server.mjs <prism-code package dir>
//   http://localhost:8805  the hub page (embeds the wallet frame from the accounts origin, 127.0.0.1:8793)
//   http://localhost:8806  providers: stand-in compute, model and storage sellers, each its own origin path
// Each provider joins as a seller the way a real one would: its own Prism ID, a Privy wallet owned by that Prism ID's
// key, and a signed offer. Settlement is on Base Sepolia through privy/settle.mjs (test USDC, Privy pays gas).
// Test-only: a provider's Prism ID keys cannot leave this process, so providers are new on every start.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as pid from '../../../hosts/web/frame/source/identity/prism-id.mjs';
import { createSeller } from '../seller/seller.mjs';
import { USDC_BASE_SEPOLIA } from '../host/objects.mjs';
import { createRelay, fromHere, toHere } from '../privy/relay.mjs';
import { createSettler } from '../privy/settle.mjs';
import { createWalletRequest, signTypedDataRequest, transferTypedData } from '../privy/authorize.mjs';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const VENDOR = process.argv[2];
const env = Object.fromEntries(readFileSync(new URL('../.env.local', import.meta.url), 'utf8').split(/\r?\n/).filter(l => l.includes('=')).map(l => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]));
const live = JSON.parse(readFileSync(new URL('../.live/state.json', import.meta.url), 'utf8'));
const { load } = await import(pathToFileURL(join(VENDOR, 'src/index.mjs')).href);
const app = await load(join(ROOT, 'model/network/hub/app/.prism/build/accounts.holo'));
const relay = createRelay({ appId: env.PRIVY_APP_ID, appSecret: env.PRIVY_APP_SECRET });
const settle = createSettler({ appId: env.PRIVY_APP_ID, appSecret: env.PRIVY_APP_SECRET, wallet: live.seller, asset: USDC_BASE_SEPOLIA, sponsor: true });
const text = s => new TextEncoder().encode(s);

/** How a provider joins: a Prism ID, a wallet only that Prism ID can move, and a priced offer. Nothing else. */
async function joinAsSeller({ name, price, serve, deposit }) {
  const session = await pid.createPrism({});
  const made = await relay.handle({ method: 'POST', url: '/privy/wallets', body: text(JSON.stringify(await createWalletRequest(session.device.signingKey, { appId: env.PRIVY_APP_ID, jwk: session.device.record.sign }))) });
  if (made.status !== 200) throw new Error(`${name}: no wallet: ${made.body}`);
  const wallet = JSON.parse(made.body);
  // A closed session's unspent rest goes back from this provider's own wallet: its Prism ID key authorises the
  // transfer through Privy, and the platform's settler submits it with Privy paying gas.
  const refund = async (to, amount) => {
    const authorization = { from: wallet.address, to, value: String(amount), validAfter: '0', validBefore: String(Math.floor(Date.now() / 1000) + 300),
      nonce: '0x' + Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('hex') };
    const r = await relay.handle({ method: 'POST', url: `/privy/wallets/${wallet.id}/rpc`, body: text(JSON.stringify(await signTypedDataRequest(session.device.signingKey,
      { appId: env.PRIVY_APP_ID, walletId: wallet.id, typedData: transferTypedData(authorization), expiry: Date.now() + 60_000 }))) });
    if (r.status !== 200) throw new Error(`${name}: refund not authorised`);
    const requirements = { scheme: 'exact', network: 'eip155:84532', amount: String(amount), asset: USDC_BASE_SEPOLIA, payTo: to, maxTimeoutSeconds: 300, extra: { name: 'USDC', version: '2' } };
    const s = await settle('/settle', { paymentPayload: { x402Version: 2, accepted: requirements, payload: { signature: JSON.parse(r.body).signature, authorization } }, paymentRequirements: requirements });
    console.log(new Date().toISOString().slice(11, 19), name, 'refund', amount, JSON.stringify(s).slice(0, 120));
    if (!s.success) throw new Error(`${name}: refund not settled: ${s.errorReason}`);
    return { transaction: s.transaction };
  };
  const seller = await createSeller({ pid, session, app, serve, name, deposit, refund, payTo: wallet.address, price, ttl: 24 * 3600,
    facilitator: async (path, body) => { const v = await settle(path, body); console.log(new Date().toISOString().slice(11, 19), name, path, JSON.stringify(v).slice(0, 160)); return v; } });
  return { name, price, deposit, prism: session.prism, payTo: wallet.address, seller };
}

const providers = {
  compute: await joinAsSeller({ name: 'Stand-in compute · small model', price: 10_000, deposit: 100_000, serve: async b => text(`(stand-in compute) You asked: “${new TextDecoder().decode(b)}”. A real provider would answer here.`) }),
  model: await joinAsSeller({ name: 'Stand-in compute · large model', price: 250_000, serve: async b => text(`(stand-in large model) A longer, pricier answer to: “${new TextDecoder().decode(b)}”.`) }),
  storage: await joinAsSeller({ name: 'Stand-in storage · hold one bucket version', price: 20_000, deposit: 100_000, serve: async b => text(`(stand-in holder) Holding bucket version ${new TextDecoder().decode(b)} for 30 days.`) }),
};
for (const [k, p] of Object.entries(providers)) console.log(k, p.payTo, p.prism.slice(0, 24));

const cors = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST, PUT', 'access-control-allow-headers': 'PAYMENT-SIGNATURE, content-type, HOLOGRAM-VOUCHER, HOLOGRAM-CLOSE',
  'access-control-expose-headers': 'PAYMENT-REQUIRED, PAYMENT-RESPONSE, HOLOGRAM-RECEIPT, HOLOGRAM-VOUCHER-RESPONSE, HOLOGRAM-CLOSE-RESPONSE' };
createServer(async (req, res) => {
  // Any page may ask a provider, on purpose: what it takes is a payment the payer signed.
  if (!toHere(req, 8806)) { res.writeHead(403).end(); return; }
  const chunks = []; for await (const c of req) chunks.push(c);
  const body = new Uint8Array(Buffer.concat(chunks));
  if (req.method === 'OPTIONS') { res.writeHead(204, cors).end(); return; }
  const m = /^\/([a-z]+)(\/.*)$/.exec(new URL(req.url, 'http://x').pathname);
  const p = m && providers[m[1]];
  if (!p) { res.writeHead(404, cors).end(); return; }
  if (m[2] === '/info') { res.writeHead(200, { ...cors, 'content-type': 'application/json' }).end(JSON.stringify({ name: p.name, price: p.price, deposit: p.seller.sessions ? p.deposit : undefined, prism: p.prism, payTo: p.payTo, url: `http://localhost:8806/${m[1]}/blocks/${p.seller.resource}` })); return; }
  try {
    const r = await p.seller.handle({ method: req.method, url: m[2], headers: req.headers, body });
    res.writeHead(r.status, { ...cors, ...r.headers }).end(r.body ? Buffer.from(r.body) : '');
  } catch (e) { res.writeHead(500, cors).end(String(e?.message ?? e)); }
}).listen(8806, '127.0.0.1', () => console.log('providers on http://localhost:8806'));

createServer(async (req, res) => {
  if (!fromHere(req, 8805)) { res.writeHead(403).end(); return; }
  const path = new URL(req.url, 'http://x').pathname;
  const file = { '/': 'index.html', '/hub.mjs': 'hub.mjs', '/dashboard': 'dashboard.html' }[path];
  if (!file) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': file.endsWith('.html') ? 'text/html; charset=utf-8' : 'text/javascript', 'cache-control': 'no-store' })
    .end(await readFile(new URL(file, import.meta.url)));
}).listen(8805, '127.0.0.1', () => console.log('hub page on http://localhost:8805'));
