// A test seller for stage 1: one κ-named file behind x402 v2 (HTTP transport, `exact` scheme, USDC on Base
// Sepolia). Its signed offer travels in PAYMENT-REQUIRED's extensions; the payer's signed request travels in
// PAYMENT-SIGNATURE's. Whether the request fits the offer is the rules app's answer, not this file's: the seller
// asks the same proved question as the payer, with no spending limits of its own. Settlement is the facilitator's.
import { unwrap } from '../../shell/kappa-blocks.mjs';
import { kappa as kappaOf } from '../../shell/hash.mjs';
import { offer as makeOffer, receipt as makeReceipt, block, sign, KIND, BASE_SEPOLIA, USDC_BASE_SEPOLIA } from '../host/objects.mjs';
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
 * @param clock     () => milliseconds
 */
export async function createSeller({ pid, session, app, file, payTo, price, facilitator, clock = Date.now, ttl = 600 }) {
  const resource = kappaOf(file);
  const now0 = Math.floor(clock() / 1000);
  const offered = makeOffer({ seller: session.prism, payTo, price, validUntil: now0 + ttl, resource });
  const offerEnvelope = await sign(pid, session, KIND.offer, offered.kappa, AUDIENCE, clock());
  const offerFields = unwrap(offered.bytes);
  const requirements = { scheme: 'exact', network: BASE_SEPOLIA, amount: String(price), asset: USDC_BASE_SEPOLIA, payTo: offerFields.payTo,
    maxTimeoutSeconds: 300, extra: { name: 'USDC', version: '2' } };
  const sellerRecords = [...session.log.values()];

  const paymentRequired = (url, error) => ({ status: 402, headers: { 'PAYMENT-REQUIRED': b64({
    x402Version: 2, error, resource: { url, description: 'A κ-named file', mimeType: 'application/octet-stream' }, accepts: [requirements],
    extensions: { [KIND.offer]: { block: Buffer.from(offered.bytes).toString('base64'), envelope: offerEnvelope, records: sellerRecords } },
  }) }, body: '' });

  /** One request: { url, headers } in, { status, headers, body } out. */
  async function handle({ url, headers }) {
    if (url !== `/blocks/${resource}`) return { status: 404, headers: {}, body: '' };
    const signature = headers['payment-signature'];
    if (!signature) return paymentRequired(url, 'PAYMENT-SIGNATURE header is required');
    let payload, sent;
    try { payload = unb64(signature); sent = payload.extensions?.[KIND.request]; } catch { return { status: 400, headers: {}, body: 'malformed payment' }; }
    if (!sent || JSON.stringify(payload.accepted) !== JSON.stringify(requirements)) return paymentRequired(url, 'payment does not accept this offer');

    const requestBytes = new Uint8Array(Buffer.from(sent.block, 'base64'));
    const requestKappa = kappaOf(requestBytes);
    let fields;
    try { fields = unwrap(requestBytes); } catch { return paymentRequired(url, 'request block does not decode'); }
    const envelope = sent.envelope;
    let signed = false;
    try {
      const payerLog = await pid.logFromRecords(sent.records);
      const checked = await pid.verifyAction(envelope.body.prism, payerLog, envelope, { audience: session.prism, now: clock() });
      signed = checked.allowed && envelope.body.action === KIND.request && envelope.body.payload?.kappa === requestKappa;
    } catch { signed = false; }

    const auth = payload.payload?.authorization ?? {};
    let asked;
    try { asked = question({
      signed: { offer: true, request: signed },
      policy: { perPayment: MAX, perDay: MAX, perSeller: MAX, askAbove: MAX, active: true },
      spent: { today: 0, seller: 0 }, now: Math.floor(clock() / 1000),
      offer: { seller: offerFields.seller, payTo: offerFields.payTo, price: offerFields.price, validUntil: offerFields.validUntil }, offerKappa: offered.kappa,
      request: { offer: fields.offer, service: fields.service, payer: fields.payer, amount: fields.amount, expires: fields.expires }, requestKappa,
      authorization: { to: auth.to, value: Number(auth.value), nonce: auth.nonce, validBefore: Number(auth.validBefore) },
    }); } catch { asked = null; }
    // A request the host cannot lay out is refused before the app is asked.
    const answer = asked ? await ask(app, asked) : 'refuse: malformed';
    if (answer !== 'pay') return paymentRequired(url, answer);

    const body = { x402Version: 2, paymentPayload: payload, paymentRequirements: requirements };
    const verified = await facilitator('/verify', body);
    if (!verified?.isValid) return paymentRequired(url, `refused by facilitator: ${verified?.invalidReason ?? 'no answer'}`);
    const settled = await facilitator('/settle', body);
    if (!settled?.success) return { status: 402, headers: { 'PAYMENT-RESPONSE': b64(settled ?? { success: false }) }, body: '' };

    const made = makeReceipt({ request: requestKappa, offer: offered.kappa, service: fields.service, result: resource,
      seller: session.prism, amount: fields.amount, transaction: settled.transaction });
    const receiptEnvelope = await sign(pid, session, KIND.receipt, made.kappa, envelope.body.prism, clock());
    return { status: 200, body: file, headers: {
      'PAYMENT-RESPONSE': b64(settled),
      'HOLOGRAM-RECEIPT': b64({ block: Buffer.from(made.bytes).toString('base64'), envelope: receiptEnvelope, records: [...session.log.values()] }),
    } };
  }
  return { handle, resource, offer: offered, requirements };
}

export { block };
