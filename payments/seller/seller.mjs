// A test seller for stage 1: one κ-named file behind x402 v2 (HTTP transport, `exact` scheme, USDC on Base
// Sepolia). Its signed offer travels in PAYMENT-REQUIRED's extensions; the payer's signed request travels in
// PAYMENT-SIGNATURE's. Whether the request fits the offer is the rules app's answer, not this file's: the seller
// asks the same proved question as the payer, with no spending limits of its own. Settlement is the facilitator's.
import { unwrap } from '../../shell/kappa-blocks.mjs';
import { kappa as kappaOf } from '../../shell/hash.mjs';
import { offer as makeOffer, receipt as makeReceipt, block, sign, envelopeObject, nonceOf, KIND, BASE_SEPOLIA, USDC_BASE_SEPOLIA } from '../host/objects.mjs';
import { centsOf } from '../stripe/connect.mjs';
import { question, ask } from '../host/question.mjs';

const b64 = v => Buffer.from(JSON.stringify(v)).toString('base64');
const unb64 = s => JSON.parse(Buffer.from(String(s), 'base64').toString('utf8'));
const MAX = 2 ** 53 - 1; // the seller sets no spending limits; the payer's own policy sets them
const AUDIENCE = 'holohub.payments';

/**
 * @param pid       Prism ID module (Hologram's prism-id.mjs)
 * @param session   the seller's Prism ID session
 * @param app       the loaded rules app (prism-code load)
 * @param file      the bytes sold
 * @param payTo     the seller's USDC address on Base Sepolia
 * @param price     USDC base units (6 decimals)
 * @param facilitator  async (path, body) => JSON, for '/verify' and '/settle'
 * @param card      optional async (sessionId) => { paid, request, cents, currency, payment } or null: the seller's
 *                  Stripe Checkout Session as Stripe reports it (stripe/connect.mjs paid). Without it, no cards.
 * @param clock     () => milliseconds
 */
export async function createSeller({ pid, session, app, file, payTo, price, facilitator, card, clock = Date.now, ttl = 600 }) {
  const resource = kappaOf(file);
  const now0 = Math.floor(clock() / 1000);
  const offered = makeOffer({ seller: session.prism, payTo, price, validUntil: now0 + ttl, resource });
  const offerEnvelope = await sign(pid, session, KIND.offer, offered.kappa, AUDIENCE, clock());
  const offerFields = unwrap(offered.bytes);
  const requirements = { scheme: 'exact', network: BASE_SEPOLIA, amount: String(price), asset: USDC_BASE_SEPOLIA, payTo: offerFields.payTo,
    maxTimeoutSeconds: 300, extra: { name: 'USDC', version: '2' } };
  // A Prism ID log travels as an object named by its own root (logRoot), uploaded once and kept by that name, so
  // headers carry only the root. The root inside a signed payload names exactly which records were in force.
  const records = new Map([[await pid.logRoot(session.log), [...session.log.values()]]]);
  // Signature envelopes are objects named by their BLAKE3 κ, kept here and checked against that name on the way in.
  const objects = new Map();
  const keep = envelope => { const o = envelopeObject(envelope); objects.set(o.kappa, o.bytes); return o.kappa; };
  const offerSignature = keep(offerEnvelope);

  const paymentRequired = (url, error) => ({ status: 402, headers: { 'PAYMENT-REQUIRED': b64({
    x402Version: 2, error, resource: { url, description: 'A κ-named file', mimeType: 'application/octet-stream' }, accepts: [requirements],
    extensions: { [KIND.offer]: { block: Buffer.from(offered.bytes).toString('base64'), signature: offerSignature, log: offerEnvelope.body.payload.log } },
  }) }, body: '' });

  /** One request: { method, url, headers, body } in, { status, headers, body } out. */
  async function handle({ method = 'GET', url, headers, body: sentBody }) {
    const root = url.startsWith('/records/') ? url.slice('/records/'.length) : null;
    if (root && method === 'GET') return records.has(root) ? { status: 200, headers: { 'content-type': 'application/json' }, body: JSON.stringify(records.get(root)) } : { status: 404, headers: {}, body: '' };
    if (root && method === 'PUT') {
      try {
        const list = JSON.parse(new TextDecoder().decode(sentBody));
        if (await pid.logRoot(await pid.logFromRecords(list)) !== root) return { status: 409, headers: {}, body: 'records do not have this root' };
        records.set(root, list);
        return { status: 201, headers: {}, body: '' };
      } catch { return { status: 400, headers: {}, body: 'not a record set' }; }
    }
    const named = url.startsWith('/objects/') ? url.slice('/objects/'.length) : null;
    if (named && method === 'GET') return objects.has(named) ? { status: 200, headers: { 'content-type': 'application/json' }, body: objects.get(named) } : { status: 404, headers: {}, body: '' };
    if (named && method === 'PUT') {
      if (kappaOf(sentBody ?? new Uint8Array()) !== named) return { status: 409, headers: {}, body: 'bytes do not have this κ' };
      objects.set(named, sentBody);
      return { status: 201, headers: {}, body: '' };
    }
    if (url !== `/blocks/${resource}`) return { status: 404, headers: {}, body: '' };
    const cardHeader = headers['hologram-card'];
    if (cardHeader && card) return payByCard(url, cardHeader);
    const signature = headers['payment-signature'];
    if (!signature) return paymentRequired(url, 'PAYMENT-SIGNATURE header is required');
    let payload, sent;
    try { payload = unb64(signature); sent = payload.extensions?.[KIND.request]; } catch { return { status: 400, headers: {}, body: 'malformed payment' }; }
    if (!sent || JSON.stringify(payload.accepted) !== JSON.stringify(requirements)) return paymentRequired(url, 'payment does not accept this offer');
    const r = await checkRequest(sent);
    if (r.refused) return paymentRequired(url, r.refused);
    const auth = payload.payload?.authorization ?? {};
    const answer = await decide(r, { to: auth.to, value: Number(auth.value), nonce: auth.nonce, validBefore: Number(auth.validBefore) });
    if (answer !== 'pay') return paymentRequired(url, answer);

    const body = { x402Version: 2, paymentPayload: payload, paymentRequirements: requirements };
    const verified = await facilitator('/verify', body);
    if (!verified?.isValid) return paymentRequired(url, `refused by facilitator: ${verified?.invalidReason ?? 'no answer'}`);
    const settled = await facilitator('/settle', body);
    if (!settled?.success) return { status: 402, headers: { 'PAYMENT-RESPONSE': b64(settled ?? { success: false }) }, body: '' };
    return deliver(r, settled.transaction, { name: 'PAYMENT-RESPONSE', value: settled });
  }

  /** The payer's request block and its signed envelope, checked the same way for USDC and for cards. */
  async function checkRequest(sent) {
    const requestBytes = new Uint8Array(Buffer.from(String(sent.block ?? ''), 'base64'));
    const requestKappa = kappaOf(requestBytes);
    let fields;
    try { fields = unwrap(requestBytes); } catch { return { refused: 'request block does not decode' }; }
    const envelopeBytes = objects.get(sent.signature);
    if (!envelopeBytes) return { refused: 'refuse: signature unknown' };
    let envelope;
    try { envelope = JSON.parse(new TextDecoder().decode(envelopeBytes)); } catch { return { refused: 'refuse: signature unknown' }; }
    let signed = false;
    try {
      const held = records.get(envelope?.body?.payload?.log);
      if (!held) return { refused: 'refuse: records unknown' };
      const payerLog = await pid.logFromRecords(held);
      // A request is signed once and stands until the expiry written inside it (the rules app refuses it after
      // that): a card payment spends minutes on Stripe's page, far past Prism ID's 60-second action window.
      const window = Math.max(60_000, Number(fields.expires) * 1000 - Number(envelope.body.at));
      const checked = await pid.verifyAction(envelope.body.prism, payerLog, envelope, { audience: session.prism, now: clock(), window });
      signed = checked.allowed && envelope.body.action === KIND.request && envelope.body.payload?.kappa === requestKappa;
    } catch { signed = false; }
    return { requestKappa, fields, envelope, signed };
  }

  /** The proved question with the seller's side filled in: no spending limits of its own. */
  async function decide({ requestKappa, fields, signed }, authorization) {
    let asked;
    try { asked = question({
      signed: { offer: true, request: signed },
      policy: { perPayment: MAX, perDay: MAX, perSeller: MAX, askAbove: MAX, active: true },
      spent: { today: 0, seller: 0 }, now: Math.floor(clock() / 1000),
      offer: { seller: offerFields.seller, payTo: offerFields.payTo, price: offerFields.price, validUntil: offerFields.validUntil }, offerKappa: offered.kappa,
      request: { offer: fields.offer, service: fields.service, payer: fields.payer, amount: fields.amount, expires: fields.expires }, requestKappa,
      authorization,
    }); } catch { asked = null; }
    // A request the host cannot lay out is refused before the app is asked.
    return asked ? ask(app, asked) : 'refuse: malformed';
  }

  /** The file, with a receipt signed to the payer that names the request and how it was paid. */
  async function deliver({ requestKappa, fields, envelope }, transaction, response) {
    const made = makeReceipt({ request: requestKappa, offer: offered.kappa, service: fields.service, result: resource,
      seller: session.prism, amount: fields.amount, transaction });
    const receiptEnvelope = await sign(pid, session, KIND.receipt, made.kappa, envelope.body.prism, clock());
    return { status: 200, body: file, headers: {
      [response.name]: b64(response.value),
      'HOLOGRAM-RECEIPT': b64({ block: Buffer.from(made.bytes).toString('base64'), signature: keep(receiptEnvelope), log: receiptEnvelope.body.payload.log }),
    } };
  }

  /**
   * The card rail. HOLOGRAM-CARD carries { session, request: { block, signature } }. The request is checked and
   * decided exactly as for USDC, with the card charge standing in for the transfer authorization: it pays this
   * seller the offer's price for this request. The file goes out only when Stripe reports the session paid, in US
   * dollars, for exactly that amount and exactly this request κ.
   */
  // Each paid Checkout Session delivers once, as a USDC authorization does once its nonce is spent on chain:
  // otherwise one charge would serve the file again to anyone holding the header until the request expires.
  const usedSessions = new Set();
  async function payByCard(url, header) {
    let sent;
    try { sent = unb64(header); } catch { return { status: 400, headers: {}, body: 'malformed payment' }; }
    const r = await checkRequest(sent?.request ?? {});
    if (r.refused) return paymentRequired(url, r.refused);
    const answer = await decide(r, { to: offerFields.payTo, value: offerFields.price, nonce: nonceOf(r.requestKappa), validBefore: r.fields.expires });
    if (answer !== 'pay') return paymentRequired(url, answer);
    const charged = await card(String(sent.session ?? '')).catch(() => null);
    if (!charged) return paymentRequired(url, 'card: session unknown');
    if (!charged.paid) return paymentRequired(url, 'card: not paid');
    if (charged.request !== r.requestKappa) return paymentRequired(url, 'card: paid for another request');
    if (charged.currency !== 'usd' || charged.cents !== centsOf(offerFields.price)) return paymentRequired(url, 'card: amount does not match the offer');
    if (usedSessions.has(String(sent.session))) return paymentRequired(url, 'card: session already used');
    usedSessions.add(String(sent.session));
    return deliver(r, `stripe:${charged.payment}`, { name: 'HOLOGRAM-CARD-RESPONSE', value: { success: true, payment: charged.payment } });
  }
  return { handle, resource, offer: offered, requirements };
}

export { block };
