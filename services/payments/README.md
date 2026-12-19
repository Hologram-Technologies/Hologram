# Payments

The holohub payment path, around the accounts rules in `model/network/hub/app/src/Accounts`. One wallet pays any seller, and sellers receive payments the same way.

## What's here

- `host`: lays out a payment question from κ-named objects and asks the rules app. Also the sponsor questions.
- `seller`: a test seller behind x402 v2. It is paid in USDC on Base Sepolia, or by card through Stripe Connect. Either way it checks the payer's signed request with the same rules app.
- `privy`: the relay for a Privy wallet whose only owner is the device's Prism ID key, plus our own settlement step.
- `stripe`:
  - `onramp.mjs`: card top-ups into the person's wallet through Stripe's onramp.
  - `connect.mjs`: card payments to sellers through Stripe Connect.
  - `stand-in.mjs`: a Stripe stand-in for tests only.
- `pay`: the payer page, and the local services it calls. Nothing serves the page itself today.
- `stress`: the browser stress test, and the test seller it calls. Nothing serves the page itself today.

## Build the rules app first

```sh
cd hub && npx prism-code build
```

## Secrets

Secrets live in `services/payments/.env.local`, which git ignores: `PRIVY_APP_ID`, `PRIVY_APP_SECRET`, `STRIPE_SECRET_KEY` and `STRIPE_PUBLISHABLE_KEY`. Test-only wallet state lives in `services/payments/.live/`, also ignored.
