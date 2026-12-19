// The host proposes the platform fee; the rules app decides it. These must agree everywhere, and a fee one base unit
// off either way must be refused, or the host has a second fee rule of its own.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { ask, fundingQuestion, billingQuestion, platformFee, RAIL } from './question.mjs';

const { load } = await import(process.env.PRISM_CODE ? pathToFileURL(process.env.PRISM_CODE).href : 'prism-code');
const app = await load(fileURLToPath(new URL('../../../model/network/hub/app/.prism/build/accounts.holo', import.meta.url)));
const verdict = q => ask(app, fundingQuestion(q));

const amounts = [1, 999, 1_000, 10_000, 14_545_454, 14_545_455, 14_545_456, 10_000_000, 100_000_000, 123_456_789, 1_000_000_000_000];
const cases = [
  ...amounts.flatMap(amount => [{ rail: RAIL.card, amount }, { rail: RAIL.usdc, amount }]),
  ...[[0, 100_000_000], [24_900_000_000, 100_000_000], [24_950_000_000, 100_000_000], [24_999_999_999, 2], [25_000_000_000, 1], [30_000_000_000, 123_456_789]]
    .map(([used, amount]) => ({ rail: RAIL.byok, used, amount })),
];

test('the fee the host proposes is the fee the rules decide, and one unit either side is refused', async () => {
  for (const c of cases) {
    const fee = platformFee(c);
    assert.equal(await verdict({ ...c, fee }), 'fee: exact', JSON.stringify({ ...c, fee }));
    assert.equal(await verdict({ ...c, fee: fee + 1 }), 'fee: not the platform fee', JSON.stringify({ ...c, fee: fee + 1 }));
    if (fee > 0) assert.equal(await verdict({ ...c, fee: fee - 1 }), 'fee: not the platform fee', JSON.stringify({ ...c, fee: fee - 1 }));
  }
});

test('the published examples: 100 by card costs 5.50, 10 by card costs the 0.80 minimum, 100 in USDC costs 5.00', () => {
  assert.equal(platformFee({ rail: RAIL.card, amount: 100_000_000 }), 5_500_000);
  assert.equal(platformFee({ rail: RAIL.card, amount: 10_000_000 }), 800_000);
  assert.equal(platformFee({ rail: RAIL.usdc, amount: 100_000_000 }), 5_000_000);
});

test('wrong on purpose: an unknown rail is refused', async () => {
  assert.equal(await verdict({ rail: 4, amount: 100, fee: 5 }), 'fee: unknown rail');
});

test('a call that did not complete is billed nothing', async () => {
  assert.equal(await ask(app, billingQuestion({ completed: false, price: 10_000 })), 'bill: nothing');
  assert.equal(await ask(app, billingQuestion({ completed: true, price: 10_000 })), 'bill: the price');
});
