// Our own settlement step, in place of a public x402 facilitator: the seller's app-owned Privy wallet submits the
// payer's signed EIP-3009 authorization to the USDC contract and pays the gas. Public test facilitators failed us on
// 2026-12-12 (an empty gas wallet; a stuck nonce), and a third party in every payment is what holohub is removing.
// It lives in the relay process, beside the one secret it needs. Its answers have the shape of x402's /verify and
// /settle, so the seller is unchanged.

const TRANSFER_WITH_AUTHORIZATION = '0xe3ee160e';
const word = h => String(h).replace(/^0x/, '').toLowerCase().padStart(64, '0');
const num = n => BigInt(n).toString(16).padStart(64, '0');

/** The call data of USDC.transferWithAuthorization(from, to, value, validAfter, validBefore, nonce, v, r, s). */
export function transferCall({ authorization: a, signature: s }) {
  if (!/^0x[0-9a-fA-F]{130}$/.test(s)) throw new Error('signature is not 65 bytes');
  return TRANSFER_WITH_AUTHORIZATION + word(a.from) + word(a.to) + num(a.value) + num(a.validAfter) + num(a.validBefore) + word(a.nonce)
    + num(parseInt(s.slice(130, 132), 16)) + s.slice(2, 66) + s.slice(66, 130);
}

/** What the authorization must say for these requirements, checked before anything touches the chain. */
export function mismatch(payload, requirements, now) {
  const a = payload?.payload?.authorization;
  if (!a) return 'no authorization';
  if (requirements.scheme !== 'exact') return 'only the exact scheme';
  if (String(a.to).toLowerCase() !== String(requirements.payTo).toLowerCase()) return 'authorization pays someone else';
  if (String(a.value) !== String(requirements.amount)) return 'authorization is for another amount';
  if (Number(a.validBefore) <= now + 6) return 'authorization expires too soon to settle';
  if (Number(a.validAfter) > now) return 'authorization is not valid yet';
  return null;
}

/**
 * createSettler({ appId, appSecret, wallet: { id, address }, asset, sponsor, caip2, rpc, fetch }) → facilitator(path, body).
 * With `sponsor`, Privy pays the gas (its fee sponsorship, enabled per chain in the dashboard), so the seller needs no ETH.
 * `rpc` is a Base node URL; `fetch` the network (a stand-in in tests).
 */
export function createSettler({ appId, appSecret, wallet, asset, sponsor = false, caip2 = 'eip155:84532', rpc = 'https://sepolia.base.org', fetch: send = globalThis.fetch, clock = Date.now, poll = 1500 }) {
  const auth = 'Basic ' + Buffer.from(`${appId}:${appSecret}`).toString('base64');
  const node = async (method, params) => {
    const j = await (await send(rpc, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) })).json();
    return j;
  };
  const reason = j => {
    const d = j?.error?.data;
    if (typeof d === 'string' && d.startsWith('0x08c379a0')) { const len = parseInt(d.slice(74, 138), 16); return Buffer.from(d.slice(138, 138 + len * 2), 'hex').toString(); }
    return j?.error?.message ?? 'reverted';
  };

  return async function facilitator(path, { paymentPayload, paymentRequirements }) {
    const payer = paymentPayload?.payload?.authorization?.from;
    const wrong = mismatch(paymentPayload, paymentRequirements, Math.floor(clock() / 1000));
    if (path === '/verify') {
      if (wrong) return { isValid: false, invalidReason: wrong, payer };
      // The contract checks the signature, the nonce, the times and the balance; a dry run as the seller asks it all.
      const j = await node('eth_call', [{ from: wallet.address, to: asset, data: transferCall(paymentPayload.payload) }, 'latest']);
      return j.error ? { isValid: false, invalidReason: reason(j), payer } : { isValid: true, payer };
    }
    if (path !== '/settle') throw new Error('unknown path ' + path);
    if (wrong) return { success: false, errorReason: wrong, transaction: '', network: caip2, payer };
    const r = await send(`https://api.privy.io/v1/wallets/${wallet.id}/rpc`, { method: 'POST',
      headers: { authorization: auth, 'privy-app-id': appId, 'content-type': 'application/json' },
      body: JSON.stringify({ method: 'eth_sendTransaction', caip2, ...(sponsor ? { sponsor: true } : {}), params: { transaction: { to: asset, data: transferCall(paymentPayload.payload) } } }) });
    const sent = await r.json().catch(() => ({}));
    let hash = sent?.data?.hash;
    // A sponsored send goes through an ERC-4337 bundler: Privy answers with its own transaction id, and the chain's
    // hash appears once the bundle lands (seen live on 2026-12-12).
    const id = sent?.data?.transaction_id;
    if (r.status !== 200 || (!hash && !id)) return { success: false, errorReason: `privy: ${sent?.error ?? r.status}`, transaction: '', network: caip2, payer };
    for (let i = 0; !hash && i < 40; i++) {
      const t = await (await send(`https://api.privy.io/v1/transactions/${id}`, { method: 'GET', headers: { authorization: auth, 'privy-app-id': appId } })).json().catch(() => ({}));
      if (t.transaction_hash) hash = t.transaction_hash;
      else if (['failed', 'execution_reverted', 'provider_error'].includes(t.status)) return { success: false, errorReason: `privy: ${t.status}`, transaction: '', network: caip2, payer };
      else await new Promise(res => setTimeout(res, poll));
    }
    if (!hash) return { success: false, errorReason: 'no transaction hash within a minute', transaction: '', network: caip2, payer };
    for (let i = 0; i < 40; i++) {
      const receipt = (await node('eth_getTransactionReceipt', [hash])).result;
      if (receipt) return receipt.status === '0x1' ? { success: true, transaction: hash, network: caip2, payer } : { success: false, errorReason: 'reverted on chain', transaction: hash, network: caip2, payer };
      await new Promise(res => setTimeout(res, poll));
    }
    return { success: false, errorReason: 'not mined within a minute', transaction: hash, network: caip2, payer };
  };
}
