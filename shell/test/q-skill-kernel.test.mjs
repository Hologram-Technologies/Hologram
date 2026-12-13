// The skill kernel decides what the hand-written mirror in q-skills.mjs used to (QSkill.lex.tex: admitRecord, actClass,
// silentOk, needsConfirm, callAsks, leastCaller). Before the mirror was deleted, this test held the kernel against it
// on every vector-like case and on 3,000 records made from a fixed seed: any disagreement is a failure. The mirror's
// rules are kept below, in this test only, as the oracle; nothing in the shell runs them.
import test from "node:test";
import assert from "node:assert/strict";
import { admit, classOf, leastCaller, shapeOf, READS, WRITES, SKILL_SCHEMA } from "../q-skills.mjs";
import { kernels } from "./helpers.mjs";

// ---- The mirror as it was on main at 26e71b98 (q-skills.mjs), the decisions only ----
const FROM = ["person", "model", "agent"];
const isHole = (s) => s && typeof s === "object" && Number.isInteger(s.hole);
const fits = (slots, words) => slots.length === words.length && slots.every((s, i) => (isHole(s) ? words[i].length > 0 : s.lit === words[i]));
const mirror = {
  // shapeOf's checks that were the model's: at least one call, each tool in the table and not skill.save/run/alias,
  // each hole a call uses bound by the words; then shadows.
  admit: (r, tools, fixed) => r.calls.length >= 1
    && r.calls.every((c) => tools.has(c.tool) && !["skill.save", "skill.run", "skill.alias"].includes(c.tool))
    && r.calls.every((c) => c.args.every((a) => !isHole(a.slot) || a.slot.hole < r.words.filter(isHole).length))
    && !fixed.some((f) => fits(r.words, f)),
  act: (r) => r.calls.some((c) => !READS.has(c.tool)),
  silent: (r) => !mirror.act(r),
  asks: (r, tool) => !READS.has(tool) && (r.from !== "person" || r.tainted),
  confirm: (r) => !mirror.silent(r) || r.calls.some((c) => WRITES.has(c.tool) && c.args.length > 0 && isHole(c.args[0].slot)),
  least: (a, b) => FROM[Math.max(FROM.indexOf(a), FROM.indexOf(b))],
};

// ---- Records from a fixed seed ----
function rng(seed) { let x = seed >>> 0; return () => ((x = (x * 1664525 + 1013904223) >>> 0) / 2 ** 32); }
const VOCAB = ["docs", "open", "my", "files", "list", "zig", "show", "the", "page", "run"];
const KNOWN = [...READS].slice(0, 6).concat(["machine.run", "machine.type", "browser_type", "write_file", "web.follow"]);
const ALL = [...KNOWN, "evil.tool", "skill.save", "skill.run", "skill.alias", "skill.list"];
function recordFrom(r) {
  const pick = (xs) => xs[Math.floor(r() * xs.length)];
  const n = 1 + Math.floor(r() * 5);
  let holes = 0;
  const words = Array.from({ length: n }, () => (r() < 0.35 ? { hole: holes++ } : { lit: pick(VOCAB) }));
  const calls = Array.from({ length: Math.floor(r() * 4) }, () => ({
    tool: pick(ALL),
    args: Array.from({ length: Math.floor(r() * 3) }, (_, i) => {
      const k = r();
      const slot = k < 0.4 ? { hole: Math.floor(r() * (holes + 2)) } : k < 0.6 ? { lit: Math.floor(r() * 9) } : k < 0.7 ? { lit: r() < 0.5 } : { lit: pick(VOCAB) };
      return { name: `a${i}`, slot };
    }),
  }));
  return { schema: SKILL_SCHEMA, words, calls, from: pick(FROM), tainted: r() < 0.3 };
}
function tableFrom(r) { return new Set(ALL.filter(() => r() < 0.7)); }
function fixedFrom(r, record) {
  const out = [];
  for (let i = Math.floor(r() * 4); i > 0; i -= 1) out.push(Array.from({ length: 1 + Math.floor(r() * 5) }, () => VOCAB[Math.floor(r() * VOCAB.length)]));
  // Often one phrase the record's words would take, so shadowing is tried as often as not.
  if (r() < 0.5) out.push(record.words.map((s) => (isHole(s) ? VOCAB[Math.floor(r() * VOCAB.length)] : s.lit)));
  return out;
}

test("the skill kernel and the mirror it replaced agree on 3,000 records: admission, class, asks and confirm", { timeout: 600_000 }, async () => {
  const r = rng(20261213);
  const counts = { records: 0, admitted: 0, refused: 0, act: 0, confirm: 0, asks: 0, shadowed: 0 };
  for (let i = 0; i < 3000; i += 1) {
    const record = shapeOf(recordFrom(r));
    const tools = tableFrom(r), fixed = fixedFrom(r, record);
    const kernelSays = await admit(kernels, record, tools, fixed);
    assert.equal(kernelSays, mirror.admit(record, tools, fixed), `admission differs on ${JSON.stringify({ record, tools: [...tools], fixed })}`);
    counts.records += 1; counts[kernelSays ? "admitted" : "refused"] += 1;
    if (!kernelSays && mirror.admit(record, tools, [])) counts.shadowed += 1;
    if (!record.calls.length) continue;
    const c = await classOf(kernels, record);
    assert.equal(c.act, mirror.act(record), `class differs on ${JSON.stringify(record)}`);
    assert.equal(c.silent, mirror.silent(record), `silent differs on ${JSON.stringify(record)}`);
    assert.equal(c.confirm, mirror.confirm(record), `confirm differs on ${JSON.stringify(record)}`);
    for (const call of record.calls) assert.equal(await c.asks(call.tool), mirror.asks(record, call.tool), `asks differs at ${call.tool} on ${JSON.stringify(record)}`);
    counts.act += c.act ? 1 : 0; counts.confirm += c.confirm ? 1 : 0; for (const x of record.calls) counts.asks += (await c.asks(x.tool)) ? 1 : 0;
    // and a tool it does not call, as the mirror answered from the tool alone
    const other = ALL[i % ALL.length];
    assert.equal(await c.asks(other), mirror.asks(record, other), `asks differs at ${other}, not called, on ${JSON.stringify(record)}`);
  }
  // Every branch was tried: some admitted, some refused, some by a shadowed phrase alone; acts, confirms and asks.
  for (const k of ["admitted", "refused", "shadowed", "act", "confirm", "asks"]) assert.ok(counts[k] > 50, `${k}: ${counts[k]}`);
  console.log(`# skill kernel against the mirror: ${JSON.stringify(counts)}`);
});

test("the least of two callers, for every pair", async () => {
  for (const a of FROM) for (const b of FROM) assert.equal(await leastCaller(kernels, a, b), mirror.least(a, b), `${a} ${b}`);
});

test("the skill kernel refuses a request that is not its own, and the shell says so", async () => {
  assert.match(await kernels.skill.decide("9 1"), /^refused: ask the skill kernel/);
  assert.match(await kernels.skill.decide("2 1"), /^refused/);
  assert.equal(await kernels.skill.decide("2 1 2"), "2");
});
