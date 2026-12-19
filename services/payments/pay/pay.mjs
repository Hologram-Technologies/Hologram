// The payer page. This device's Prism ID key (non-extractable, kept by the browser in IndexedDB) owns a Privy wallet;
// the rules app on this device decides pay, ask or refuse against the person's own limits before anything is signed.
import { load } from '/vendor/prism-code/src/browser.mjs';
import * as pid from '/hosts/web/frame/source/identity/prism-id.mjs';
import { unwrap } from '/hosts/web/kappa-blocks.mjs';
import { kappa as kappaOf } from '/hosts/web/hash.mjs';
import { request as makeRequest, sign, nonceOf, envelopeObject, KIND } from '/payments/host/objects.mjs';
import { question, ask } from '/payments/host/question.mjs';
import { createWalletRequest, signTypedDataRequest, transferTypedData } from '/payments/privy/authorize.mjs';

const $ = id => document.getElementById(id);
const usdc = n => (Number(n) / 1e6).toFixed(2) + ' USDC';
const b64 = v => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(v))));
const unb64 = s => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s), c => c.charCodeAt(0))));
const say = (text, ok = true) => { $('status').textContent = text; $('status').style.color = ok ? '' : '#b00'; };
const post = async (url, value) => { const r = await fetch(url, { method: 'POST', body: JSON.stringify(value) }); return { status: r.status, value: await r.json() }; };

// --- What this device keeps: its Prism ID session and its wallet (IndexedDB), its limits and spending (localStorage).
const db = await new Promise((ok, fail) => { const r = indexedDB.open('hologram-pay', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => fail(r.error); });
const get = k => new Promise((ok, fail) => { const r = db.transaction('kv').objectStore('kv').get(k); r.onsuccess = () => ok(r.result); r.onerror = () => fail(r.error); });
const put = (k, v) => new Promise((ok, fail) => { const t = db.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = () => ok(); t.onerror = () => fail(t.error); });

const LIMITS = { perPayment: 1.00, perDay: 5.00, askAbove: 0.75 };
const limits = { ...LIMITS, ...JSON.parse(localStorage.getItem('limits') ?? '{}') };
for (const k of Object.keys(LIMITS)) { $(k).value = limits[k]; $(k).onchange = () => { limits[k] = Number($(k).value); localStorage.setItem('limits', JSON.stringify(limits)); }; }
const today = () => new Date().toISOString().slice(0, 10);
const spentToday = () => { const s = JSON.parse(localStorage.getItem('spent') ?? '{}'); return s.day === today() ? s : { day: today(), total: 0, bySeller: {} }; };
const showSpent = () => { $('spent').textContent = usdc(spentToday().total); };

let session = await get('session');
if (!session) { session = await pid.createPrism({}); await put('session', session); }
const appId = (await (await fetch('/privy/config')).json()).appId;
let wallet = await get('wallet');
if (!wallet) {
  const r = await post('/privy/wallets', await createWalletRequest(session.device.signingKey, { appId, jwk: session.device.record.sign }));
  if (r.status !== 200) { say('Could not make a wallet: ' + JSON.stringify(r.value), false); throw new Error('no wallet'); }
  wallet = r.value; await put('wallet', wallet);
}
$('address').textContent = wallet.address;
const refresh = async () => { const b = BigInt((await (await fetch(`/chain/usdc/${wallet.address}`)).json()).balance); $('balance').textContent = usdc(b); $('fund').hidden = b >= 10_000n; return b; };
showSpent(); await refresh();
$('fund').onclick = async () => { $('fund').disabled = true; say('Adding 1 test USDC…'); const r = await post('/dev/fund', { address: wallet.address }); say(r.status === 200 ? 'Sent; it lands in a few seconds.' : 'Funding failed: ' + JSON.stringify(r.value), r.status === 200); for (let i = 0; i < 15 && (await refresh()) < 10_000n; i++) await new Promise(r => setTimeout(r, 2000)); $('fund').disabled = false; };

// --- Card top-ups: Stripe's onramp, in Stripe's own frame, fills this wallet with USDC on Base. Card details go to
// Stripe only; our server opens the session with the address Privy holds for this wallet, locked.
const loadScript = src => new Promise((ok, fail) => { const t = document.createElement('script'); t.src = src; t.onload = ok; t.onerror = () => fail(new Error('could not load ' + src)); document.head.append(t); });
$('card').onclick = async () => {
  const cardSay = t => { $('cardStatus').textContent = t; };
  const config = await (await fetch('/stripe/config')).json();
  if (!config.ready) return cardSay('Card top-ups are not set up yet: the Stripe keys are missing on the server.');
  $('card').disabled = true; cardSay('Opening Stripe…');
  try {
    const r = await post('/stripe/session', { walletId: wallet.id });
    if (r.status !== 200) throw new Error(r.value.refused);
    await loadScript('https://js.stripe.com/endive/stripe.js');
    await loadScript('https://crypto-js.stripe.com/crypto-onramp-outer.js');
    const session = window.StripeOnramp(config.publishableKey).createSession({ clientSecret: r.value.clientSecret });
    session.addEventListener('onramp_session_updated', e => {
      const status = e.payload.session.status;
      cardSay({ requires_payment: 'Waiting for payment…', fulfillment_processing: 'Paid; USDC on its way.', fulfillment_complete: 'USDC delivered.', rejected: 'Stripe could not complete this top-up.' }[status] ?? status);
      if (status === 'fulfillment_complete') refresh();
    });
    session.mount('#onramp');
    cardSay('');
  } catch (e) { cardSay('Card top-up failed: ' + (e?.message ?? e)); }
  $('card').disabled = false;
};

// --- The rules app, loaded and checked by its κ identities before it decides anything.
const app = await load('/model/network/hub/app/.prism/build/accounts.holo');
if (!app.identities.verified) { say('The rules app did not verify; nothing will be paid.', false); throw new Error('unverified'); }
const info = await (await fetch('/seller/info')).json();
$('price').textContent = usdc(info.price);
$('buy').disabled = false;

const getObject = async k => { const bytes = new Uint8Array(await (await fetch(`/seller/objects/${k}`)).arrayBuffer()); if (kappaOf(bytes) !== k) throw new Error('object does not match its κ'); return JSON.parse(new TextDecoder().decode(bytes)); };

let pending = null;
async function prepare(life = 300) {
  const t0 = performance.now();
  const url = `/seller/blocks/${info.resource}`;
  const required = unb64((await fetch(url)).headers.get('PAYMENT-REQUIRED'));
  const offered = required.extensions[KIND.offer];
  const offerBytes = Uint8Array.from(atob(offered.block), c => c.charCodeAt(0));
  const offerEnvelope = await getObject(offered.signature);
  const sellerRecords = await (await fetch(`/seller/records/${offered.log}`)).json();
  const offer = unwrap(offerBytes);
  // An offer is a standing object, not a one-off action: its signature counts until the validUntil written inside it
  // (the rules app refuses it after that), not only for Prism ID's 60-second action window.
  const lifetime = Math.max(60_000, offer.validUntil * 1000 - offerEnvelope.body.at);
  const offerChecked = await pid.verifyAction(info.seller, await pid.logFromRecords(sellerRecords), offerEnvelope, { audience: 'holohub.payments', now: Date.now(), window: lifetime });
  const offerSigned = offerChecked.allowed && offerEnvelope.body.payload.kappa === kappaOf(offerBytes);
  const now = Math.floor(Date.now() / 1000);
  // A card payment waits on Stripe's page, so its request lives longer; never past the offer itself.
  const expires = Math.min(now + life, offer.validUntil);
  const req = makeRequest({ offer: kappaOf(offerBytes), service: offer.resource, payer: wallet.address, amount: offer.price, expires: expires });
  const authorization = { from: wallet.address, to: offer.payTo, value: String(offer.price), validAfter: '0', validBefore: String(expires), nonce: nonceOf(req.kappa) };
  const spent = spentToday(), base = x => Math.round(x * 1e6);
  const answer = await ask(app, question({ signed: { offer: offerSigned, request: true },
    policy: { perPayment: base(limits.perPayment), perDay: base(limits.perDay), perSeller: base(limits.perDay), askAbove: base(limits.askAbove), active: true },
    spent: { today: spent.total, seller: spent.bySeller[info.seller] ?? 0 }, now,
    offer: { seller: offer.seller, payTo: offer.payTo, price: offer.price, validUntil: offer.validUntil }, offerKappa: kappaOf(offerBytes),
    request: { offer: kappaOf(offerBytes), service: offer.resource, payer: wallet.address, amount: offer.price, expires: expires }, requestKappa: req.kappa,
    authorization: { to: offer.payTo, value: offer.price, nonce: authorization.nonce, validBefore: expires } }));
  return { t0, url, required, req, authorization, answer, price: offer.price };
}

/** The payer's signed request, sent to the seller as a κ-named object with its records. Both rails start here. */
async function sendRequest(p) {
  const envelope = await sign(pid, session, KIND.request, p.req.kappa, info.seller, Date.now());
  await fetch(`/seller/records/${envelope.body.payload.log}`, { method: 'PUT', body: JSON.stringify([...session.log.values()]) });
  const o = envelopeObject(envelope);
  await fetch(`/seller/objects/${o.kappa}`, { method: 'PUT', body: o.bytes });
  return { block: btoa(String.fromCharCode(...p.req.bytes)), signature: o.kappa };
}

/** USDC from this device's wallet: Privy signs the transfer only for this device's key. */
async function pay(p) {
  say('Paying…');
  const request = await sendRequest(p);
  const signed = await post(`/privy/wallets/${wallet.id}/rpc`, await signTypedDataRequest(session.device.signingKey, { appId, walletId: wallet.id, typedData: transferTypedData(p.authorization), expiry: Date.now() + 60_000 }));
  if (signed.status !== 200) return say('Privy refused: ' + JSON.stringify(signed.value), false);
  const sent = { x402Version: 2, resource: p.required.resource, accepted: p.required.accepts[0], payload: { signature: signed.value.signature, authorization: p.authorization },
    extensions: { [KIND.request]: request } };
  const paid = await fetch(p.url, { headers: { 'PAYMENT-SIGNATURE': b64(sent) } });
  return finish(paid, { requestKappa: p.req.kappa, price: p.price, t0: p.t0 }, h => unb64(h.get('PAYMENT-RESPONSE')).transaction, 'PAYMENT-RESPONSE');
}

/** By card: the same decided request, paid in Stripe's own Checkout on the seller's account; we come back here. */
async function payByCard(p) {
  say('Opening Stripe Checkout…');
  const request = await sendRequest(p);
  const r = await post('/card/checkout', { requestKappa: p.req.kappa });
  if (r.status !== 200) return say('Card payment not opened: ' + r.value.refused, false);
  localStorage.setItem('cardPending', JSON.stringify({ request, requestKappa: p.req.kappa, price: p.price, url: p.url }));
  location.href = r.value.url;
}

async function finishCard(sessionId) {
  const pending = JSON.parse(localStorage.getItem('cardPending') ?? 'null');
  history.replaceState(null, '', '/');
  if (!pending) return;
  localStorage.removeItem('cardPending');
  say('Checking the card payment…');
  const paid = await fetch(pending.url, { headers: { 'HOLOGRAM-CARD': b64({ session: sessionId, request: pending.request }) } });
  return finish(paid, { requestKappa: pending.requestKappa, price: pending.price }, () => 'stripe:' + unb64(paid.headers.get('HOLOGRAM-CARD-RESPONSE')).payment, 'HOLOGRAM-CARD-RESPONSE');
}

/** Either rail ends the same way: the file, and a receipt checked against the seller's log, this request and how it was paid. */
async function finish(paid, p, transactionOf, responseHeader) {
  if (paid.status !== 200) {
    const why = paid.headers.get('PAYMENT-REQUIRED') ? unb64(paid.headers.get('PAYMENT-REQUIRED')).error : paid.headers.get(responseHeader) ? unb64(paid.headers.get(responseHeader)).errorReason : `HTTP ${paid.status}`;
    return say('Not paid: ' + why, false);
  }
  const fileText = await paid.text();
  const transaction = transactionOf(paid.headers);
  const receiptSent = unb64(paid.headers.get('HOLOGRAM-RECEIPT'));
  const receiptBytes = Uint8Array.from(atob(receiptSent.block), c => c.charCodeAt(0));
  const receipt = unwrap(receiptBytes);
  const receiptEnvelope = await getObject(receiptSent.signature);
  const sellerRecords = await (await fetch(`/seller/records/${receiptSent.log}`)).json();
  const checked = await pid.verifyAction(info.seller, await pid.logFromRecords(sellerRecords), receiptEnvelope, { audience: session.prism, now: Date.now() });
  const valid = checked.allowed && receiptEnvelope.body.payload.kappa === kappaOf(receiptBytes) && receipt.request === p.requestKappa && receipt.transaction === transaction;
  const s = spentToday(); s.total += p.price; s.bySeller[info.seller] = (s.bySeller[info.seller] ?? 0) + p.price; localStorage.setItem('spent', JSON.stringify(s)); showSpent();
  const receipts = (await get('receipts')) ?? []; receipts.push({ kappa: kappaOf(receiptBytes), transaction, at: Date.now() }); await put('receipts', receipts);
  say(`${p.t0 === undefined ? 'Paid by card' : `Paid in ${((performance.now() - p.t0) / 1000).toFixed(1)} s`}. Receipt ${valid ? 'verified' : 'NOT verified'}.`, valid);
  const link = transaction.startsWith('stripe:') ? `<code>${transaction}</code> (Stripe test payment on the seller's account)` : `<a target="_blank" href="https://base-sepolia.blockscout.com/tx/${transaction}"><code>${transaction}</code></a>`;
  $('result').innerHTML = `<p>${fileText}</p><p class="muted">Receipt <code>${kappaOf(receiptBytes)}</code><br>Paid by ${link}</p>`;
  refresh();
}

/** Decide first, on this device, whichever rail pays. */
const decideThen = (rail, life) => async () => {
  $('buy').disabled = $('buyCard').disabled = true; $('confirm').hidden = true; $('result').textContent = '';
  try {
    const p = await prepare(life);
    if (p.answer === 'pay') await rail(p);
    else if (p.answer === 'ask') { pending = { p, rail }; say(`This is above your "ask me" limit. Confirm to pay ${usdc(p.price)}.`); $('confirm').hidden = false; }
    else say(`Not paid. Your rules answered: ${p.answer}`, false);
  } catch (e) { say(String(e?.message ?? e), false); }
  $('buy').disabled = $('buyCard').disabled = false;
};
$('buy').onclick = decideThen(pay, 300);
$('buyCard').onclick = decideThen(payByCard, 1800); // Stripe keeps a Checkout open for 30 minutes
$('confirm').onclick = async () => { $('confirm').hidden = true; const q = pending; pending = null; if (q) await q.rail(q.p); };

// --- The seller's side of this demo: connect a Stripe account so this seller takes cards.
const cards = async () => {
  const st = await (await fetch('/seller/cards')).json();
  $('sellerCards').textContent = !st.ready ? 'Stripe keys missing on the server.' : !st.connected ? 'Not connected.' : st.chargesEnabled ? 'Accepting cards.' : 'Connected; Stripe onboarding not finished.';
  $('buyCard').hidden = !st.chargesEnabled;
};
cards();
const cardSession = new URLSearchParams(location.search).get('card_session');
if (cardSession) finishCard(cardSession).catch(e => say(String(e?.message ?? e), false));
else if (new URLSearchParams(location.search).has('card_cancelled')) {
  localStorage.removeItem('cardPending');
  history.replaceState(null, '', '/');
  say('Card payment cancelled. Nothing was charged.', false);
}
