// Parallel agents and best-of-n (docs/CURSOR-PARITY.md 2.11): three agents on one task, each with its own model,
// run at once; each leaves its own branch and none touches the live tree; judged, the only branch whose own verdict
// passed is verified and first. (The verdict here is a stand-in check; agent-speculate.test.mjs runs the real one.)
import assert from "node:assert/strict";
import test from "node:test";
import { createVfs } from "../vfs.mjs";
import { memoryBacking, openStore } from "../store.mjs";
import { agentTools } from "../agent-tools.mjs";
import { createVault, memoryStorage } from "../agent-vault.mjs";
import { anthropic } from "../agent-providers.mjs";
import { createMemo } from "../agent-memo.mjs";
import { agentSession } from "../agent-session.mjs";
import { runParallel } from "../agent-parallel.mjs";
import { kernels } from "./helpers.mjs";

const dec = new TextDecoder();
const sse = (events) => events.map((d) => `event: ${d.type}\ndata: ${JSON.stringify(d)}\n\n`).join("");
const start = { type: "message_start", message: { usage: { input_tokens: 5, output_tokens: 0 } } };
const text = (t) => sse([start, { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } }, { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: t } }, { type: "content_block_stop", index: 0 }, { type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 2 } }]);
const write = (content) => sse([start, { type: "content_block_start", index: 0, content_block: { type: "tool_use", id: "w", name: "write_file" } }, { type: "content_block_delta", index: 0, delta: { type: "input_json_delta", partial_json: JSON.stringify({ path: "app/src/Legal.lex.tex", content }) } }, { type: "content_block_stop", index: 0 }, { type: "message_delta", delta: { stop_reason: "tool_use" }, usage: { output_tokens: 2 } }]);
const ANSWERS = {
  "model-a": "export const legal = (board, at) => at < 9;\n",
  "model-b": "export const legal = (board, at) => at < 9 && board[at] === null; // correct\n",
  "model-c": "export const legal = () => true;\n",
};

test("2.11: three agents at once, three branches, the live tree untouched; best-of-n puts the verified branch first", async () => {
  const live = createVfs();
  // A Prism project, the person's: an agent writes only its LexLean modules (HK-71).
  live.fs.mkdir("/workspace/app/src", { recursive: true });
  live.fs.writeFile("/workspace/prism.toml", "[app]\nname = \"legal\"\n");
  live.fs.writeFile("/workspace/app/src/Legal.lex.tex", "export const legal = () => false;\n");
  const before = dec.decode(live.fs.readFile("/workspace/app/src/Legal.lex.tex"));
  const store = openStore(memoryBacking(new Map()), kernels);
  // One provider, answering by the model each request names; each agent's own turns.
  const turns = new Map(Object.keys(ANSWERS).map((m) => [m, [write(ANSWERS[m]), text(`${m}: done`)]]));
  const fetch = async (url, init) => { const body = JSON.parse(dec.decode(init.body)); return new Response(turns.get(body.model).shift() ?? text("(done)"), { status: 200 }); };
  const vault = createVault({ kernels, storage: memoryStorage(), fetch });
  await vault.grant({ name: "anthropic", host: "api.anthropic.com", route: "/v1/", header: "x-api-key", value: "sk-test" });
  const session = ({ name, model, branch }) => agentSession({ kernels, vault, store, live, branch, tools: agentTools({ kernels, branch, store }), memo: createMemo({ kernels }), session: name, model: { provider: anthropic, grant: { model, secret: "anthropic", providerClass: "standard" } }, settings: { allowed: "write" } });
  const runs = [{ name: "best-a", model: "model-a" }, { name: "best-b", model: "model-b" }, { name: "best-c", model: "model-c" }];

  const plain = await runParallel({ kernels, store, live, runs, session, goal: "Make legal() refuse taken squares." });
  assert.deepEqual(plain.map((r) => [r.name, r.result.answer, r.changed]), runs.map((r) => [r.name, `${r.model}: done`, ["app/src/Legal.lex.tex"]]));
  assert.deepEqual(new Set(plain.map((r) => r.branch.diff()[0].to)).size, 3, "three different branches");
  assert.equal(dec.decode(live.fs.readFile("/workspace/app/src/Legal.lex.tex")), before, "the live tree untouched");

  for (const m of Object.keys(ANSWERS)) turns.set(m, [write(ANSWERS[m]), text(`${m}: done`)]);
  const pinned = `blake3:${"7".repeat(64)}`;
  const check = async (files) => ({ ok: dec.decode(files.get("app/src/Legal.lex.tex")).includes("// correct"), toolchain: pinned });
  const judged = await runParallel({ kernels, store, live, runs: runs.map((r) => ({ ...r, name: `${r.name}-2` })), session, goal: "Make legal() refuse taken squares.", check, pinned });
  assert.deepEqual(judged.map((r) => [r.model, r.claim]), [["model-b", "verified"], ["model-a", "failed"], ["model-c", "failed"]]);
});
