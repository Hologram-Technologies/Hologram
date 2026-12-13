// A fact from a file is kept only with its source, exactly quoted: decided by Q's kernel (request 6), never here.
import test from "node:test";
import assert from "node:assert/strict";
import { judgeFact, sourceKappa, whyFact, FOUND } from "../q-source.mjs";
import { kernels } from "./helpers.mjs";

const source = "Notes.\nThe meeting moved to Thursday at 10. Bring the café receipts.\n";
const kappa = sourceKappa(source);
const at = (s) => { const i = Array.from(source).join("").indexOf(s); return [Array.from(source.slice(0, i)).length, Array.from(source.slice(0, i)).length + Array.from(s).length]; };

test("an exact quote of its named source is kept, labelled found in source", async () => {
  const [begin, stop] = at("moved to Thursday at 10");
  const f = await judgeFact(kernels, { source, recorded: kappa, begin, stop, quote: "moved to Thursday at 10" });
  assert.equal(f.kept, true);
  assert.equal(f.label, FOUND);
  assert.match(whyFact(f, "notes.txt"), /notes\.txt, characters \d+–\d+ \(found in source\)/);
  assert.doesNotMatch(whyFact(f, "notes.txt"), /verified/i);
});

test("characters, not bytes: a quote past an accented letter keeps its place", async () => {
  const [begin, stop] = at("café receipts");
  assert.equal((await judgeFact(kernels, { source, recorded: kappa, begin, stop, quote: "café receipts" })).kept, true);
});

test("held, each with its reason: off by one, empty, past the end, changed source, no source, misquoted", async () => {
  const [begin, stop] = at("moved to Thursday at 10");
  const q = "moved to Thursday at 10";
  const cases = [
    [{ begin, stop: stop + 1, quote: q }, "quote_not_found"],
    [{ begin: begin + 1, stop, quote: q }, "quote_not_found"],
    [{ begin, stop: begin, quote: "" }, "quote_not_found"],
    [{ begin, stop: 10_000, quote: q }, "range_outside_source"],
    [{ begin, stop, quote: q, recorded: sourceKappa(source + " ") }, "no_source"],
    [{ begin, stop, quote: q, recorded: null }, "no_source"],
    [{ begin, stop, quote: "moved to Friday at 10" }, "quote_not_found"],
    [{ begin, stop, quote: "Moved to Thursday at 10" }, "quote_not_found"],
  ];
  for (const [c, reason] of cases) {
    const f = await judgeFact(kernels, { source, recorded: kappa, ...c });
    assert.equal(f.kept, false, JSON.stringify(c));
    assert.equal(f.reason, reason, JSON.stringify(c));
    assert.match(whyFact(f, "notes.txt"), /^Held/);
  }
});

test("a quote too long for one request is refused here, never cut", async () => {
  const big = "x".repeat(900);
  await assert.rejects(judgeFact(kernels, { source: big, recorded: sourceKappa(big), begin: 0, stop: 900, quote: big }), /split it/);
});
