// Card payments to sellers through Stripe Connect. holohub is the platform; each seller has their own Stripe account
// and every card charge is a direct charge on it, so refunds, disputes and payouts are the seller's, in Stripe's
// own dashboard. This server holds the platform's one Stripe secret. It holds no funds and never sees a card: the
// buyer types it into Stripe's hosted Checkout page.
// A seller is named by their Prism ID. Onboarding needs a signed proof from that Prism ID, so nobody can connect
// a Stripe account in someone else's name. A Checkout Session carries the payer's request κ as its
// client_reference_id, so a seller can check that a paid session pays for exactly the request it was sent.
import { STRIPE_API } from './onramp.mjs';

/** Card amounts are whole US cents; offer prices are USDC base units (6 decimals), counted 1 USDC = 1 USD. */
export const centsOf = price => (Number.isSafeInteger(price) && price % 10_000 === 0 ? price / 10_000 : null);
export const MINIMUM_CENTS = 50; // Stripe's smallest US card charge
// Stripe refuses POST /v1/accounts for new Connect platforms: sellers are made and onboarded through Accounts v2,
// while reading an account and charging on it stay on v1, which accepts v2 accounts.
export const STRIPE_VERSION = '2026-11-18.endive';

const refuse = (status, refused) => ({ status, value: { refused } });

/**
 * @param secretKey     the platform's Stripe secret key (sk_test_… for tests)
 * @param store         { get(prism) => accountId?, set(prism, accountId) }: which Stripe account each seller connected
 * @param verifySeller  async (proof) => prism or null: checks the seller's signed proof of their Prism ID
 */
export function createConnect({ secretKey, store, verifySeller, fetch: send = fetch, stripe = STRIPE_API }) {
  const call = async (method, path, { form, account } = {}) => {
    const headers = { authorization: 'Basic ' + btoa(`${secretKey}:`) };
    if (form) headers['content-type'] = 'application/x-www-form-urlencoded';
    if (account) headers['stripe-account'] = account;
    const r = await send(`${stripe}${path}`, { method, headers, body: form?.toString() });
    return { status: r.status, value: await r.json().catch(() => ({})) };
  };
  const v2 = async (path, body) => {
    const r = await send(`${stripe}${path}`, { method: 'POST', body: JSON.stringify(body),
      headers: { authorization: `Bearer ${secretKey}`, 'stripe-version': STRIPE_VERSION, 'content-type': 'application/json' } });
    return { status: r.status, value: await r.json().catch(() => ({})) };
  };
  // v2 needs the seller's country before it can take cards; a new seller starts in the platform's own country,
  // and Stripe's onboarding is where they confirm their business details.
  let platformCountry;
  const country = async () => {
    if (!platformCountry) { const p = await call('GET', '/v1/account'); if (p.status === 200 && p.value.country) platformCountry = p.value.country.toLowerCase(); }
    return platformCountry;
  };
  const stripeRefusal = r => refuse(r.status === 200 ? 502 : r.status, `stripe: ${r.value?.error?.code ?? r.value?.error?.type ?? r.status}`);
  const ready = () => Boolean(secretKey);

  return {
    ready,

    /** A seller's link into Stripe's own onboarding. The account is made once per Prism ID and kept. */
    async onboard({ proof, returnUrl, refreshUrl }) {
      if (!ready()) return refuse(503, 'stripe: not set up');
      const prism = await verifySeller(proof).catch(() => null);
      if (!prism) return refuse(401, 'seller unverified');
      let account = await store.get(prism);
      if (!account) {
        const at = await country();
        if (!at) return refuse(502, 'stripe: platform country unknown');
        const made = await v2('/v2/core/accounts', {
          dashboard: 'full', identity: { country: at }, metadata: { prism },
          configuration: { merchant: { capabilities: { card_payments: { requested: true } } } },
          defaults: { responsibilities: { fees_collector: 'stripe', losses_collector: 'stripe' } },
        });
        if (made.status !== 200 || !made.value.id) return stripeRefusal(made);
        account = made.value.id;
        await store.set(prism, account);
      }
      const link = await v2('/v2/core/account_links', { account, use_case: { type: 'account_onboarding', account_onboarding: { return_url: returnUrl, refresh_url: refreshUrl } } });
      if (link.status !== 200 || !link.value.url) return stripeRefusal(link);
      return { status: 200, value: { url: link.value.url } };
    },

    /** Whether a seller can take cards now. */
    async status(prism) {
      if (!ready()) return { status: 200, value: { connected: false, chargesEnabled: false, ready: false } };
      const account = await store.get(prism);
      if (!account) return { status: 200, value: { connected: false, chargesEnabled: false, ready: true } };
      const r = await call('GET', `/v1/accounts/${account}`);
      if (r.status !== 200) return stripeRefusal(r);
      return { status: 200, value: { connected: true, chargesEnabled: r.value.charges_enabled === true, detailsSubmitted: r.value.details_submitted === true, ready: true } };
    },

    /** A Checkout Session on the seller's own account, for one request κ. */
    async checkout({ seller, requestKappa, resource, price, successUrl, cancelUrl }) {
      if (!ready()) return refuse(503, 'stripe: not set up');
      const cents = centsOf(price);
      if (cents === null || !/^blake3:[0-9a-f]{64}$/.test(requestKappa ?? '')) return refuse(400, 'bad request');
      if (cents < MINIMUM_CENTS) return refuse(400, 'card: below minimum');
      const account = await store.get(seller);
      if (!account) return refuse(409, 'card: seller does not accept cards');
      const acct = await call('GET', `/v1/accounts/${account}`);
      if (acct.status !== 200) return stripeRefusal(acct);
      if (acct.value.charges_enabled !== true) return refuse(409, 'card: seller does not accept cards');
      const form = new URLSearchParams({
        mode: 'payment', client_reference_id: requestKappa, 'metadata[request]': requestKappa,
        'line_items[0][quantity]': '1', 'line_items[0][price_data][currency]': 'usd', 'line_items[0][price_data][unit_amount]': String(cents),
        'line_items[0][price_data][product_data][name]': `κ-named file ${resource.slice(0, 19)}…`,
        success_url: successUrl, cancel_url: cancelUrl,
      });
      const r = await call('POST', '/v1/checkout/sessions', { form, account });
      if (r.status !== 200 || !r.value.url) return stripeRefusal(r);
      return { status: 200, value: { id: r.value.id, url: r.value.url } };
    },

    /** What a Checkout Session on the seller's account says was paid, and for which request. */
    async paid(seller, sessionId) {
      if (!ready()) return null;
      const account = await store.get(seller);
      if (!account || !/^cs_[A-Za-z0-9_]+$/.test(sessionId ?? '')) return null;
      const r = await call('GET', `/v1/checkout/sessions/${sessionId}`, { account });
      if (r.status !== 200) return null;
      return { paid: r.value.payment_status === 'paid', request: r.value.client_reference_id, cents: r.value.amount_total, currency: r.value.currency, payment: r.value.payment_intent };
    },
  };
}
