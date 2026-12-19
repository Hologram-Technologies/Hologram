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
  assert.equal(events[0].words, undefined, "a note holds no words");
  for (let i = 1; i < events.length; i += 1) assert.ok(events[i].prev, "each names the one before");
  await twice(pairs, "my news", { verb: "open", url: "https://news.example/" }, clock);
  assert.equal((await pairs.records()).length, 1, "paired again after an end only by two more opens");
  await pairs.remove("My news!");
  assert.equal((await pairs.records()).length, 0);
});

test("a note keeps the words' BLAKE3 label and the host, never the words", async () => {
  const { store, clock } = fresh();
  const pairs = openPairs({ store, kernels, now: clock.now });
  pairs.missed("my secret is hunter2");
  await pairs.personDid({ verb: "open", url: "https://example.org/" });
  const [note] = await pairs.events();
  assert.equal(note.kind, "note");
  assert.equal(JSON.stringify(note).includes("hunter2"), false);
  assert.match(note.note, /^blake3:[0-9a-f]{64} open example\.org$/);
});

test("two windows writing at once both keep their pairs", async () => {
  const { store, clock } = fresh();
  const a = openPairs({ store, kernels, now: clock.now });
  const b = openPairs({ store, kernels, now: clock.now });
  await a.load(); await b.load();
  await twice(a, "alpha", { verb: "open", url: "https://a.example/" }, clock);
  await twice(b, "beta", { verb: "open", url: "https://b.example/" }, clock);
  const words = (await openPairs({ store, kernels, now: clock.now }).records()).map((r) => r.words).sort();
  assert.deepEqual(words, ["alpha", "beta"]);
});

test("a checkpoint keeps every pair and note count after many uses, and reading stops at it", async () => {
  const { store, clock } = fresh();
  const pairs = openPairs({ store, kernels, now: clock.now, check: 10 });
  await twice(pairs, "my news", { verb: "open", url: "https://news.example/" }, clock);
  pairs.missed("half way"); await pairs.personDid({ verb: "open", url: "https://h.example/" });
  for (let i = 0; i < 25; i += 1) await pairs.used("my news", true);
  const again = openPairs({ store, kernels, now: clock.now, check: 10 });
  const read = await again.events();
  assert.equal(read[0].kind, "checkpoint");
  assert.ok(read.length <= 10);
  const [r] = await again.records();
  assert.equal(r.words, "my news");
  assert.equal(r.uses, 25);
  again.missed("half way");
  assert.equal((await again.personDid({ verb: "open", url: "https://h.example/x" })).kind, "pair", "the note survived the checkpoint");
});

test("within 30 seconds of a use, going back or to another page on the pair's host fails it; two end the pairing", async () => {
  const { store, clock } = fresh();
  let front = "https://start.example/";
  const pairs = openPairs({ store, kernels, now: clock.now, where: () => front });
  await twice(pairs, "the weather", { verb: "open", url: "https://bbc.example/weather" }, clock);
  pairs.acted(); await pairs.used("the weather", true); clock.step(5000);
  assert.equal((await pairs.personDid({ verb: "open", url: "https://start.example/" })).ok, false, "back to where they were");
  pairs.acted(); await pairs.used("the weather", true); clock.step(5000);
  await pairs.personDid({ verb: "open", url: "https://bbc.example/news" });
  assert.equal((await pairs.records()).length, 0, "another page on the pair's host, twice: ended");
  await twice(pairs, "the news", { verb: "open", url: "https://n.example/" }, clock);
  pairs.acted(); await pairs.used("the news", true);
  clock.step(60000);
  assert.equal(await pairs.personDid({ verb: "open", url: "https://start.example/" }), null, "later is not counted");
  assert.equal((await pairs.records()).length, 1);
});

test("opening another site soon after a use is ordinary browsing: the use stays counted", async () => {
  const { store, clock } = fresh();
  const pairs = openPairs({ store, kernels, now: clock.now, where: () => "https://start.example/" });
  await twice(pairs, "my mail", { verb: "open", url: "https://mail.example/" }, clock);
  for (let i = 0; i < 2; i += 1) {
    pairs.acted(); await pairs.used("my mail", true); clock.step(20000);
    assert.equal(await pairs.personDid({ verb: "open", url: "https://github.com/" }), null);
  }
  const [r] = await pairs.records();
  assert.equal(r.uses, 2);
  assert.equal(r.fails, 0);
});

test("a conflict on the checkpoint's own write never writes the event twice", async () => {
  const { store, clock } = fresh();
  const b = openPairs({ store, kernels, now: clock.now });
  let armed = false;
  let last = null;
  const forA = { ...store,
    getTag: (...a) => store.getTag(...a), getBlob: (...a) => store.getBlob(...a),
    putBlob: async (bytes) => { last = new TextDecoder().decode(bytes); return store.putBlob(bytes); },
    setTag: async (...a) => {
      if (armed && JSON.parse(last).kind === "checkpoint") { armed = false; b.missed("other words"); clock.step(500); await b.personDid({ verb: "open", url: "https://o.example/" }); }
      return store.setTag(...a);
    } };
  const a = openPairs({ store: forA, kernels, now: clock.now, check: 3 });
  await twice(a, "the paper", { verb: "open", url: "https://paper.example/" }, clock);
  await b.load();
  armed = true;
  await a.used("the paper", false);
  const events = await openPairs({ store, kernels, now: clock.now }).events();
  const all = [];
  for (let label = await store.getTag(PAIRS_REPOSITORY, "person"); label; ) { const e = JSON.parse(new TextDecoder().decode(await store.getBlob(label))); all.push(e.kind); label = e.prev; }
  assert.equal(all.filter((k) => k === "use").length, 1, all.join(" <- "));
  assert.ok(all.includes("checkpoint"));
  const [r] = await openPairs({ store, kernels, now: clock.now }).records();
  assert.equal(r?.fails, 1, "one failure stays one");
  assert.ok(events.length >= 1);
});
