// The frame's κ-session on Storage's real vault path: two stand-in stores on two providers, a real Prism ID session, and
// the real rules app judging each step and its placement. Only the stores, the board and the signer stand in.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { ready, blake3 } from '../../shell/hash.mjs';
import * as Prism from '../../shell/frame/source/identity/prism-id.mjs';
import { createAgentAccount } from '../../shell/agent-account.mjs';
import { kernels } from '../../shell/test/helpers.mjs';
import { createSession, runtimeLabel, SETTING } from './session.mjs';
import { sessionVault, STEP_MAX } from './session-vault.mjs';
await ready;

const { load } = await import(process.env.PRISM_CODE ? pathToFileURL(process.env.PRISM_CODE).href : 'prism-code');
const holo = await load(fileURLToPath(new URL('../../hub/app/.prism/build/accounts.holo', import.meta.url)));
const store = (name, provider, device = false) => { const m = new Map(); return { m, name, provider, device, kind: 's3', get: async c => m.get(c) ?? null, put: async (c, b) => void m.set(c, b) }; };
const board = () => { const t = new Map(); return { announce: async (v, c) => void t.set(v, [...(t.get(v) ?? []), c]), tips: async v => t.get(v) ?? [] }; };
const memory = () => { const m = new Map(); return { get: async k => m.get(k), put: async (k, v) => void m.set(k, v) }; };
const sessionOn = (person, vault) => createSession({ dispatch: b => holo.dispatch(b), blake3, sign: async () => ({ envelope: { sig: 'stand-in' } }), vault, store: memory(),
  runtime: blake3(runtimeLabel('holohub-settings')), key: new Uint8Array(32).fill(3), judgedBy: 'blake3:stand-in' });

test('a settings step is sealed into the sessions vault on two providers, and another device reads it back', async () => {
  const person = await createAgentAccount(kernels, Prism), b = board(), targets = [store('one', 'provider-a'), store('two', 'provider-b')];
  const vault = sessionVault({ Prism, session: person, targets, board: b });
  assert.deepEqual(await vault.list(0), { fresh: true, fork: false, steps: [] }, 'no head yet: the rebuild case');
  const first = await sessionOn(person, vault).step({ item: SETTING.theme, value: 2 });
  assert.equal(first.seq, 1);
  const elsewhere = sessionVault({ Prism, session: person, targets, board: b });
  const seen = await elsewhere.list(0);
  assert.equal(seen.steps.length, 1);
  const entry = new TextDecoder().decode(seen.steps[0].bytes);
  assert.equal(JSON.parse(entry.slice(entry.indexOf('{"envelope"'))).judgedBy, 'blake3:stand-in');
  assert.equal([...targets[0].m.values()].some(x => new TextDecoder('latin1').decode(x).includes('hologram.session/1 step')), false, 'the stores see only sealed bytes');
});

test('a reloaded device keeps the earlier steps when it publishes the next one', async () => {
  const person = await createAgentAccount(kernels, Prism), b = board(), targets = [store('one', 'provider-a'), store('two', 'provider-b')];
  await sessionOn(person, sessionVault({ Prism, session: person, targets, board: b })).step({ item: SETTING.theme, value: 2 });
  const again = sessionVault({ Prism, session: person, targets, board: b });
  await again.put(2, new TextEncoder().encode('second step'));
  assert.deepEqual((await again.list(0)).steps.map(s => s.seq), [1, 2]);
});

test('copies on one provider, or this device plus one store, do not move the head; plus two providers does', async () => {
  const person = await createAgentAccount(kernels, Prism);
  const same = sessionVault({ Prism, session: person, targets: [store('one', 'provider-a'), store('two', 'provider-a')], board: board() });
  assert.deepEqual(await sessionOn(person, same).step({ item: SETTING.theme, value: 2 }), { refused: 'place: copies on one provider' });
  const local = sessionVault({ Prism, session: person, targets: [store('mine', 'this-device', true), store('two', 'provider-b')], board: board() });
  assert.deepEqual(await sessionOn(person, local).step({ item: SETTING.theme, value: 2 }), { refused: 'place: too few stores hold it' });
  const withDevice = sessionVault({ Prism, session: person, targets: [store('mine', 'this-device', true), store('one', 'provider-a'), store('two', 'provider-b')], board: board() });
  assert.equal((await sessionOn(person, withDevice).step({ item: SETTING.theme, value: 2 })).seq, 1, "this device's copy plus two providers is enough");
  await assert.rejects(local.put(1, new Uint8Array(STEP_MAX + 1)), /at most 4096/);
});
