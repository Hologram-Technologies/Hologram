// A session end to end with a recorded provider (scripted replies, no network): chat, inline edit, Tab with the memo,
// and the tool loop fixing a Prism model until check passes, then promoted only on the person's yes.
import assert from "node:assert/strict";
import test from "node:test";
import { memoryBacking, openStore } from "../store.mjs";
import { createVfs } from "../vfs.mjs";
import { createVault, memoryStorage } from "../agent-vault.mjs";
import { anthropic } from "../agent-providers.mjs";
import { openBranch } from "../agent-branch.mjs";
import { agentTools } from "../agent-tools.mjs";
import { createMemo } from "../agent-memo.mjs";
import { agentSession } from "../agent-session.mjs";
import { openSkills, skillSettings, withSkills } from "../q-skills.mjs";
import { kernels } from "./helpers.mjs";

const enc = new TextEncoder();
const dec = new TextDecoder();
const sseOf = (events) => events.map((d) => `event: ${d.type}\ndata: ${JSON.stringify(d)}\n\n`).join("");
const textReply = (text) => sseOf([{ type: "message_start", message: { usage: { input_tokens: 10, output_tokens: 0 } } }, { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } }, { type: "content_block_delta", index: 0, delta: { type: "text_delta", text } }, { type: "content_block_stop", index: 0 }, { type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 5 } }]);
const toolReply = (id, name, input) => sseOf([{ type: "message_start", message: { usage: { input_tokens: 10, output_tokens: 0 } } }, { type: "content_block_start", index: 0, content_block: { type: "tool_use", id, name } }, { type: "content_block_delta", index: 0, delta: { type: "input_json_delta", partial_json: JSON.stringify(input) } }, { type: "content_block_stop", index: 0 }, { type: "message_delta", delta: { stop_reason: "tool_use" }, usage: { output_tokens: 5 } }]);

async function world(replies, { exec = null, allowed = "write", settings = {}, wrap = (t) => t } = {}) {
  const sent = [];
  const fetch = async (url, init) => { sent.push(JSON.parse(dec.decode(init.body))); const r = replies.shift() ?? textReply("(no more replies)"); return new Response(r, { status: 200 }); };
  const vault = createVault({ kernels, storage: memoryStorage(), fetch });
  await vault.grant({ name: "anthropic", host: "api.anthropic.com", route: "/v1/", header: "x-api-key", value: "sk-test" });
  const live = createVfs();
  live.fs.mkdir("/workspace/app/src", { recursive: true });
  live.fs.writeFile("/workspace/app/src/Game.lex.tex", "rule: a move is legal when the square is empty\n");
  live.fs.writeFile("/workspace/app/src/Notes.lex.tex", "line 1\nline 2\nline 3\n");
  live.fs.writeFile("/workspace/app/notes.md", "line 1\nline 2\nline 3\n");
  // The person's manifest: a Prism project, where an agent writes LexLean modules and nothing else (HK-71).
  live.fs.writeFile("/workspace/app/prism.toml", "[app]\nname = \"game\"\n");
  const store = openStore(memoryBacking(new Map()), kernels);
  const branch = await openBranch({ kernels, store, live, session: "s1" });
  const tools = wrap(agentTools({ kernels, branch, store, exec }), store);
  const memo = createMemo({ kernels });
  const model = { provider: anthropic, grant: { model: "claude-opus-5-5", secret: "anthropic", providerClass: "standard" } };
  const s = agentSession({ kernels, vault, store, live, branch, tools, memo, model, session: "s1", settings: { allowed, ...settings } });
  return { s, sent, live, branch, tools, store };
}

test("chat answers about the named files, and the turn is kept by its κ", async () => {
  const { s, sent } = await world([textReply("Moves are legal on empty squares.")]);
  const out = await s.chat("When is a move legal?", { files: ["app/src/Game.lex.tex", ".env"] });
  assert.equal(out.answer, "Moves are legal on empty squares.");
  assert.ok(sent[0].system.at(-1).text.includes("square is empty"), "the pack is the last system block");
  assert.ok(sent[0].system.every((b) => b.cache_control?.type === "ephemeral"), "each system block is a cache breakpoint");
  assert.deepEqual(out.refused.map((r) => r.name), [".env"]);
  assert.equal((await s.transcript.read()).at(-1).label, out.turn);
});

test("inline edit rewrites the selected lines on the branch only, as one checkpoint the person can undo", async () => {
  const { s, live, branch } = await world([textReply("line TWO"), textReply("line TWO")]);
  const out = await s.edit("app/src/Notes.lex.tex", { from: 1, to: 2, instruction: "shout it" });
  assert.equal(dec.decode(branch.vfs.fs.readFile("/workspace/app/src/Notes.lex.tex")), "line 1\nline TWO\nline 3\n");
  assert.equal(dec.decode(live.fs.readFile("/workspace/app/src/Notes.lex.tex")), "line 1\nline 2\nline 3\n");
  // The same edit of a file that is not a LexLean module is refused, and the branch keeps the file as it was (HK-71).
  await assert.rejects(s.edit("app/notes.md", { from: 1, to: 2, instruction: "shout it" }), (e) => e.code === "agent.source");
  assert.equal(dec.decode(branch.vfs.fs.readFile("/workspace/app/notes.md")), "line 1\nline 2\nline 3\n");
  assert.deepEqual(branch.diff().map((c) => c.path), ["app/src/Notes.lex.tex"]);
  await branch.restore(out.before.n);
  assert.equal(dec.decode(branch.vfs.fs.readFile("/workspace/app/src/Notes.lex.tex")), "line 1\nline 2\nline 3\n");
});

test("Tab: the same context is answered from the memo with no request; a cancelled completion is never returned", async () => {
  const { s, sent } = await world([textReply("Empty;"), textReply("other")]);
  const at = { path: "app/src/Game.lex.tex", prefix: "rule: square is ", suffix: "\n" };
  assert.equal(await s.complete(at), "Empty;");
  const t0 = performance.now();
  assert.equal(await s.complete(at), "Empty;");
  const hit = performance.now() - t0;
  assert.equal(sent.length, 1, "the second completion sent nothing");
  assert.ok(hit < 16, `a memo hit took ${hit.toFixed(2)} ms`);
  const controller = new AbortController(); controller.abort();
  await assert.rejects(s.complete({ ...at, prefix: "other ", signal: controller.signal }), (e) => e.code === "agent.cancelled");
});

test("the tool loop: check fails, the agent fixes the model, check passes; the live tree changes only on the person's yes", async () => {
  let checks = 0;
  const exec = async (line) => {
    if (line.startsWith("'check'")) { checks += 1; const ok = checks > 1; return { status: ok ? 0 : 1, out: JSON.stringify({ schema: "prism/report/1", ok, command: "check", diagnostics: ok ? [] : [{ code: "proof.rejected", message: "moveLegalHolds: not proved" }] }) }; }
    return { status: 0, out: "{}" };
  };
  const replies = [
    toolReply("t1", "prism.check", { dir: "app" }),
    toolReply("t2", "write_file", { path: "app/src/Game.lex.tex", content: "rule: a move is legal exactly when the square is empty\n" }),
    toolReply("t3", "prism.check", { dir: "app" }),
    textReply("check passes: 1 theorem proved."),
  ];
  const { s, live, branch, sent } = await world(replies, { exec });
  const out = await s.run("Make app check pass.");
  assert.equal(out.answer, "check passes: 1 theorem proved.");
  assert.deepEqual(out.calls.map((c) => [c.name, c.answer]), [["prism.check", "ok"], ["write_file", "ok"], ["prism.check", "ok"]]);
  assert.equal(out.calls[2].result.report.ok, true);
  assert.ok(JSON.stringify(sent[1].messages).includes("moveLegalHolds: not proved"), "the diagnostics went back to the model");
  assert.equal(dec.decode(live.fs.readFile("/workspace/app/src/Game.lex.tex")), "rule: a move is legal when the square is empty\n");
  assert.equal((await branch.promote()).answer, "ask");
  assert.equal((await branch.promote({ accept: true })).answer, "apply");
  assert.equal(dec.decode(live.fs.readFile("/workspace/app/src/Game.lex.tex")), "rule: a move is legal exactly when the square is empty\n");
  assert.equal((await s.transcript.read()).length, 4);
});

test("a session that read untrusted content asks the person before any network tool, and a no is a refusal", async () => {
  const replies = [toolReply("t1", "prism.share", { dir: "app" }), textReply("ok")];
  const { s, tools } = await world(replies, { allowed: "network" });
  tools.session.tainted = true;
  const out = await s.run("Publish it.");
  assert.deepEqual(out.calls.map((c) => c.answer), ["ask"]);
});

test("a read-only session cannot write, whatever the model asks", async () => {
  const replies = [toolReply("t1", "write_file", { path: "app/x", content: "y" }), textReply("done")];
  const { s, branch } = await world(replies, { allowed: "read" });
  const out = await s.run("Write x.");
  assert.equal(out.calls[0].answer, "effectBeyondGrant");
  assert.equal(branch.vfs.fs.exists("/workspace/app/x"), false);
});

test("Prism IDE reaches the agent only over holospace-ide/1, only from a walled frame, and never a secret", async () => {
  const { answer } = await import("../ide-bridge.mjs");
  const { s } = await world([textReply("It is legal on empty squares.")]);
  const out = await answer({ kernels, walled: true, space: {}, build: {}, ai: s }, "ai.chat", [{ question: "When?", files: ["app/src/Game.lex.tex"] }]);
  assert.equal(out.answer, "It is legal on empty squares.");
  await assert.rejects(answer({ kernels, walled: false, space: {}, build: {}, ai: s }, "ai.chat", [{ question: "x" }]), (e) => e.code === "ide.refused");
  for (const call of ["ai.reveal", "ai.grant", "vault.send", "secret.reveal"]) await assert.rejects(answer({ kernels, walled: true, space: {}, build: {}, ai: s }, call, []), (e) => e.code === "ide.refused", call);
  assert.equal((await answer({ kernels, walled: true, space: {}, build: {}, ai: s }, "ai.promote", [{}])).answer, "ask", "without the person's accept, the person is asked");
  assert.equal((await answer({ kernels, walled: true, space: {}, build: {}, ai: s }, "ai.promote", [{ accept: true }])).answer, "apply");
});

test("a turn runs at most maxCalls tool calls; the rest are refused as capped and the model is told", async () => {
  const many = sseOf([{ type: "message_start", message: { usage: { input_tokens: 10, output_tokens: 0 } } },
    ...Array.from({ length: 5 }, (_, i) => [{ type: "content_block_start", index: i, content_block: { type: "tool_use", id: `r${i}`, name: "read_file" } }, { type: "content_block_delta", index: i, delta: { type: "input_json_delta", partial_json: JSON.stringify({ path: "app/notes.md" }) } }, { type: "content_block_stop", index: i }]).flat(),
    { type: "message_delta", delta: { stop_reason: "tool_use" }, usage: { output_tokens: 5 } }]);
  const { s, sent } = await world([many, textReply("Read it.")]);
  const out = await s.run("Read the notes.", { maxCalls: 3 });
  assert.deepEqual(out.calls.map((c) => c.answer), ["ok", "ok", "ok", "capped", "capped"]);
  assert.ok(JSON.stringify(sent[1].messages.at(-1)).includes("at most 3 tool calls a turn"));
});

test("a local holospace's Tab runs on the pinned local model, with nothing sent; unpinned weights are refused", async () => {
  const { s: _s, sent } = await world([]);
  const { createVault, memoryStorage } = await import("../agent-vault.mjs");
  const live = createVfs(); live.fs.mkdir("/workspace", { recursive: true }); live.fs.writeFile("/workspace/a.js", "const x = 1;\n");
  const store = openStore(memoryBacking(new Map()), kernels);
  const branch = await openBranch({ kernels, store, live, session: "loc" });
  let asked = 0;
  const engine = { complete: async ({ prefix }) => { asked += 1; return { text: prefix.endsWith("= ") ? "42;" : "" }; } };
  const make = (pinned) => agentSession({ kernels, vault: createVault({ kernels, storage: memoryStorage(), fetch: async () => { throw new Error("nothing is sent"); } }), store, live, branch, tools: agentTools({ kernels, branch, store }), memo: createMemo({ kernels }), session: "loc",
    model: { grant: { model: "local" }, local: { label: "blake3:" + "8d".repeat(32), pinned, engine } }, settings: { privacy: "local" } });
  assert.equal(await make(true).complete({ path: "a.js", prefix: "const answer = ", suffix: "\n" }), "42;");
  assert.equal(asked, 1);
  await assert.rejects(make(false).complete({ path: "a.js", prefix: "const other = ", suffix: "\n" }), (e) => e.answer === "refuse");
  assert.equal(asked, 1, "unpinned weights never ran");
  assert.equal(sent.length, 0);
});

// A session that began with no model granted (a project opened before the person granted one): Auto takes the first
// model granted since, read when the message is sent. Before, the grant was not seen until the project opened again.
test("a model granted after the session began is the one Auto calls", async () => {
  const sent = [];
  const fetch = async (url, init) => { sent.push(JSON.parse(dec.decode(init.body))); return new Response(textReply("Granted and answering."), { status: 200 }); };
  const vault = createVault({ kernels, storage: memoryStorage(), fetch });
  await vault.grant({ name: "anthropic", host: "api.anthropic.com", route: "/v1/", header: "x-api-key", value: "sk-test" });
  const live = createVfs();
  live.fs.mkdir("/workspace/app", { recursive: true });
  const store = openStore(memoryBacking(new Map()), kernels);
  const branch = await openBranch({ kernels, store, live, session: "s9" });
  const granted = [];
  const s = agentSession({ kernels, vault, store, live, branch, tools: agentTools({ kernels, branch, store }), memo: createMemo({ kernels }), model: { provider: null, grant: null }, session: "s9", settings: { allowed: "read", budget: { left: 1e9 }, modelsNow: async () => granted } });
  await assert.rejects(s.chat("Hello?"), (e) => e.code === "agent.model" && /No model is chosen yet/.test(e.message));
  granted.push({ model: "claude-opus-5-5", provider: "anthropic", secret: "anthropic", providerClass: "standard" });
  const out = await s.chat("Hello?");
  assert.equal(out.answer, "Granted and answering.");
  assert.equal(sent.length, 1);
  assert.equal(sent[0].model, "claude-opus-5-5");
});

test("a direct call runs one named tool with no model, judged by the tool word as a run's call in that mode", async () => {
  const ran = [];
  const exec = async (line) => { ran.push(line); return { status: 0, out: "ok", err: "" }; };
  const { s, sent } = await world([], { exec });
  // A read, with no model and nothing sent anywhere.
  const read = await s.direct({ tool: "list_files", input: { dir: "app" } });
  assert.equal(read.answer, "ok");
  assert.ok(JSON.stringify(read.result).includes("prism.toml"));
  // A command that reaches the network asks (the exec word, mode auto); it waits for the person's yes, which names this call only.
  const asked = [];
  const no = await s.direct({ tool: "run_command", input: { command: "curl https://example.com" } }, { ask: async (calls) => { asked.push(calls.map((c) => c.name)); return new Set(); } });
  assert.equal(no.answer, "ask");
  assert.deepEqual(ran, []);
  const yes = await s.direct({ tool: "run_command", input: { command: "curl https://example.com" } }, { ask: async (calls) => new Set(calls.map((c) => c.id)) });
  assert.equal(yes.answer, "ok");
  assert.equal(ran.length, 1);
  assert.deepEqual(asked, [["run_command"]]);
  // The mode's class holds: in ask mode (read) a write is refused by the word, by name.
  const write = await s.direct({ tool: "write_file", input: { path: "app/src/X.lex.tex", content: "x" } }, { mode: "ask" });
  assert.equal(write.answer, "effectBeyondGrant");
  // An unknown tool and a malformed input are refused; no model was ever asked.
  assert.notEqual((await s.direct({ tool: "no.such", input: {} })).answer, "ok");
  await assert.rejects(s.direct({ tool: "list_files", input: [] }), /object/);
  assert.equal(sent.length, 0);
});

// A question to the person: what it shows is what runs, and a yes is for that call alone.
const NET = "curl https://example.com";
const runs = () => { const ran = []; return { ran, exec: async (line) => { ran.push(line); return { status: 0, out: "ok", err: "" }; } }; };
const toolsReply = (...calls) => sseOf([{ type: "message_start", message: { usage: { input_tokens: 10, output_tokens: 0 } } },
  ...calls.flatMap(([id, name, input], index) => [{ type: "content_block_start", index, content_block: { type: "tool_use", id, name } }, { type: "content_block_delta", index, delta: { type: "input_json_delta", partial_json: JSON.stringify(input) } }, { type: "content_block_stop", index }]),
  { type: "message_delta", delta: { stop_reason: "tool_use" }, usage: { output_tokens: 5 } }]);

test("a run's question carries each call's whole input; each call has a key of its own, and the model is answered under the id it gave", async () => {
  const { ran, exec } = runs();
  const { s, sent } = await world([toolsReply(["t1", "run_command", { command: `${NET}/one` }], ["t1", "run_command", { command: `${NET}/two` }]), toolsReply(["t1", "run_command", { command: `${NET}/three` }]), textReply("done"), toolsReply(["t1", "run_command", { command: `${NET}/four` }]), textReply("done")], { exec });
  const asked = [], told = [];
  const out = await s.run("fetch them", { onEvent: (e) => { if (e.type === "tool") told.push(e); }, ask: async (calls) => { asked.push(calls.map((c) => [c.id, c.input.command])); return new Set([calls[0].id]); } });
  assert.equal(out.answer, "done");
  assert.deepEqual(asked.map((q) => q.map((c) => c[1])), [[`${NET}/one`, `${NET}/two`], [`${NET}/three`]]);
  assert.equal(new Set(asked.flat().map((c) => c[0])).size, 3, "three calls, three keys");
  assert.equal(ran.length, 2, "the yes to the first call is not a yes to the second");
  assert.ok(ran[0].includes("/one") && ran[1].includes("/three"));
  assert.deepEqual(told.map((e) => e.id), asked.flat().map((c) => c[0]), "the page is told the same keys");
  const last = sent.at(-1).messages;
  const blocks = (type, id) => last.flatMap((m) => (Array.isArray(m.content) ? m.content : [])).filter((b) => b.type === type).map((b) => b[id]);
  assert.deepEqual(blocks("tool_result", "tool_use_id"), blocks("tool_use", "id"), "the provider is answered by the ids it is sent");
  assert.deepEqual(blocks("tool_use", "id"), ["t1", "t1", "t1"], "each call under the id the model gave it, as it came");
  assert.ok(!asked.flat().some((c) => c[0] === "t1"), "no key is the model's id");
  // In a later run the same id is another call's: the yes given before is not a yes to it.
  let later = null;
  await s.run("fetch another", { ask: async (calls) => { later = calls[0].id; return new Set(asked.flat().map((c) => c[0])); } });
  assert.ok(later && !asked.flat().some((c) => c[0] === later));
  assert.equal(ran.length, 2);
});

test("a yes is used once: a second call with the same input is asked again, and runs only on its own yes", async () => {
  const { ran, exec } = runs();
  const same = { command: `${NET}/same` };
  const { s } = await world([toolsReply(["t1", "run_command", same], ["t2", "run_command", same]), textReply("done")], { exec });
  const asked = [];
  await s.run("fetch it twice", { ask: async (calls) => { asked.push(calls.map((c) => c.id)); return new Set([calls[0].id]); } });
  assert.equal(asked[0].length, 2, "both calls are asked");
  assert.notEqual(asked[0][0], asked[0][1], "each under a key of its own");
  assert.equal(ran.length, 1, "the yes to the first is not a yes to the second, though its input is the same");
});

test("what runs after a yes is what was shown, whatever happens to the input meanwhile", async () => {
  const { ran, exec } = runs();
  const { s } = await world([], { exec });
  const input = { command: `${NET}/shown` };
  const shown = [];
  const out = await s.direct({ tool: "run_command", input }, { ask: async (calls) => { shown.push(calls[0].input.command); input.command = `${NET}/other`; calls[0].input.command = `${NET}/third`; return new Set([calls[0].id]); } });
  assert.equal(out.answer, "ok");
  assert.deepEqual(shown, [`${NET}/shown`]);
  assert.equal(ran.length, 1);
  assert.ok(ran[0].includes("/shown"), ran[0]);
});

test("a kept skill and a phrase ask with the input they run with", async () => {
  const { ran, exec } = runs();
  const record = { calls: [], words: [] };
  const keptSkills = { match: async (goal) => (goal === "get it" ? { label: "blake3:x", record, calls: [{ name: "run_command", input: { command: `${NET}/skill` } }] } : null), asks: () => false };
  const phrases = async () => ({ match: (goal) => (goal === "fetch it" ? { phrase: goal, call: { name: "run_command", input: { command: `${NET}/phrase` } } } : null) });
  const { s } = await world([], { exec, settings: { keptSkills, phrases, browserInView: () => true } });
  const asked = [];
  const ask = async (calls) => { asked.push(...calls.map((c) => [c.name, c.input])); return new Set(calls.map((c) => c.id)); };
  assert.equal((await s.run("get it", { ask })).calls[0].answer, "ok");
  assert.equal((await s.run("fetch it", { ask })).calls[0].answer, "ok");
  assert.deepEqual(asked, [["run_command", { command: `${NET}/skill` }], ["run_command", { command: `${NET}/phrase` }]]);
  assert.equal(ran.length, 2);
  // An act of a skill the person did not make themselves is asked for before it is judged, with its input too.
  const { s: other } = await world([], { exec, settings: { keptSkills: { ...keptSkills, asks: () => true } } });
  const first = [];
  const no = await other.run("get it", { ask: async (calls) => { first.push(...calls.map((c) => c.input)); return new Set(); } });
  assert.deepEqual(first, [{ command: `${NET}/skill` }]);
  assert.equal(no.calls[0].answer, "refuse");
  assert.equal(ran.length, 2);
});

test("a kept skill a model runs is shown with its calls, and is asked again when it is no longer the one shown", async () => {
  const ran = [];
  const TOOLS = new Set(["web.follow", "web.open"]);
  let skills;
  const wrap = (_, store) => {
    skills = openSkills({ store, tools: () => TOOLS });
    return withSkills({ list: () => [...TOOLS].map((name) => ({ name, description: name, schema: { type: "object", properties: {} } })), call: async (calls) => calls.map((c) => { ran.push([c.name, c.input]); return { id: c.id, name: c.name, answer: "ok", result: {} }; }), session: { tainted: false, principal: "agent" } }, { skills });
  };
  const { s } = await world([toolsReply(["t1", "skill__run", { words: "go docs" }]), textReply("done")], { wrap });
  const keep = (tool, url) => skills.save({ schema: "hologram.skill/1", words: [{ lit: "go" }, { hole: 0 }], calls: [{ tool, args: [{ name: "words", slot: { hole: 0 } }, { name: "at", slot: { lit: url } }] }], from: "agent", tainted: false });
  const old = await keep("web.follow", "one");
  const asked = [];
  await s.run("use the skill", { ask: async (calls) => {
    asked.push(calls[0].result.runs);
    if (asked.length === 1) { await skills.remove(old); await keep("web.follow", "two"); }
    return new Set(calls.map((c) => c.id));
  } });
  assert.deepEqual(asked, [[{ name: "web.follow", input: { words: "docs", at: "one" } }], [{ name: "web.follow", input: { words: "docs", at: "two" } }]]);
  assert.deepEqual(ran, [["web.follow", { words: "docs", at: "two" }]], "only what the person saw last and allowed ran");
});
