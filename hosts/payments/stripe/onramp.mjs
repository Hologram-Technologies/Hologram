// Card top-ups: Stripe's onramp sells USDC on Base by card straight into the person's own Privy wallet.
// Stripe is the merchant of record and runs identity, sanctions, fraud and disputes; holohub holds no funds and sees no
// card. This server holds the one Stripe secret and does one thing: open a session locked to a wallet of our Privy app.
// The address comes from Privy, never from the page, so a session can only fill a wallet that exists in our app.
import { PRIVY_API } from '../privy/authorize.mjs';

export const STRIPE_API = 'https://api.stripe.com';

/** Form body for POST /v1/crypto/onramp_sessions: USDC on Base only, address locked, amount optional. */
export function sessionForm({ address, ip, amount }) {
  const f = new URLSearchParams();
  f.set('wallet_addresses[ethereum]', address);
  f.set('lock_wallet_address', 'true');
  f.append('destination_networks[]', 'base');
  f.append('destination_currencies[]', 'usdc');
  f.set('destination_network', 'base');
  f.set('destination_currency', 'usdc');
  if (amount) f.set('source_amount', amount);
  if (ip) f.set('customer_ip_address', ip);
  return f;
}

const refuse = (status, refused) => ({ status, value: { refused } });

/**
 * The onramp server. handle({ walletId, amount, ip }) answers { status, value }: 200 { clientSecret }, or a typed
 * refusal: 'stripe: not set up' (no key), 'bad request', 'wallet unknown', or 'stripe: <Stripe's error code>'.
 */
export function createOnramp({ secretKey, publishableKey, appId, appSecret, fetch: send = fetch, stripe = STRIPE_API, privy = PRIVY_API }) {
  const privyAuth = 'Basic ' + btoa(`${appId}:${appSecret}`);
  return {
    config: () => ({ ready: Boolean(secretKey && publishableKey), publishableKey: publishableKey ?? null }),
    async handle({ walletId, amount, ip }) {
      if (!secretKey || !publishableKey) return refuse(503, 'stripe: not set up');
      if (typeof walletId !== 'string' || !/^[a-z0-9]{10,64}$/.test(walletId)) return refuse(400, 'bad request');
      if (amount !== undefined && !/^\d{1,5}(\.\d{1,2})?$/.test(String(amount))) return refuse(400, 'bad request');
      const w = await send(`${privy}/v1/wallets/${walletId}`, { headers: { authorization: privyAuth, 'privy-app-id': appId } });
      const wallet = w.status === 200 ? await w.json() : null;
      if (!wallet || wallet.chain_type !== 'ethereum' || !/^0x[0-9a-fA-F]{40}$/.test(wallet.address ?? '')) return refuse(404, 'wallet unknown');
      const r = await send(`${stripe}/v1/crypto/onramp_sessions`, {
        method: 'POST',
        headers: { authorization: 'Basic ' + btoa(`${secretKey}:`), 'content-type': 'application/x-www-form-urlencoded' },
        body: sessionForm({ address: wallet.address, ip, amount: amount === undefined ? undefined : String(amount) }).toString(),
      });
      const v = await r.json().catch(() => ({}));
      if (r.status !== 200 || !v.client_secret) return refuse(r.status === 200 ? 502 : r.status, `stripe: ${v?.error?.code ?? v?.error?.type ?? r.status}`);
      return { status: 200, value: { clientSecret: v.client_secret, address: wallet.address } };
    },
  };
}
