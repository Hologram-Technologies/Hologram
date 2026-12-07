// The observer against its model and against the flow it watches: opening an app behaves identically with the
// observer on, off and absent; what it records is named by κ with the kind written; it answers two verbs and
// refuses the rest; it keeps a bounded record; and it reaches no network and no storage.
import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { openApp } from "../open.mjs";
import { blake3Hex } from "../hash.mjs";
import { checkStructure } from "../structure.mjs";
import { CAPACITY, KIND_BYTES, KIND_STRUCTURE, READ_ONLY, VERBS, answerOf, createObserver, root, sameKappa } from "../observer.mjs";
import { SPECS, at, bytes, everyRequest, json, kernels } from "./helpers.mjs";

const FIXTURES = ["../fixtures/Calculator.holo", "../fixtures/capability-gate.holo"];
const enc = new TextEncoder();
const dec = new TextDecoder();
const later = () => new Promise((done) => setTimeout(done, 5));

/** Everything a participant can see of an opened app: every field that is data, and which handles exist. */
const experienceOf = (opened) => JSON.stringify(opened, (key, value) => (typeof value === "function" ? "handle" : value instanceof Uint8Array ? Array.from(value) : value));

test("the door: the shell's observer answers the model's acceptance vectors, one for one", async () => {
  const model = await readFile(at("../../observer/app/src/App.lex.tex"), "utf8");
  const vectors = [...model.matchAll(/request := 0x([0-9a-f]*), response := 0x([0-9a-f]*)/g)].map(([, q, r]) => [dec.decode(Buffer.from(q, "hex")), dec.decode(Buffer.from(r, "hex"))]);
  assert.ok(vectors.length >= 5 && vectors.some(([, r]) => r === READ_ONLY) && vectors.some(([, r]) => r === "allow"));
  for (const [request, response] of vectors) assert.equal(answerOf(request), response, request);
  for (const verb of VERBS) assert.ok(vectors.some(([request]) => request === verb), `the model has no vector for ${verb}`);
});

test("for every combination of facts, opening is the same with the observer on, off and absent", async () => {
  const spec = await json(SPECS.launchVerdict);
  const stub = { name: "stub", vectors: [], dispatch: async () => enc.encode("ran") };
  const on = createObserver(), off = createObserver();
  off.turn(false);
  let count = 0;
  for (const facts of everyRequest(spec)) {
    const inspector = async () => ({ facts, app: stub, replay: null, error: null });
    const absent = await openApp(new Uint8Array(), kernels, { inspector });
    const watched = await openApp(new Uint8Array(), kernels, { inspector, observer: on });
    const unwatched = await openApp(new Uint8Array(), kernels, { inspector, observer: off });
    assert.equal(experienceOf(watched), experienceOf(absent), JSON.stringify(facts));
    assert.equal(experienceOf(unwatched), experienceOf(absent), JSON.stringify(facts));
    count += 1;
  }
  await later();
  assert.equal(on.size, Math.min(count, CAPACITY));
  assert.equal(off.size, 0);
});

for (const fixture of FIXTURES) {
  test(`${fixture}: opens and answers the same watched and unwatched, and the open is recorded by κ`, async () => {
    const good = await bytes(fixture);
    const observer = createObserver();
    const absent = await openApp(good, kernels);
    const watched = await openApp(good, kernels, { observer });
    assert.equal(watched.verdict, "verified");
    assert.equal(experienceOf(watched), experienceOf(absent));
    for (const vector of watched.vectors.slice(0, 5)) {
      assert.equal(dec.decode(await watched.dispatch(vector.request)), dec.decode(await absent.dispatch(vector.request)));
    }
    assert.equal(observer.size, 0, "nothing is recorded before the open has returned");
    await later();
    const [seen] = await observer.ask("perceive");
    assert.deepEqual(seen.observation.subject, { kind: KIND_BYTES, value: `blake3:${blake3Hex(good)}` });
    assert.equal(seen.observation.verb, "open");
    assert.equal(seen.observation.verdict, "verified");
    // The observation's own κ is the structural address of the observation: recomputed here, not trusted.
    assert.equal(seen.kappa.kind, KIND_STRUCTURE);
    assert.equal(await checkStructure(enc.encode(JSON.stringify(seen.observation)), { profile: seen.kappa.profile, sha256: seen.kappa.value }), "match");
    // A blocked open is recorded too, as blocked, under the altered bytes' own κ.
    const altered = good.slice(); altered[altered.length - 1] ^= 1;
    assert.equal(experienceOf(await openApp(altered, kernels, { observer })), experienceOf(await openApp(altered, kernels)));
    await later();
    const journey = await observer.ask("journey", { kind: KIND_BYTES, value: `blake3:${blake3Hex(altered)}` });
    assert.deepEqual(journey.map((entry) => entry.observation.verdict), ["blocked"]);
    assert.equal((await observer.ask("journey", seen.observation.subject)).length, 1);
  });
}

test("an observer that throws, or is slow to name what it saw, changes nothing", async () => {
  const good = await bytes(FIXTURES[0]);
  const absent = await openApp(good, kernels);
  const throws = { saw() { throw new Error("planted"); } };
  assert.equal(experienceOf(await openApp(good, kernels, { observer: throws })), experienceOf(absent));
  const failing = createObserver({ address: async () => { throw new Error("planted"); } });
  assert.equal(experienceOf(await openApp(good, kernels, { observer: failing })), experienceOf(absent));
  await later();
  assert.deepEqual((await failing.ask("perceive")).map((entry) => entry.kappa), [null]);
});

test("what a flow hands over cannot be reached or changed through the record", async () => {
  const observer = createObserver();
  const fact = { verb: "open", subject: { kind: KIND_BYTES, value: "blake3:00" }, facts: { seal: "intact" } };
  assert.equal(observer.saw(fact), undefined);
  const [first] = await observer.ask("perceive");
  first.observation.facts.seal = "changed"; first.observation.subject.value = "changed";
  assert.equal(fact.facts.seal, "intact");
  const [again] = await observer.ask("perceive");
  assert.equal(again.observation.facts.seal, "intact");
  assert.equal(again.observation.subject.value, "blake3:00");
  assert.equal(observer.saw({ cyclic: (() => { const a = {}; a.a = a; return a; })() }), undefined);
  assert.equal(observer.size, 1);
});

test("two verbs are answered and every other is refused as read-only", async () => {
  const observer = createObserver();
  observer.saw({ verb: "open", subject: null });
  assert.equal((await observer.ask("perceive")).length, 1);
  assert.deepEqual(await observer.ask("journey", { kind: KIND_BYTES, value: "blake3:none" }), []);
  for (const verb of ["write", "erase", "act", "", "perceive now", undefined]) {
    await assert.rejects(observer.ask(verb), (error) => error.code === "observer.read-only" && error.reason === READ_ONLY, String(verb));
  }
  assert.deepEqual(Object.keys(observer).sort(), ["ask", "on", "saw", "size", "turn"]);
});

test("the record holds at most its capacity, the oldest leaving first", async () => {
  const observer = createObserver({ capacity: 4 });
  for (let i = 0; i < 9; i += 1) observer.saw({ verb: "open", n: i });
  assert.equal(observer.size, 4);
  assert.deepEqual((await observer.ask("perceive")).map((entry) => entry.observation.sequence), [5, 6, 7, 8]);
  for (let i = 0; i < 2 * CAPACITY; i += 1) root.saw({ verb: "open", n: i });
  assert.equal(root.size, CAPACITY);
});

test("addresses of different kinds are never the same, whatever their values", () => {
  assert.equal(sameKappa({ kind: KIND_BYTES, value: "x" }, { kind: KIND_STRUCTURE, value: "x" }), false);
  assert.equal(sameKappa({ kind: KIND_BYTES, value: "x" }, { kind: KIND_BYTES, value: "x" }), true);
  assert.equal(sameKappa({ kind: KIND_BYTES, value: "x" }, { kind: KIND_BYTES, value: "y" }), false);
  assert.equal(sameKappa(null, null), false);
});

test("the observer reaches no network and no storage", async () => {
  const source = await readFile(at("../observer.mjs"), "utf8");
  const code = source.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
  for (const reach of ["fetch", "XMLHttpRequest", "WebSocket", "EventSource", "sendBeacon", "indexedDB", "localStorage", "sessionStorage", "caches", "navigator", "postMessage", "BroadcastChannel", "import("]) {
    assert.equal(code.includes(reach), false, `observer.mjs mentions ${reach}`);
  }
  assert.deepEqual([...code.matchAll(/from "([^"]+)"/g)].map((m) => m[1]), ["./structure.mjs"]);
  // And at run time: with every way out replaced by a trap, a full record-and-read cycle springs none.
  const traps = ["fetch", "XMLHttpRequest", "WebSocket", "EventSource"];
  const before = traps.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]);
  let sprung = 0;
  for (const name of traps) Object.defineProperty(globalThis, name, { configurable: true, writable: true, value: function trap() { sprung += 1; throw new Error(`${name} was reached`); } });
  try {
    const observer = createObserver();
    for (let i = 0; i < 20; i += 1) observer.saw({ verb: "open", subject: { kind: KIND_BYTES, value: `blake3:${i}` } });
    const seen = await observer.ask("perceive");
    assert.equal(seen.length, 20);
    assert.ok(seen.every((entry) => entry.kappa?.kind === KIND_STRUCTURE));
    await observer.ask("journey", { kind: KIND_BYTES, value: "blake3:3" });
  } finally {
    for (const [name, descriptor] of before) { if (descriptor) Object.defineProperty(globalThis, name, descriptor); else delete globalThis[name]; }
  }
  assert.equal(sprung, 0);
});
