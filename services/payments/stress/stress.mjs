// The payer side of the stress harness, in the browser. Signatures on the chain are stand-ins (the facilitator is a
// stand-in); Prism ID signatures, κ names, the rules app and the seller's checks are real.
import { load } from '/vendor/prism-code/src/browser.mjs';
import * as pid from '/hosts/web/frame/source/identity/prism-id.mjs';
import { unwrap } from '/hosts/web/kappa-blocks.mjs';
import { kappa as kappaOf } from '/hosts/web/hash.mjs';
import { request as makeRequest, sign, nonceOf, envelopeObject, KIND } from '/payments/host/objects.mjs';
import { question, ask } from '/payments/host/question.mjs';
import { sponsorQuestion, keyQuestion } from '/payments/host/sponsor.mjs';
import { createWalletRequest, signTypedDataRequest, transferTypedData } from '/payments/privy/authorize.mjs';

/** A Privy wallet whose only owner is this payer's Prism ID device key, made through the relay. */
const post = async (url, value) => { const r = await fetch(url, { method: 'POST', body: JSON.stringify(value) }); return { status: r.status, value: await r.json() }; };
let appId;
async function walletFor(payer) {
  appId ??= (await (await fetch('/privy/config')).json()).appId;
  const r = await post('/privy/wallets', await createWalletRequest(payer.device.signingKey, { appId, jwk: payer.device.record.sign }));
  if (r.status !== 200) throw new Error('wallet refused: ' + JSON.stringify(r.value));
  payer.wallet = r.value; return payer;
}

const out = document.getElementById('out');
const results = {};
const log = (k, v) => { results[k] = v; out.textContent = JSON.stringify(results, null, 2); };
const b64 = v => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(v))));
const unb64 = s => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s), c => c.charCodeAt(0))));
const pct = (xs, p) => { const s = [...xs].sort((a, b) => a - b); return +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(2); };
const PAYER = '0x' + '11'.repeat(20);
const headerSizes = [];
const privyMs = [];
/** Objects are fetched by κ and checked against it before use. */
async function getObject(k) {
  const bytes = new Uint8Array(await (await fetch(`/seller/objects/${k}`)).arrayBuffer());
  if (kappaOf(bytes) !== k) throw new Error(`object does not match ${k}`);
  return JSON.parse(new TextDecoder().decode(bytes));
}
async function putObject(envelope) { const o = envelopeObject(envelope); await fetch(`/seller/objects/${o.kappa}`, { method: 'PUT', body: o.bytes }); return o.kappa; }

async function rules(app) {
  const t0 = performance.now(); const app2 = await load('/model/network/hub/app/.prism/build/accounts.holo'); log('load_ms', +(performance.now() - t0).toFixed(1));
  log('identities_verified', app2.identities.verified);
  const d = s => s.repeat(32).slice(0, 64), NOW = 1_800_000_000;
  const variants = [];
  for (let i = 0; i < 2000; i++) {
    const price = 1 + (i * 7919) % 60_000, amount = i % 11 === 0 ? price + 1 : price;
    variants.push(question({ signed: { offer: i % 13 !== 0, request: true }, policy: { perPayment: 50_000, perDay: 100_000, perSeller: 100_000, askAbove: 20_000, active: i % 17 !== 0 },
      spent: { today: (i * 31) % 100_000, seller: 0 }, now: NOW, offer: { seller: d('5e'), payTo: '0x' + '7a'.repeat(20), price, validUntil: NOW + 600 }, offerKappa: d('a1'),
      request: { offer: d('a1'), service: d('c3'), payer: PAYER, amount, expires: NOW + 300 }, requestKappa: d('b2'),
      authorization: { to: '0x' + '7a'.repeat(20), value: amount, nonce: d('b2'), validBefore: NOW + 300 } }));
  }
  const t1 = performance.now(); const answers = []; for (const q of variants) answers.push(await ask(app, q)); const ms = performance.now() - t1;
  log('rules_answers', variants.length); log('rules_ms_per_answer', +(ms / variants.length).toFixed(3));
  const tally = {}; for (const a of answers) tally[a] = (tally[a] ?? 0) + 1; log('rules_tally', tally);
  // The browser's answers must equal Node's for the same bytes: one holo, two hosts.
  let differ = 0; for (let i = 0; i < variants.length; i += 10) { const r = await fetch('/seller/oracle', { method: 'POST', body: variants[i] }); if (await r.text() !== answers[i]) differ++; }
  log('browser_vs_node_disagreements_of_200', differ);
  const st = performance.now(); let grants = 0;
  for (let i = 0; i < 2000; i++) if (await ask(app, sponsorQuestion({ verified: true, recent: i % 8, perMinute: 6, visitorSpent: (i * 37) % 1200, cost: 200, perVisitor: 1000, poolSpent: 0, perDay: 1_000_000 })) === 'sponsor: grant') grants++;
  log('sponsor_ms_per_answer', +((performance.now() - st) / 2000).toFixed(3)); log('sponsor_grants_of_2000', grants);
  log('key_over_cap_refused', await ask(app, keyQuestion({ cap: 801, life: 600, visitorSpent: 200, perVisitor: 1000, maxCap: 1000, maxLife: 3600 })));
}

async function payOnce(info, payer, change = {}) {
  const url = `/seller/blocks/${info.resource}`;
  const t0 = performance.now();
  const first = await fetch(url); const required = unb64(first.headers.get('PAYMENT-REQUIRED'));
  const offered = required.extensions[KIND.offer];
  const offerBytes = Uint8Array.from(atob(offered.block), c => c.charCodeAt(0));
  const offerEnvelope = await getObject(offered.signature);
  if (kappaOf(offerBytes) !== offerEnvelope.body.payload.kappa) throw new Error('offer κ does not match its signature');
  const offer = unwrap(offerBytes);
  const now = Math.floor(Date.now() / 1000);
  const req = makeRequest({ offer: change.offer ?? kappaOf(offerBytes), service: offer.resource, payer: payer.wallet.address, amount: change.amount ?? offer.price, expires: now + 300 });
  const envelope = await sign(pid, payer, KIND.request, req.kappa, change.audienceOther ? 'sha256:' + '00'.repeat(32) : info.seller, Date.now());
  // The payer's log is an object named by its root: sent once, then named by the signed payload.
  await fetch(`/seller/records/${envelope.body.payload.log}`, { method: 'PUT', body: JSON.stringify([...payer.log.values()]) });
  const authorization = { from: payer.wallet.address, to: change.to ?? offer.payTo, value: String(change.value ?? offer.price), validAfter: '0', validBefore: String(now + 300), nonce: change.nonce ?? nonceOf(req.kappa) };
  const p0 = performance.now();
  const signed = await post(`/privy/wallets/${payer.wallet.id}/rpc`, await signTypedDataRequest(payer.device.signingKey, { appId, walletId: payer.wallet.id, typedData: transferTypedData(authorization), expiry: Date.now() + 60_000 }));
  privyMs.push(performance.now() - p0);
  if (signed.status !== 200) return { status: signed.status, ms: performance.now() - t0, error: 'privy: ' + signed.value.refused };
  const sent = { x402Version: 2, resource: required.resource, accepted: required.accepts[0], payload: { signature: signed.value.signature, authorization },
    extensions: { [KIND.request]: { block: btoa(String.fromCharCode(...req.bytes)), signature: await putObject(envelope) } } };
  const header = b64(sent); headerSizes.push(header.length);
  const paid = await fetch(url, { headers: { 'PAYMENT-SIGNATURE': header } });
  const ms = performance.now() - t0;
  if (paid.status !== 200) return { status: paid.status, ms, error: paid.headers.get('PAYMENT-REQUIRED') ? unb64(paid.headers.get('PAYMENT-REQUIRED')).error : paid.headers.get('PAYMENT-RESPONSE') ? unb64(paid.headers.get('PAYMENT-RESPONSE')).errorReason : 'no x402 header', sent };
  const receiptSent = unb64(paid.headers.get('HOLOGRAM-RECEIPT'));
  const receipt = unwrap(Uint8Array.from(atob(receiptSent.block), c => c.charCodeAt(0)));
  const receiptEnvelope = await getObject(receiptSent.signature);
  const sellerRecords = await (await fetch(`/seller/records/${receiptSent.log}`)).json();
  const ok = await pid.verifyAction(info.seller, await pid.logFromRecords(sellerRecords), receiptEnvelope, { audience: payer.prism, now: Date.now() });
  return { status: 200, ms, receiptValid: ok.allowed && receipt.request === req.kappa, sent };
}

async function payments() {
  const info = await (await fetch('/seller/info')).json();
  const payers = await Promise.all(Array.from({ length: Number(new URLSearchParams(location.search).get('n') ?? 50) }, () => pid.createPrism({}).then(walletFor)));
  log('privy_wallets', payers.length);
  const t0 = performance.now();
  const good = await Promise.all(payers.map(p => payOnce(info, p)));
  log('payments_concurrent', good.length); log('payments_wall_ms', +(performance.now() - t0).toFixed(0));
  log('payments_ok', good.filter(r => r.status === 200 && r.receiptValid).length);
  log('payment_header_bytes_max', Math.max(...headerSizes));
  log('privy_sign_ms_p50', pct(privyMs, 0.5));
  log('payment_ms_p50', pct(good.map(r => r.ms), 0.5)); log('payment_ms_p95', pct(good.map(r => r.ms), 0.95));
  // A retry of a settled payment: the stand-in facilitator refuses a nonce it has seen, as the chain would.
  const again = await fetch(`/seller/blocks/${info.resource}`, { headers: { 'PAYMENT-SIGNATURE': b64(good[0].sent) } });
  log('retry_status', again.status);
  const before = (await (await fetch('/seller/info')).json()).calls;
  const wrong = [['another offer', { offer: 'blake3:' + 'dd'.repeat(32) }], ['another amount', { amount: 9_999, value: 9_999 }],
    ['another address', { to: '0x' + 'ee'.repeat(20) }], ['more money', { value: 10_001 }], ['wrong nonce', { nonce: '0x' + 'ff'.repeat(32) }],
    ['request for another seller', { audienceOther: true }]];
  const refused = {};
  for (const [name, change] of wrong) { const rs = await Promise.all(payers.slice(0, 10).map(p => payOnce(info, p, change))); refused[name] = [...new Set(rs.map(r => `${r.status} ${r.error}`))]; }
  log('wrong_on_purpose', refused);
  const after = (await (await fetch('/seller/info')).json()).calls;
  log('facilitator_calls_from_wrong_payments', after.verify - before.verify + after.settle - before.settle);
}

try {
  const app = await load('/model/network/hub/app/.prism/build/accounts.holo');
  await rules(app);
  await payments();
  log('done', true);
} catch (e) { log('error', String(e?.stack ?? e)); }
