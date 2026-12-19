// A test seller for stage 1: one κ-named file behind x402 v2 (HTTP transport, `exact` scheme, USDC on Base
// Sepolia). Its signed offer travels in PAYMENT-REQUIRED's extensions; the payer's signed request travels in
// PAYMENT-SIGNATURE's. Whether the request fits the offer is the rules app's answer, not this file's: the seller
// asks the same proved question as the payer, with no spending limits of its own. Settlement is the facilitator's.
import { unwrap } from '../../../hosts/web/kappa-blocks.mjs';
import { kappa as kappaOf } from '../../../hosts/web/hash.mjs';
import { offer as makeOffer, receipt as makeReceipt, block, sign, envelopeObject, nonceOf, KIND, BASE_SEPOLIA, USDC_BASE_SEPOLIA } from '../host/objects.mjs';
import { question, cardQuestion, callQuestion, voucherQuestion, billingQuestion, closeQuestion, ask } from '../host/question.mjs';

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
 * @param serve     optional async (body bytes) => reply bytes: sells one call per payment instead of one file. The
 *                  request must name the body it pays for (request.service = κ of the body), so a payment for one
 *                  call never pays for another; the receipt's result is the κ of the reply.
 * @param name      what the offer is for, in words
 * @param deposit   optional, with `serve`: also sell a payment session. One deposit of this many base units settles on
 *                  chain once; then each call is paid by a voucher, a running total the payer signs on its device, and
 *                  checked with the rules app's voucher rules (SES-01..04). No chain and no Privy per call.
 * @param store     optional { load() => object, save(object) }: where open sessions live, so a restart forgets none
 * @param refund    optional async (address, amount) => { transaction }: returns a closed session's unspent rest
 */
export async function createSeller({ pid, session, app, file, payTo, price, facilitator, card, serve, name = 'A κ-named file', clock = Date.now, ttl = 600, deposit, shared, terms, store, refund }) {
  const named = terms ?? (serve ? `service:${name}:${session.prism}` : null);
  const resource = kappaOf(named === null ? file : new TextEncoder().encode(named));
  const now0 = Math.floor(clock() / 1000);
  const offered = makeOffer({ seller: session.prism, payTo, price, validUntil: now0 + ttl, resource });
  const offerEnvelope = await sign(pid, session, KIND.offer, offered.kappa, AUDIENCE, clock());
  const offerFields = unwrap(offered.bytes);
  const requirements = { scheme: 'exact', network: BASE_SEPOLIA, amount: String(price), asset: USDC_BASE_SEPOLIA, payTo: offerFields.payTo,
    maxTimeoutSeconds: 300, extra: { name: 'USDC', version: '2' } };
  // A Prism ID log travels as an object named by its own root (logRoot), uploaded once and kept by that name, so
  // headers carry only the root. The root inside a signed payload names exactly which records were in force.
  const records = shared?.records ?? new Map();
  records.set(await pid.logRoot(session.log), [...session.log.values()]);
  // Signature envelopes are objects named by their BLAKE3 κ, kept here and checked against that name on the way in.
  const objects = shared?.objects ?? new Map();
  const keep = envelope => { const o = envelopeObject(envelope); objects.set(o.kappa, o.bytes); return o.kappa; };
  const offerSignature = keep(offerEnvelope);

  // A session's terms are text whose κ is the deposit offer's resource, so the payer checks the unit price and deposit
  // against the seller's signed offer without trusting this header.
  const sessions = new Map(Object.entries(store?.load() ?? {}));
  // A stored session carries the payer's Prism ID records, so its vouchers and its close still check after a restart.
  for (const s of sessions.values()) if (s.log) records.set(s.log[0], s.log[1]);
  const saveSessions = () => store?.save(Object.fromEntries(sessions));
  const sessionTerms = deposit ? `session:${price}:${deposit}:${session.prism}` : null;
  const depositSeller = deposit ? await createSeller({ pid, session, app, payTo, price: deposit, facilitator, clock, ttl, name: `${name} · session of ${deposit / price} calls`,
    shared: { records, objects }, terms: sessionTerms,
    serve: async (body, paid) => { sessions.set(paid.requestKappa, { payer: paid.payer, address: paid.address, deposit, unit: price, last: 0, log: [paid.log, records.get(paid.log)] }); saveSessions(); return new TextEncoder().encode(paid.requestKappa); } }) : null;
  const sessionOffer = depositSeller && { terms: sessionTerms, url: `/blocks/${depositSeller.resource}`, ...depositSeller.offerSent };

  const paymentRequired = (url, error) => ({ status: 402, headers: { 'PAYMENT-REQUIRED': b64({
    x402Version: 2, error, resource: { url, description: name, mimeType: 'application/octet-stream' }, accepts: [requirements],
    extensions: { [KIND.offer]: { block: Buffer.from(offered.bytes).toString('base64'), signature: offerSignature, log: offerEnvelope.body.payload.log },
      ...(sessionOffer ? { [KIND.session]: sessionOffer } : {}) },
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
    if (depositSeller && url === `/blocks/${depositSeller.resource}`) return depositSeller.handle({ method, url, headers, body: sentBody });
    if (url !== `/blocks/${resource}`) return { status: 404, headers: {}, body: '' };
    if (serve && method !== 'POST') return { status: 405, headers: {}, body: 'POST the call' };
    const called = serve ? (sentBody ?? new Uint8Array()) : null;
    if (depositSeller && headers['hologram-close']) return close(headers['hologram-close']);
    if (depositSeller && headers['hologram-voucher']) return payByVoucher(url, headers['hologram-voucher'], called);
    const cardHeader = headers['hologram-card'];
    if (cardHeader && card) return payByCard(url, cardHeader, called);
    const signature = headers['payment-signature'];
    if (!signature) return paymentRequired(url, 'PAYMENT-SIGNATURE header is required');
    let payload, sent;
    try { payload = unb64(signature); sent = payload.extensions?.[KIND.request]; } catch { return { status: 400, headers: {}, body: 'malformed payment' }; }
    if (!sent || JSON.stringify(payload.accepted) !== JSON.stringify(requirements)) return paymentRequired(url, 'payment does not accept this offer');
    const r = await checkRequest(sent, called);
    if (r.refused) return paymentRequired(url, r.refused);
    const auth = payload.payload?.authorization ?? {};
    const answer = await decide(r, { to: auth.to, value: Number(auth.value), nonce: auth.nonce, validBefore: Number(auth.validBefore) });
    if (answer !== 'pay') return paymentRequired(url, answer);

    const body = { x402Version: 2, paymentPayload: payload, paymentRequirements: requirements };
    const verified = await facilitator('/verify', body);
    if (!verified?.isValid) return paymentRequired(url, `refused by facilitator: ${verified?.invalidReason ?? 'no answer'}`);
    const settled = await facilitator('/settle', body);
    if (!settled?.success) return { status: 402, headers: { 'PAYMENT-RESPONSE': b64(settled ?? { success: false }) }, body: '' };
    return deliver(r, settled.transaction, { name: 'PAYMENT-RESPONSE', value: settled }, called);
  }

  /** The payer's request block and its signed envelope, checked the same way for USDC and for cards. */
  async function checkRequest(sent, called) {
    const requestBytes = new Uint8Array(Buffer.from(String(sent.block ?? ''), 'base64'));
    const requestKappa = kappaOf(requestBytes);
    let fields;
    try { fields = unwrap(requestBytes); } catch { return { refused: 'request block does not decode' }; }
    if (called) {
      let verdict;
      try { verdict = await ask(app, callQuestion({ service: fields.service, called: kappaOf(called) })); } catch { verdict = 'refuse: malformed'; }
      if (verdict !== 'call: serve') return { refused: verdict };
    }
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
  async function deliver({ requestKappa, fields, envelope }, transaction, response, called) {
    const reply = called ? await serve(called, { requestKappa, payer: envelope.body.prism, address: fields.payer, amount: fields.amount, log: envelope.body.payload.log }) : file;
    const made = makeReceipt({ request: requestKappa, offer: offered.kappa, service: fields.service, result: kappaOf(reply),
      seller: session.prism, amount: fields.amount, transaction });
    const receiptEnvelope = await sign(pid, session, KIND.receipt, made.kappa, envelope.body.prism, clock());
    return { status: 200, body: reply, headers: {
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
  async function payByCard(url, header, called) {
    let sent;
    try { sent = unb64(header); } catch { return { status: 400, headers: {}, body: 'malformed payment' }; }
    const r = await checkRequest(sent?.request ?? {}, called);
    if (r.refused) return paymentRequired(url, r.refused);
    const answer = await decide(r, { to: offerFields.payTo, value: offerFields.price, nonce: nonceOf(r.requestKappa), validBefore: r.fields.expires });
    if (answer !== 'pay') return paymentRequired(url, answer);
    // What Stripe reports goes to the rules app as facts; whether it delivers is the app's answer (CRD-01..04).
    const sessionId = String(sent.session ?? '');
    const charged = await card(sessionId).catch(() => null);
    const verdict = await ask(app, cardQuestion({ known: Boolean(charged), paid: charged?.paid === true, used: usedSessions.has(sessionId),
      sessionRequest: charged?.request, requestKappa: r.requestKappa, currency: charged?.currency, cents: charged?.cents, price: offerFields.price }));
    if (verdict !== 'card: deliver') return paymentRequired(url, verdict);
    usedSessions.add(sessionId);
    return deliver(r, `stripe:${charged.payment}`, { name: 'HOLOGRAM-CARD-RESPONSE', value: { success: true, payment: charged.payment } }, called);
  }
  /**
   * The session rail. HOLOGRAM-VOUCHER carries { session, cumulative, call, envelope }: the payer's signed running total
   * for the session its deposit opened, naming the call it pays for. The rules app answers whether it covers this call.
   */
  async function payByVoucher(url, header, called) {
    let sent;
    try { sent = unb64(header); } catch { return { status: 400, headers: {}, body: 'malformed voucher' }; }
    const open = sessions.get(String(sent.session));
    const made = block({ kind: KIND.voucher, session: String(sent.session), cumulative: Number(sent.cumulative), call: String(sent.call) });
    let signed = false;
    try {
      const e = sent.envelope, held = records.get(e?.body?.payload?.log);
      if (open && held && e.body.prism === open.payer) {
        const checked = await pid.verifyAction(e.body.prism, await pid.logFromRecords(held), e, { audience: session.prism, now: clock() });
        signed = checked.allowed && e.body.action === KIND.voucher && e.body.payload.kappa === made.kappa;
      }
    } catch { signed = false; }
    const fits = await ask(app, callQuestion({ service: String(sent.call), called: kappaOf(called) })).catch(() => 'refuse: malformed');
    if (fits !== 'call: serve') return paymentRequired(url, fits);
    const verdict = await ask(app, voucherQuestion({ known: Boolean(open), signed, cumulative: Number(sent.cumulative), previous: open?.last ?? 0, deposit: open?.deposit ?? 0, unit: price }));
    if (verdict !== 'voucher: accept') return paymentRequired(url, verdict);
    // Zero completion: the running total moves only once the call has completed. A call that fails costs nothing, and the
    // payer's next voucher repeats the same total.
    let served;
    try {
      served = await deliver({ requestKappa: made.kappa, fields: { service: String(sent.call), amount: price }, envelope: sent.envelope },
      `session:${sent.session}:${sent.cumulative}`, { name: 'HOLOGRAM-VOUCHER-RESPONSE', value: { success: true, cumulative: Number(sent.cumulative), deposit: open.deposit } }, called);
    } catch {
      const bill = await ask(app, billingQuestion({ completed: false, price }));
      return { status: 502, headers: { 'HOLOGRAM-BILL': bill }, body: `call failed: ${bill}` };
    }
    if ((await ask(app, billingQuestion({ completed: true, price }))) === 'bill: the price') { open.last = Number(sent.cumulative); saveSessions(); }
    return served;
  }
  /**
   * HOLOGRAM-CLOSE carries { session, last, envelope }: the payer's signed word that the session ends at running total
   * `last`. The rules app answers whether the refund is exactly the unspent rest; only then is it paid and the session
   * forgotten. A close at a total below what was served is refused by the same rule, since the refund would be too large.
   */
  async function close(header) {
    let sent;
    try { sent = unb64(header); } catch { return { status: 400, headers: {}, body: 'malformed close' }; }
    const open = sessions.get(String(sent.session));
    const made = block({ kind: KIND.close, session: String(sent.session), last: Number(sent.last) });
    let signed = false;
    try {
      const e = sent.envelope, held = records.get(e?.body?.payload?.log);
      if (open && held && e.body.prism === open.payer) {
        const checked = await pid.verifyAction(e.body.prism, await pid.logFromRecords(held), e, { audience: session.prism, now: clock() });
        signed = checked.allowed && e.body.action === KIND.close && e.body.payload.kappa === made.kappa;
      }
    } catch { signed = false; }
    const owed = open && open.last <= open.deposit ? open.deposit - open.last : 0;
    const verdict = await ask(app, closeQuestion({ known: Boolean(open), signed: signed && Number(sent.last) === open.last, last: open?.last ?? 0, deposit: open?.deposit ?? 0, refund: owed }));
    if (verdict !== 'close: refund') return { status: 409, headers: { 'HOLOGRAM-CLOSE-RESPONSE': verdict }, body: verdict };
    const paid = owed > 0 ? await refund(open.address, owed) : { transaction: '' };
    sessions.delete(String(sent.session)); saveSessions();
    return { status: 200, headers: { 'HOLOGRAM-CLOSE-RESPONSE': verdict, 'content-type': 'application/json' },
      body: new TextEncoder().encode(JSON.stringify({ refund: owed, transaction: paid.transaction, spent: open.last, deposit: open.deposit })) };
  }
  const offerSent = { block: Buffer.from(offered.bytes).toString('base64'), signature: offerSignature, log: offerEnvelope.body.payload.log };
  return { handle, resource, offer: offered, requirements, offerSent, sessions };
}

export { block };
