// The relay: the one server of ours in a Privy payment. Privy's API wants holohub's app secret on every call, so a
// process must hold it; this is that process, on its own origin, holding that one secret. It decides nothing about
// money (the rules app on the device does) and cannot sign for anyone (every wallet action needs the owner's
// signature, which the relay forwards unchanged and cannot make). It narrows what its secret can be used for: wallets
// whose creator proves the owner key, and EIP-3009 transfers of USDC, nothing else.
import { verify as nodeVerify } from 'node:crypto';
import { jcs, payloadFor, PRIVY_API } from './authorize.mjs';

const USDC = new Map([[84532, '0x036CbD53842c5426634e7929541eC2318f3dCF7e'], [8453, '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913']]);
const json = (status, value) => ({ status, headers: { 'content-type': 'application/json' }, body: JSON.stringify(value) });
const refuse = (status, why) => json(status, { refused: why });

const names = (port) => [`localhost:${port}`, `127.0.0.1:${port}`];

/** Whether a request names this machine as its host. Another site's name, pointed at this port, does not. */
export const toHere = (req, port) => names(port).includes(req.headers.host);

/** Whether it also comes from here: from this port's own address, from a page at one of others, or from no page at all.
 * A browser names the page's origin on every POST, so a page of another site is refused. */
export const fromHere = (req, port, others = []) =>
  toHere(req, port) && [undefined, ...names(port).map(n => `http://${n}`), ...others].includes(req.headers.origin);

/** True when `signature` (base64 DER) is the owner key's signature over this request, checked as Privy checks it. */
export function ownerSigned(publicKeyB64, request, signature) {
  try {
    return nodeVerify('sha256', Buffer.from(jcs(payloadFor(request))), { key: Buffer.from(publicKeyB64, 'base64'), format: 'der', type: 'spki' }, Buffer.from(signature, 'base64'));
  } catch { return false; }
}

/** Only an EIP-3009 transfer on a USDC contract this relay knows, in the shape the device builds. */
export function transferOnly(body) {
  const t = body?.params?.typed_data;
  if (body?.method !== 'eth_signTypedData_v4' || Object.keys(body).length !== 2 || Object.keys(body.params).length !== 1) return 'only eth_signTypedData_v4';
  if (t?.primary_type !== 'TransferWithAuthorization') return 'only TransferWithAuthorization';
  if (USDC.get(Number(t.domain?.chainId))?.toLowerCase() !== String(t.domain?.verifyingContract).toLowerCase()) return 'only USDC on Base';
  return null;
}

/**
 * createRelay({ appId, appSecret, fetch }) → { handle }. `fetch` is the network: the real one in production, a
 * stand-in in tests. `handle({ method, url, body })` answers { status, headers, body }.
 */
export function createRelay({ appId, appSecret, fetch: send = globalThis.fetch, base = PRIVY_API }) {
  if (!appId || !appSecret) throw new Error('the relay needs PRIVY_APP_ID and PRIVY_APP_SECRET');
  const auth = 'Basic ' + Buffer.from(`${appId}:${appSecret}`).toString('base64');
  const privy = async (path, body, extra = {}) => {
    const r = await send(`${base}${path}`, { method: 'POST', headers: { authorization: auth, 'privy-app-id': appId, 'content-type': 'application/json', ...extra }, body: JSON.stringify(body) });
    const text = await r.text();
    let value; try { value = JSON.parse(text); } catch { value = { error: 'Privy answered something that is not JSON' }; }
    return { status: r.status, value };
  };

  async function handle({ method, url, body: raw }) {
    if (method === 'GET' && url === '/privy/config') return json(200, { appId });
    if (method !== 'POST') return refuse(405, 'POST only');
    let sent; try { sent = JSON.parse(new TextDecoder().decode(raw)); } catch { return refuse(400, 'not JSON'); }

    if (url === '/privy/wallets') {
      const key = sent.body?.owner?.public_key;
      if (sent.body?.chain_type !== 'ethereum' || typeof key !== 'string' || Object.keys(sent.body).length !== 2) return refuse(400, 'only an ethereum wallet with one owner key');
      if (!ownerSigned(key, { url: `${PRIVY_API}/v1/wallets`, body: sent.body, appId }, sent.signature)) return refuse(403, 'the creator does not hold the owner key');
      const r = await privy('/v1/wallets', sent.body);
      return r.status === 200 ? json(200, { id: r.value.id, address: r.value.address }) : json(502, { refused: 'Privy refused', status: r.status, error: r.value.error });
    }

    const rpc = /^\/privy\/wallets\/([a-z0-9]+)\/rpc$/.exec(url);
    if (rpc) {
      const why = transferOnly(sent.body);
      if (why) return refuse(400, why);
      const extra = { 'privy-authorization-signature': String(sent.signature) };
      if (sent.expiry !== undefined) extra['privy-request-expiry'] = String(sent.expiry);
      const r = await privy(`/v1/wallets/${rpc[1]}/rpc`, sent.body, extra);
      return r.status === 200 ? json(200, { signature: r.value?.data?.signature }) : json(r.status === 401 || r.status === 403 ? 403 : 502, { refused: 'Privy refused', status: r.status, error: r.value.error });
    }
    return refuse(404, 'unknown');
  }
  return { handle };
}
