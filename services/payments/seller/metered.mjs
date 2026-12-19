// A seller that prices each request by its size: price = units × rate, decided by Accounts.Meter (MET-01..03), not here.
// Each distinct price is its own seller with its own signed offer, sharing one record and object store, so a payment
// for one size never pays for another: the request names the κ of the body it pays for (request.service).
import { createSeller } from './seller.mjs';
import { kappa as kappaOf } from '../../../hosts/web/hash.mjs';
import { meterQuestion, ask } from '../host/question.mjs';

/**
 * @param rate   USDC base units per unit
 * @param most   the largest size sold, in units
 * @param units  (body bytes) => whole units this request is for; the default reads JSON { bytes }
 * Everything else is passed to createSeller (pid, session, app, payTo, facilitator, serve, name, clock, ttl).
 */
export async function createMeteredSeller({ rate, most, units: unitsOf = body => JSON.parse(new TextDecoder().decode(body)).bytes, name = 'metered', session, app, ...rest }) {
  const resource = kappaOf(new TextEncoder().encode(`metered:${name}:${rate}:${session.prism}`));
  const shared = { records: new Map(), objects: new Map() };
  const sellers = new Map();
  const sellerAt = price => {
    if (!sellers.has(price)) sellers.set(price, createSeller({ ...rest, session, app, name, price, shared, terms: `metered:${name}:${price}:${session.prism}` }));
    return sellers.get(price);
  };
  const refuse = (status, why) => ({ status, headers: { 'content-type': 'text/plain' }, body: why });

  async function handle(req) {
    const { method = 'GET', url, body } = req;
    // Records and objects are one store for every price; any of the sellers answers them.
    if (url.startsWith('/records/') || url.startsWith('/objects/')) return (await sellerAt(rate)).handle(req);
    if (url !== `/blocks/${resource}`) return refuse(404, '');
    if (method !== 'POST') return refuse(405, 'POST the request');
    let units;
    try { units = unitsOf(body ?? new Uint8Array()); } catch { return refuse(400, 'meter: no size in the request'); }
    if (!Number.isSafeInteger(units) || units < 0) return refuse(400, 'meter: no size in the request');
    const price = units * rate;
    const verdict = await ask(app, meterQuestion({ units, rate, price: Number.isSafeInteger(price) ? price : 0, most }));
    if (verdict !== 'meter: priced') return refuse(400, verdict);
    const seller = await sellerAt(price);
    return seller.handle({ ...req, url: `/blocks/${seller.resource}` });
  }
  return { handle, resource, priceOf: units => units * rate };
}
