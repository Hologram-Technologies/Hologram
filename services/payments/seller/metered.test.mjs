// The metered seller: every 402 names exactly size × rate, sizes outside what is sold are refused by the rules app,
// and each size has its own signed offer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL, fileURLToPath } from 'node:url';
import * as pid from '../../../hosts/web/frame/source/identity/prism-id.mjs';
import { createMeteredSeller } from './metered.mjs';

const { load } = await import(process.env.PRISM_CODE ? pathToFileURL(process.env.PRISM_CODE).href : 'prism-code');
const app = await load(fileURLToPath(new URL('../../../model/network/hub/app/.prism/build/accounts.holo', import.meta.url)));
const unb64 = s => JSON.parse(Buffer.from(s, 'base64').toString('utf8'));
const body = o => new TextEncoder().encode(JSON.stringify(o));

const session = await pid.createPrism({});
const seller = await createMeteredSeller({ pid, session, app, rate: 2, most: 1_000_000, name: 'storage', payTo: '0x' + '7a'.repeat(20),
  facilitator: async () => ({}), serve: async () => new Uint8Array(), clock: () => 1_800_000_000_000 });
const ask = o => seller.handle({ method: 'POST', url: `/blocks/${seller.resource}`, headers: {}, body: body(o) });

test('the 402 names exactly the size times the rate', async () => {
  for (const bytes of [1, 1000, 1_000_000]) {
    const r = await ask({ version: 'v', bytes });
    assert.equal(r.status, 402);
    assert.equal(unb64(r.headers['PAYMENT-REQUIRED']).accepts[0].amount, String(bytes * 2));
  }
});

test('each size has its own signed offer, and the same size the same one', async () => {
  const offer = async bytes => unb64((await ask({ version: 'v', bytes })).headers['PAYMENT-REQUIRED']).extensions['hologram.offer/1'].block;
  assert.notEqual(await offer(10), await offer(11));
  assert.equal(await offer(10), await offer(10));
});

test('an empty request, a size past the largest, and no size are refused', async () => {
  assert.deepEqual([(await ask({ bytes: 0 })).body, (await ask({ bytes: 1_000_001 })).body, (await ask({ version: 'v' })).body],
    ['meter: nothing to price', 'meter: past the largest size', 'meter: no size in the request']);
});
