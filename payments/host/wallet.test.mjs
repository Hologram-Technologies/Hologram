// The wallet's own questions, laid out by the host, get the answers Accounts.Wallet proves, at each boundary.
import test from 'node:test';
import assert from 'node:assert/strict';
import { walletQuestion, idleQuestion, ask } from './question.mjs';
import { pathToFileURL, fileURLToPath } from 'node:url';

const { load } = await import(process.env.PRISM_CODE ? pathToFileURL(process.env.PRISM_CODE).href : 'prism-code');
const holo = await load(fileURLToPath(new URL('../../hub/app/.prism/build/accounts.holo', import.meta.url)));
const app = async () => holo;

const base = { price: 10_000, balance: 1_000_000, cost: 10_000, spent: 0, held: 0, perDay: 5_000_000 };
const cases = [
  [{ cap: 10_000 }, 'wallet: pay'],
  [{ cap: 9_999 }, "wallet: price above the asker's cap"],
  [{ balance: 9_999 }, 'wallet: add funds first'],
  [{ spent: 4_000_000, held: 990_000 }, 'wallet: pay'],
  [{ spent: 4_000_000, held: 990_001 }, 'wallet: past the daily limit'],
  [{ mustAsk: true }, 'wallet: ask the person'],
  [{ mustAsk: true, cap: 9_999 }, "wallet: price above the asker's cap"],
];
for (const [change, expected] of cases)
  test(`wallet ${JSON.stringify(change)} → ${expected}`, async () => assert.equal(await ask(await app(), walletQuestion({ ...base, ...change })), expected));

test('a session closes after exactly half an hour idle', async () => {
  assert.equal(await ask(await app(), idleQuestion({ now: 1_801_799, used: 1_800_000 })), 'session: keep');
  assert.equal(await ask(await app(), idleQuestion({ now: 1_801_800, used: 1_800_000 })), 'session: close');
});

test('the device key signs only listed actions, for holohub, after the person\'s yes', async () => {
  const { signQuestion } = await import('./question.mjs');
  const a = q => ask(holo, signQuestion(q));
  assert.equal(await a({ parent: true, action: 1, yes: false }), 'sign: ask the person');
  assert.equal(await a({ parent: true, action: 1, yes: true }), 'sign: do');
  assert.equal(await a({ parent: false, action: 1, yes: true }), 'sign: not a holohub page');
  assert.equal(await a({ parent: true, action: 0, yes: true }), 'sign: not an action this key signs');
  assert.equal(await a({ parent: true, action: 5, yes: false, granted: true }), 'sign: do');
  assert.equal(await a({ parent: true, action: 5, yes: false, granted: false }), 'sign: ask the person');
  assert.equal(await a({ parent: true, action: 1, yes: false, granted: true }), 'sign: ask the person');
  assert.equal(await a({ parent: false, action: 6, yes: false, granted: true }), 'sign: not a holohub page');
});
