// The page's agent has a Prism shell (docs/HOLO-BUILD-PLAN.md, step 1.4a). Before this, agent-host.mjs built the
// agent's tools with no shell, so in the page every prism-code and LexLean verb answered that none was attached: an
// agent could edit a model and never learn whether it checked. Now the verbs run in a project holospace of the
// agent's own, over its branch's files; the person's workspace is not the one a verb writes in.
// The page (space.mjs) makes that project and shell; here the same pieces are joined in Node. Needs test/.toolchain.
import assert from "node:assert/strict";
import test from "node:test";
import { readFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { labelOf, memoryBacking, openHolospace } from "../holospace.mjs";
import { inProcessHost } from "../toolchain.mjs";
import { mirrored } from "./toolchain-mirror.mjs";
import { createVault, memoryStorage } from "../agent-vault.mjs";
import { SETTINGS_SCHEMA } from "../agent-grants.mjs";
import { pageAgent } from "../agent-host.mjs";
import { prismExec } from "../agent-prism.mjs";
import { kernels } from "./helpers.mjs";

const skip = process.env.PRISM_PARITY === "0" ? "PRISM_PARITY=0" : false;
const enc = new TextEncoder();
const dec = new TextDecoder();
const root = new URL("../", import.meta.url);
const sse = (events) => events.map((d) => `event: ${d.type}\ndata: ${JSON.stringify(d)}\n\n`).join("");
const start = { type: "message_start", message: { usage: { input_tokens: 5, output_tokens: 0 } } };
const reply = (calls, text = "") => sse([start,
  ...(text ? [{ type: "content_block_start", index: 0, content_block: { type: "text", text: "" } }, { type: "content_block_delta", index: 0, delta: { type: "text_delta", text } }, { type: "content_block_stop", index: 0 }] : []),
  ...calls.flatMap(([id, name, input], i) => [{ type: "content_block_start", index: i + 1, content_block: { type: "tool_use", id, name: name.replace(/\./g, "__") } }, { type: "content_block_delta", index: i + 1, delta: { type: "input_json_delta", partial_json: JSON.stringify(input) } }, { type: "content_block_stop", index: i + 1 }]),
  { type: "message_delta", delta: { stop_reason: calls.length ? "tool_use" : "end_turn" }, usage: { output_tokens: 5 } }]);
const SETTINGS = { schema: SETTINGS_SCHEMA, privacy: "open", allowed: "write", runMode: "auto", budget: { perDay: 1_000_000 }, mcp: [], models: [{ model: "m", provider: "anthropic", secret: "anthropic", providerClass: "standard" }] };
const TURNS = () => [reply([["c1", "lexlean_check", { project: "." }], ["p1", "prism.check", { dir: "." }]], "Checking."), reply([], "Checked.")];

async function world(disk) {
  const kernelFetch = async (url) => new Response(await readFile(fileURLToPath(url)));
  const h = await openHolospace({ base: root, fetchBytes: async (url) => new Uint8Array(await readFile(fileURLToPath(url))), backing: memoryBacking(), locks: null });
  const toolchain = h.toolchain({ fetchBytes: mirrored, kernelFetch, host: await inProcessHost({ dir: join(disk, ".jobs") }) });
  // The person's own project, started with prism-code's init in their own shell.
  const p = await h.project({ files: { "prism.project": enc.encode(`id = "${"f6".repeat(32)}"\n`) } });
  assert.equal((await p.shell({ toolchain }).run("init . --name page", { out: () => {}, err: () => {} })).status, 0);
  const turns = TURNS();
  const vault = createVault({ kernels, storage: memoryStorage(), fetch: async () => new Response(turns.shift() ?? reply([], "done")) });
  await vault.grant({ name: "anthropic", host: "api.anthropic.com", route: "/v1/", header: "x-api-key", value: "sk-test" });
  // As space.mjs makes it: a project holospace of the agent's own, named from the holospace it works for.
  const execFor = async (branch) => {
    const id = labelOf(enc.encode(`holospace/agent-project/1 ${p.space.id}`)).slice("blake3:".length);
    const project = await h.project({ files: { "prism.project": enc.encode(`id = "${id}"\n`) } });
    return prismExec({ project, shell: project.shell({ toolchain }), branch });
  };
  return { h, p, vault, execFor };
}

test("the page's agent runs LexLean's and prism-code's verbs on its branch; with no shell given it is told so", { skip, timeout: 900_000 }, async () => {
  const disk = await mkdtemp(join(tmpdir(), "agent-page-"));
  try {
    const { h, p, vault, execFor } = await world(disk);
    const before = dec.decode(await p.workspace.readFile("app/src/App.lex.tex"));
    const { ai } = await pageAgent({ kernels, store: h.store, workspace: p.workspace, vault, settings: async () => SETTINGS, execFor });
    const out = await ai.run("Check the model.");
    assert.equal(out.answer, "Checked.");
    const by = Object.fromEntries(out.calls.map((c) => [c.id, c]));
    assert.equal(by.c1.answer, "ok");
    assert.equal(by.c1.result.report?.success, true, JSON.stringify(by.c1.result).slice(0, 800));
    assert.equal(by.p1.result.report?.ok, true, JSON.stringify(by.p1.result).slice(0, 800));
    assert.equal(by.p1.result.report.summary.theoremsVerified, 1);
    // The person's workspace is not where the verbs ran: nothing of a check or a build is in it.
    assert.equal(dec.decode(await p.workspace.readFile("app/src/App.lex.tex")), before);
    assert.equal(await p.workspace.stat("app/.prism").catch(() => null), null);

    // Without the shell, as the page was before: the same verbs say why they cannot run.
    const bare = await world(disk);
    const none = await pageAgent({ kernels, store: bare.h.store, workspace: bare.p.workspace, vault: bare.vault, settings: async () => SETTINGS });
    const told = await none.ai.run("Check the model.");
    assert.match(told.calls.find((c) => c.id === "c1").result.error, /no Prism hosts/web/);
  } finally { await rm(disk, { recursive: true, force: true }); }
});
