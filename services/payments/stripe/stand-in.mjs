// Test-only stand-in for the few Stripe endpoints services/payments/stripe uses, so the card flow can be driven end to end
// in a browser before the owner's Stripe keys exist: node services/payments/stripe/stand-in.mjs [port]
// Its pages are plain buttons that play Stripe's part (finish onboarding, pay): no card number is typed anywhere.
// It accepts exactly one secret key, sk_test_standin, and keeps everything in memory.
import { createServer } from 'node:http';

const PORT = Number(process.argv[2] ?? 8794);
const BASE = `http://localhost:${PORT}`;
const KEY = 'Basic ' + Buffer.from('sk_test_standin:').toString('base64');
const accounts = new Map(), sessions = new Map();
let n = 0;
const json = (res, status, v) => res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(v));
const page = (res, title, action, label) => res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(
  `<!doctype html><meta charset="utf-8"><title>${title}</title><body style="font:15px system-ui;max-width:30rem;margin:3rem auto">` +
  `<p><b>Stripe stand-in (test only)</b></p><h2>${title}</h2><form method="post" action="${action}"><button style="font:inherit;padding:.6rem 1rem">${label}</button></form>`);

createServer(async (req, res) => {
  const url = new URL(req.url, BASE);
  const chunks = []; for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks).toString();
  const form = new URLSearchParams(raw);
  const body = path => (path.startsWith('/v2/') ? JSON.parse(raw || '{}') : {});
  const path = url.pathname;
  // Pages the person sees.
  if (path.startsWith('/onboard/')) {
    const a = accounts.get(path.split('/')[2]);
    if (!a) return json(res, 404, {});
    if (req.method === 'POST') { a.charges_enabled = a.details_submitted = true; res.writeHead(303, { location: a.return_url }).end(); return; }
    return page(res, 'Finish setting up your Stripe account', path, 'Finish onboarding');
  }
  if (path.startsWith('/pay/')) {
    const s = sessions.get(path.split('/')[2]);
    if (!s) return json(res, 404, {});
    if (req.method === 'POST') { s.payment_status = 'paid'; s.payment_intent = 'pi_standin_' + (++n); res.writeHead(303, { location: s.success_url.replace('{CHECKOUT_SESSION_ID}', s.id) }).end(); return; }
    return page(res, `Pay ${(s.amount_total / 100).toFixed(2)} ${s.currency.toUpperCase()} to ${s.account}`, path, 'Pay (test)');
  }
  // The API.
  const v2key = path.startsWith('/v2/') && req.headers.authorization === 'Bearer sk_test_standin';
  if (req.headers.authorization !== KEY && !v2key) return json(res, 401, { error: { type: 'invalid_request_error', code: 'api_key_invalid' } });
  if (path === '/v1/account') return json(res, 200, { id: 'acct_standin_platform', country: 'US' });
  if (path === '/v1/accounts' && req.method === 'POST') return json(res, 400, { error: { type: 'invalid_request_error', message: 'use /v2/core/accounts' } });
  if (path === '/v2/core/accounts' && req.method === 'POST') { const b = body(path); if (!b.identity?.country) return json(res, 400, { error: { code: 'identity_country_required' } }); const id = 'acct_standin_' + (++n); accounts.set(id, { id, charges_enabled: false, details_submitted: false, metadata: b.metadata }); return json(res, 200, accounts.get(id)); }
  if (path === '/v2/core/account_links') { const b = body(path); const a = accounts.get(b.account); if (!a) return json(res, 404, { error: { code: 'resource_missing' } }); a.return_url = b.use_case?.account_onboarding?.return_url; return json(res, 200, { url: `${BASE}/onboard/${a.id}` }); }
  if (path.startsWith('/v1/accounts/')) { const a = accounts.get(path.split('/')[3]); return a ? json(res, 200, a) : json(res, 404, { error: { code: 'resource_missing' } }); }
  const account = req.headers['stripe-account'];
  if (path === '/v1/checkout/sessions' && req.method === 'POST') {
    if (!accounts.get(account)?.charges_enabled) return json(res, 400, { error: { code: 'account_invalid' } });
    const id = 'cs_test_standin' + (++n);
    sessions.set(id, { id, account, payment_status: 'unpaid', client_reference_id: form.get('client_reference_id'), amount_total: Number(form.get('line_items[0][price_data][unit_amount]')),
      currency: form.get('line_items[0][price_data][currency]'), success_url: form.get('success_url'), payment_intent: null, url: `${BASE}/pay/${id}` });
    return json(res, 200, sessions.get(id));
  }
  if (path.startsWith('/v1/checkout/sessions/')) { const s = sessions.get(path.split('/')[4]); return s && s.account === account ? json(res, 200, s) : json(res, 404, { error: { code: 'resource_missing' } }); }
  json(res, 404, { error: { code: 'unknown_path' } });
}).listen(PORT, '127.0.0.1', () => console.log(`Stripe stand-in on ${BASE}`));
