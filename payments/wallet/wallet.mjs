// The one wallet, on the accounts origin, embedded by holohub pages as a frame. It holds this device's Prism ID key
// (non-extractable, in IndexedDB) and the Privy wallet that key alone owns. A page asks it one thing, payask: call this
// service URL with this body, paying at most `max`. The frame fetches the seller's signed offer, asks the rules app
// (pay, ask or refuse under the person's limits), pays through Privy, calls the service itself and hands back the
// reply and a checked receipt. The page never sees the key, the limits, the balance's history or the Privy wallet id.
import { load } from '/vendor/prism-code/src/browser.mjs';
import * as pid from '/shell/frame/source/identity/prism-id.mjs';
import { unwrap } from '/shell/kappa-blocks.mjs';
import { kappa as kappaOf } from '/shell/hash.mjs';
import { request as makeRequest, sign, nonceOf, envelopeObject, KIND } from '/payments/host/objects.mjs';
import { question, ask } from '/payments/host/question.mjs';
import { createWalletRequest, signTypedDataRequest, transferTypedData } from '/payments/privy/authorize.mjs';

// Pages allowed to ask. A message from any other origin is ignored, so no other site can spend from here.
const PARENTS = ['http://localhost:8805', 'https://holohub.io'];
const parentOrigin = PARENTS.find(o => document.referrer.startsWith(o)) ?? null;
const started = performance.now();

const $ = id => document.getElementById(id);
const usdc = n => (Number(n) / 1e6).toFixed(2);
const b64 = v => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(v))));
const unb64 = s => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s), c => c.charCodeAt(0))));
const post = async (url, value) => { const r = await fetch(url, { method: 'POST', body: JSON.stringify(value) }); return { status: r.status, value: await r.json() }; };
const tell = message => parentOrigin && parent.postMessage(message, parentOrigin);
const resize = () => tell({ type: 'hologram.frame/1', height: Math.ceil(document.body.getBoundingClientRect().height) });
new ResizeObserver(resize).observe(document.body);

// Test-only: #fresh starts this device over (a first visit), so the time to a first payment can be measured.
if (location.hash === '#fresh' && PARENTS[0].startsWith('http://localhost')) { await new Promise(ok => { const r = indexedDB.deleteDatabase('hologram-wallet'); r.onsuccess = r.onerror = r.onblocked = ok; }); localStorage.clear(); }
const db = await new Promise((ok, fail) => { const r = indexedDB.open('hologram-wallet', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => fail(r.error); });
const get = k => new Promise((ok, fail) => { const r = db.transaction('kv').objectStore('kv').get(k); r.onsuccess = () => ok(r.result); r.onerror = () => fail(r.error); });
const put = (k, v) => new Promise((ok, fail) => { const t = db.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = () => ok(); t.onerror = () => fail(t.error); });

// --- First visit: a Prism ID and a wallet owned by it, with nothing asked of the person.
let session = await get('session');
const firstVisit = !session;
if (!session) { session = await pid.createPrism({}); await put('session', session); }
const appId = (await (await fetch('/privy/config')).json()).appId;
let wallet = await get('wallet');
if (!wallet) {
  const r = await post('/privy/wallets', await createWalletRequest(session.device.signingKey, { appId, jwk: session.device.record.sign }));
  if (r.status !== 200) { $('state').textContent = 'Wallet unavailable'; throw new Error('no wallet: ' + JSON.stringify(r.value)); }
  wallet = r.value; await put('wallet', wallet);
}
const app = await load('/hub/app/.prism/build/accounts.holo');
if (!app.identities.verified) { $('state').textContent = 'Rules did not verify; nothing will be paid'; throw new Error('unverified'); }
const readyMs = Math.round(performance.now() - started);

// --- Limits and spending, kept on this device. Defaults: small payments go through, larger ones ask.
const LIMITS = { perPayment: 1.00, perDay: 5.00, askAbove: 0.10 };
const limits = { ...LIMITS, ...JSON.parse(localStorage.getItem('limits') ?? '{}') };
for (const k of Object.keys(LIMITS)) { $(k).value = limits[k]; $(k).onchange = () => { limits[k] = Number($(k).value); localStorage.setItem('limits', JSON.stringify(limits)); }; }
const today = () => new Date().toISOString().slice(0, 10);
const spentToday = () => { const s = JSON.parse(localStorage.getItem('spent') ?? '{}'); return s.day === today() ? s : { day: today(), total: 0, bySeller: {} }; };

let balance = 0n;
const refresh = async () => {
  balance = BigInt((await (await fetch(`/chain/usdc/${wallet.address}`)).json()).balance);
  $('balance').textContent = $('balance2').textContent = `${usdc(balance)} USDC`;
  $('spent').textContent = `${usdc(spentToday().total)} USDC`;
  tell({ type: 'hologram.wallet/1', balance: String(balance), spentToday: String(spentToday().total) });
};
const showActivity = async () => {
  const list = (await get('receipts')) ?? [];
  $('activity').innerHTML = list.slice(-8).reverse().map(r => `<li>${usdc(r.amount)} USDC · ${r.name} · ${r.paidBy} · <code>${r.kappa.slice(0, 19)}…</code></li>`).join('') || '<li>No payments yet.</li>';
};
await refresh(); await showActivity();
$('state').textContent = '';
$('add').disabled = false;
$('add').onclick = () => { $('sheet').hidden = !$('sheet').hidden; resize(); };
$('close').onclick = () => { $('sheet').hidden = true; resize(); };
$('address').textContent = wallet.address;
$('crypto').onclick = () => { $('cryptoBox').hidden = !$('cryptoBox').hidden; };
$('copy').onclick = () => navigator.clipboard.writeText(wallet.address).catch(() => {});
$('testFund').onclick = async () => {
  $('testFund').disabled = true; $('cardStatus').textContent = 'Sending 1 test USDC…';
  const r = await post('/dev/fund', { address: wallet.address });
  $('cardStatus').textContent = r.status === 200 ? 'Sent; it lands in a few seconds.' : 'Test funding failed.';
  const before = balance;
  for (let i = 0; i < 20 && balance === before; i++) { await new Promise(r => setTimeout(r, 2000)); await refresh(); }
  $('cardStatus').textContent = balance > before ? 'Added.' : $('cardStatus').textContent; $('testFund').disabled = false;
};
// Card top-up: Stripe's onramp, in Stripe's own frame, buys USDC into this wallet's address, locked.
const loadScript = src => new Promise((ok, fail) => { const t = document.createElement('script'); t.src = src; t.onload = ok; t.onerror = () => fail(new Error('could not load ' + src)); document.head.append(t); });
$('card').onclick = async () => {
  const say = t => { $('cardStatus').textContent = t; resize(); };
  const config = await (await fetch('/stripe/config')).json();
  if (!config.ready) return say('Card top-ups are not set up on this server.');
  say('Opening Stripe…');
  const r = await post('/stripe/session', { walletId: wallet.id });
  if (r.status !== 200) return say(`Card top-up not available: ${r.value.refused}`);
  try {
    await loadScript('https://js.stripe.com/endive/stripe.js'); await loadScript('https://crypto-js.stripe.com/crypto-onramp-outer.js');
    const s = window.StripeOnramp(config.publishableKey).createSession({ clientSecret: r.value.clientSecret });
    s.addEventListener('onramp_session_updated', e => { if (e.payload.session.status === 'fulfillment_complete') refresh(); });
    s.mount('#onramp'); say('');
  } catch (e) { say('Card top-up failed: ' + (e?.message ?? e)); }
};

// --- payask: one call, every paid service.
const getJson = async (base, path) => (await fetch(base + path)).json();
const getObject = async (base, k) => { const bytes = new Uint8Array(await (await fetch(`${base}/objects/${k}`)).arrayBuffer()); if (kappaOf(bytes) !== k) throw new Error('object does not match its κ'); return JSON.parse(new TextDecoder().decode(bytes)); };
const confirmWith = text => new Promise(done => {
  $('askText').innerHTML = text; $('askSheet').hidden = false; resize();
  $('askYes').onclick = () => { $('askSheet').hidden = true; resize(); done(true); };
  $('askNo').onclick = () => { $('askSheet').hidden = true; resize(); done(false); };
});

async function payask({ url, body = '', max }) {
  const t0 = performance.now();
  const base = url.slice(0, url.indexOf('/blocks/'));
  const bodyBytes = new TextEncoder().encode(body);
  const first = await fetch(url, { method: 'POST', body: bodyBytes });
  if (first.status !== 402) return { ok: first.ok, reply: await first.text(), free: true, ms: Math.round(performance.now() - t0) };
  const required = unb64(first.headers.get('PAYMENT-REQUIRED'));
  const offered = required.extensions[KIND.offer];
  const offerBytes = Uint8Array.from(atob(offered.block), c => c.charCodeAt(0));
  const offer = unwrap(offerBytes);
  if (max !== undefined && offer.price > Number(max)) return { ok: false, why: 'refuse: price above the page\'s cap' };
  const offerEnvelope = await getObject(base, offered.signature);
  const records = await getJson(base, `/records/${offered.log}`);
  const lifetime = Math.max(60_000, offer.validUntil * 1000 - offerEnvelope.body.at);
  const checked = await pid.verifyAction(offer.seller, await pid.logFromRecords(records), offerEnvelope, { audience: 'holohub.payments', now: Date.now(), window: lifetime });
  const offerSigned = checked.allowed && offerEnvelope.body.payload.kappa === kappaOf(offerBytes);
  const now = Math.floor(Date.now() / 1000), expires = Math.min(now + 300, offer.validUntil);
  const req = makeRequest({ offer: kappaOf(offerBytes), service: kappaOf(bodyBytes), payer: wallet.address, amount: offer.price, expires });
  const authorization = { from: wallet.address, to: offer.payTo, value: String(offer.price), validAfter: '0', validBefore: String(expires), nonce: nonceOf(req.kappa) };
  const spent = spentToday(), unit = x => Math.round(x * 1e6);
  const answer = await ask(app, question({ signed: { offer: offerSigned, request: true },
    policy: { perPayment: unit(limits.perPayment), perDay: unit(limits.perDay), perSeller: unit(limits.perDay), askAbove: unit(limits.askAbove), active: true },
    spent: { today: spent.total, seller: spent.bySeller[offer.seller] ?? 0 }, now,
    offer: { seller: offer.seller, payTo: offer.payTo, price: offer.price, validUntil: offer.validUntil }, offerKappa: kappaOf(offerBytes),
    request: { offer: kappaOf(offerBytes), service: kappaOf(bodyBytes), payer: wallet.address, amount: offer.price, expires }, requestKappa: req.kappa,
    authorization: { to: offer.payTo, value: offer.price, nonce: authorization.nonce, validBefore: expires } }));
  const name = required.resource?.description ?? 'a service';
  if (answer === 'ask' && !(await confirmWith(`Pay <strong>${usdc(offer.price)} USDC</strong> for ${name}?<div class="muted">Above your "pay without asking" limit of ${limits.askAbove.toFixed(2)}.</div>`)))
    return { ok: false, why: 'declined' };
  if (answer !== 'pay' && answer !== 'ask') return { ok: false, why: answer };
  if (balance < BigInt(offer.price)) { $('sheet').hidden = false; resize(); return { ok: false, why: 'add funds first' }; }

  const envelope = await sign(pid, session, KIND.request, req.kappa, offer.seller, Date.now());
  await fetch(`${base}/records/${envelope.body.payload.log}`, { method: 'PUT', body: JSON.stringify([...session.log.values()]) });
  const o = envelopeObject(envelope);
  await fetch(`${base}/objects/${o.kappa}`, { method: 'PUT', body: o.bytes });
  const signed = await post(`/privy/wallets/${wallet.id}/rpc`, await signTypedDataRequest(session.device.signingKey, { appId, walletId: wallet.id, typedData: transferTypedData(authorization), expiry: Date.now() + 60_000 }));
  if (signed.status !== 200) return { ok: false, why: 'Privy refused' };
  const sent = { x402Version: 2, resource: required.resource, accepted: required.accepts[0], payload: { signature: signed.value.signature, authorization },
    extensions: { [KIND.request]: { block: btoa(String.fromCharCode(...req.bytes)), signature: o.kappa } } };
  const paid = await fetch(url, { method: 'POST', body: bodyBytes, headers: { 'PAYMENT-SIGNATURE': b64(sent) } });
  if (paid.status !== 200) return { ok: false, why: paid.headers.get('PAYMENT-REQUIRED') ? unb64(paid.headers.get('PAYMENT-REQUIRED')).error : `HTTP ${paid.status}` };
  const replyBytes = new Uint8Array(await paid.arrayBuffer());
  const transaction = unb64(paid.headers.get('PAYMENT-RESPONSE')).transaction;
  const receiptSent = unb64(paid.headers.get('HOLOGRAM-RECEIPT'));
  const receiptBytes = Uint8Array.from(atob(receiptSent.block), c => c.charCodeAt(0));
  const receipt = unwrap(receiptBytes);
  const receiptEnvelope = await getObject(base, receiptSent.signature);
  const sellerRecords = await getJson(base, `/records/${receiptSent.log}`);
  const rc = await pid.verifyAction(offer.seller, await pid.logFromRecords(sellerRecords), receiptEnvelope, { audience: session.prism, now: Date.now() });
  const valid = rc.allowed && receiptEnvelope.body.payload.kappa === kappaOf(receiptBytes) && receipt.request === req.kappa && receipt.transaction === transaction && receipt.result === kappaOf(replyBytes);
  const s = spentToday(); s.total += offer.price; s.bySeller[offer.seller] = (s.bySeller[offer.seller] ?? 0) + offer.price; localStorage.setItem('spent', JSON.stringify(s));
  const receipts = (await get('receipts')) ?? [];
  receipts.push({ kappa: kappaOf(receiptBytes), name, amount: offer.price, paidBy: 'wallet', transaction, at: Date.now(), valid }); await put('receipts', receipts);
  await showActivity(); refresh();
  return { ok: true, reply: new TextDecoder().decode(replyBytes), receipt: kappaOf(receiptBytes), valid, transaction, paidBy: 'wallet', asked: answer === 'ask', ms: Math.round(performance.now() - t0) };
}

addEventListener('message', async e => {
  if (e.origin !== parentOrigin || e.source !== parent) return;
  const m = e.data ?? {};
  if (m.type === 'hologram.payask/1') {
    let answer; try { answer = await payask(m); } catch (err) { answer = { ok: false, why: String(err?.message ?? err) }; }
    tell({ type: 'hologram.payanswer/1', id: m.id, ...answer });
  } else if (m.type === 'hologram.wallet/1') refresh();
  else if (m.type === 'hologram.policy/1') tell({ type: 'hologram.policy/1', ...Object.fromEntries(Object.keys(LIMITS).map(k => [k, String(Math.round(limits[k] * 1e6))])) });
  // The asker only opens the frame's own sheet; what changes there is the person's and the rules app's call.
  else if (m.type === 'hologram.open/1') { $('sheet').hidden = false; $('cryptoBox').hidden = m.sheet !== 'funds'; resize(); }
  else if (m.type === 'hologram.receipts/1') tell({ type: 'hologram.receipts/1', receipts: ((await get('receipts')) ?? []).map(({ kappa, name, amount, paidBy, transaction, at }) => ({ kappa, name, amount, paidBy, transaction, at })) });
});
tell({ type: 'hologram.ready/1', readyMs, firstVisit, address: wallet.address });
resize();
