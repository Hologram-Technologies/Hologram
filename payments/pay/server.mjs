// The payer page's local host: node payments/pay/server.mjs [port] [prism-code package dir]
// Everything real except the place: the relay talks to the real Privy app in payments/.env.local, the seller settles
// on Base Sepolia through privy/settle.mjs with Privy paying gas, and balances come from a public Base node.
// /dev/fund is test-only: it moves 1 test USDC from the live script's test payer to a new browser wallet, so a new
// wallet needs no faucet.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { join, extname, normalize } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as pid from '../../shell/frame/source/identity/prism-id.mjs';
import { createSeller } from '../seller/seller.mjs';
import { USDC_BASE_SEPOLIA } from '../host/objects.mjs';
import { createRelay } from '../privy/relay.mjs';
import { createSettler } from '../privy/settle.mjs';
import { authorize, PRIVY_API } from '../privy/authorize.mjs';
import { createOnramp } from '../stripe/onramp.mjs';
import { createConnect } from '../stripe/connect.mjs';
import { kappa as kappaOf } from '../../shell/hash.mjs';
import { sign } from '../host/objects.mjs';
import { ask, fundingQuestion, platformFee, RAIL } from '../host/question.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
// Where the terms app's build is: the repository's own terms/ once it is merged, or TERMS_HOLO for a build elsewhere.
const termsHolo = () => process.env.TERMS_HOLO ?? fileEnv.TERMS_HOLO ?? join(ROOT, 'terms/app/.prism/build/holohub-terms.holo');
const PORT = Number(process.argv[2] ?? 8793);
const VENDOR = process.argv[3];
const RPC = 'https://sepolia.base.org';
const fileEnv = Object.fromEntries(readFileSync(new URL('../.env.local', import.meta.url), 'utf8').split(/\r?\n/).filter(l => l.includes('=')).map(l => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]));
// The process environment may add the stand-in's settings; .env.local holds the real ones.
const env = { ...fileEnv, ...Object.fromEntries(['STRIPE_API_BASE', 'STRIPE_SECRET_KEY'].filter(k => process.env[k]).map(k => [k, process.env[k]])) };
const appId = env.PRIVY_APP_ID, appSecret = env.PRIVY_APP_SECRET;
const live = JSON.parse(readFileSync(new URL('../.live/state.json', import.meta.url), 'utf8'));
const { load } = await import(pathToFileURL(join(VENDOR, 'src/index.mjs')).href);
const app = await load(join(ROOT, 'hub/app/.prism/build/accounts.holo'));

const relay = createRelay({ appId, appSecret });
// Card top-ups wait for STRIPE_SECRET_KEY and STRIPE_PUBLISHABLE_KEY in .env.local; until then the page says so.
const onramp = createOnramp({ secretKey: env.STRIPE_SECRET_KEY, publishableKey: env.STRIPE_PUBLISHABLE_KEY, appId, appSecret });
const settle = createSettler({ appId, appSecret, wallet: live.seller, asset: USDC_BASE_SEPOLIA, sponsor: true });
const facilitator = async (path, body) => { const v = await settle(path, body); console.log(new Date().toISOString().slice(11, 19), 'settle', path, JSON.stringify(v)); return v; };
const sellerSession = await pid.createPrism({});
const file = new TextEncoder().encode('A κ-named file, bought with one tap from a wallet only this device can move.');
// Cards through Stripe Connect. A seller proves their Prism ID to connect a Stripe account; the platform's key
// stays here. This demo's seller is this process, so it signs its own proof.
const CONNECT = new URL(env.STRIPE_API_BASE ? '../.live/connect-standin.json' : '../.live/connect.json', import.meta.url);
const connected = existsSync(CONNECT) ? JSON.parse(readFileSync(CONNECT, 'utf8')) : {};
const held = new Map();
// Test-only: a Prism ID's keys cannot leave the process, so this demo seller is a new Prism ID on every start.
// The Stripe account it connected is kept in .live/connect.json and given back to the seller this process is now.
if (connected.demoSeller) held.set(sellerSession.prism, connected.demoSeller);
const CONNECT_PROOF = 'hologram.connect/1', CONNECT_AUDIENCE = 'holohub.connect';
// STRIPE_API_BASE points the platform at stripe/stand-in.mjs for tests; it never does unless set.
const connect = createConnect({ secretKey: env.STRIPE_SECRET_KEY, stripe: env.STRIPE_API_BASE ?? undefined, decide: bytes => ask(app, bytes),
  store: { get: prism => held.get(prism), set: (prism, account) => { held.set(prism, account); if (prism === sellerSession.prism) writeFileSync(CONNECT, JSON.stringify({ demoSeller: account })); } },
  verifySeller: async ({ envelope, records }) => {
    const prism = envelope?.body?.prism;
    const checked = await pid.verifyAction(prism, await pid.logFromRecords(records), envelope, { audience: CONNECT_AUDIENCE, now: Date.now() });
    const named = kappaOf(new TextEncoder().encode(`connect:${prism}`));
    return checked.allowed && envelope.body.action === CONNECT_PROOF && envelope.body.payload?.kappa === named ? prism : null;
  } });
const PRICE = 500_000; // 0.50 USDC, or 50 US cents by card: Stripe's smallest US card charge
const seller = await createSeller({ pid, session: sellerSession, app, file, payTo: live.seller.address, price: PRICE, facilitator, ttl: 3600,
  card: id => connect.paid(sellerSession.prism, id) });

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
    if (url.pathname === '/seller/info') return json(res, 200, { resource: seller.resource, seller: sellerSession.prism, price: PRICE });
    if (/^\/seller\/(blocks|records|objects)\//.test(url.pathname)) {
      const r = await seller.handle({ method: req.method, url: url.pathname.slice('/seller'.length), headers: req.headers, body });
      res.writeHead(r.status, { ...r.headers, 'access-control-expose-headers': 'PAYMENT-REQUIRED, PAYMENT-RESPONSE, HOLOGRAM-RECEIPT' }).end(r.body ? Buffer.from(r.body) : ''); return;
    }
    if (url.pathname === '/seller/cards') { const r = await connect.status(sellerSession.prism); return json(res, r.status, r.value); }
    if (url.pathname === '/seller/connect') {
      const envelope = await sign(pid, sellerSession, CONNECT_PROOF, kappaOf(new TextEncoder().encode(`connect:${sellerSession.prism}`)), CONNECT_AUDIENCE, Date.now());
      const r = await connect.onboard({ proof: { envelope, records: [...sellerSession.log.values()] }, returnUrl: `http://localhost:${PORT}/`, refreshUrl: `http://localhost:${PORT}/seller/connect` });
      if (r.status === 200) { res.writeHead(302, { location: r.value.url }).end(); return; }
      return json(res, r.status, r.value);
    }
    if (url.pathname === '/card/checkout' && req.method === 'POST') {
      const { requestKappa } = JSON.parse(new TextDecoder().decode(body));
      const r = await connect.checkout({ seller: sellerSession.prism, requestKappa, resource: seller.resource, price: PRICE,
        successUrl: `http://localhost:${PORT}/?card_session={CHECKOUT_SESSION_ID}`, cancelUrl: `http://localhost:${PORT}/?card_cancelled=1` });
      return json(res, r.status, r.value);
    }
    // The platform fee, paid once when a session opens, as OpenRouter charges it when credits are bought: a separate
    // transfer from the person's own wallet to the platform's. The rules app decides that it is exactly the fee.
    if (url.pathname === '/fee/info') return json(res, 200, { payTo: live.seller.address });
    if (url.pathname === '/fee' && req.method === 'POST') {
      const { deposit, payload } = JSON.parse(new TextDecoder().decode(body));
      const a = payload?.authorization ?? {};
      const fee = platformFee({ rail: RAIL.usdc, amount: Number(deposit) });
      const verdict = await ask(app, fundingQuestion({ rail: RAIL.usdc, amount: Number(deposit), fee: Number(a.value) }));
      if (verdict !== 'fee: exact' || Number(a.value) !== fee || String(a.to).toLowerCase() !== live.seller.address.toLowerCase()) return json(res, 400, { error: verdict === 'fee: exact' ? 'fee: not to the platform' : verdict });
      const requirements = { scheme: 'exact', network: 'eip155:84532', amount: String(fee), asset: USDC_BASE_SEPOLIA, payTo: live.seller.address, maxTimeoutSeconds: 300, extra: { name: 'USDC', version: '2' } };
      const body2 = { paymentPayload: { x402Version: 2, accepted: requirements, payload }, paymentRequirements: requirements };
      const v = await facilitator('/verify', body2);
      if (!v.isValid) return json(res, 402, { error: v.invalidReason });
      const s = await facilitator('/settle', body2);
      return json(res, s.success ? 200 : 402, { ...s, fee });
    }
    // The person's terms app (MyTerms, hologram.terms/1), served only under its own κ and only when the bytes have it,
    // so the wallet frame runs exactly the build it pins.
    if (url.pathname.startsWith('/terms/') && url.pathname.endsWith('.holo')) {
      const want = 'blake3:' + url.pathname.slice('/terms/'.length, -'.holo'.length);
      const bytes = await readFile(termsHolo()).catch(() => null);
      if (!bytes || kappaOf(bytes) !== want) return json(res, 404, { refused: 'terms app not here under that κ' });
      res.writeHead(200, { 'content-type': 'application/octet-stream', 'cache-control': 'no-store' }).end(bytes); return;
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
