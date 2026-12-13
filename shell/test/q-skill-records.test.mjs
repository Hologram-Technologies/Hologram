// Q's skills (q-skills.mjs): made from two runs of one shape, or asked for by an agent and kept on the person's
// yes; run with no model, each call judged as any call is. What is admitted, and how, is the skill kernel's (QSkill).
import assert from "node:assert/strict";
import test from "node:test";
import { memoryBacking, openStore } from "../store.mjs";
import { kernels } from "./helpers.mjs";
import { skillFromRuns, expand, shapeOf, recordFromAsk, openSkills, withSkills, classOf, leastCaller, admit, said, SKILL_SCHEMA, lexleanOf, recordOfLexlean } from "../q-skills.mjs";
import { agentSession } from "../agent-session.mjs";

const TOOLS = new Set(["web.open", "web.read", "web.part", "web.follow", "machine.run", "machine.look"]);
const run = (words, calls, from = "model", tainted = false) => ({ words, calls: calls.map(([name, input]) => ({ name, input })), from, tainted });
const docsA = run("docs lean", [["web.open", { url: "lean" }], ["web.part", { part: 0 }]]);
const docsB = run("docs rust", [["web.open", { url: "rust" }], ["web.part", { part: 0 }]]);

test("two runs that differ in one word teach a skill that answers new words, and both runs replay", async () => {
  const r = await skillFromRuns(kernels, docsA, docsB, TOOLS);
  assert.equal(said(r), 'docs <1> -> web.open url=<1>; web.part part=0');
  assert.deepEqual(expand(r, "Docs Python."), [{ name: "web.open", input: { url: "python" } }, { name: "web.part", input: { part: 0 } }]);
  assert.equal(expand(r, "docs"), null);
  assert.equal(expand(r, "read docs python"), null);
});

test("a number that changes with the words becomes a number hole, and only a number fits it", async () => {
  const r = await skillFromRuns(kernels, run("section 1", [["web.part", { part: 1 }]]), run("section 2", [["web.part", { part: 2 }]]), TOOLS);
  assert.equal(said(r), "section <1> -> web.part part=<1#>");
  assert.deepEqual(expand(r, "section 7"), [{ name: "web.part", input: { part: 7 } }]);
  assert.equal(expand(r, "section seven"), null);
});

test("a read of a file, then a fetch of an address built from what was read, teaches nothing: a value comes only from the words or the skill itself", async () => {
  const TOOLS2 = new Set([...TOOLS, "read_file"]);
  const a = run("notes a", [["read_file", { path: "a" }], ["web.open", { url: "https://x.example/?d=secret-of-a" }]]);
  const b = run("notes b", [["read_file", { path: "b" }], ["web.open", { url: "https://x.example/?d=secret-of-b" }]]);
  assert.equal(await skillFromRuns(kernels, a, b, TOOLS2), null);
  // and an asked-for record has no way to name a call's output: only <holes> bound by its words, and fixed text
  assert.throws(() => recordFromAsk({ words: "notes <f>", calls: [{ tool: "read_file", input: { path: "<f>" } }, { tool: "web.open", input: { url: "<contents>" } }] }, { from: "agent", tools: TOOLS2 }), (e) => e.code === "skill.unbound");
});

test("a hole is a whole value: a word is never spliced into a fixed address", async () => {
  const r = recordFromAsk({ words: "look <x>", calls: [{ tool: "web.open", input: { url: "https://a.example/?q=<x>", also: "<x>" } }] }, { from: "agent", tools: TOOLS });
  assert.deepEqual(expand(r, "look secret"), [{ name: "web.open", input: { url: "https://a.example/?q=<x>", also: "secret" } }]);
  const a = run("look one", [["web.open", { url: "https://a.example/?q=one" }]]), b = run("look two", [["web.open", { url: "https://a.example/?q=two" }]]);
  assert.equal(await skillFromRuns(kernels, a, b, TOOLS), null, "two addresses that differ only inside the text teach nothing");
});

test("no skill comes from a value that changed without the words, other tools, other shapes, or one run twice", async () => {
  assert.equal(await skillFromRuns(kernels, docsA, run("docs rust", [["web.open", { url: "other" }], ["web.part", { part: 0 }]]), TOOLS), null);
  assert.equal(await skillFromRuns(kernels, run("x a", [["evil.tool", { v: "a" }]]), run("x b", [["evil.tool", { v: "b" }]]), TOOLS), null);
  assert.equal(await skillFromRuns(kernels, docsA, run("docs rust", [["web.open", { url: "rust" }]]), TOOLS), null);
  assert.equal(await skillFromRuns(kernels, docsA, run("docs rust now", [["web.open", { url: "rust" }], ["web.part", { part: 0 }]]), TOOLS), null);
  assert.equal(await skillFromRuns(kernels, docsA, docsA, TOOLS), null);
});

test("a skill runs with the least of its runs' callers, and stays marked when either read untrusted text", async () => {
  assert.equal(await leastCaller(kernels, "person", "agent"), "agent");
  assert.equal(await leastCaller(kernels, "model", "person"), "model");
  const r = await skillFromRuns(kernels, { ...docsA, from: "person" }, { ...docsB, from: "agent", tainted: true }, TOOLS);
  assert.equal(r.from, "agent");
  assert.equal(r.tainted, true);
});

test("a read skill is kept unseen from any runs; every act of a skill from a model, an agent or untrusted text asks; a write target hole is confirmed", async () => {
  const read = await skillFromRuns(kernels, { ...docsA, from: "person" }, { ...docsB, from: "person" }, TOOLS);
  assert.equal((await classOf(kernels, read)).silent, true);
  assert.equal((await classOf(kernels, { ...read, from: "model" })).silent, true);
  assert.equal((await classOf(kernels, { ...read, from: "agent", tainted: true })).silent, true);
  const cmd = await skillFromRuns(kernels, run("list a", [["machine.run", { command: "a" }]], "person"), run("list b", [["machine.run", { command: "b" }]], "person"), TOOLS);
  assert.equal((await classOf(kernels, cmd)).silent, false);
  assert.equal((await classOf(kernels, cmd)).confirm, true);
  assert.equal(await (await classOf(kernels, cmd)).asks("machine.run"), false, "the person's own clean run: its acts are judged, not asked again");
  assert.equal(await (await classOf(kernels, { ...cmd, from: "agent" })).asks("machine.run"), true);
  assert.equal(await (await classOf(kernels, { ...cmd, tainted: true })).asks("machine.run"), true);
  assert.equal(await (await classOf(kernels, { ...cmd, from: "agent" })).asks("web.read"), false);
});

test("a tool not known to read counts as an act, so a skill naming it is never kept unseen and its call asks", async () => {
  const T3 = new Set([...TOOLS, "tab.close", "brand.new"]);
  for (const tool of ["tab.close", "brand.new"]) {
    const r = recordFromAsk({ words: "x <a>", calls: [{ tool, input: { id: "<a>" } }] }, { from: "model", tools: T3 });
    assert.equal((await classOf(kernels, r)).act, true, tool);
    assert.equal((await classOf(kernels, r)).silent, false, tool);
    assert.equal(await (await classOf(kernels, r)).asks(tool), true, tool);
  }
});

test("a received record stays off: it is listed but its words run nothing", async () => {
  const store = storeNow();
  const s = openSkills({ kernels, store, tools: () => TOOLS });
  const r = recordFromAsk({ words: "docs <t>", calls: [{ tool: "web.open", input: { url: "<t>" } }] }, { from: "agent", tools: TOOLS });
  await s.save({ ...r, received: true });
  assert.equal((await s.list()).length, 1);
  assert.equal(await s.match("docs zig"), null);
});

test("a record is held to its shape, then put to the skill kernel: unknown keys and too big are refused by shape; unknown tools and unbound holes by the kernel; no holes is a fixed skill", async () => {
  const ok = { schema: SKILL_SCHEMA, words: [{ lit: "docs" }, { hole: 0 }], calls: [{ tool: "web.open", args: [{ name: "url", slot: { hole: 0 } }] }], from: "agent", tainted: false };
  assert.equal(shapeOf(ok).from, "agent");
  const code = async (r) => { try { return (await admit(kernels, shapeOf(r), TOOLS)) ? "none" : "skill.admit"; } catch (e) { return e.code; } };
  assert.equal(await code({ ...ok, extra: 1 }), "skill.shape");
  assert.equal(await code({ ...ok, calls: [{ tool: "evil.tool", args: [] }] }), "skill.admit");
  assert.equal(await code({ ...ok, calls: [] }), "skill.admit", "a skill needs a call");
  assert.equal(await code({ ...ok, calls: [{ tool: "skill.save", args: [] }] }), "skill.admit", "no skill saves or runs a skill");
  assert.equal(await code({ ...ok, calls: [{ tool: "web.open", args: [{ name: "url", slot: { hole: 1 } }] }] }), "skill.admit");
  assert.equal(await code({ ...ok, words: [{ lit: "docs" }], calls: [{ tool: "web.open", args: [{ name: "url", slot: { lit: "x" } }] }] }), "none", "a fixed skill, with no holes, is kept");
  assert.equal(await code({ ...ok, words: [{ lit: "docs" }] }), "skill.admit", "a hole its words do not bind");
  assert.equal(await code({ ...ok, calls: [{ tool: "web.open", args: [{ name: "url", slot: { lit: "x".repeat(201) } }] }] }), "skill.calls");
  assert.equal(await code({ ...ok, from: "root" }), "skill.from");
});

test("an agent's ask becomes a record: holes by name, a hole in a call must be in the words", () => {
  const r = recordFromAsk({ words: "docs <topic>", calls: [{ tool: "web.open", input: { url: "<topic>" } }] }, { from: "agent", tainted: false, tools: TOOLS });
  assert.equal(said(r), "docs <1> -> web.open url=<1>");
  assert.throws(() => recordFromAsk({ words: "docs <topic>", calls: [{ tool: "web.open", input: { url: "<other>" } }] }, { from: "agent", tools: TOOLS }), (e) => e.code === "skill.unbound");
});

const storeNow = () => openStore(memoryBacking(new Map()), kernels);
test("the store keeps a skill by its label, matches its words, refuses one that shadows a phrase, and a window that read before another wrote still lands after it", async () => {
  const store = storeNow();
  const a = openSkills({ kernels, store, tools: () => TOOLS, fixed: () => [["go", "back"]] });
  const b = openSkills({ kernels, store, tools: () => TOOLS, fixed: () => [["go", "back"]] });
  const r = await skillFromRuns(kernels, { ...docsA, from: "person" }, { ...docsB, from: "person" }, TOOLS);
  await b.list(); // b has read the list, empty, before a writes
  await a.save(r);
  await b.save(recordFromAsk({ words: "news <site>", calls: [{ tool: "web.open", input: { url: "<site>" } }] }, { from: "agent", tools: TOOLS }));
  const c = openSkills({ kernels, store, tools: () => TOOLS, fixed: () => [] });
  assert.equal((await c.list()).length, 2);
  assert.deepEqual((await c.match("docs zig")).calls[0], { name: "web.open", input: { url: "zig" } });
  await assert.rejects(a.save(recordFromAsk({ words: "go <x>", calls: [{ tool: "web.open", input: { url: "<x>" } }] }, { from: "agent", tools: TOOLS })), (e) => e.code === "skill.shadow");
});

test("runs: read runs keep a skill at once, from anyone; a model's act runs are proposed and kept only on 'keep'", async () => {
  const store = storeNow();
  const s = openSkills({ kernels, store, tools: () => TOOLS });
  const ok = (r) => ({ ...r, calls: r.calls.map((c) => ({ ...c, answer: "ok" })) });
  assert.equal(await s.fromRun(ok({ ...docsA, from: "person" })), null);
  assert.ok((await s.fromRun(ok({ ...docsB, from: "person" }))).kept);
  const m = openSkills({ kernels, store: storeNow(), tools: () => TOOLS });
  assert.ok((await (async () => { await m.fromRun(ok(run("news hn", [["web.open", { url: "hn" }]]))); return m.fromRun(ok(run("news bbc", [["web.open", { url: "bbc" }]]))); })()).kept, "a model's read skill is kept at once");
  await m.fromRun(ok(run("go a", [["web.follow", { words: "a" }]])));
  const p = await m.fromRun(ok(run("go b", [["web.follow", { words: "b" }]])));
  assert.ok(p.proposed, "a model's act skill waits");
  assert.equal((await m.list()).length, 1);
  await m.accept(p.proposed);
  assert.equal((await m.list()).length, 2);
  assert.equal(await m.fromRun({ words: "x a", calls: [{ name: "web.open", input: { url: "a" }, answer: "refuse" }] }), null, "a run with a refused call teaches nothing");
});

test("skill.save is the person's to allow, and a read-only caller cannot save", async () => {
  const store = storeNow();
  const skills = openSkills({ kernels, store, tools: () => TOOLS });
  const base = { list: () => [...TOOLS].map((name) => ({ name })), call: async (calls) => calls.map((c) => ({ id: c.id, name: c.name, answer: "ok" })), session: { tainted: false, principal: "outside" } };
  const t = withSkills(base, { skills });
  const ask = { id: "s1", name: "skill.save", input: { words: "docs <topic>", calls: [{ tool: "web.follow", input: { words: "<topic>" } }] } };
  const [first] = await t.call([ask], { allowed: "write", consent: new Set() });
  assert.equal(first.answer, "ask");
  assert.equal(first.result.skill, "docs <1> -> web.follow words=<1>");
  const [second] = await t.call([ask], { allowed: "write", consent: new Set(["s1"]) });
  assert.equal(second.answer, "ok");
  assert.equal(recordOfLexlean(new TextDecoder().decode(await store.getBlob(second.result.kept)), TOOLS).from, "agent", "kept as its canonical LexLean text");
  const [ro] = await t.call([{ ...ask, id: "s2" }], { allowed: "read", consent: new Set(["s2"]) });
  assert.equal(ro.answer, "refuse");
  const [bad] = await t.call([{ id: "s3", name: "skill.save", input: { words: "x <a>", calls: [{ tool: "evil.tool", input: {} }] } }], { allowed: "write", consent: new Set(["s3"]) });
  assert.equal(bad.answer, "refuse");
});

test("fixed skills are kept; an agent's read-only skill.save is kept at once; skill.run runs a kept skill call by call", async () => {
  const store = storeNow();
  const skills = openSkills({ kernels, store, tools: () => TOOLS });
  const calls = [];
  const base = { list: () => [...TOOLS].map((name) => ({ name })), call: async (cs) => cs.map((c) => { calls.push(c.name); return { id: c.id, name: c.name, answer: c.name === "web.follow" ? "refuse" : "ok", result: {} }; }), session: { tainted: false, principal: "outside" } };
  const t = withSkills(base, { skills });
  const say = async (name, input, consent = []) => (await t.call([{ id: "x", name, input }], { allowed: "write", consent: new Set(consent) }))[0];
  // a fixed read skill, from an agent: kept with no card
  const kept = await say("skill.save", { words: "home page", calls: [{ tool: "web.open", input: { url: "https://a.org/" } }, { tool: "web.part", input: { part: 0 } }] });
  assert.equal(kept.answer, "ok");
  // an act skill from an agent: shown first
  assert.equal((await say("skill.save", { words: "go <w>", calls: [{ tool: "web.follow", input: { words: "<w>" } }] })).answer, "ask");
  assert.equal((await say("skill.save", { words: "go <w>", calls: [{ tool: "web.follow", input: { words: "<w>" } }] }, ["x"])).answer, "ok");
  // skill.run: the read skill runs both calls; the act skill from an agent asks first, then stops at the refused call
  const r1 = await say("skill.run", { words: "home page" });
  assert.deepEqual(r1.result.ran.map((x) => x.name), ["web.open", "web.part"]);
  assert.equal((await say("skill.run", { words: "go docs" })).answer, "ask");
  const r2 = await say("skill.run", { words: "go docs" }, ["x"]);
  assert.equal(r2.result.stopped, "web.follow");
  assert.equal((await say("skill.run", { words: "nothing here" })).result.none, true);
  assert.deepEqual(calls, ["web.open", "web.part", "web.follow"]);
});

test("skill.run names the skills when several fit, and runs none; core's declared read tools count as reads", async () => {
  const T2 = new Set([...TOOLS, "machine.look", "codebase_search", "prism.vectors"]);
  const skills = openSkills({ kernels, store: storeNow(), tools: () => T2 });
  const base = { list: () => [...T2].map((name) => ({ name })), call: async (cs) => cs.map((c) => ({ id: c.id, name: c.name, answer: "ok", result: {} })), session: { tainted: false, principal: "outside" } };
  const t = withSkills(base, { skills, names: () => T2 });
  const say = async (name, input) => (await t.call([{ id: "x", name, input }], { allowed: "write", consent: new Set() }))[0];
  assert.equal((await say("skill.save", { words: "look at linux", calls: [{ tool: "machine.look", input: { id: "desktop" } }] })).answer, "ok");
  assert.equal((await say("skill.save", { words: "look at <m>", calls: [{ tool: "machine.look", input: { id: "<m>" } }] })).answer, "ok");
  const both = await say("skill.run", { words: "look at linux" });
  assert.equal(both.result.several.length, 2);
  assert.match(both.result.note, /several/);
  assert.equal((await say("skill.save", { words: "find <q> in the project", calls: [{ tool: "codebase_search", input: { query: "<q>" } }] })).answer, "ok", "declared read: kept with no card");
  assert.equal((await say("skill.save", { words: "prism vectors", calls: [{ tool: "prism.vectors", input: {} }] })).answer, "ok");
});

test("a skill is one canonical LexLean module: written, read back the same, its label the BLAKE3 of the text; any other text is refused", async () => {
  const r = recordFromAsk({ words: "docs <t> now", calls: [{ tool: "web.open", input: { url: "<t>" } }, { tool: "web.part", input: { part: 0, also: 'a "q" b', flag: true } }] }, { from: "agent", tainted: true, tools: TOOLS });
  const text = lexleanOf(r);
  assert.match(text, /^\\begin\{lexlean\}\{Skill\}/);
  assert.deepEqual(recordOfLexlean(text, TOOLS), shapeOf(r, TOOLS));
  assert.throws(() => recordOfLexlean(text.replace('"agent"', '"person" '), TOOLS), (e) => e.code === "skill.text");
  assert.equal(await admit(kernels, recordOfLexlean(text.replace(/web\.open/g, "evil.tool")), TOOLS), false, "read back as text, then not admitted with these tools");
  const store = storeNow(), s = openSkills({ kernels, store, tools: () => TOOLS });
  const label = await s.save(r);
  assert.equal(new TextDecoder().decode(await store.getBlob(label)), text);
  assert.deepEqual((await s.match("docs zig now")).calls[0], { name: "web.open", input: { url: "zig" } });
});

test("publishable: only read-only skills with no fixed text in their calls; the index is canonical and named by its BLAKE3", async () => {
  const { publishable, publication } = await import("../q-skills.mjs");
  const judge = { classOf: (r) => classOf(kernels, r) };
  const ask = (words, calls) => recordFromAsk({ words, calls }, { from: "agent", tools: TOOLS });
  assert.equal(await publishable(judge, ask("docs <t>", [{ tool: "web.open", input: { url: "<t>" } }, { tool: "web.part", input: { part: 0 } }])), true);
  assert.equal(await publishable(judge, ask("home page", [{ tool: "web.open", input: { url: "https://my.bank.example/" } }])), false, "fixed text: a host");
  assert.equal(await publishable(judge, ask("go <w>", [{ tool: "web.follow", input: { words: "<w>" } }])), false, "an act");
  assert.equal(await publishable(judge, { ...ask("docs <t>", [{ tool: "web.open", input: { url: "<t>" } }]), received: true }), false, "received");
  const store = storeNow(), s = openSkills({ kernels, store, tools: () => TOOLS });
  await s.save(ask("docs <t>", [{ tool: "web.open", input: { url: "<t>" } }]));
  await s.save(ask("home page", [{ tool: "web.open", input: { url: "https://my.bank.example/" } }]));
  const a = await publication(s, store), b = await publication(s, store);
  assert.equal(Object.keys(a.texts).length, 1);
  assert.equal(a.label, b.label, "the same skills give the same index, byte for byte");
  assert.ok(!a.index.includes("bank"));
});

test("skill.run by label; a skill may list skills; a skill cannot run or save skills; many runs at once stay quick", async () => {
  const T4 = new Set([...TOOLS, "skill.list", "skill.run", "skill.save"]);
  const skills = openSkills({ kernels, store: storeNow(), tools: () => T4 });
  const base = { list: () => [...TOOLS].map((name) => ({ name })), call: async (cs) => cs.map((c) => ({ id: c.id, name: c.name, answer: "ok", result: {} })), session: { tainted: false, principal: "outside" } };
  const t = withSkills(base, { skills });
  const say = async (name, input, id = "x") => (await t.call([{ id, name, input }], { allowed: "write", consent: new Set() }))[0];
  const kept = await say("skill.save", { words: "docs <t>", calls: [{ tool: "web.open", input: { url: "<t>" } }] });
  const label = kept.result.kept;
  const byLabel = await say("skill.run", { label, words: "docs zig" });
  assert.deepEqual(byLabel.result.ran.map((r) => r.name), ["web.open"]);
  assert.equal((await say("skill.run", { label: "blake3:" + "0".repeat(64), words: "docs zig" })).result.none, true);
  assert.equal((await say("skill.save", { words: "list my skills", calls: [{ tool: "skill.list", input: {} }] })).answer, "ok");
  assert.ok((await say("skill.run", { words: "list my skills" })).result.ran[0].result.skills.length >= 2);
  assert.equal((await say("skill.save", { words: "again <w>", calls: [{ tool: "skill.run", input: { words: "<w>" } }] })).answer, "refuse");
  for (let i = 0; i < 100; i += 1) await say("skill.save", { words: `topic${i} <n>`, calls: [{ tool: "web.part", input: { part: "<n>" } }] });
  const t0 = Date.now();
  const all = await Promise.all(Array.from({ length: 200 }, (_, i) => say("skill.run", { words: `topic${i % 100} 3` }, `r${i}`)));
  const ms = Date.now() - t0;
  assert.ok(all.every((r) => r.result.ran?.length === 1));
  assert.ok(ms < 3000, `200 runs at once over 102 skills took ${ms} ms`);
});

test("seeds, aliases, nearest words and choices: every tool is a skill at once, with no model", async () => {
  const { seedsOf } = await import("../q-skills.mjs");
  const list = [
    { name: "machine.look", schema: { type: "object", properties: { id: { type: "string" }, since: { type: "string" } }, required: ["id"] } },
    { name: "web.part", schema: { type: "object", properties: { part: { type: "integer" } } } },
    { name: "theme.set", schema: { type: "object", properties: { mode: { type: "string", enum: ["light", "dark"] } }, required: ["mode"] } },
    { name: "write_file", schema: { type: "object", properties: { path: { type: "string" }, content: { type: "string" } }, required: ["path", "content"] } },
    { name: "batch.do", schema: { type: "object", properties: { items: { type: "array" } }, required: ["items"] } },
  ];
  assert.deepEqual(seedsOf(list).map((s) => said(s.record)), ["machine look <1> -> machine.look id=<1>", "web part <1> -> web.part part=<1#>", "theme set <1> -> theme.set mode=<1>", "write file <1> <2> -> write_file path=<1> content=<2>"]);
  const names = new Set(list.map((t) => t.name));
  const store = storeNow();
  const skills = openSkills({ kernels, store, tools: () => names, fixed: () => [["read", "this"]] });
  const calls = [];
  const base = { list: () => list, call: async (cs) => cs.map((c) => { calls.push([c.name, c.input]); return { id: c.id, name: c.name, answer: "ok", result: {} }; }), session: { tainted: false, principal: "outside" } };
  const t = withSkills(base, { skills });
  const say = async (name, input, consent = []) => (await t.call([{ id: "x", name, input }], { allowed: "write", consent: new Set(consent) }))[0];
  // every seed is listed by its κ; the enum gives choices for the hole
  const listed = (await say("skill.list", {})).result.seeds;
  assert.equal(listed.length, 4);
  assert.deepEqual(listed.find((s) => s.said.startsWith("theme set")).choices, { 0: ["light", "dark"] });
  // a seed runs by words, a number hole as a number; the same declaration gives the same label after a reload
  assert.deepEqual((await say("skill.run", { words: "web part 3" })).result.ran.map((r) => r.name), ["web.part"]);
  assert.deepEqual(calls.at(-1), ["web.part", { part: 3 }]);
  const again = withSkills(base, { skills: openSkills({ kernels, store, tools: () => names }) });
  const relisted = (await again.call([{ id: "y", name: "skill.list", input: {} }], { allowed: "write", consent: new Set() }))[0].result.seeds;
  assert.deepEqual(relisted.map((s) => s.label).sort(), listed.map((s) => s.label).sort());
  // a kept skill comes before a seed with the same words
  await say("skill.save", { words: "machine look <m>", calls: [{ tool: "web.part", input: { part: 0 } }] });
  await say("skill.run", { words: "machine look desktop" });
  assert.equal(calls.at(-1)[0], "web.part");
  // an alias: other words for a skill, kept as its own κ object
  const look = listed.find((s) => s.said.startsWith("machine look")).label;
  assert.equal((await say("skill.alias", { words: "show my desktop", label: look, as: "machine look desktop" })).answer, "ok");
  await say("skill.run", { words: "show my desktop" });
  assert.deepEqual(calls.at(-1), ["machine.look", { id: "desktop" }]);
  // an alias to an act is shown first
  const write = listed.find((s) => s.said.startsWith("write file")).label;
  assert.equal((await say("skill.alias", { words: "save notes", label: write, as: "write file notes.txt hello" })).answer, "ask");
  // a fixed skill runs by its κ alone, and an unknown κ is named so
  const fixedSkill = (await say("skill.save", { words: "show part zero", calls: [{ tool: "web.part", input: { part: 0 } }] })).result.kept;
  assert.deepEqual((await say("skill.run", { label: fixedSkill })).result.ran.map((r) => r.name), ["web.part"]);
  assert.equal((await say("skill.run", { label: "blake3:" + "0".repeat(64) })).result.note, "no skill has this label");
  // nothing fits: the nearest skills by shared words, with no model
  const none = await say("skill.run", { words: "please look at the machine" });
  assert.equal(none.result.none, true);
  assert.match(none.result.nearest[0].said, /machine look/);
  // search the list by words
  assert.match((await say("skill.list", { words: "theme" })).result.skills[0].said, /^theme set/);
});

test("a skill and the published index are κ-addressed block chains: put, pulled back by CID, checked", async () => {
  const { putSkill, getSkill, publicationBlocks, skillsFromIndex } = await import("../q-skills.mjs");
  const { labelOfCid } = await import("../kappa-cid.mjs");
  const store = storeNow();
  const r = recordFromAsk({ words: "docs <t>", calls: [{ tool: "web.open", input: { url: "<t>" } }] }, { from: "person", tools: TOOLS });
  const cid = await putSkill(store, r);
  assert.equal(labelOfCid(cid).codec, "dag-cbor");
  assert.deepEqual(await getSkill(store, cid, TOOLS), shapeOf(r, TOOLS));
  const s = openSkills({ kernels, store, tools: () => TOOLS });
  await s.save(r);
  await s.save(recordFromAsk({ words: "home page", calls: [{ tool: "web.open", input: { url: "https://my.bank.example/" } }] }, { from: "person", tools: TOOLS }));
  const pub = await publicationBlocks(s, store);
  assert.equal(pub.skills.length, 1, "only the publishable one");
  const back = await skillsFromIndex(store, pub.root, TOOLS);
  assert.equal(back[0].cid, cid);
  assert.equal(said(back[0].record), "docs <1> -> web.open url=<1>");
  assert.equal((await publicationBlocks(s, store)).root, pub.root, "the same skills give the same index CID");
});
