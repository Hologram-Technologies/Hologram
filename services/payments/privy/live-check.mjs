// node services/payments/privy/live-check.mjs: the live check against the real Privy app in .env.local and the real USDC
// contract on Base Sepolia. Creates one wallet (no funds), signs one authorization, sends nothing to a chain.
import { readFileSync } from 'node:fs';
const W = new URL('../../../', import.meta.url).href;
const pid = await import(W + 'hosts/web/frame/source/identity/prism-id.mjs');
const { createRelay } = await import(W + 'services/payments/privy/relay.mjs');
const { createWalletRequest, signTypedDataRequest, transferTypedData } = await import(W + 'services/payments/privy/authorize.mjs');

const env = Object.fromEntries(readFileSync(new URL('../.env.local', import.meta.url), 'utf8').split(/\r?\n/).filter(l => l.includes('=')).map(l => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]));
const appId = env.PRIVY_APP_ID;
const relay = createRelay({ appId, appSecret: env.PRIVY_APP_SECRET });
const enc = v => new TextEncoder().encode(JSON.stringify(v));

const session = await pid.createPrism({});
const created = await relay.handle({ method: 'POST', url: '/privy/wallets', body: enc(await createWalletRequest(session.device.signingKey, { appId, jwk: session.device.record.sign })) });
console.log('create', created.status, created.body);
if (created.status !== 200) process.exit(1);
const wallet = JSON.parse(created.body);

const typedData = transferTypedData({ from: wallet.address, to: '0x' + '7a'.repeat(20), value: 10_000, validBefore: Math.floor(Date.now() / 1000) + 300, nonce: '0x' + 'b2'.repeat(32) });
const signed = await relay.handle({ method: 'POST', url: `/privy/wallets/${wallet.id}/rpc`, body: enc(await signTypedDataRequest(session.device.signingKey, { appId, walletId: wallet.id, typedData, expiry: Date.now() + 60_000 })) });
console.log('sign', signed.status, signed.body);

// Wrong on purpose against the real Privy: another device's signature must be refused.
const other = await pid.createPrism({});
const forged = await relay.handle({ method: 'POST', url: `/privy/wallets/${wallet.id}/rpc`, body: enc(await signTypedDataRequest(other.device.signingKey, { appId, walletId: wallet.id, typedData })) });
console.log('other device', forged.status, forged.body);


// The real USDC contract checks the signature before the balance: valid reverts 'exceeds balance', wrong 'invalid signature'.
const sig = JSON.parse(signed.body).signature, t = typedData;
const word = h => h.replace(/^0x/, '').padStart(64, '0');
const num = n => BigInt(n).toString(16).padStart(64, '0');
const m = t.message;
const call = (s, label) => {
  const r = s.slice(2, 66), sv = s.slice(66, 130), v = parseInt(s.slice(130, 132), 16);
  const data = '0xe3ee160e' + word(m.from) + word(m.to) + num(m.value) + num(m.validAfter) + num(m.validBefore) + word(m.nonce) + num(v) + r + sv;
  return fetch('https://sepolia.base.org', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to: t.domain.verifyingContract, data }, 'latest'] }) })
    .then(r => r.json()).then(j => { const e = j.error; const d = e?.data ?? ''; let reason = e?.message ?? JSON.stringify(j.result);
      if (typeof d === 'string' && d.startsWith('0x08c379a0')) { const len = parseInt(d.slice(74, 138), 16); reason = Buffer.from(d.slice(138, 138 + len * 2), 'hex').toString(); }
      console.log(label, '->', reason); });
};
await call(sig, 'Privy signature');
const bad = sig.slice(0, 10) + (sig[10] === 'a' ? 'b' : 'a') + sig.slice(11);
await call(bad, 'one hex digit changed');
