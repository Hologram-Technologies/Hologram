// Local stress harness: serves the worktree and the test seller on one localhost port. Test-only: the facilitator is
// a stand-in that refuses a nonce it has seen (as the chain would), and every key is a stand-in. Nothing leaves the machine.
//   node payments/stress/server.mjs [port] [prism-code package dir]
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, extname, normalize } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as pid from '../../shell/frame/source/identity/prism-id.mjs';
import { createSeller } from '../seller/seller.mjs';
import { ask } from '../host/question.mjs';
import { createRelay } from '../privy/relay.mjs';
import { standInPrivy } from '../privy/stand-in.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const VENDOR = process.argv[3] ?? process.env.PRISM_CODE_DIR;
const PORT = Number(process.argv[2] ?? 8791);
const { load } = await import(pathToFileURL(join(VENDOR, 'src/index.mjs')).href);
const app = await load(join(ROOT, 'payments/app/.prism/build/payments.holo'));

const sellerSession = await pid.createPrism({});
// The relay is the production code; only Privy behind it is a stand-in, with a stand-in app id and secret.
const relay = createRelay({ appId: 'stand-in-app', appSecret: 'stand-in-secret-not-real', fetch: standInPrivy({ appId: 'stand-in-app', appSecret: 'stand-in-secret-not-real' }).fetch });
const seen = new Set(); const calls = { verify: 0, settle: 0 };
const facilitator = async (path, body) => {
  const nonce = body.paymentPayload?.payload?.authorization?.nonce;
  if (path === '/verify') { calls.verify++; return seen.has(nonce) ? { isValid: false, invalidReason: 'nonce_already_used' } : { isValid: true }; }
  calls.settle++;
  if (seen.has(nonce)) return { success: false, errorReason: 'nonce_already_used', transaction: '', network: 'eip155:84532' };
  seen.add(nonce);
  return { success: true, transaction: '0x' + Buffer.from(nonce.slice(2), 'hex').toString('hex'), network: 'eip155:84532' };
};
const file = new TextEncoder().encode('a stress-test file sold for one cent');
const seller = await createSeller({ pid, session: sellerSession, app, file, payTo: '0x' + '7a'.repeat(20), price: 10_000, facilitator, ttl: 3600 });

const TYPES = { '.html': 'text/html', '.mjs': 'text/javascript', '.js': 'text/javascript', '.wasm': 'application/wasm', '.json': 'application/json', '.holo': 'application/octet-stream' };
async function serveFile(res, base, rel) {
  const path = normalize(join(base, rel));
  if (!path.startsWith(normalize(base))) { res.writeHead(403).end(); return; }
  try { if (!(await stat(path)).isFile()) throw 0; res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream', 'cache-control': 'no-store' }).end(await readFile(path)); }
  catch { res.writeHead(404).end(); }
}

createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  try {
    if (url.pathname === '/seller/info') { res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ resource: seller.resource, seller: sellerSession.prism, calls, settled: seen.size })); return; }
    if (url.pathname.startsWith('/privy/')) {
      const chunks = []; for await (const c of req) chunks.push(c);
      const r = await relay.handle({ method: req.method, url: url.pathname, body: new Uint8Array(Buffer.concat(chunks)) });
      res.writeHead(r.status, r.headers ?? {}).end(r.body); return;
    }
    if (url.pathname === '/seller/oracle' && req.method === 'POST') {
      const chunks = []; for await (const c of req) chunks.push(c);
      const bytes = new Uint8Array(Buffer.concat(chunks));
      res.writeHead(200, { 'content-type': 'text/plain' }).end(await ask(app, bytes)); return;
    }
    if (url.pathname.startsWith('/seller/blocks/') || url.pathname.startsWith('/seller/records/') || url.pathname.startsWith('/seller/objects/')) {
      const chunks = []; for await (const c of req) chunks.push(c);
      const r = await seller.handle({ method: req.method, url: url.pathname.slice('/seller'.length), headers: req.headers, body: new Uint8Array(Buffer.concat(chunks)) });
      res.writeHead(r.status, { ...r.headers, 'access-control-expose-headers': 'PAYMENT-REQUIRED, PAYMENT-RESPONSE, HOLOGRAM-RECEIPT' }).end(r.body ? Buffer.from(r.body) : ''); return;
    }
    if (url.pathname.startsWith('/vendor/prism-code/')) return serveFile(res, VENDOR, url.pathname.slice('/vendor/prism-code/'.length));
    if (url.pathname.startsWith('/vendor/')) return serveFile(res, join(VENDOR, '..'), url.pathname.slice('/vendor/'.length));
    return serveFile(res, ROOT, url.pathname === '/' ? 'payments/stress/index.html' : url.pathname.slice(1));
  } catch (e) { res.writeHead(500).end(String(e?.message ?? e)); }
}).listen(PORT, '127.0.0.1', () => console.log(`stress harness on http://localhost:${PORT}`));
