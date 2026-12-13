// The frame's κ-session requests, laid out by the host, get the answers Kappa.Session proves; and a settings step runs
// through the real rules app, with only the vault, store and signer standing in.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { blake3 } from '../../shell/hash.mjs';
import { runtimeLabel, inputQuestion, stepQuestion, placeQuestion, itemQuestion, recoveryCreateQuestion, recoveryUseQuestion, shareQuestion, createSession, LEVEL, SETTING } from './session.mjs';

const { load } = await import(process.env.PRISM_CODE ? pathToFileURL(process.env.PRISM_CODE).href : 'prism-code');
const holo = await load(fileURLToPath(new URL('../../hub/app/.prism/build/accounts.holo', import.meta.url)));
const text = async bytes => new TextDecoder().decode(await holo.dispatch(bytes));
const k = n => new Uint8Array(32).fill(n);
const good = { runtime: k(1), runtimeExpected: k(1), prev: k(2), head: k(2), key: k(3), grantKey: k(3), level: LEVEL.own, need: LEVEL.write, signed: true, headSeq: 4, stepSeq: 5 };

test('the model turns a known setting into the 9-byte step input, and refuses anything else', async () => {
  assert.deepEqual([...await holo.dispatch(inputQuestion(SETTING.theme, 2))], [1, 0, 0, 0, 0, 0, 0, 0, 2]);
  assert.equal(await text(inputQuestion(SETTING.theme, 4)), 'settings: not a known setting or value');
  assert.equal(await text(inputQuestion(9, 1)), 'settings: not a known setting or value');
});

for (const [change, expected] of [
  [{}, 'step: accept'],
  [{ runtimeExpected: k(9) }, 'step: another runtime'],
  [{ head: k(9) }, 'step: does not extend the head'],
  [{ stepSeq: 6 }, 'step: not the next sequence'],
  [{ signed: false }, 'step: unsigned'],
  [{ grantKey: k(9) }, 'step: no grant for this key'],
  [{ level: LEVEL.read }, 'step: grant too low'],
]) test(`step ${JSON.stringify(Object.keys(change))} → ${expected}`, async () => assert.equal(await text(stepQuestion({ ...good, ...change })), expected));

test('placement, item merge, recovery and share requests answer as the model proves', async () => {
  const place = { holders: 2, onDevice: false, providers: 2, need: 2, asking: 0, unmet: 0 };
  assert.equal(await text(placeQuestion(place)), 'place: agree the head');
  assert.equal(await text(placeQuestion({ ...place, need: 1 })), 'place: fewer than two stores asked');
  assert.equal(await text(placeQuestion({ ...place, providers: 1 })), 'place: copies on one provider');
  assert.equal(await text(itemQuestion(1, 1, 3)), 'item: 3');
  assert.equal(await text(itemQuestion(1, 2, 3)), 'item: ask the person');
  assert.equal(await text(recoveryCreateQuestion({ allowed: true, onSheet: true })), 'recovery: print the paper');
  assert.equal(await text(recoveryCreateQuestion({ allowed: true, onSheet: false })), "recovery: not the frame's sheet");
  const use = { opens: true, used: false, paperEpoch: 2, currentEpoch: 2, level: LEVEL.own };
  assert.equal(await text(recoveryUseQuestion(use)), 'recovery: add this device, revoke the others, print a new paper');
  assert.equal(await text(recoveryUseQuestion({ ...use, paperEpoch: 1 })), 'recovery: paper replaced or revoked');
  assert.equal(await text(shareQuestion({ locatorMatches: true, addressIsSealed: true, addressIsPlain: false, placed: true })), 'share: found');
  assert.equal(await text(shareQuestion({ locatorMatches: true, addressIsSealed: true, addressIsPlain: true, placed: true })), 'share: addressed by its plaintext');
});

test('a settings step moves the head only when the model accepts it and two providers hold it', async () => {
  const kept = new Map(), placed = [];
  const store = { get: async key => kept.get(key), put: async (key, v) => void kept.set(key, v) };
  let placement = { holders: 2, onDevice: false, providers: 2, need: 2 };
  const vault = { put: async (seq, bytes) => (placed.push(bytes), placement) };
  let signed = { envelope: { sig: 'stand-in' } };
  const sign = async () => signed;
  const s = createSession({ dispatch: b => holo.dispatch(b), blake3, sign, vault, store, runtime: blake3(runtimeLabel('holohub-settings')), key: k(3), judgedBy: 'blake3:stand-in' });

  const first = await s.step({ item: SETTING.theme, value: 3 });
  assert.equal(first.seq, 1);
  const entry = new TextDecoder().decode(placed[0]);
  assert.equal(JSON.parse(entry.slice(entry.indexOf('{"envelope"'))).judgedBy, 'blake3:stand-in', 'the vault entry names the rules that judged it');
  assert.deepEqual(first.items, { 1: 3 });
  assert.equal(first.head.length, 64);
  assert.deepEqual(await s.read(), first);

  assert.deepEqual(await s.step({ item: SETTING.theme, value: 7 }), { refused: 'settings: not a known setting or value' });
  signed = { refused: 'sign: ask the person' };
  assert.deepEqual(await s.step({ item: SETTING.language, value: 2 }), { refused: 'sign: ask the person' });
  signed = { envelope: { sig: 'stand-in' } }; placement = { ...placement, providers: 1 };
  assert.deepEqual(await s.step({ item: SETTING.language, value: 2 }), { refused: 'place: copies on one provider' });
  assert.deepEqual(await s.read(), first, 'a refused step leaves the head where it was');
  placement = { ...placement, providers: 2 };
  const second = await s.step({ item: SETTING.language, value: 2 });
  assert.equal(second.seq, 2);
  assert.notEqual(second.head, first.head);
  assert.deepEqual(second.items, { 1: 3, 2: 2 });
});
