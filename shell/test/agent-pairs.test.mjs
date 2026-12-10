// Words paired with a Browser action with no model (agent-pairs.mjs): the same short command words, followed twice by
// the person's own open of one host, open it from then on.
import assert from "node:assert/strict";
import test from "node:test";
import { openPairs, PAIRS_REPOSITORY } from "../agent-pairs.mjs";
import { phraseBook } from "../agent-phrases.mjs";
import { memoryBacking, openStore } from "../store.mjs";
import { kernels } from "./helpers.mjs";

const fresh = () => { const store = openStore(memoryBacking(new Map()), kernels); let t = 1000; return { store, clock: { now: () => t, step: (ms) => { t += ms; } } }; };
const twice = async (pairs, words, action, clock) => { let last = null; for (let i = 0; i < 2; i += 1) { pairs.missed(words); clock.step(1000); last = await pairs.personDid(action); } return last; };

test("once is only a note, never used; twice to the same host is a pair that opens it, and it survives a reload", async () => {
  const { store, clock } = fresh();
  const pairs = openPairs({ store, kernels, now: clock.now });
  pairs.missed("Hacker News please");
  assert.equal((await pairs.personDid({ verb: "open", url: "https://news.ycombinator.com/" })).kind, "note");
  assert.equal(phraseBook(await pairs.records()).match("hacker news please"), null, "a note is not used");
  pairs.missed("hacker news please");
  const pair = await pairs.personDid({ verb: "open", url: "https://news.ycombinator.com/newest" });
  assert.equal(pair.kind, "pair");
  assert.equal(pair.origin, "person");
  assert.match(await store.getTag(PAIRS_REPOSITORY, "person"), /^blake3:[0-9a-f]{64}$/);
  const again = openPairs({ store, kernels, now: clock.now });
  assert.deepEqual(phraseBook(await again.records()).match("Hacker news please")?.call, { name: "web.open", input: { url: "https://news.ycombinator.com/newest" } });
});

test("two opens of different hosts after the same words make no pair", async () => {
  const { store, clock } = fresh();
  const pairs = openPairs({ store, kernels, now: clock.now });
  pairs.missed("the docs"); await pairs.personDid({ verb: "open", url: "https://a.example/" });
  pairs.missed("the docs"); assert.equal((await pairs.personDid({ verb: "open", url: "https://b.example/" })).kind, "note");
  assert.equal((await pairs.records()).length, 0);
});

test("only short command words: no question, at most 6 words, nothing after a model acted, nothing after too long", async () => {
  const { store, clock } = fresh();
  const pairs = openPairs({ store, kernels, now: clock.now });
  const site = { verb: "open", url: "https://example.org/" };
  assert.equal(await twice(pairs, "what is on example org?", site, clock), null, "a question");
  assert.equal(await twice(pairs, "please go and open the example org site", site, clock), null, "7 words");
  for (let i = 0; i < 2; i += 1) { pairs.missed("example site"); pairs.acted(); assert.equal(await pairs.personDid(site), null, "after a model acted"); }
  for (let i = 0; i < 2; i += 1) { pairs.missed("example place"); clock.step(200000); assert.equal(await pairs.personDid(site), null, "too long after"); }
  assert.equal(await twice(pairs, "read this page", { verb: "snapshot" }, clock), null, "a fixed phrase");
  assert.equal(await twice(pairs, "plain one", { verb: "open", url: "http://example.org/" }, clock), null, "plain http");
  assert.equal(await pairs.personDid(site), null, "no words before");
  assert.equal((await pairs.records()).length, 0);
});

test("a pair ends after two failed uses in a row, or the person's Remove; the record only grows", async () => {
  const { store, clock } = fresh();
  const pairs = openPairs({ store, kernels, now: clock.now });
  await twice(pairs, "my news", { verb: "open", url: "https://news.example/" }, clock);
  await pairs.used("my news", false);
  await pairs.used("my news", true);
  await pairs.used("my news", false);
  assert.equal((await pairs.records()).length, 1, "not two in a row");
  await pairs.used("my news", false);
  assert.equal((await pairs.records()).length, 0, "ended");
  const events = await pairs.events();
  assert.deepEqual(events.map((e) => e.kind), ["note", "pair", "use", "use", "use", "use", "end"]);
  for (let i = 1; i < events.length; i += 1) assert.ok(events[i].prev, "each names the one before");
  await twice(pairs, "my news", { verb: "open", url: "https://news.example/" }, clock);
  assert.equal((await pairs.records()).length, 1, "paired again after an end only by two more opens");
  await pairs.remove("My news!");
  assert.equal((await pairs.records()).length, 0);
});
