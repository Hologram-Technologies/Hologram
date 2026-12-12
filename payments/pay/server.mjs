// The payer page's local host: node payments/pay/server.mjs [port] [prism-code package dir]
// Everything real except the place: the relay talks to the real Privy app in payments/.env.local, the seller settles
// on Base Sepolia through privy/settle.mjs with Privy paying gas, and balances come from a public Base node.
// /dev/fund is test-only: it moves 1 test USDC from the live script's test payer to a new browser wallet, so a new
// wallet needs no faucet.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { readFileSync, existsSync } from 'node:fs';
import { join, extname, normalize } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as pid from '../../shell/frame/source/identity/prism-id.mjs';
import { createSeller } from '../seller/seller.mjs';
import { USDC_BASE_SEPOLIA } from '../host/objects.mjs';
import { createRelay } from '../privy/relay.mjs';
import { createSettler } from '../privy/settle.mjs';
import { authorize, PRIVY_API } from '../privy/authorize.mjs';
import { createOnramp } from '../stripe/onramp.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const PORT = Number(process.argv[2] ?? 8793);
const VENDOR = process.argv[3];
const RPC = 'https://sepolia.base.org';
const env = Object.fromEntries(readFileSync(new URL('../.env.local', import.meta.url), 'utf8').split(/\r?\n/).filter(l => l.includes('=')).map(l => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]));
const appId = env.PRIVY_APP_ID, appSecret = env.PRIVY_APP_SECRET;
const live = JSON.parse(readFileSync(new URL('../.live/state.json', import.meta.url), 'utf8'));
const { load } = await import(pathToFileURL(join(VENDOR, 'src/index.mjs')).href);
const app = await load(join(ROOT, 'payments/app/.prism/build/payments.holo'));

const relay = createRelay({ appId, appSecret });
// Card top-ups wait for STRIPE_SECRET_KEY and STRIPE_PUBLISHABLE_KEY in .env.local; until then the page says so.
const onramp = createOnramp({ secretKey: env.STRIPE_SECRET_KEY, publishableKey: env.STRIPE_PUBLISHABLE_KEY, appId, appSecret });
const settle = createSettler({ appId, appSecret, wallet: live.seller, asset: USDC_BASE_SEPOLIA, sponsor: true });
const facilitator = async (path, body) => { const v = await settle(path, body); console.log(new Date().toISOString().slice(11, 19), 'settle', path, JSON.stringify(v)); return v; };
const sellerSession = await pid.createPrism({});
const file = new TextEncoder().encode('A κ-named file, bought with one tap from a wallet only this device can move.');
const seller = await createSeller({ pid, session: sellerSession, app, file, payTo: live.seller.address, price: 10_000, facilitator, ttl: 3600 });

const node = async (method, params) => (await (await fetch(RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) })).json()).result;
const usdc = async a => BigInt(await node('eth_call', [{ to: USDC_BASE_SEPOLIA, data: '0x70a08231' + a.slice(2).toLowerCase().padStart(64, '0') }, 'latest']) ?? '0x0').toString();

async function fund(address) {
  if (!/^0x[0-9a-fA-F]{40}$/.test(address)) return { status: 400, value: { refused: 'not an address' } };
  const ownerKey = await crypto.subtle.importKey('jwk', live.ownerKey, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const url = `${PRIVY_API}/v1/wallets/${live.payer.id}/rpc`;
  const data = '0xa9059cbb' + address.slice(2).toLowerCase().padStart(64, '0') + (1_000_000).toString(16).padStart(64, '0');
  const body = { method: 'eth_sendTransaction', caip2: 'eip155:84532', sponsor: true, params: { transaction: { to: USDC_BASE_SEPOLIA, data } } };
  const r = await fetch(url, { method: 'POST', headers: { authorization: 'Basic ' + Buffer.from(`${appId}:${appSecret}`).toString('base64'), 'privy-app-id': appId, 'content-type': 'application/json', 'privy-authorization-signature': await authorize(ownerKey, { url, body, appId }) }, body: JSON.stringify(body) });
  return { status: r.status, value: await r.json() };
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.mjs': 'text/javascript', '.js': 'text/javascript', '.wasm': 'application/wasm', '.json': 'application/json', '.holo': 'application/octet-stream' };
async function serveFile(res, base, rel) {
  const path = normalize(join(base, rel));
  if (!path.startsWith(normalize(base))) { res.writeHead(403).end(); return; }
  try { if (!(await stat(path)).isFile()) throw 0; res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream', 'cache-control': 'no-store' }).end(await readFile(path)); }
  catch { res.writeHead(404).end(); }
}
const json = (res, status, v) => res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(v));

createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const chunks = []; for await (const c of req) chunks.push(c);
  const body = new Uint8Array(Buffer.concat(chunks));
  try {
    if (url.pathname.startsWith('/privy/')) { const r = await relay.handle({ method: req.method, url: url.pathname, body }); res.writeHead(r.status, r.headers ?? {}).end(r.body); return; }
    if (url.pathname === '/seller/info') return json(res, 200, { resource: seller.resource, seller: sellerSession.prism, price: 10_000 });
    if (/^\/seller\/(blocks|records|objects)\//.test(url.pathname)) {
      const r = await seller.handle({ method: req.method, url: url.pathname.slice('/seller'.length), headers: req.headers, body });
      res.writeHead(r.status, { ...r.headers, 'access-control-expose-headers': 'PAYMENT-REQUIRED, PAYMENT-RESPONSE, HOLOGRAM-RECEIPT' }).end(r.body ? Buffer.from(r.body) : ''); return;
    }
    if (url.pathname === '/stripe/config') return json(res, 200, onramp.config());
    if (url.pathname === '/stripe/session' && req.method === 'POST') { const { walletId, amount } = JSON.parse(new TextDecoder().decode(body)); const r = await onramp.handle({ walletId, amount, ip: req.socket.remoteAddress === '127.0.0.1' ? undefined : req.socket.remoteAddress }); return json(res, r.status, r.value); }
    if (url.pathname.startsWith('/chain/usdc/')) return json(res, 200, { balance: await usdc(url.pathname.slice('/chain/usdc/'.length)) });
    if (url.pathname === '/dev/fund' && req.method === 'POST') { const r = await fund(JSON.parse(new TextDecoder().decode(body)).address); return json(res, r.status === 200 ? 200 : 502, r.value); }
    if (url.pathname.startsWith('/vendor/prism-code/')) return serveFile(res, VENDOR, url.pathname.slice('/vendor/prism-code/'.length));
    if (url.pathname.startsWith('/vendor/')) return serveFile(res, join(VENDOR, '..'), url.pathname.slice('/vendor/'.length));
    return serveFile(res, ROOT, url.pathname === '/' ? 'payments/pay/index.html' : url.pathname.slice(1));
  } catch (e) { json(res, 500, { error: String(e?.message ?? e) }); }
}).listen(PORT, '127.0.0.1', () => console.log(`payer page on http://localhost:${PORT}`));
