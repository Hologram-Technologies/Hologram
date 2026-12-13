// Test only: a stand-in for Privy's two endpoints the relay calls, as a `fetch`. It checks what Privy documents
// (Basic auth with app id and secret, the privy-app-id header, the owner's signature over the request) and refuses as
// Privy would. Its typed-data signature is a stand-in, not a secp256k1 signature: no chain would accept it.
import { createHash, randomBytes } from 'node:crypto';
import { ownerSigned } from './relay.mjs';
import { PRIVY_API } from './authorize.mjs';

export function standInPrivy({ appId, appSecret }) {
  const wallets = new Map(); const seen = [];
  const answer = (status, value) => new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json' } });
  async function fetch(url, { method, headers, body }) {
    seen.push({ url, headers, body });
    if (headers.authorization !== 'Basic ' + Buffer.from(`${appId}:${appSecret}`).toString('base64') || headers['privy-app-id'] !== appId) return answer(401, { error: 'Invalid app ID or app secret.' });
    const sent = JSON.parse(body);
    if (method === 'POST' && url === `${PRIVY_API}/v1/wallets`) {
      const id = randomBytes(12).toString('hex');
      const address = '0x' + createHash('sha256').update(sent.owner.public_key).digest('hex').slice(0, 40);
      wallets.set(id, { id, address, owner: sent.owner.public_key });
      return answer(200, { id, address, chain_type: 'ethereum', owner_id: 'stand-in', policy_ids: [], additional_signers: [], created_at: Date.now(), exported_at: null, imported_at: null });
    }
    const m = /\/v1\/wallets\/([a-z0-9]+)\/rpc$/.exec(url);
    const wallet = m && wallets.get(m[1]);
    if (!wallet) return answer(404, { error: 'Wallet not found.' });
    const expiry = headers['privy-request-expiry'];
    if (!ownerSigned(wallet.owner, { url, body: sent, appId, expiry }, headers['privy-authorization-signature'] ?? '')) return answer(401, { error: 'Invalid authorization signature.' });
    if (expiry !== undefined && Number(expiry) < Date.now()) return answer(400, { error: 'Request expired.' });
    if (sent.params.typed_data.message.from.toLowerCase() !== wallet.address) return answer(400, { error: 'from is not this wallet.' });
    return answer(200, { method: 'eth_signTypedData_v4', data: { signature: '0x' + createHash('sha512').update(body).digest('hex') + '1b', encoding: 'hex' } });
  }
  return { fetch, wallets, seen };
}
