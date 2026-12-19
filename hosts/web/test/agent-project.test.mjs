// What a derived file may be called (docs/HOLO-BUILD-PLAN.md, step 3.1), the body: agent-project.mjs gives the label
// the `project` word answers, and "not projected" where nothing was established. The word is not in the agent kernel
// yet, so the decision was its rule table; it is now the agent kernel's word (HK-75, provisional).
import assert from "node:assert/strict";
import test from "node:test";
import { isDerived, projectTable, projectionOf } from "../agent-project.mjs";
import { answer } from "../ide-bridge.mjs";
import { kernels } from "./helpers.mjs";

const FULL = { kind: "certified", writer: "toolchain", app: "proved", bytes: "same", target: "gated", certificate: "checked" };

test("the project word's table holds its guarantees on every request", async () => {
  const fields = { kind: ["certified", "bindings"], writer: ["toolchain", "agent", "person"], app: ["proved", "unproved"], bytes: ["same", "differ"], target: ["gated", "ungated"], certificate: ["checked", "intact", "failed", "absent"] };
  const all = Object.entries(fields).reduce((acc, [name, values]) => acc.flatMap((a) => values.map((v) => ({ ...a, [name]: v }))), [{}]);
  assert.equal(all.length, 192);
  let projected = 0;
  for (const r of all) {
    const said = await projectTable(r, kernels);
    const sound = r.writer === "toolchain" && r.app === "proved" && r.bytes === "same";
    const want = !sound ? "refuse" : r.kind === "bindings" ? "bindings" : r.target === "ungated" ? "refuse" : r.certificate === "checked" ? "projected" : r.certificate === "intact" ? "intact" : "refuse";
    assert.equal(said, want, JSON.stringify(r));
    projected += said === "projected" ? 1 : 0;
  }
  assert.equal(projected, 1, "one request in 192 is called projected: the full case");
});

test("a file is derived when it lies under a .prism folder, and only then", () => {
  assert.deepEqual(["app/.prism/build/app.holo", ".prism/x", "a/b/.prism/c/d.rs"].map(isDerived), [true, true, true]);
  assert.deepEqual(["app/src/App.lex.tex", "app/prism.toml", "app/.prismatic/x", "prism/.prismx", "", null].map(isDerived), [false, false, false, false, false, false]);
});

test("a derived file with nothing established is not projected; the label is the word's answer and nothing else", async () => {
  assert.equal(await projectionOf("app/src/App.lex.tex", FULL), null, "the model is not a derived file, whatever is claimed of it");
  const none = await projectionOf("app/.prism/rust/src/lib.rs");
  assert.deepEqual([none.derived, none.label], [true, "not projected"]);
  assert.match(none.says, /Not projected: nothing here has established that it is\./);
  // Facts that are not all there establish nothing.
  assert.equal((await projectionOf("app/.prism/x.rs", { ...FULL, certificate: undefined })).label, "not projected");
  assert.equal((await projectionOf("app/.prism/x.rs", { kind: "certified" })).label, "not projected");
  // Each answer has its own words, and integrity alone is never called projected.
  assert.equal((await projectionOf("app/.prism/x.rs", FULL)).label, "projected");
  const intact = await projectionOf("app/.prism/x.rs", { ...FULL, certificate: "intact" });
  assert.equal(intact.label, "intact");
  assert.match(intact.says, /the certified crate, recomputed here. Its proofs were not re-checked here./);
  const bindings = await projectionOf("app/.prism/client.ts", { ...FULL, kind: "bindings", target: "ungated", certificate: "absent" });
  assert.equal(bindings.label, "bindings");
  assert.match(bindings.says, /Not a projection of the model/);
  for (const facts of [{ ...FULL, writer: "agent" }, { ...FULL, writer: "person" }, { ...FULL, app: "unproved" }, { ...FULL, bytes: "differ" }, { ...FULL, target: "ungated" }, { ...FULL, certificate: "failed" }, { ...FULL, certificate: "absent" }]) assert.equal((await projectionOf("app/.prism/x.rs", facts)).label, "not projected", JSON.stringify(facts));
  // A word that answers something that is no answer names nothing.
  assert.equal((await projectionOf("app/.prism/x.rs", FULL, { decide: async () => "certainly" })).label, "not projected");
});

test("through the bridge: the editor names a path and is told the label; what it says of the file establishes nothing", async () => {
  const ask = (ai, args) => answer({ kernels, walled: true, space: {}, build: {}, ai, notify: () => {} }, "ai.projection", [args]);
  assert.equal(await ask({}, { path: "app/src/App.lex.tex" }), null);
  assert.equal((await ask({}, { path: "/app/.prism/rust/src/lib.rs" })).label, "not projected");
  assert.equal((await ask({}, { path: "app/.prism/rust/src/lib.rs", facts: FULL, ...FULL, label: "projected" })).label, "not projected", "facts the editor sends are not read");
  // Only the holospace's own side can bring facts.
  const asked = [];
  const ai = { projectionFacts: async (path) => { asked.push(path); return { ...FULL, certificate: "intact" }; } };
  assert.equal((await ask(ai, { path: "app/.prism/rust/src/lib.rs" })).label, "intact");
  assert.deepEqual(asked, ["app/.prism/rust/src/lib.rs"]);
});
