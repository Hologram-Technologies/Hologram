// The one wallet, on the accounts origin, embedded by holohub pages as a frame. It holds this device's Prism ID key
// (non-extractable, in IndexedDB) and the Privy wallet that key alone owns. A page asks it one thing, payask: call this
// service URL with this body, paying at most `max`. The frame fetches the seller's signed offer, asks the rules app
// (pay, ask or refuse under the person's limits), pays through Privy, calls the service itself and hands back the
// reply and a checked receipt. The page never sees the key, the limits, the balance's history or the Privy wallet id.
import { load } from '/vendor/prism-code/src/browser.mjs';
import * as pid from '/shell/frame/source/identity/prism-id.mjs';
import { unwrap } from '/shell/kappa-blocks.mjs';
import { kappa as kappaOf } from '/shell/hash.mjs';
import { request as makeRequest, block, sign, nonceOf, envelopeObject, KIND } from '/payments/host/objects.mjs';
import { question, voucherQuestion, fundingQuestion, walletQuestion, idleQuestion, signQuestion, skillQuestion, SKILL, unlockQuestion, platformFee, RAIL, ask } from '/payments/host/question.mjs';
import { createTermsGate, TERMS_KAPPA } from '/payments/wallet/terms.mjs';
import { createWalletRequest, signTypedDataRequest, transferTypedData } from '/payments/privy/authorize.mjs';

// Pages allowed to ask. A message from any other origin is ignored, so no other site can spend from here.
const PARENTS = ['http://localhost:8805', 'http://localhost:8811', 'http://127.0.0.1:8790', 'https://holohub.io'];
const parentOrigin = PARENTS.find(o => document.referrer.startsWith(o)) ?? null;
const started = performance.now();
// Two views of one wallet. 'dashboard': everything (balance, add funds, limits, activity), embedded by the Dashboard.
// 'pay': nothing at all until a payment needs the person's yes; every other page embeds this one.
const view = new URLSearchParams(location.search).get('view') === 'dashboard' ? 'dashboard' : 'pay';
document.body.dataset.view = view;

const $ = id => document.getElementById(id);
const usdc = n => (Number(n) / 1e6).toFixed(2);
const b64 = v => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(v))));
const unb64 = s => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s), c => c.charCodeAt(0))));
const post = async (url, value) => { const r = await fetch(url, { method: 'POST', body: JSON.stringify(value) }); return { status: r.status, value: await r.json() }; };
const tell = message => parentOrigin && parent !== window && parent.postMessage(message, parentOrigin);
// 0 when nothing shows, so the page can hide the frame; otherwise the content plus the body's own margins.
const resize = () => { const h = document.body.getBoundingClientRect().height, s = getComputedStyle(document.body);
  tell({ type: 'hologram.frame/1', height: h > 0 ? Math.ceil(h + parseFloat(s.marginTop) + parseFloat(s.marginBottom)) : 0 }); };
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
// Open sessions, one per seller's session terms: { id, deposit, unit, cumulative }. Kept on this device.
const sessions = new Map(Object.entries(JSON.parse(localStorage.getItem('sessions') ?? '{}')));
const keepSessions = () => localStorage.setItem('sessions', JSON.stringify(Object.fromEntries(sessions)));
const limits = { ...LIMITS, ...JSON.parse(localStorage.getItem('limits') ?? '{}') };
for (const k of Object.keys(LIMITS)) { $(k).value = limits[k]; $(k).onchange = () => { limits[k] = Number($(k).value); localStorage.setItem('limits', JSON.stringify(limits)); }; }
const today = () => new Date().toISOString().slice(0, 10);
const spentToday = () => { const s = JSON.parse(localStorage.getItem('spent') ?? '{}'); return s.day === today() ? s : { day: today(), total: 0, bySeller: {} }; };

let balance = 0n;
// Money this wallet just moved is shown at once; a chain read that has not caught up yet (a few seconds) does not undo it.
let expected = null, expectUntil = 0;
const refresh = async () => {
  const onChain = BigInt((await (await fetch(`/chain/usdc/${wallet.address}`)).json()).balance);
  if (!(Date.now() < expectUntil && onChain !== expected)) { balance = onChain; expected = null; }
  paint();
};
function paint() {
  const held = heldInSessions();
  $('balance').textContent = $('balance2').textContent = `${usdc(balance + BigInt(held))} USDC`;
  $('held').textContent = held ? `${usdc(held)} of it is held by providers you are using, and comes back when you stop.` : '';
  $('spent').textContent = `${usdc(spentToday().total)} USDC`;
  tell(walletAnswer());
}
const showActivity = async () => {
  // What the person paid for, and the fee; deposits and refunds are how sessions work, not what was bought.
  const list = ((await get('receipts')) ?? []).filter(r => r.kind !== 'deposit' && r.paidBy !== 'refund' && !/session of \d+ calls/.test(r.name ?? ''));
  $('activity').innerHTML = list.slice(-8).reverse().map(r => `<li>${r.paidBy === 'refund' ? '+' : ''}${usdc(r.amount)} USDC · ${r.name} · ${r.paidBy} · <code>${String(r.kappa ?? r.transaction ?? '').slice(0, 19)}…</code></li>`).join('') || '<li>No payments yet.</li>';
};
await refresh(); await showActivity();
// A session nobody has used for 30 minutes is closed when the wallet next starts, so its unspent rest comes back by itself.
{
  const due = new Set();
  for (const o of sessions.values())
    if ((await ask(app, idleQuestion({ now: Math.floor(Date.now() / 1000), used: Math.floor((o.used ?? 0) / 1000) }))) === 'session: close') due.add(o);
  if (due.size) closeSessions(o => due.has(o)).then(showActivity);
}
$('state').textContent = '';
$('add').disabled = false;
if (view === 'dashboard') {
  $('sheet').hidden = false; $('close').hidden = true; $('add').hidden = true;
  // The Dashboard's "Add credits" and "Use crypto" open this view in a tab of its own, already on the chosen rail.
  const rail = new URLSearchParams(location.search).get('with');
  if (rail === 'crypto') $('cryptoBox').hidden = false;
  if (rail === 'card') $('card').click();
  if (new URLSearchParams(location.search).get('edit') === 'limits') { $('perPayment').scrollIntoView(); $('perPayment').focus(); }
}
$('add').onclick = () => { $('sheet').hidden = !$('sheet').hidden; resize(); };
$('closeAll').onclick = async () => {
  $('closeAll').disabled = true; $('closeStatus').textContent = 'Closing…';
  const done = await closeSessions();
  $('closeStatus').textContent = done.length ? done.map(d => d.why ? `${d.provider}: ${d.why}` : `${d.provider}: ${usdc(d.refund)} back`).join(' · ') : 'No open sessions.';
  $('closeAll').disabled = false; resize();
};
$('close').onclick = () => { $('sheet').hidden = true; watchIncoming(false); resize(); };
$('address').textContent = wallet.address;
// USDC sent from anywhere else is seen without a reload: watched every 3 s while the address is on screen, and
// checked again whenever the page comes back into view.
let watching = null;
const watchIncoming = on => {
  clearInterval(watching); watching = null; if (!on) return;
  let last = balance;
  watching = setInterval(async () => {
    await refresh().catch(() => {});
    if (balance > last) { $('cardStatus').textContent = `Received ${usdc(balance - last)} USDC.`; resize(); last = balance; }
  }, 3000);
};
$('crypto').onclick = () => { $('cryptoBox').hidden = !$('cryptoBox').hidden; watchIncoming(!$('cryptoBox').hidden); };
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh().catch(() => {}); });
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
// Funds live in the Dashboard; the page that embeds this frame is told to open it there.
// The Dashboard's envelope: whole micro-USD (USDC base units) as numbers, times in unix seconds.
// available is what the person has: the wallet's own USDC plus what open sessions still hold for them, which comes
// back when the session closes. The plumbing (deposits, refunds) nets out; the person sees one number.
/** Asks Accounts.Wallet; true to pay, false when the person declined, or the refusal text. */
async function walletAllows({ cap, mustAsk, price, balance, cost, held = heldInSessions(), name, by, fee }) {
  const answer = await ask(app, walletQuestion({ cap: cap === undefined ? undefined : Number(cap), mustAsk, price, balance: Number(balance), cost, spent: spentToday().total, held, perDay: Math.round(limits.perDay * 1e6) }));
  if (answer === 'wallet: pay') return true;
  if (answer === 'wallet: ask the person') return confirmWith(`Pay <strong>${usdc(price)} USDC</strong>${fee ? ` + ${usdc(fee)} fee` : ''} for ${name}?<div class="muted">Asked for by ${by}.</div>`);
  return answer;
}
function heldInSessions() { return [...sessions.values()].reduce((s, o) => s + Math.max(0, o.deposit - o.cumulative), 0); }
function walletAnswer(id) { const held = heldInSessions(); return { type: 'hologram.wallet/1', id, balance: String(balance), spentToday: String(spentToday().total), wallet: { currency: 'USD', asset: 'USDC', decimals: 6, balance: Number(balance), held, available: Number(balance) + held, spentToday: spentToday().total,
  limits: { per_payment: Math.round(limits.perPayment * 1e6), per_day: Math.round(limits.perDay * 1e6), ask_above: Math.round(limits.askAbove * 1e6) } } }; }
// verified: the provider's Prism ID signature over this receipt, naming this request and the κ of the reply, checked in
// this frame when it arrived. A platform fee has a transaction but no provider receipt, so it is never "verified".
function receiptOut({ kappa, name, amount, paidBy, transaction, at, valid, by, kind }) { return { kappa, name, transaction, by: by ?? 'page', kind: kind ?? (paidBy === 'fee' || paidBy === 'refund' ? paidBy : 'call'), receipt: paidBy === 'fee' ? null : kappa, provider: name, amount, paidBy,
  ref: transaction, at: Math.floor(at / 1000), verified: paidBy !== 'fee' && Boolean(valid) }; }
const openFunds = () => { tell({ type: 'hologram.open/1', sheet: 'funds' }); if (view === 'dashboard') { $('sheet').hidden = false; resize(); } };
const confirmWith = (text, yes = 'Pay') => new Promise(done => {
  $('askText').innerHTML = text; $('askYes').textContent = yes; $('askSheet').hidden = false; resize();
  $('askYes').onclick = () => { $('askSheet').hidden = true; resize(); done(true); };
  $('askNo').onclick = () => { $('askSheet').hidden = true; resize(); done(false); };
});

/** Check a seller's signed offer (from a PAYMENT-REQUIRED extension) against its Prism ID log. Offers are κ-named and
 *  immutable, so each is checked once per visit and then looked up by its κ. */
const checkedOffers = new Map();
async function checkOffer(base, offered) {
  const offerBytes = Uint8Array.from(atob(offered.block), c => c.charCodeAt(0));
  const k = kappaOf(offerBytes);
  if (checkedOffers.has(k)) return checkedOffers.get(k);
  const offer = unwrap(offerBytes);
  const envelope = await getObject(base, offered.signature);
  const records = await getJson(base, `/records/${offered.log}`);
  const lifetime = Math.max(60_000, offer.validUntil * 1000 - envelope.body.at);
  const checked = await pid.verifyAction(offer.seller, await pid.logFromRecords(records), envelope, { audience: 'holohub.payments', now: Date.now(), window: lifetime });
  const out = { offer, kappa: k, signed: checked.allowed && envelope.body.payload.kappa === k };
  checkedOffers.set(k, out);
  return out;
}

/** The seller already holds records named by this root (κ): upload them once per seller, not once per payment. */
const uploaded = new Set();
async function uploadRecords(base, log) {
  if (uploaded.has(base + log)) return;
  await fetch(`${base}/records/${log}`, { method: 'PUT', body: JSON.stringify([...session.log.values()]) });
  uploaded.add(base + log);
}

/** A seller's receipt: signed to this payer, naming this request, how it was paid and the κ of what came back. */
async function checkReceipt(base, seller, headers, { request, transaction, replyBytes }) {
  const sent = unb64(headers.get('HOLOGRAM-RECEIPT'));
  const bytes = Uint8Array.from(atob(sent.block), c => c.charCodeAt(0));
  const receipt = unwrap(bytes);
  const envelope = await getObject(base, sent.signature);
  const records = await getJson(base, `/records/${sent.log}`);
  const rc = await pid.verifyAction(seller, await pid.logFromRecords(records), envelope, { audience: session.prism, now: Date.now() });
  const valid = rc.allowed && envelope.body.payload.kappa === kappaOf(bytes) && receipt.request === request && receipt.transaction === transaction && receipt.result === kappaOf(replyBytes);
  return { kappa: kappaOf(bytes), valid };
}

async function record({ kappa, name, amount, paidBy, transaction, valid, spend, by, kind }) {
  if (paidBy !== 'session') { balance += paidBy === 'refund' ? BigInt(amount) : -BigInt(amount); expected = balance; expectUntil = Date.now() + 15_000; paint(); }
  if (spend) { const s = spentToday(); s.total += spend.amount; s.bySeller[spend.seller] = (s.bySeller[spend.seller] ?? 0) + spend.amount; localStorage.setItem('spent', JSON.stringify(s)); }
  const receipts = (await get('receipts')) ?? [];
  receipts.push({ kappa, name, amount, paidBy, transaction, at: Date.now(), valid, by, kind }); await put('receipts', receipts);
  showActivity(); refresh();
}

/** The on-chain rail: an x402 payment of the offer's price, authorised by Privy for this device's key only. */
/** The platform fee: one transfer to the platform's address, named by its own one-time number. */
async function payFee(deposit, fee) {
  const { payTo } = await (await fetch('/fee/info')).json();
  const now = Math.floor(Date.now() / 1000);
  const nonce = '0x' + Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, '0')).join('');
  const authorization = { from: wallet.address, to: payTo, value: String(fee), validAfter: '0', validBefore: String(now + 300), nonce };
  const auth = await post(`/privy/wallets/${wallet.id}/rpc`, await signTypedDataRequest(session.device.signingKey, { appId, walletId: wallet.id, typedData: transferTypedData(authorization), expiry: Date.now() + 60_000 }));
  if (auth.status !== 200) return { ok: false, why: 'Privy refused the fee' };
  const r = await post('/fee', { deposit, payload: { signature: auth.value.signature, authorization } });
  return r.status === 200 ? { ok: true, transaction: r.value.transaction } : { ok: false, why: r.value?.error };
}

async function payOnChain({ url, base, bodyBytes, required, offered, mark, name, fee, by, mustAsk, max }) {
  const { offer, kappa: offerKappa, signed: offerSigned } = await checkOffer(base, offered);
  mark('offer checked');
  const now = Math.floor(Date.now() / 1000), expires = Math.min(now + 300, offer.validUntil);
  const req = makeRequest({ offer: offerKappa, service: kappaOf(bodyBytes), payer: wallet.address, amount: offer.price, expires });
  const authorization = { from: wallet.address, to: offer.payTo, value: String(offer.price), validAfter: '0', validBefore: String(expires), nonce: nonceOf(req.kappa) };
  const spent = spentToday(), unit = x => Math.round(x * 1e6);
  const answer = await ask(app, question({ signed: { offer: offerSigned, request: true },
    policy: { perPayment: unit(limits.perPayment), perDay: unit(limits.perDay), perSeller: unit(limits.perDay), askAbove: unit(limits.askAbove), active: true },
    // Money held in open sessions is committed: it counts against the daily limit until it comes back.
    spent: { today: spent.total + heldInSessions(), seller: spent.bySeller[offer.seller] ?? 0 }, now,
    offer: { seller: offer.seller, payTo: offer.payTo, price: offer.price, validUntil: offer.validUntil }, offerKappa,
    request: { offer: offerKappa, service: kappaOf(bodyBytes), payer: wallet.address, amount: offer.price, expires }, requestKappa: req.kappa,
    authorization: { to: offer.payTo, value: offer.price, nonce: authorization.nonce, validBefore: expires } }));
  mark('rules');
  const allowed = await walletAllows({ cap: max, mustAsk: mustAsk && answer === 'pay', price: offer.price, balance, cost: offer.price + (fee ?? 0), name, by, fee });
  if (allowed !== true) return { ok: false, why: allowed === false ? 'declined' : allowed };
  if (answer === 'ask' && !(await confirmWith(`Pay <strong>${usdc(offer.price)} USDC</strong>${fee ? ` + ${usdc(fee)} fee` : ''} for ${name}?<div class="muted">Above your "pay without asking" limit of ${limits.askAbove.toFixed(2)}.</div>`)))
    return { ok: false, why: 'declined' };
  if (answer !== 'pay' && answer !== 'ask') return { ok: false, why: answer };
  if (balance < BigInt(offer.price)) { openFunds(); return { ok: false, why: 'add funds first' }; }
  if (answer === 'ask') mark('person');
  const envelope = await sign(pid, session, KIND.request, req.kappa, offer.seller, Date.now());
  await uploadRecords(base, envelope.body.payload.log);
  const o = envelopeObject(envelope);
  await fetch(`${base}/objects/${o.kappa}`, { method: 'PUT', body: o.bytes });
  mark('request signed');
  const auth = await post(`/privy/wallets/${wallet.id}/rpc`, await signTypedDataRequest(session.device.signingKey, { appId, walletId: wallet.id, typedData: transferTypedData(authorization), expiry: Date.now() + 60_000 }));
  if (auth.status !== 200) return { ok: false, why: 'Privy refused' };
  mark('privy');
  const sent = { x402Version: 2, resource: required.resource, accepted: required.accepts[0], payload: { signature: auth.value.signature, authorization },
    extensions: { [KIND.request]: { block: btoa(String.fromCharCode(...req.bytes)), signature: o.kappa } } };
  const paid = await fetch(url, { method: 'POST', body: bodyBytes, headers: { 'PAYMENT-SIGNATURE': b64(sent) } });
  mark('settled on chain');
  if (paid.status !== 200) return { ok: false, why: paid.headers.get('PAYMENT-REQUIRED') ? unb64(paid.headers.get('PAYMENT-REQUIRED')).error : `HTTP ${paid.status}` };
  const replyBytes = new Uint8Array(await paid.arrayBuffer());
  const transaction = unb64(paid.headers.get('PAYMENT-RESPONSE')).transaction;
  const r = await checkReceipt(base, offer.seller, paid.headers, { request: req.kappa, transaction, replyBytes });
  mark('receipt checked');
  await record({ kappa: r.kappa, name, amount: offer.price, paidBy: 'wallet', transaction, valid: r.valid, spend: fee === undefined ? { amount: offer.price, seller: offer.seller } : undefined, by, kind: fee === undefined ? 'call' : 'deposit' });
  return { ok: true, replyBytes, reply: new TextDecoder().decode(replyBytes), receipt: r.kappa, valid: r.valid, transaction, paidBy: 'wallet', asked: answer === 'ask' };
}


/** The fast rail: a voucher, this call's running total, signed on this device. No chain and no Privy. */
async function payByVoucher({ url, base, bodyBytes, seller, terms, open, mark, name, by, mustAsk, max }) {
  const cumulative = open.cumulative + open.unit;
  // The payer asks the same voucher rules the seller will: never past the deposit, never short, never repeated.
  const fits = await ask(app, voucherQuestion({ known: true, signed: true, cumulative, previous: open.cumulative, deposit: open.deposit, unit: open.unit }));
  mark('rules');
  if (fits !== 'voucher: accept') return { ok: false, why: fits, spent: fits === 'voucher: past the deposit' };
  // The session already holds the money: it is the balance here, and the rest of what sessions hold counts toward today.
  const rest = open.deposit - open.cumulative;
  const allowed = await walletAllows({ cap: max, mustAsk, price: open.unit, balance: rest, cost: open.unit, held: heldInSessions() - rest, name, by });
  if (allowed !== true) return { ok: false, why: allowed === false ? 'declined' : allowed };
  const refusal = r => r.headers.get('PAYMENT-REQUIRED') ? unb64(r.headers.get('PAYMENT-REQUIRED')).error : `HTTP ${r.status}`;
  const call = kappaOf(bodyBytes);
  const made = block({ kind: KIND.voucher, session: open.id, cumulative, call });
  const envelope = await sign(pid, session, KIND.voucher, made.kappa, seller, Date.now());
  mark('voucher signed');
  const paid = await fetch(url, { method: 'POST', body: bodyBytes, headers: { 'HOLOGRAM-VOUCHER': b64({ session: open.id, cumulative, call, envelope }) } });
  mark('served');
  if (paid.status !== 200) { const why = refusal(paid); return { ok: false, why, spent: why === 'voucher: session unknown' || why === 'voucher: past the deposit' }; }
  open.cumulative = cumulative; open.used = Date.now(); keepSessions();
  const replyBytes = new Uint8Array(await paid.arrayBuffer());
  const transaction = `session:${open.id}:${cumulative}`;
  const r = await checkReceipt(base, seller, paid.headers, { request: made.kappa, transaction, replyBytes });
  mark('receipt checked');
  await record({ kappa: r.kappa, name, amount: open.unit, paidBy: 'session', transaction, valid: r.valid, by, spend: { amount: open.unit, seller } });
  return { ok: true, reply: new TextDecoder().decode(replyBytes), receipt: r.kappa, valid: r.valid, transaction, paidBy: 'session', left: open.deposit - cumulative };
}

/** Close every open session: each provider returns the unspent rest of its deposit, checked by the same close rule. */
async function closeSessions(which = () => true) {
  const out = [];
  for (const open of [...sessions.values()].filter(which)) {
    const made = block({ kind: KIND.close, session: open.id, last: open.cumulative });
    const envelope = await sign(pid, session, KIND.close, made.kappa, open.seller, Date.now());
    const r = await fetch(open.url, { method: 'POST', headers: { 'HOLOGRAM-CLOSE': b64({ session: open.id, last: open.cumulative, envelope }) } });
    const verdict = r.headers.get('HOLOGRAM-CLOSE-RESPONSE') ?? `HTTP ${r.status}`;
    if (r.status === 200) {
      const v = await r.json();
      if (v.refund > 0) await record({ kappa: null, name: open.name, amount: v.refund, paidBy: 'refund', transaction: v.transaction, valid: false });
      out.push({ provider: open.name, refund: v.refund, transaction: v.transaction });
    } else out.push({ provider: open.name, why: verdict });
    // A session its provider no longer knows can pay for nothing; it is forgotten here too.
    if (r.status === 200 || r.status === 404 || verdict === 'close: session unknown') sessions.delete(open.terms);
  }
  keepSessions(); refresh();
  return out;
}

// Calls to one provider go one at a time: each voucher must be above the last, and only one session may open. Calls to
// different providers still run side by side.
// --- Your terms (MyTerms, hologram.terms/1): before any money moves, the person's own terms must allow this seller.
const termsGate = createTermsGate({ pid, kappaOf, askTerms: async line => new TextDecoder().decode(await (await termsHolo()).dispatch(new TextEncoder().encode(line))),
  storage: { get: () => JSON.parse(localStorage.getItem('terms') ?? 'null'), set: v => localStorage.setItem('terms', JSON.stringify(v)) },
  listing: base => fetch(`${base}/info`).then(r => (r.ok ? r.json() : {})).catch(() => ({})), own: session.prism });
let termsApp = null;
function termsHolo() { return (termsApp ??= load(`/terms/${TERMS_KAPPA.slice(7)}.holo`).catch(e => { termsApp = null; throw e; })); }
const takeTerms = body => termsGate.take(body);
// A refusal by the person's terms is told to every wallet frame of this browser; the one in the Dashboard tells its page,
// which shows it beside Your terms. Only the reason travels, never what was being bought.
const notices = new BroadcastChannel('hologram-wallet-notice');
if (view === 'dashboard') notices.onmessage = e => tell({ type: 'hologram.notice/1', why: String(e.data?.why ?? '').slice(0, 300) });
const termsAllow = async (base, seller) => {
  const answer = await termsGate.allow(base, seller);
  if (answer !== true) { notices.postMessage({ why: answer }); if (view === 'dashboard') tell({ type: 'hologram.notice/1', why: answer }); }
  return answer;
};

const lanes = new Map();
function payask(args) {
  const key = String(args.url);
  const run = (lanes.get(key) ?? Promise.resolve()).then(() => payaskNow(args));
  const tail = run.catch(() => {}); lanes.set(key, tail);
  tail.then(() => { if (lanes.get(key) === tail) lanes.delete(key); });
  return run;
}
async function payaskNow({ url, body = '', max, by = 'page', ask: mustAsk = false }) {
  by = String(by).slice(0, 32);
  const t0 = performance.now();
  const steps = []; let last = t0; const mark = name => { const t = performance.now(); steps.push([name, Math.round(t - last)]); last = t; };
  const base = url.slice(0, url.indexOf('/blocks/'));
  const bodyBytes = new TextEncoder().encode(body);
  const done = a => ({ ...a, replyBytes: undefined, ms: Math.round(performance.now() - t0), steps });

  // A seller whose session is already open is paid by voucher straight away: no 402 round trip.
  const known = [...sessions.values()].find(s => s.url === url);
  if (known) {
    const allowed = await termsAllow(base, known.seller);
    if (allowed !== true) return done({ ok: false, why: allowed });
    const a = await payByVoucher({ url, base, bodyBytes, seller: known.seller, open: known, mark, name: known.name, by, mustAsk, max });
    if (a.ok || !a.spent) return done(a);
    sessions.delete(known.terms); keepSessions();
  }
  const first = await fetch(url, { method: 'POST', body: bodyBytes });
  if (first.status !== 402) return done({ ok: first.ok, reply: await first.text(), free: true });
  mark('402');
  const required = unb64(first.headers.get('PAYMENT-REQUIRED'));
  const name = required.resource?.description ?? 'a service';
  const { offer } = await checkOffer(base, required.extensions[KIND.offer]);
  const allowed = await termsAllow(base, offer.seller);
  if (allowed !== true) return done({ ok: false, why: allowed });
  // The call's own price is held to the asker's cap, the funds and today's limit before any deposit is made for it.
  const precheck = await walletAllows({ cap: max, price: offer.price, balance: balance + BigInt(heldInSessions()), cost: offer.price, name, by });
  if (typeof precheck === 'string') return done({ ok: false, why: precheck });
  const offeredSession = required.extensions[KIND.session];
  if (!offeredSession) return done(await payOnChain({ url, base, bodyBytes, required, offered: required.extensions[KIND.offer], mark, name, by, mustAsk, max }));

  // Open a session: its deposit is an ordinary on-chain payment, decided by the same rules and limits. The terms are
  // text whose κ is the deposit offer's resource, so the unit price and deposit are the seller's signed words.
  // session:<unit>:<deposit>:<seller's Prism ID, which itself contains ':'>
  const [, unitText, depositText, ...rest] = offeredSession.terms.split(':'); const sellerOfTerms = rest.join(':');
  const deposit = await checkOffer(base, offeredSession);
  if (kappaOf(new TextEncoder().encode(offeredSession.terms)) !== deposit.offer.resource || Number(unitText) !== offer.price
    || Number(depositText) !== deposit.offer.price || sellerOfTerms !== offer.seller || deposit.offer.seller !== offer.seller || !deposit.signed) {
    mark('session terms do not match the signed offers: paying on chain');
    return done(await payOnChain({ url, base, bodyBytes, required, offered: required.extensions[KIND.offer], mark, name, by, mustAsk, max }));
  }
  const depositUrl = base + offeredSession.url;
  const fee = platformFee({ rail: RAIL.usdc, amount: deposit.offer.price });
  if ((await ask(app, fundingQuestion({ rail: RAIL.usdc, amount: deposit.offer.price, fee }))) !== 'fee: exact') return done({ ok: false, why: 'fee: not the platform fee' });
  if (balance < BigInt(deposit.offer.price + fee)) { openFunds(); return done({ ok: false, why: 'add funds first' }); }
  const depositRequired = unb64((await fetch(depositUrl, { method: 'POST' })).headers.get('PAYMENT-REQUIRED'));
  // The deposit and the platform fee settle side by side, so the fee adds no waiting.
  const [opened, feePaid] = await Promise.all([
    payOnChain({ url: depositUrl, base, bodyBytes: new TextEncoder().encode(offeredSession.terms), required: depositRequired, offered: offeredSession, mark,
      name: depositRequired.resource?.description ?? name, fee, by }),
    payFee(deposit.offer.price, fee)]);
  if (!opened.ok) return done(opened);
  if (feePaid.ok) await record({ kappa: null, name: 'Platform fee (5%)', amount: fee, paidBy: 'fee', transaction: feePaid.transaction, valid: true, spend: { amount: fee, seller: 'holohub' } });
  const open = { id: new TextDecoder().decode(opened.replyBytes), terms: offeredSession.terms, url, seller: offer.seller, name, deposit: deposit.offer.price, unit: offer.price, cumulative: 0, used: Date.now() };
  sessions.set(open.terms, open); keepSessions();
  const a = await payByVoucher({ url, base, bodyBytes, seller: offer.seller, open, mark, name, by, mustAsk, max });
  return done({ ...a, opened: true, asked: opened.asked });
}

// --- The device's one Prism ID (hologram.id/1): this origin holds the key, and signs for holohub's pages only listed
// actions, each after the person's yes on this frame's own sheet. Accounts.Sign decides; this lays out the question.
const SIGNABLE = { 'terms.set': 1, 'terms.withdraw': 2, 'terms.match': 3, 'q.grant.person': 4, 'q.change': 5, 'q.undo': 6, 'device.link': 7, 'device.remove': 8, 'session.step': 10 };
// The Q grant this key signed, kept here: no page can claim one the person never gave. Level 0 withdraws it.
let qGrant = JSON.parse(localStorage.getItem('qGrant') ?? 'null');
// What a refusal says: an Error's message, or whatever was thrown, as text.
const whyOf = err => String(err?.message ?? err);
const escapeHtml = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
function describe(action, payload) {
  const lines = String(payload?.record ?? '').split('\n').filter(l => /^(train|keep|log|share|track|copy|published|unstated|version) /.test(l));
  if (action === 'terms.set') return `Save your terms?<div class="muted">${lines.map(escapeHtml).join(' · ')}</div>`;
  if (action === 'terms.withdraw') return 'Withdraw your terms? Nothing will act for you until you save new ones.';
  if (action === 'terms.match') return `Record that a provider's published policy matches your terms?<div class="muted">${escapeHtml(String(payload?.record ?? '').split('\n').slice(-2).join(' '))}</div>`;
  if (action === 'q.change') return `Let Q change a vault?<div class="muted">${escapeHtml(String(payload?.kappa ?? '').slice(0, 20))}</div>`;
  if (action === 'q.undo') return `Let Q undo a change?<div class="muted">${escapeHtml(String(payload?.kappa ?? '').slice(0, 20))}</div>`;
  if (action === 'q.grant.person') return `Let Q act for you?<div class="muted">Level ${escapeHtml(payload?.level)} · up to ${escapeHtml((Number(payload?.limit) / 100).toFixed(2))} USD a day</div>`;
  return escapeHtml(action);
}
let lastTerms = JSON.parse(localStorage.getItem('signedTerms') ?? 'null');
let lastWithdrawn = JSON.parse(localStorage.getItem('signedWithdrawn') ?? 'null');
const ownBody = (terms, withdrawn = null) => ({ prism: session.prism, log: [...session.log.values()], terms, withdrawn });
async function signFor(origin, action, payload) {
  const q = yes => ask(app, signQuestion({ parent: PARENTS.includes(origin), action: SIGNABLE[action] ?? 0, yes, granted: Number(qGrant?.level) > 0, unlocked: Date.now() < unlockedUntil }));
  let answer = await q(false);
  if (answer === 'sign: ask the person') {
    if (!(await confirmWith(describe(action, payload), 'Allow'))) return { refused: 'sign: the person said no' };
    answer = await q(true);
  }
  if (answer !== 'sign: do') return { refused: answer };
  const envelope = await pid.signAction(session, action, payload, { now: Date.now(), audience: 'holohub.io' });
  // Terms this key signs are kept here, where the wallet's check reads them: no page can withhold or replace them.
  if (action === 'terms.set') { lastTerms = { record: payload.record, kappa: payload.kappa, envelope }; localStorage.setItem('signedTerms', JSON.stringify(lastTerms)); await takeTerms(ownBody(lastTerms)); }
  if (action === 'q.grant.person') { qGrant = { level: payload.level, limit: payload.limit }; localStorage.setItem('qGrant', JSON.stringify(qGrant)); }
  if (action === 'terms.set') { lastWithdrawn = null; localStorage.removeItem('signedWithdrawn'); }
  if (action === 'terms.withdraw' && lastTerms) { lastWithdrawn = { record: payload.record, envelope }; localStorage.setItem('signedWithdrawn', JSON.stringify(lastWithdrawn)); await takeTerms(ownBody(lastTerms, lastWithdrawn)); }
  return { envelope };
}

// Q asks for a wallet skill. Q names only the skill, amount, seller and whether untrusted words asked; the level is the grant this
// key signed, the yes is the person's on this frame's sheet, and every limit and spend figure is this frame's own (QAG-01..07).
async function qSkill(origin, m) {
  // An unknown name is skill 0 and a missing grant is level 0 once written as a byte; the model refuses both.
  const skill = SKILL[String(m.skill)], amount = Math.max(0, Math.round(Number(m.amount) || 0)), seller = String(m.seller);
  const spent = spentToday(), unit = x => Math.round(x * 1e6);
  const q = consent => ask(app, skillQuestion({ skill, level: Number(PARENTS.includes(origin)) * Number(qGrant?.level), signed: Boolean(session.prism), consent, tainted: m.tainted !== false,
    active: true, sellerAllowed: true, amount, perPayment: unit(limits.perPayment), spentToday: spent.total + heldInSessions(), perDay: unit(limits.perDay),
    spentSeller: spent.bySeller[seller] ?? 0, perSeller: unit(limits.perDay), askAbove: unit(limits.askAbove) }));
  let answer = await q(false);
  if (answer === 'q: ask the person' && await confirmWith(`Let Q ${escapeHtml(String(m.skill))}${amount ? ` for <strong>${usdc(amount)} USDC</strong>` : ''}?`, amount ? 'Pay' : 'Allow')) answer = await q(true);
  return answer;
}

// Linking a device by QR is Prism ID's own protocol: Stitch.PrismId.linkOfferAccepted decides the accept (the person confirmed the
// matching code, the secret matches, the offer is unused and unexpired). The rules app decides whether this key may sign it at all:
// only for holohub, only on the person's own yes, never under Q's grant (SIG-05). One offer is pending at a time.
let linkOffer = null, linkJoin = null, joinShown = null;
// The other direction: the new device shows the QR (its record and a fresh secret) and the trusted device scans it. The offer's
// secret is derived from the QR's secret and the trusted device's Prism ID, so a device that photographed the QR and offers its own
// Prism ID produces another code; and the new device asks the person to compare codes on its own sheet before it joins.
const JOIN_URI = 'prism-join:';
const joinSecret = async (secret, prism) => pid.toBase64Url(Uint8Array.from((await pid.kappa({ kind: 'prism/join-secret/1', secret, prism })).slice(7).match(/../g), h => parseInt(h, 16)));
const codeShown = code => `<strong>${code.slice(0, 3)} ${code.slice(3)}</strong>`;
async function personAllows(origin, action, sheet, button) {
  const q = yes => ask(app, signQuestion({ parent: PARENTS.includes(origin), action: SIGNABLE[action], yes, granted: Number(qGrant?.level) > 0 }));
  const first = await q(false);
  if (first !== 'sign: ask the person') return first;
  return (await confirmWith(sheet, button)) ? q(true) : 'sign: the person said no';
}
const fresh = () => session.log.size === 1 && !lastTerms && !qGrant && balance === 0n;
const DEVICE = {
  'link.start': async (m, origin, now) => {
    const made = await pid.createLinkOffer(session, { now });
    linkOffer = made.pending;
    return { uri: made.uri, qr: pid.linkQr(made.uri), expires: made.offer.expires };
  },
  'link.join': async (m, origin, now) => {
    // A Prism ID that already signed, holds terms or a Q grant, or holds money is never replaced by joining another.
    if (!fresh()) return { refused: 'link: this device already acts as its own Prism ID' };
    const offer = pid.parseLinkUri(String(m.uri ?? ''));
    if (offer.prism === session.prism) return { refused: 'link: this device is already on that Prism ID' };
    linkJoin = offer;
    return { request: await pid.requestLink(session.device, offer), code: await pid.linkCode(offer.secret, session.device.record) };
  },
  'link.confirm': async (m, origin, now) => {
    if (!linkOffer || linkOffer.used) return { refused: 'link: no link is waiting; start again' };
    const code = await pid.linkCode(linkOffer.offer.secret, m.request?.device);
    const said = await personAllows(origin, 'device.link', `Link a new device to your Prism ID?<div class="muted">Allow only if the other screen shows <strong>${code.slice(0, 3)} ${code.slice(3)}</strong>.</div>`, 'Allow');
    if (said !== 'sign: do') return { refused: said };
    const done = await pid.acceptLinkRequest(session, linkOffer, m.request, { now, confirmCode: code });
    session = done.session; await put('session', session); linkOffer = null;
    return { response: done.response };
  },
  'link.complete': async (m, origin, now) => {
    if (!linkJoin || !fresh()) return { refused: 'link: no link is waiting; start again' };
    session = await pid.completeLink(session.device, linkJoin, m.response); await put('session', session); linkJoin = null;
    return { prism: session.prism };
  },
  'join.start': async (m, origin, now) => {
    if (!fresh()) return { refused: 'link: this device already acts as its own Prism ID' };
    const secret = pid.toBase64Url(crypto.getRandomValues(new Uint8Array(32)));
    joinShown = { secret, expires: now + 300000 };
    // A device record (post-quantum keys included) is too long for a QR: the code carries its fingerprint, and the page publishes the
    // record on the rendezvous topic, where the scanning device takes it only if it has that fingerprint.
    return { uri: JOIN_URI + pid.toBase64Url(pid.canonicalBytes({ kind: 'prism/join/1', secret, device: await pid.kappa(session.device.record), expires: joinShown.expires })), record: session.device.record, expires: joinShown.expires };
  },
  'join.accept': async (m, origin, now) => {
    const text = String(m.uri ?? ''), at = text.indexOf(JOIN_URI);
    if (at < 0) return { refused: 'link: not a device code' };
    const join = JSON.parse(new TextDecoder().decode(pid.fromBase64Url(text.slice(at + JOIN_URI.length))));
    if (join.kind !== 'prism/join/1' || typeof join.secret !== 'string' || !(now < join.expires)) return { refused: 'link: this code has expired; show a new one' };
    if (!m.record || await pid.kappa(m.record) !== join.device) return { refused: 'link: that device record is not the one the code names' };
    pid.checkDeviceRecord(m.record);
    join.device = m.record;
    const offer = { kind: pid.KIND.offer, prism: session.prism, role: 'member', scope: [], secret: await joinSecret(join.secret, session.prism), expires: Math.min(join.expires, now + 300000) };
    const pending = { offer, used: false }, code = await pid.linkCode(offer.secret, join.device);
    const said = await personAllows(origin, 'device.link', `Add this device to your Prism ID?<div class="muted">Allow only if the other screen shows ${codeShown(code)}.</div>`, 'Allow');
    if (said !== 'sign: do') return { refused: said, code };
    const done = await pid.acceptLinkRequest(session, pending, await pid.requestLink({ record: join.device }, offer), { now, confirmCode: code });
    session = done.session; await put('session', session);
    return { code, response: { ...done.response, offer: { role: offer.role, scope: offer.scope, expires: offer.expires } } };
  },
  'join.complete': async (m, origin, now) => {
    if (!joinShown || !(now < joinShown.expires) || !fresh()) return { refused: 'link: no device code is waiting; show a new one' };
    const { offer: shape = {}, ...response } = m.response ?? {};
    const prism = String(response.prism ?? '');
    if (!pid.isKappa(prism) || !Array.isArray(response.records) || shape.role !== 'member') return { refused: 'link: that answer is not a link for this device' };
    const offer = { kind: pid.KIND.offer, prism, role: shape.role, scope: shape.scope ?? [], secret: await joinSecret(joinShown.secret, prism), expires: shape.expires };
    const code = await pid.linkCode(offer.secret, session.device.record);
    const said = await personAllows(origin, 'device.link', `Join this Prism ID?<div class="muted">Allow only if your other device shows ${codeShown(code)}.</div>`, 'Join');
    if (said !== 'sign: do') return { refused: said, code };
    session = await pid.completeLink(session.device, offer, response); await put('session', session); joinShown = null;
    return { prism: session.prism, code };
  },
  'device.remove': async (m, origin, now) => {
    const state = await pid.resolvePrism(session.prism, session.log);
    const id = String(m.device ?? '');
    if (!state.active.includes(id)) return { refused: 'device: not one of your devices' };
    if (id === session.device.id) return { refused: 'device: remove this device from another one' };
    if (state.active.filter(d => state.roles[d] === 'member').length < 2) return { refused: 'device: your last device stays' };
    const said = await personAllows(origin, 'device.remove', 'Remove this device?<div class="muted">It can no longer act for you, and your keys change on the devices you keep.</div>', 'Remove');
    if (said !== 'sign: do') return { refused: said };
    session = await pid.revokeDevice(session, id); await put('session', session);
    return { removed: id };
  },
  'device.list': async () => { const state = await pid.resolvePrism(session.prism, session.log); return { devices: state.active.map(id => ({ id, role: state.roles[id], class: state.devices[id]?.class, this: id === session.device.id })) }; },
};
// Only holohub's own pages link or remove devices; every op runs with one clock reading.
const deviceOp = (op) => (m, origin) => (PARENTS.includes(origin) ? DEVICE[op](m, origin, Date.now()) : Promise.resolve({ refused: 'sign: not a holohub page' })).catch(err => ({ refused: whyOf(err) }));

// A passkey per device, made and used from this frame's own sheet (the tap there is the activation the browser asks for). The frame
// checks the signature, the challenge, the origin, the relying party and the person's presence; the rules app decides (PSK-01).
let unlockedUntil = 0;
const derToRaw = der => { const out = new Uint8Array(64); let i = 3; for (const at of [0, 32]) { let n = der[i]; let v = der.slice(i + 1, i + 1 + n); i += n + 2; while (v.length > 32 && v[0] === 0) v = v.slice(1); out.set(v, at + 32 - v.length); } return out; };
async function passkeyCreate() {
  if (!(await confirmWith('Make a passkey for this device?<div class="muted">You will open your dashboard with this device\'s face, fingerprint or screen lock. The passkey never leaves this device.</div>', 'Make passkey'))) return { refused: 'unlock: the person said no' };
  const name = localStorage.getItem('name') || 'Prism ID';
  const made = await navigator.credentials.create({ publicKey: { rp: { id: location.hostname, name: 'holohub' }, user: { id: crypto.getRandomValues(new Uint8Array(16)), name, displayName: name },
    challenge: crypto.getRandomValues(new Uint8Array(32)), pubKeyCredParams: [{ type: 'public-key', alg: -7 }], authenticatorSelection: { residentKey: 'preferred', userVerification: 'required' }, attestation: 'none' } });
  await put('passkey', { id: pid.toBase64Url(new Uint8Array(made.rawId)), spki: pid.toBase64Url(new Uint8Array(made.response.getPublicKey())) });
  return { made: true };
}
async function unlock() {
  const key = await get('passkey');
  if (!key) return { unlocked: false, why: 'no passkey yet' };
  if (!(await confirmWith('Open your dashboard?', 'Unlock'))) return { unlocked: false, why: 'unlock: the person said no' };
  const challenge = crypto.getRandomValues(new Uint8Array(32));
  const got = await navigator.credentials.get({ publicKey: { challenge, rpId: location.hostname, allowCredentials: [{ type: 'public-key', id: pid.fromBase64Url(key.id) }], userVerification: 'required' } });
  const data = new Uint8Array(got.response.authenticatorData), client = JSON.parse(new TextDecoder().decode(got.response.clientDataJSON));
  const pub = await crypto.subtle.importKey('spki', pid.fromBase64Url(key.spki), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  const signed = new Uint8Array([...data, ...new Uint8Array(await crypto.subtle.digest('SHA-256', got.response.clientDataJSON))]);
  const party = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(location.hostname)));
  const answer = await ask(app, unlockQuestion({ signature: await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, derToRaw(new Uint8Array(got.response.signature)), signed),
    challenge: client.type === 'webauthn.get' && client.challenge === pid.toBase64Url(challenge), origin: client.origin === location.origin, party: party.every((b, i) => b === data[i]), present: (data[32] & 0x04) !== 0 }));
  if (answer !== 'unlock: open') return { unlocked: false, why: answer };
  unlockedUntil = Date.now() + 15 * 60 * 1000;
  return { unlocked: true, until: unlockedUntil };
}

// One handler per message type, and per hologram.id/1 op; each answers what follows type and id, or null for no reply.
// The asker only opens the frame's own sheet; what changes there is the person's and the rules app's call.
const stateOut = async () => ({ prism: session.prism, log: ownBody(null).log, name: localStorage.getItem('name') ?? '', unlocked: Date.now() < unlockedUntil, passkey: Boolean(await get('passkey')) });
const ID = {
  state: stateOut,
  // The key exists from the frame's first start; create only names it. Names are the person's own words, kept here.
  create: m => { if (typeof m.name === 'string') localStorage.setItem('name', m.name.trim().slice(0, 64)); return stateOut(); },
  unlock: () => unlock().catch(err => ({ unlocked: false, why: whyOf(err) })),
  'passkey.create': () => passkeyCreate().catch(err => ({ refused: whyOf(err) })),
  ...Object.fromEntries([...Object.keys(DEVICE)].map(op => [op, deviceOp(op)])),
  // A κ-session step, signed by this device's key: the page names the head and the step's κ, never the bytes it signs.
  'session.sign': (m, origin) => signFor(origin, 'session.step', { head: String(m.head), step: String(m.step) }).then(out => ({ ...out, device: session.device.id })).catch(err => ({ refused: whyOf(err) })),
  sign: (m, origin) => signFor(origin, String(m.action), m.payload ?? {}).catch(err => ({ refused: whyOf(err) })),
};
const ON = {
  'hologram.payask/1': async m => ({ type: 'hologram.payanswer/1', ...await payask(m).catch(err => ({ ok: false, why: whyOf(err) })) }),
  'hologram.wallet/1': async m => { refresh(); return walletAnswer(m.id); },
  'hologram.receipts/1': async () => ({ receipts: ((await get('receipts')) ?? []).map(receiptOut) }),
  // Without a body, a read: the terms this key signed, as verifiers take them, or null when none were saved.
  'hologram.terms/1': async m => (m.terms ? { answer: await takeTerms(m) } : { body: lastTerms && ownBody(lastTerms, lastWithdrawn) }),
  'hologram.id/1': async (m, origin) => ({ op: m.op, ...await (ID[m.op] ?? (() => ({ refused: 'id: unknown op' })))(m, origin) }),
  'hologram.qskill/1': async (m, origin) => ({ answer: await qSkill(origin, m) }),
  'hologram.close/1': async () => ({ closed: await closeSessions() }),
  'hologram.policy/1': async () => Object.fromEntries(Object.keys(LIMITS).map(k => [k, String(Math.round(limits[k] * 1e6))])),
  'hologram.open/1': async m => {
    $('sheet').hidden = false; $('cryptoBox').hidden = m.sheet !== 'funds'; resize();
    const at = $({ limits: 'perPayment' }[m.sheet] ?? 'sheet'); at.scrollIntoView(); at.focus();
    return null;
  },
};
addEventListener('message', async e => {
  if (e.origin !== parentOrigin || e.source !== parent) return;
  const m = Object(e.data), out = await (ON[m.type] ?? (async () => null))(m, e.origin);
  if (out) tell({ type: m.type, id: m.id, ...out });
});
tell({ type: 'hologram.ready/1', readyMs, firstVisit, address: wallet.address });
resize();
