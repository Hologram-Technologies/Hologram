// node --test host/sponsor.test.mjs. Stand-in keys only: the issuer below is a test double of a provider's
// capped-key API (OpenRouter's POST /api/v1/keys shape: limit, expires_at), holding no real key.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { unwrap } from '../../../hosts/web/kappa-blocks.mjs';
import { sponsorQuestion, keyQuestion, sponsorReceipt, SPONSOR_RECEIPT } from './sponsor.mjs';
import { ask } from './question.mjs';

const { load } = await import(process.env.PRISM_CODE ? pathToFileURL(process.env.PRISM_CODE).href : 'prism-code');
const app = await load(fileURLToPath(new URL('../../../model/network/hub/app/.prism/build/accounts.holo', import.meta.url)));

const LIMITS = { perMinute: 6, perVisitor: 1_000, perDay: 1_000_000, maxCap: 1_000, maxLife: 3_600 };

/** A sponsor desk as a server would run it: ask, cut a key, record. The rules app decides every step. */
function desk() {
  const spent = new Map(); let pool = 0; const issued = [];
  const issuer = { create: async ({ limit, expiresIn }) => { const id = `stand-in-${issued.length}`; issued.push({ id, limit, expiresIn, secret: `sk-stand-in-${issued.length}` }); return issued.at(-1); } };
  return { issued, async reply({ visitor, verified = true, recent = 0, cost }) {
    const visitorSpent = spent.get(visitor) ?? 0;
    const answer = await ask(app, sponsorQuestion({ verified, recent, perMinute: LIMITS.perMinute, visitorSpent, cost, perVisitor: LIMITS.perVisitor, poolSpent: pool, perDay: LIMITS.perDay }));
    if (answer !== 'sponsor: grant') return { answer };
    const cap = Math.min(LIMITS.perVisitor - visitorSpent, LIMITS.maxCap), life = 600;
    if (await ask(app, keyQuestion({ cap, life, visitorSpent, perVisitor: LIMITS.perVisitor, maxCap: LIMITS.maxCap, maxLife: LIMITS.maxLife })) !== 'key: issue') return { answer: 'key: refuse' };
    const key = await issuer.create({ limit: cap, expiresIn: life });
    spent.set(visitor, visitorSpent + cost); pool += cost;
    return { answer, key, receipt: sponsorReceipt({ visitor, row: 'blake3:' + 'aa'.repeat(32), model: 'blake3:' + 'bb'.repeat(32), cost, keyId: key.id, day: 20261212 }) };
  } };
}

const V = 'sha256:' + '5e'.repeat(32);

test('a first reply is sponsored, with a capped key and a κ receipt that holds no secret', async () => {
  const d = desk();
  const r = await d.reply({ visitor: V, cost: 200 });
  assert.equal(r.answer, 'sponsor: grant');
  assert.equal(r.key.limit, 1_000);
  const receipt = unwrap(r.receipt.bytes);
  assert.equal(receipt.kind, SPONSOR_RECEIPT);
  assert.equal(receipt.cost, 200);
  assert.match(r.receipt.kappa, /^blake3:[0-9a-f]{64}$/);
  assert.ok(!Buffer.from(r.receipt.bytes).toString('latin1').includes('sk-stand-in'), 'no key secret in the block');
});

test('the allowance runs out, and the next reply is refused before any key is cut', async () => {
  const d = desk();
  for (let i = 0; i < 5; i++) assert.equal((await d.reply({ visitor: V, cost: 200 })).answer, 'sponsor: grant');
  assert.equal((await d.reply({ visitor: V, cost: 1 })).answer, 'sponsor: refuse allowance');
  assert.equal(d.issued.length, 5);
  assert.equal(d.issued.at(-1).limit, 200, 'the last key holds only what was left');
});

test('a second visitor has an allowance of their own', async () => {
  const d = desk();
  for (let i = 0; i < 5; i++) await d.reply({ visitor: V, cost: 200 });
  assert.equal((await d.reply({ visitor: 'sha256:' + '6f'.repeat(32), cost: 200 })).answer, 'sponsor: grant');
});

test('wrong on purpose: an unverified visitor and a visitor past the rate limit are refused', async () => {
  const d = desk();
  assert.equal((await d.reply({ visitor: V, verified: false, cost: 1 })).answer, 'sponsor: refuse unverified');
  assert.equal((await d.reply({ visitor: V, recent: 6, cost: 1 })).answer, 'sponsor: refuse rate');
  assert.equal(d.issued.length, 0);
});
