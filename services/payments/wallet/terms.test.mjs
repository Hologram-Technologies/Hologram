// The wallet's terms gate against the real terms app (MyTerms' holo, pinned by κ) and real Prism IDs: what the page
// may hand the frame, and what the frame then lets money do.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import * as pid from '../../../hosts/web/frame/source/identity/prism-id.mjs';
import { kappa as kappaOf } from '../../../hosts/web/hash.mjs';
import { createTermsGate, TERMS_KAPPA } from './terms.mjs';

const { load } = await import(process.env.PRISM_CODE ? pathToFileURL(process.env.PRISM_CODE).href : 'prism-code');
const env = Object.fromEntries(readFileSync(new URL('../.env.local', import.meta.url), 'utf8').split(/\r?\n/).filter(l => l.includes('=')).map(l => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]));
const path = process.env.TERMS_HOLO ?? env.TERMS_HOLO ?? fileURLToPath(new URL('../../../model/foundation/legal/app/.prism/build/holohub-terms.holo', import.meta.url));
assert.equal(kappaOf(readFileSync(path)), TERMS_KAPPA, 'the terms app here is the build the wallet pins');
const app = await load(path);
const askTerms = async line => new TextDecoder().decode(await app.dispatch(new TextEncoder().encode(line)));
const text = t => kappaOf(new TextEncoder().encode(t));

const person = await pid.createPrism({}), stranger = await pid.createPrism({});
const at = Math.floor(Date.now() / 1000);
// choices: train keep log share track copy published unstated
async function terms(version, choices, s = person) {
  const record = await askTerms(`2 ${version} ${choices.join(' ')} ${at}`);
  const envelope = await pid.signAction(s, 'terms.set', { kappa: text(record), record }, { now: Date.now(), audience: 'holohub.io' });
  return { prism: s.prism, log: [...s.log.values()], terms: { record, kappa: text(record), envelope }, withdrawn: null };
}
async function withdrawn(body) {
  const version = body.terms.record.match(/version (\d+)/)[1];
  const record = await askTerms(`3 ${version} ${at}`);
  const envelope = await pid.signAction(person, 'terms.withdraw', { kappa: text(record), record }, { now: Date.now(), audience: 'holohub.io' });
  return { ...body, withdrawn: { record, envelope } };
}
const listings = { '/none': { name: 'plain' }, '/clean': { name: 'clean', terms: { policy: { train: 0, keep: 0, log: 0, share: 0, track: 0, copy: 1 } } },
  '/trains': { name: 'trains', label: 'Trainer', terms: { policy: { train: 1, keep: 0, log: 0, share: 0, track: 0, copy: 0 } } } };
const gate = () => { let kept = null; return createTermsGate({ pid, kappaOf, askTerms, storage: { get: () => kept, set: v => { kept = v; } }, listing: async b => listings[b] }); };

test('with no terms saved, the terms app judges by its default terms: a clean seller is paid, a trainer is not', async () => {
  const g = gate();
  assert.equal(await g.allow('/clean', 'x'), true);
  assert.notEqual(await g.allow('/trains', 'x'), true);
});

test('with terms saved that allow it, a seller that states none is paid', async () => {
  const g = gate();
  await g.take(await terms(1, [0, 0, 0, 0, 0, 1, 1, 1]));
  assert.equal(await g.allow('/none', 'x'), true);
});

test('signed terms are kept; another Prism ID, a forged record and an older version are refused', async () => {
  const g = gate();
  const v1 = await terms(1, [0, 0, 0, 0, 0, 1, 1, 1]), v2 = await terms(2, [0, 0, 0, 0, 0, 1, 1, 0]);
  assert.equal(await g.take(v1), 'terms: kept');
  assert.equal(await g.take(await terms(3, [0, 0, 0, 0, 0, 1, 1, 1], stranger)), "terms: not this person's Prism ID");
  assert.equal(await g.take({ ...v2, terms: { ...v2.terms, record: v2.terms.record.replace('unstated no', 'unstated yes') } }), 'terms: signature does not check');
  assert.equal(await g.take(v2), 'terms: kept');
  assert.equal(await g.take(v1), 'terms: older than the terms already here');
  assert.equal(g.current().version, 2);
});

test('the person\'s terms decide: unstated refused when they say so, a training provider refused, a clean one paid', async () => {
  const g = gate();
  await g.take(await terms(1, [0, 0, 0, 0, 0, 1, 1, 0]));
  assert.notEqual(await g.allow('/none', 'x'), true);
  assert.notEqual(await g.allow('/trains', 'x'), true);
  assert.equal(await g.allow('/clean', 'x'), true);
});

test('withdrawn terms stop every payment, and the page cannot bring them back with the same version', async () => {
  const g = gate();
  const v1 = await terms(1, [0, 0, 0, 0, 0, 1, 1, 1]);
  await g.take(v1);
  assert.equal(await g.take(await withdrawn(v1)), 'terms: kept');
  assert.notEqual(await g.allow('/clean', 'x'), true);
  assert.equal(await g.take(v1), 'terms: older than the terms already here');
});

test('a check that cannot run refuses', async () => {
  const g = createTermsGate({ pid, kappaOf, askTerms: async () => { throw new Error('no app'); }, storage: { get: () => null, set() {} }, listing: async () => ({}) });
  assert.equal(await g.allow('/none', 'x'), 'terms: the check could not run');
});

test('with the device\'s own Prism ID known, terms by any other are refused even first', async () => {
  let kept = null;
  const g = createTermsGate({ pid, kappaOf, askTerms, storage: { get: () => kept, set: v => { kept = v; } }, listing: async b => listings[b], own: person.prism });
  assert.equal(await g.take(await terms(1, [0, 0, 0, 0, 0, 1, 1, 1], stranger)), "terms: not this person's Prism ID");
  assert.equal(await g.take(await terms(1, [0, 0, 0, 0, 0, 1, 1, 1])), 'terms: kept');
});
