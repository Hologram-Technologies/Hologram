// The relay as a process: node services/payments/privy/serve.mjs [port]. Reads PRIVY_APP_ID and PRIVY_APP_SECRET from the
// environment or from services/payments/.env.local (git-ignored), and talks to the real Privy. It prints neither value.
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createRelay, fromHere } from './relay.mjs';

const file = fileURLToPath(new URL('../.env.local', import.meta.url));
const env = { ...(existsSync(file) ? Object.fromEntries(readFileSync(file, 'utf8').split(/\r?\n/).filter(l => /^\s*[A-Z_]+\s*=/.test(l)).map(l => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; })) : {}), ...process.env };
const relay = createRelay({ appId: env.PRIVY_APP_ID, appSecret: env.PRIVY_APP_SECRET });
const PORT = Number(process.argv[2] ?? 8792);
// Only the accounts origin may call it from a browser; it is the one page that holds device keys.
const ORIGIN = env.RELAY_ALLOWED_ORIGIN ?? 'http://localhost:8791';

createServer(async (req, res) => {
  if (!fromHere(req, PORT, [ORIGIN])) { res.writeHead(403).end(); return; }
  const cors = { 'access-control-allow-origin': ORIGIN, 'access-control-allow-methods': 'GET, POST', 'access-control-allow-headers': 'content-type', vary: 'origin' };
  if (req.method === 'OPTIONS') { res.writeHead(204, cors).end(); return; }
  const chunks = []; for await (const c of req) chunks.push(c);
  try {
    const r = await relay.handle({ method: req.method, url: new URL(req.url, 'http://relay').pathname, body: new Uint8Array(Buffer.concat(chunks)) });
    res.writeHead(r.status, { ...cors, ...r.headers }).end(r.body);
  } catch { res.writeHead(502, cors).end(JSON.stringify({ refused: 'Privy could not be reached' })); }
}).listen(PORT, '127.0.0.1', () => console.log(`Privy relay on http://localhost:${PORT}, app ${env.PRIVY_APP_ID ? 'configured' : 'missing'}`));
