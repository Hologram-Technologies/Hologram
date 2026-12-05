// Q's harness (docs/Q-HARNESS.md): plugins that are proved Prism apps, skills Q learns and keeps, and helpers Q
// coordinates. Recorded providers, no network and no key: what is asserted is what the kernel decided, what landed on
// which branch, and what the provider would have been sent. Each test names the defect that would make it fail.
import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { memoryBacking, openStore } from "../store.mjs";
import { createVfs } from "../vfs.mjs";
import { createVault, memoryStorage } from "../agent-vault.mjs";
import { featherless } from "../agent-providers.mjs";
import { openBranch } from "../agent-branch.mjs";
import { agentTools } from "../agent-tools.mjs";
import { createMemo } from "../agent-memo.mjs";
import { agentSession } from "../agent-session.mjs";
import { openPlugins, readPlugin, reachOf } from "../agent-plugins.mjs";
import { readSurface } from "../surface.mjs";
import { kernels } from "./helpers.mjs";

const enc = new TextEncoder();
const dec = new TextDecoder();
const KEY = "fl-test-0123456789-not-a-real-key";
const MODEL = "zai-org/GLM-5.3-Flash";
const KIT = new Uint8Array(await readFile(new URL("../plugins/surface-kit.holo", import.meta.url)));

const chunks = (...events) => events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join("") + "data: [DONE]\n\n";
/** One reply that calls tools, in order: [[id, name, input], ...]. */
export const toolsReply = (...calls) => chunks(
  { choices: [{ index: 0, delta: { role: "assistant", tool_calls: calls.map(([id, name], index) => ({ index, id, type: "function", function: { name: name.replace(/\./g, "__"), arguments: "" } })) } }] },
  { choices: [{ index: 0, delta: { tool_calls: calls.map(([, , input], index) => ({ index, function: { arguments: JSON.stringify(input) } })) }, finish_reason: "tool_calls" }] },
  { choices: [], usage: { prompt_tokens: 40, completion_tokens: 12 } });
export const textReply = (text) => chunks({ choices: [{ index: 0, delta: { content: text } }] }, { choices: [{ index: 0, delta: {}, finish_reason: "stop" }] }, { choices: [], usage: { prompt_tokens: 50, completion_tokens: 6 } });

/** A recorded host: answers each request with the next reply and keeps what it was sent. */
export function recorded(replies) {
  const seen = [];
  const fetch = async (url, init) => {
    seen.push({ url, body: dec.decode(init.body) });
    return new Response(replies.shift() ?? textReply("(no more replies)"), { status: 200, headers: { "content-type": "text/event-stream" } });
  };
  return { fetch, seen };
}

const HOME = "app/src/HomeSurface.lex.tex";
const START = [{ add: { id: "home", parent: "", slot: "page" } }, { add: { id: "title", parent: "home", slot: "heading", text: "Habits" } }];

/** Q on a recorded Featherless model, over a workspace that holds a Prism project; `plugins` as openPlugins gives. */
export async function q(host, { plugins = null, allowed = "write", files = {} } = {}) {
  const vault = createVault({ kernels, storage: memoryStorage(), fetch: host.fetch });
  await vault.grant({ name: "featherless", host: "api.featherless.ai", route: "/v1/", header: "authorization", prefix: "Bearer ", value: KEY });
  const live = createVfs();
  live.fs.mkdir("/workspace/app/src", { recursive: true });
  live.fs.writeFile("/workspace/prism.toml", enc.encode("[application]\nname = \"habits\"\n"));
  for (const [path, bytes] of Object.entries(files)) { live.fs.mkdir(`/workspace/${path}`.replace(/\/[^/]*$/, ""), { recursive: true }); live.fs.writeFile(`/workspace/${path}`, bytes); }
  const store = openStore(memoryBacking(new Map()), kernels);
  const branch = await openBranch({ kernels, store, live, session: "q" });
  const tools = agentTools({ kernels, branch, store, plugins: plugins?.(store) ?? null });
  const s = agentSession({ kernels, vault, store, live, branch, tools, memo: createMemo({ kernels }),
    model: { provider: featherless, grant: { model: MODEL, secret: "featherless", providerClass: "standard" } }, session: "q", settings: { allowed } });
  return { s, live, branch, store, tools };
}

const pluginsFor = (opts = {}) => (store) => openPlugins({ kernels, store, settings: () => ({ allowed: "write", hosts: [], trust: "granted", ...opts }) });

test("plugins: surface-kit is a proved Prism app whose manifest is its model's own answer", async () => {
  const read = await readPlugin(KIT);
  assert.equal(read.proof, "checked", "the holo verifies and every vector replays");
  assert.equal(read.vectors, 6);
  assert.equal(read.manifest.name, "surface-kit");
  assert.deepEqual(read.manifest.tools.map((t) => [t.name, t.class]), [["kit.card", "write"], ["kit.stat", "write"], ["kit.guide", "read"]]);
  assert.deepEqual(read.manifest.hosts, []);
  assert.equal(reachOf(read.manifest, { allowed: "write" }), "within");
  assert.equal(reachOf(read.manifest, { allowed: "read" }), "wider", "write tools are wider than a read-only grant");
});

test("plugins: installing is the holo's proof and the person's yes; removing is one call (planted defect: a tampered holo)", async () => {
  const store = openStore(memoryBacking(new Map()), kernels);
  const saved = [];
  const plugins = openPlugins({ kernels, store, settings: () => ({ allowed: "write", hosts: [], trust: "granted" }), onChange: (r) => saved.push(r) });
  assert.equal((await plugins.install(KIT)).answer, "ask", "no yes, no plugin");
  assert.equal((await plugins.list()).length, 0);
  // A holo with one byte changed in its model no longer verifies: refused by the extend word, never opened for calls.
  const bad = KIT.slice();
  bad[Math.floor(bad.length / 2)] ^= 1;
  const refused = await plugins.install(bad, { consent: true });
  assert.equal(refused.answer, "refuse");
  assert.equal((await plugins.list()).length, 0);
  const readOnly = openPlugins({ kernels, store, settings: () => ({ allowed: "read", hosts: [], trust: "granted" }) });
  assert.equal((await readOnly.install(KIT, { consent: true })).answer, "refuse", "a plugin that writes is wider than a read-only grant");
  const ok = await plugins.install(KIT, { consent: true });
  assert.equal(ok.answer, "load");
  assert.deepEqual(saved.at(-1), [{ label: ok.label, name: "surface-kit", consent: true }], "the record kept is the label the person said yes to");
  assert.deepEqual((await plugins.tools()).map((t) => [t.name, t.effect]), [["kit.card", "write"], ["kit.stat", "write"], ["kit.guide", "read"]]);
  // The record alone, in a new tab: the plugin is opened from the store, verified and replayed again.
  const again = openPlugins({ kernels, store, records: saved.at(-1), settings: () => ({ allowed: "write", hosts: [], trust: "granted" }) });
  assert.equal((await again.tools()).length, 3);
  assert.equal(await plugins.remove(ok.label), true);
  assert.deepEqual(await plugins.tools(), []);
  assert.deepEqual(saved.at(-1), []);
});

test("plugins: an installed plugin's tools are offered and run; the guest's answer becomes patches on Q's branch", async () => {
  const host = recorded([
    toolsReply(["c1", "surface.patch", { path: HOME, module: "HomeSurface", patches: START }]),
    toolsReply(["c2", "kit.guide", {}], ["c3", "kit.card", { path: HOME, parent: "home", id: "today", text: "Today" }], ["c4", "kit.stat", { path: HOME, parent: "today-content", id: "streak", text: "Streak" }]),
    textReply("Added a Today card with a streak."),
  ]);
  let installed = null;
  const { s, branch, live } = await q(host, { plugins: (store) => (installed = pluginsFor()(store)) });
  await installed.install(KIT, { consent: true });
  const out = await s.run("Add a card for today with a streak to the home screen.", { maxTurns: 4 });
  assert.equal(out.answer, "Added a Today card with a streak.");
  const offered = JSON.parse(host.seen[1].body).tools.map((t) => t.function.name);
  for (const n of ["kit__card", "kit__stat", "kit__guide", "plugins__install"]) assert.ok(offered.includes(n), n);
  assert.deepEqual(out.calls.map((c) => [c.name, c.answer]), [["surface.patch", "ok"], ["kit.guide", "ok"], ["kit.card", "ok"], ["kit.stat", "ok"]]);
  assert.match(out.calls[1].result, /A card goes in a page/);
  const surface = readSurface(dec.decode(branch.vfs.fs.readFile(`/workspace/${HOME}`)));
  assert.deepEqual(surface.elements.map((e) => [e.id, e.parent, e.slot, e.text]), [
    ["home", "", "page", ""], ["title", "home", "heading", "Habits"],
    ["today", "home", "card", ""], ["today-header", "today", "card-header", ""], ["today-title", "today-header", "card-title", "Today"],
    ["today-content", "today", "card-content", ""], ["today-body", "today-content", "text", "Nothing here yet."],
    ["streak", "today-content", "stat", ""], ["streak-label", "streak", "stat-label", "Streak"], ["streak-value", "streak", "stat-value", "0"],
  ]);
  assert.equal(live.fs.exists(`/workspace/${HOME}`), false, "the live tree waits for the person");
});

test("plugins: a plugin tool's call is gated by the tool word with its manifest's class (Ask mode refuses a write)", async () => {
  const host = recorded([
    toolsReply(["c1", "kit.card", { path: HOME, parent: "home", id: "today", text: "Today" }], ["c2", "kit.guide", {}]),
    textReply("I can only read in Ask mode."),
  ]);
  let installed = null;
  const { s } = await q(host, { plugins: (store) => (installed = pluginsFor()(store)) });
  await installed.install(KIT, { consent: true });
  const out = await s.run("Add a card.", { mode: "ask", maxTurns: 3 });
  assert.deepEqual(out.calls.map((c) => [c.name, c.answer]), [["kit.card", "effectBeyondGrant"], ["kit.guide", "ok"]]);
});

test("plugins: Q proposes installing a holo it found; nothing is installed until the person says yes", async () => {
  const files = { "plugins/surface-kit.holo": KIT };
  for (const yes of [false, true]) {
    const host = recorded([toolsReply(["c1", "plugins.install", { holo: "plugins/surface-kit.holo" }]), textReply(yes ? "Installed." : "Waiting for you.")]);
    let plugins = null;
    const { s } = await q(host, { files, plugins: (store) => (plugins = pluginsFor()(store)) });
    let asked = null;
    const out = await s.run("Install the kit.", { maxTurns: 3, ask: async (calls) => { asked = calls.map((c) => c.name); return new Set(yes ? calls.map((c) => c.id) : []); } });
    assert.deepEqual(asked, ["plugins.install"], "the extend word asked the person");
    assert.equal(out.calls[0].answer, yes ? "ok" : "ask");
    assert.equal((await plugins.list()).length, yes ? 1 : 0);
    if (yes) assert.equal(out.calls[0].result.installed, "surface-kit");
  }
});

test("plugins: a warm tool call adds under 50 ms beyond the model", async () => {
  const store = openStore(memoryBacking(new Map()), kernels);
  const plugins = openPlugins({ kernels, store, settings: () => ({ allowed: "write", hosts: [], trust: "granted" }) });
  const { label } = await plugins.install(KIT, { consent: true });
  await plugins.call(label, "kit.card", { id: "warm", text: "Warm" });
  const times = [];
  for (let i = 0; i < 20; i += 1) { const t0 = performance.now(); await plugins.call(label, "kit.card", { id: `c${i}`, text: "Card" }); times.push(performance.now() - t0); }
  times.sort((a, b) => a - b);
  const p50 = times[10], p95 = times[18];
  console.log(`plugin tool call: p50 ${p50.toFixed(2)} ms, p95 ${p95.toFixed(2)} ms`);
  assert.ok(p95 < 50, `p95 ${p95} ms`);
});

/** A recorded host for several agents at once: each request is answered from the script whose key its first message holds. */
function byGoal(scripts) {
  const seen = [];
  const fetch = async (url, init) => {
    const body = JSON.parse(dec.decode(init.body));
    seen.push(body);
    const first = JSON.stringify(body.messages.find((m) => m.role === "user")?.content ?? "");
    const key = Object.keys(scripts).find((k) => first.includes(k));
    return new Response((key && scripts[key].shift()) ?? textReply("(no more replies)"), { status: 200, headers: { "content-type": "text/event-stream" } });
  };
  return { fetch, seen };
}

test("helpers: Q starts an explorer and a designer in one turn, each on its own branch with its role's tools only", async () => {
  const EXPLORE = "List the surfaces of the app.";
  const DESIGN = "Add the subheading Every day under the title of app/src/HomeSurface.lex.tex.";
  const host = byGoal({
    "Split this across helpers": [
      toolsReply(["s1", "agents.start", { role: "explorer", goal: EXPLORE }], ["s2", "agents.start", { role: "designer", goal: DESIGN }]),
      toolsReply(["w1", "agents.wait", {}]),
      toolsReply(["m1", "agents.merge", { id: "designer-2" }], ["d1", "agents.discard", { id: "explorer-1" }]),
      textReply("The explorer found one surface; the designer's change waits for its check."),
    ],
    [EXPLORE]: [toolsReply(["e1", "list_files", { dir: "app/src" }], ["e2", "write_file", { path: "app/src/Note.lex.tex", content: "x" }]), textReply("One surface: HomeSurface.")],
    [DESIGN]: [toolsReply(["p1", "surface.patch", { path: HOME, patches: [{ add: { id: "sub", parent: "home", slot: "subheading", text: "Every day" }, after: "title" }] }]), textReply("Added.")],
  });
  const { writeSurface } = await import("../surface.mjs");
  const { s, branch } = await q(host, { files: { [HOME]: enc.encode(writeSurface({ module: "HomeSurface", elements: [{ id: "home", parent: "", slot: "page", text: "", variant: "", action: "" }, { id: "title", parent: "home", slot: "heading", text: "Habits", variant: "", action: "" }] })) } });
  const out = await s.run("Split this across helpers: find the surfaces, and add a subheading.", { maxTurns: 5 });
  assert.equal(out.answer, "The explorer found one surface; the designer's change waits for its check.");
  const started = out.calls.filter((c) => c.name === "agents.start").map((c) => c.result);
  assert.deepEqual(started.map((r) => [r.id, r.role, r.class, r.state]), [["explorer-1", "explorer", "read", "running"], ["designer-2", "designer", "write", "running"]]);
  console.log(`helpers started in ${started.map((r) => r.startMs).join(", ")} ms`);
  for (const r of started) assert.ok(r.startMs < 200, `starting a helper took ${r.startMs} ms`);
  const waited = out.calls.find((c) => c.id === "w1").result;
  assert.deepEqual(waited.map((h) => [h.id, h.state, h.changed, h.answer]), [["explorer-1", "done", [], "One surface: HomeSurface."], ["designer-2", "done", [HOME], "Added."]]);
  // Each helper was offered its role's tools only, and the explorer's write was refused by name.
  const explorerAsked = host.seen.find((b) => JSON.stringify(b.messages.find((m) => m.role === "user")).includes(EXPLORE));
  assert.deepEqual(explorerAsked.tools.map((t) => t.function.name).sort(), ["codebase_search", "diff", "list_files", "read_file", "search", "surface__read"]);
  assert.equal(s.helpers.list().find((h) => h.id === "explorer-1").calls, 2);
  // Planted defect: no Prism shell here, so the designer's LexLean cannot be checked, and the delegate word keeps nothing.
  const merged = out.calls.find((c) => c.id === "m1").result;
  assert.equal(merged.answer, "refuse");
  assert.equal(readSurface(dec.decode(branch.vfs.fs.readFile(`/workspace/${HOME}`))).elements.length, 2, "Q's branch is as it was");
  assert.deepEqual(out.calls.find((c) => c.id === "d1").result, { id: "explorer-1", discarded: true });
});

test("helpers: a helper's class only narrows Q's, and its model must be granted (the delegate word refuses the rest)", async () => {
  const host = byGoal({
    "Plan it": [
      toolsReply(["a", "agents.start", { role: "modeller", goal: "Write the model." }], ["b", "agents.start", { role: "modeller", goal: "Read the model.", class: "read" }], ["c", "agents.start", { role: "explorer", goal: "Look.", model: "some-model-never-granted" }]),
      textReply("Done planning."),
    ],
  });
  const { s } = await q(host);
  const out = await s.run("Plan it with helpers.", { mode: "plan", maxTurns: 2 });
  const by = Object.fromEntries(out.calls.filter((c) => !c.within).map((c) => [c.id, c.result]));
  assert.equal(by.a.error, "agent.delegate", "Plan mode reads: a writing helper is wider than Q holds");
  assert.equal(by.b.class, "read", "narrowed to read, it starts");
  assert.equal(by.c.error, "agent.delegate", "a model the person never granted");
  await s.helpers.wait();
});

// ---- the catalogue (agent-catalogue.mjs): Skillz and the Hermes marketplace, one search; a skill added in one click --
const { openCatalogue, addSkill, briefOf, gitBlob, descriptionOf } = await import("../agent-catalogue.mjs");
const { rulesOf, rulesFor } = await import("../agent-rules.mjs");
const { ask: askWord } = await import("../agent-kernel.mjs");
const SKILL_MD = "---\nname: release-notes\ndescription: >-\n  Write release notes from the changes\n  since the last tag.\n---\n\nList what changed for a person who uses the app, most important first.\n";
const BLOB = await gitBlob(enc.encode(SKILL_MD));
const CATALOGUE = { schema: "hologram/catalogue/1", counts: { skill: { tab: 1, unplaced: 1 }, mcp: { account: 1 }, plugin: { machine: 1, bridge: 1 } }, records: [
  { kind: "skill", name: "release-notes", title: "Release notes", does: "Write release notes from the changes since the last tag", source: "skillz", repo: "Knapp-Kevin/skillz", commit: "8".repeat(40), path: "skills/authored/release-notes/SKILL.md", blob: BLOB, licence: "MIT", runs: "tab" },
  { kind: "skill", name: "notes-elsewhere", title: "notes-elsewhere", does: "Release notes, somewhere", source: "hermes", repo: null, licence: "not stated", runs: "unplaced" },
  { kind: "mcp", name: "github_mcp", title: "GitHub", does: "Use GitHub through Hermes", source: "hermes", licence: "hosted service", runs: "account" },
  { kind: "plugin", name: "release-bot", title: "release-bot", does: "Release automation over MCP", source: "hermes", repo: "x/release-bot", licence: "see its repository", runs: "bridge" },
  { kind: "plugin", name: "mem0", title: "mem0", does: "Memory provider", source: "hermes", repo: "mem0ai/mem0", licence: "see its repository", runs: "machine" },
] };

test("catalogue: one search over skills, MCP servers and plugins, each saying plainly where it runs", async () => {
  const c = openCatalogue({ load: () => CATALOGUE });
  const found = await c.search("find me something for release notes");
  assert.deepEqual(found.map((r) => [r.name, r.runs]), [["release-notes", "tab"], ["notes-elsewhere", "unplaced"], ["release-bot", "bridge"]]);
  assert.equal(found[0].where, "runs here: added in one click");
  assert.equal(briefOf(CATALOGUE.records[4]).where, "needs your machine; not in a tab");
  assert.deepEqual((await c.search("release", { kind: "plugin" })).map((r) => r.name), ["release-bot"]);
  assert.deepEqual(await c.search("the a for"), [], "no words, no results");
  assert.equal(descriptionOf(SKILL_MD), "Write release notes from the changes since the last tag.");
});

test("catalogue: a skill is added only as pinned (planted defect: a changed file), then Q is offered it by its description", async () => {
  const store = openStore(memoryBacking(new Map()), kernels);
  const record = CATALOGUE.records[0];
  const fetched = [];
  const serve = (text) => async (url) => { fetched.push(url); return new Response(text, { status: 200 }); };
  const bad = await addSkill({ kernels, store, record, fetch: serve(SKILL_MD.replace("most important", "least important")), ask: askWord });
  assert.equal(bad.answer, "refuse", "a SKILL.md that is not its pinned blob is refused by the extend word");
  const out = await addSkill({ kernels, store, record, fetch: serve(SKILL_MD), ask: askWord });
  assert.equal(out.answer, "load");
  assert.equal(fetched.at(-1), `https://raw.githubusercontent.com/Knapp-Kevin/skillz/${"8".repeat(40)}/skills/authored/release-notes/SKILL.md`);
  assert.equal(out.skill.description, "Write release notes from the changes since the last tag.");
  await assert.rejects(addSkill({ kernels, store, record: CATALOGUE.records[4], fetch: serve(""), ask: askWord }), (e) => e.code === "catalogue.kind", "a plugin that needs the person's machine is not added here");
  // Offered to Q as Cursor offers a skill: by its description, read when asked for by name.
  const rules = rulesOf(createVfs(), { skills: [{ name: out.skill.name, description: out.skill.description, text: out.text }] });
  const { offered, included } = await rulesFor(kernels, rules);
  assert.deepEqual(offered.map((o) => o.name), ["release-notes"]);
  assert.deepEqual(included, []);
  const asked = await rulesFor(kernels, rules, { named: { model: new Set(["release-notes"]) } });
  assert.match(asked.included[0].text, /most important first/);
});

test("catalogue: Q searches it as a tool, read only, in Ask mode too", async () => {
  const host = recorded([toolsReply(["c1", "catalogue.search", { query: "release notes" }]), textReply("release-notes runs here; add it in Skills.")]);
  const vault = createVault({ kernels, storage: memoryStorage(), fetch: host.fetch });
  await vault.grant({ name: "featherless", host: "api.featherless.ai", route: "/v1/", header: "authorization", prefix: "Bearer ", value: KEY });
  const live = createVfs(); live.fs.mkdir("/workspace", { recursive: true });
  const store = openStore(memoryBacking(new Map()), kernels);
  const branch = await openBranch({ kernels, store, live, session: "cat" });
  const s = agentSession({ kernels, vault, store, live, branch, tools: agentTools({ kernels, branch, store, catalogue: openCatalogue({ load: () => CATALOGUE }) }), memo: createMemo({ kernels }),
    model: { provider: featherless, grant: { model: MODEL, secret: "featherless", providerClass: "standard" } }, session: "cat", settings: { allowed: "write" } });
  const out = await s.run("Find me a skill for release notes.", { mode: "ask", maxTurns: 3 });
  assert.equal(out.calls[0].answer, "ok");
  assert.equal(out.calls[0].result[0].name, "release-notes");
});
