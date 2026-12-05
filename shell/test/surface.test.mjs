// Surfaces (docs/AGENTS-INSIDE.md section 8): an interface as LexLean data, written and read in LexLean's canonical
// form, changed only by patches, accepted by the pinned LexLean, and changed by Q through its two tools on its branch.
// Each test names the defect that would make it fail. The LexLean tests need test/.toolchain, as the editor's do.
import assert from "node:assert/strict";
import test from "node:test";
import { readFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { CATALOG, applyPatch, checkSurface, isSurface, readSurface, treeOf, writeSurface } from "../surface.mjs";
import { memoryBacking, openStore } from "../store.mjs";
import { createVfs } from "../vfs.mjs";
import { createVault, memoryStorage } from "../agent-vault.mjs";
import { featherless } from "../agent-providers.mjs";
import { openBranch } from "../agent-branch.mjs";
import { agentTools } from "../agent-tools.mjs";
import { createMemo } from "../agent-memo.mjs";
import { agentSession } from "../agent-session.mjs";
import { kernels } from "./helpers.mjs";

const dec = new TextDecoder();
const enc = new TextEncoder();
const E = (id, parent, slot, text = "", variant = "", action = "") => ({ id, parent, slot, text, variant, action });
const HOME = [
  E("home", "", "page"),
  E("title", "home", "heading", "Habits \"daily\" ✓\nsecond line \\ end"),
  E("habits", "home", "list"),
  E("walk", "habits", "list-item", "Walk"),
  E("read", "habits", "list-item", "Read"),
  E("add", "home", "button", "Add habit", "brand", "habit add"),
];
const ids = (els) => els.map((e) => e.id);

test("a surface is written as LexLean and read back exactly; a hand-made or altered text is refused, never guessed", () => {
  const text = writeSurface({ module: "HomeSurface", elements: HOME });
  assert.ok(text.startsWith("\\begin{lexlean}{HomeSurface}\n"));
  assert.ok(isSurface(text));
  assert.deepEqual(readSurface(text), { module: "HomeSurface", elements: HOME });
  assert.deepEqual(readSurface(text.replace(/\n/g, "\r\n")).elements, HOME, "CRLF line ends read the same");
  assert.throws(() => readSurface(text.replace('"Walk"', '"Walk" ')), (e) => e.code === "surface.form");
  assert.throws(() => readSurface(text.replace("(nil SurfaceElement)", "(nil SurfaceElement) ")), (e) => e.code === "surface.form");
  assert.throws(() => readSurface("\\begin{lexlean}{X}\n"), (e) => e.code === "surface.form");
  assert.equal(isSurface("definition{name: other, parameters: [], result: Nat, body: 0}"), false);
});

test("a surface keeps the catalogue's rules: one root first, parents before children, components, variants, text and actions", () => {
  const bad = [
    [[], "surface.empty"],
    [[E("home", "x", "page")], "surface.parent"],
    [[E("home", "", "page"), E("home", "home", "text")], "surface.id"],
    [[E("Home", "", "page")], "surface.id"],
    [[E("home", "", "marquee")], "surface.slot"],
    [[E("home", "", "page"), E("t", "missing", "text")], "surface.parent"],
    [[E("home", "", "page"), E("hr", "home", "separator"), E("t", "hr", "text")], "surface.parent"],
    [[E("home", "", "page"), E("hr", "home", "separator", "words")], "surface.text"],
    [[E("home", "", "page"), E("b", "home", "button", "Go", "loud")], "surface.variant"],
    [[E("home", "", "page"), E("h", "home", "heading", "Hi", "", "go")], "surface.action"],
    [[E("home", "", "page"), E("b", "home", "button", "Go", "", "two\nlines")], "surface.action"],
    [[E("home", "", "page"), E("t", "home", "text", "bell \u0007")], "surface.text"],
  ];
  for (const [els, code] of bad) assert.throws(() => writeSurface({ module: "S", elements: els }), (e) => e.code === code, JSON.stringify(els));
  assert.throws(() => writeSurface({ module: "lower", elements: HOME }), (e) => e.code === "surface.module");
  assert.equal(checkSurface(HOME), HOME);
  // Every component is one Prism's catalogue lists (prism-code design, 0.11.14), drawn as an element it allows.
  for (const [slot, c] of Object.entries(CATALOG)) assert.ok(/^[a-z][a-z0-9-]*$/.test(slot) && c.tag, slot);
});

test("patches: set, add, move and remove change only what they name; a patch that breaks the surface changes nothing", () => {
  let els = applyPatch(HOME, { set: "add", field: "variant", value: "outline" });
  assert.equal(els.find((e) => e.id === "add").variant, "outline");
  assert.equal(HOME.find((e) => e.id === "add").variant, "brand", "the old list is not changed");
  els = applyPatch(els, [{ add: E("stretch", "habits", "list-item", "Stretch"), after: "walk" }, { add: E("note", "home", "text", "Three a day") }]);
  assert.deepEqual(ids(els), ["home", "title", "habits", "walk", "stretch", "read", "add", "note"]);
  els = applyPatch(els, { move: "habits", parent: "home", after: "add" });
  assert.deepEqual(ids(els), ["home", "title", "add", "habits", "walk", "stretch", "read", "note"], "a move carries everything under it");
  els = applyPatch(els, { move: "add", parent: "home" });
  assert.deepEqual(ids(els), ["home", "title", "habits", "walk", "stretch", "read", "note", "add"], "with no after, last of its parent");
  els = applyPatch(els, { remove: "habits" });
  assert.deepEqual(ids(els), ["home", "title", "note", "add"]);
  for (const [p, code] of [
    [{ move: "habits", parent: "walk" }, "surface.parent"],
    [{ remove: "home" }, "surface.parent"],
    [{ set: "nobody", field: "text", value: "x" }, "surface.missing"],
    [{ set: "add", field: "id", value: "x" }, "surface.patch"],
    [{ set: "title", field: "slot", value: "separator" }, "surface.text"],
    [{ add: E("walk", "home", "text") }, "surface.id"],
    [{ add: E("x", "home", "text"), after: "walk" }, "surface.parent"],
    [[{ set: "add", field: "text", value: "fine" }, { remove: "home" }], "surface.parent"],
    [{ explode: true }, "surface.patch"],
  ]) assert.throws(() => applyPatch(HOME, p), (e) => e.code === code, JSON.stringify(p));
  // A new surface starts with its root.
  assert.deepEqual(applyPatch([], { add: E("root", "", "page") }), [E("root", "", "page")]);
  assert.throws(() => applyPatch([], { add: E("x", "root", "text") }), (e) => e.code === "surface.parent");
  assert.throws(() => applyPatch([], { set: "x", field: "text", value: "" }), (e) => e.code === "surface.empty");
  const tree = treeOf(HOME);
  assert.deepEqual(tree.children.map((c) => c.id), ["title", "habits", "add"]);
  assert.deepEqual(tree.children[1].children.map((c) => c.text), ["Walk", "Read"]);
});

// The pinned LexLean, as the tab runs it (toolchain.mjs, a kept instance): a written surface is checked and is in
// LexLean's canonical spelling, and after a patch the check is timed warm, the speed a person waits for.
async function lexWorld(t) {
  const { openHolospace, memoryBacking: backing } = await import("../holospace.mjs");
  const { inProcessHost } = await import("../toolchain.mjs");
  const { mirrored } = await import("./toolchain-mirror.mjs");
  const disk = await mkdtemp(join(tmpdir(), "surface-lexlean-"));
  t.after(() => rm(disk, { recursive: true, force: true }));
  const root = new URL("../", import.meta.url);
  const h = await openHolospace({ base: root, fetchBytes: async (url) => new Uint8Array(await readFile(fileURLToPath(url))), backing: backing(), locks: null });
  const toolchain = h.toolchain({ fetchBytes: mirrored, kernelFetch: async (url) => new Response(await readFile(fileURLToPath(url))), host: await inProcessHost({ dir: join(disk, ".jobs"), keep: true }) });
  const p = await h.project({ files: { "prism.project": enc.encode(`id = "${"5f".repeat(32)}"\n`) } });
  assert.equal((await p.shell({ toolchain }).run("init . --name habits", { out: () => {}, err: () => {} })).status, 0);
  const lexlean = async (args, text) => toolchain.lexlean({ workspace: p.workspace, dir: "", args, overlay: [["app/src/HomeSurface.lex.tex", enc.encode(text)]] });
  return { lexlean };
}

test("the pinned LexLean accepts every surface the writer writes, in its canonical spelling, and checks a patch warm", { timeout: 600_000 }, async (t) => {
  const { lexlean } = await lexWorld(t);
  const check = async (text) => { const r = await lexlean(["--diagnostic-format", "json", "check", "--all"], text); return JSON.parse(r.stdout); };
  const one = writeSurface({ module: "HomeSurface", elements: [E("home", "", "page")] });
  for (const text of [one, writeSurface({ module: "HomeSurface", elements: HOME })]) {
    const out = await check(text);
    assert.deepEqual(out.diagnostics, [], JSON.stringify(out.diagnostics));
    const fmt = await lexlean(["fmt", "--check", "src/HomeSurface.lex.tex"], text);
    assert.equal(fmt.code, 0, `canonical: ${fmt.stderr}`);
  }
  // The planted defect: text LexLean refuses is refused by the check (a surface's text is not trusted to be right).
  const broken = writeSurface({ module: "HomeSurface", elements: HOME }).replace("(nil SurfaceElement)", "(nil SurfaceElemnt)");
  assert.notDeepEqual((await check(broken)).diagnostics, []);
  // Warm: a patch, written and checked, as a person's spoken change is.
  const times = [];
  let els = HOME;
  for (const p of [{ set: "add", field: "variant", value: "outline" }, { add: E("stretch", "habits", "list-item", "Stretch") }, { move: "add", parent: "home", after: "title" }]) {
    const t0 = performance.now();
    els = applyPatch(els, p);
    const out = await check(writeSurface({ module: "HomeSurface", elements: els }));
    times.push(Math.round(performance.now() - t0));
    assert.deepEqual(out.diagnostics, []);
  }
  t.diagnostic(`patch, write and LexLean check, warm: ${times.join(", ")} ms`);
});

// Q on Featherless (recorded), as in agents-inside.test.mjs: it starts a surface and changes it by patches, never by
// writing LexLean itself; what lands on its branch is the writer's LexLean; a patch that breaks the surface is refused
// and writes nothing; the live tree waits for the person.
const chunks = (...events) => events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join("") + "data: [DONE]\n\n";
const call = (id, name, input) => chunks(
  { choices: [{ index: 0, delta: { tool_calls: [{ index: 0, id, type: "function", function: { name, arguments: JSON.stringify(input) } }] }, finish_reason: "tool_calls" }] });
const say = (text) => chunks({ choices: [{ index: 0, delta: { content: text } }] }, { choices: [{ index: 0, delta: {}, finish_reason: "stop" }] });

test("Q changes an interface by patches on its branch: LexLean lands there, a breaking patch writes nothing", async () => {
  const replies = [
    call("c1", "surface__patch", { path: "app/src/HomeSurface.lex.tex", module: "HomeSurface", patches: [{ add: E("home", "", "page") }, { add: E("title", "home", "heading", "Habits") }, { add: E("add", "home", "button", "Add habit", "brand", "habit add") }] }),
    call("c2", "surface__patch", { path: "app/src/HomeSurface.lex.tex", patches: [{ remove: "home" }] }),
    call("c3", "surface__patch", { path: "app/src/HomeSurface.lex.tex", patches: [{ set: "add", field: "variant", value: "outline" }, { move: "add", parent: "home", after: "title" }] }),
    call("c4", "surface__read", { path: "app/src/HomeSurface.lex.tex" }),
    say("The add button is now outlined."),
  ];
  const sent = [];
  const fetch = async (url, init) => { sent.push(JSON.parse(dec.decode(init.body))); return new Response(replies.shift() ?? say("(none)"), { status: 200 }); };
  const vault = createVault({ kernels, storage: memoryStorage(), fetch });
  await vault.grant({ name: "featherless", host: "api.featherless.ai", route: "/v1/", header: "authorization", prefix: "Bearer ", value: "fl-test-not-real" });
  const live = createVfs();
  live.fs.mkdir("/workspace/app/src", { recursive: true });
  live.fs.writeFile("/workspace/prism.toml", "[application]\nname = \"habits\"\n");
  const store = openStore(memoryBacking(new Map()), kernels);
  const branch = await openBranch({ kernels, store, live, session: "q-surface" });
  const s = agentSession({ kernels, vault, store, live, branch, tools: agentTools({ kernels, branch, store }), memo: createMemo({ kernels }),
    model: { provider: featherless, grant: { model: "zai-org/GLM-5.3", secret: "featherless", providerClass: "standard" } }, session: "q-surface", settings: { allowed: "write" } });
  const out = await s.run("Start a home screen for my habits, then outline the add button and put it under the title.");
  assert.equal(out.answer, "The add button is now outlined.");
  assert.deepEqual(out.calls.map((c) => [c.name, c.answer, c.result?.error ?? "ok"]), [["surface.patch", "ok", "ok"], ["surface.patch", "ok", "surface.parent"], ["surface.patch", "ok", "ok"], ["surface.read", "ok", "ok"]]);
  const text = dec.decode(branch.vfs.fs.readFile("/workspace/app/src/HomeSurface.lex.tex"));
  assert.deepEqual(readSurface(text).elements, [E("home", "", "page"), E("title", "home", "heading", "Habits"), E("add", "home", "button", "Add habit", "outline", "habit add")]);
  assert.equal(live.fs.exists("/workspace/app/src/HomeSurface.lex.tex"), false, "the live tree waits for the person");
  assert.deepEqual(out.calls[3].result.tree.children.map((c) => c.id), ["title", "add"], "Q reads the tree the person sees");
  assert.ok(out.calls[3].result.components.button.variants.includes("outline"));
  assert.ok(sent[0].tools.some((t) => t.function.name === "surface__patch"), "Q was offered the tools");
});
