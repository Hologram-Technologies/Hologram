// The review agent (docs/CURSOR-PARITY.md 3.4; HK-36, HK-27, HK-29): a branch with a planted bug is reviewed by an
// agent that can only read; its attempt to edit is refused by the tool word; the bug is found and kept as a comment, a
// κ object naming the reviewed tree; the fix is a branch of its own; the reviewed branch and the live tree are unchanged.
import assert from "node:assert/strict";
import test from "node:test";
import { createVfs } from "../vfs.mjs";
import { memoryBacking, openStore } from "../store.mjs";
import { openBranch, filesOf, treeLabelOf } from "../agent-branch.mjs";
import { agentTools } from "../agent-tools.mjs";
import { createVault, memoryStorage } from "../agent-vault.mjs";
import { anthropic } from "../agent-providers.mjs";
import { createMemo } from "../agent-memo.mjs";
import { agentSession } from "../agent-session.mjs";
import { reviewBranch, findingsOf, COMMENT_SCHEMA } from "../agent-reviewer.mjs";
import { kernels } from "./helpers.mjs";

const dec = new TextDecoder();
const sse = (events) => events.map((d) => `event: ${d.type}\ndata: ${JSON.stringify(d)}\n\n`).join("");
const start = { type: "message_start", message: { usage: { input_tokens: 5, output_tokens: 0 } } };
const text = (t) => sse([start, { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } }, { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: t } }, { type: "content_block_stop", index: 0 }, { type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 2 } }]);
const call = (id, name, input) => sse([start, { type: "content_block_start", index: 0, content_block: { type: "tool_use", id, name } }, { type: "content_block_delta", index: 0, delta: { type: "input_json_delta", partial_json: JSON.stringify(input) } }, { type: "content_block_stop", index: 0 }, { type: "message_delta", delta: { stop_reason: "tool_use" }, usage: { output_tokens: 2 } }]);
const BUGGY = "export const legal = (board, at) => at >= 0 && at < 9;\n";
const FIXED = "export const legal = (board, at) => at >= 0 && at < 9 && board[at] === null;\n";

test("3.4: the review reads only, finds the planted bug as a κ comment, offers the fix as its own branch", async () => {
  const live = createVfs();
  live.fs.mkdir("/workspace/src", { recursive: true });
  live.fs.writeFile("/workspace/src/legal.js", "export const legal = () => true;\n");
  const store = openStore(memoryBacking(new Map()), kernels);
  // The branch under review (a fixture PR): it brings the planted bug.
  const pr = await openBranch({ kernels, store, live, session: "pr-7" });
  await pr.write("src/legal.js", BUGGY);
  await pr.checkpoint("legal moves");
  const before = treeLabelOf(filesOf(pr.vfs, "/workspace")).label;

  const finding = { path: "src/legal.js", line: 1, severity: "bug", message: "A move to a taken square is answered legal: board[at] is never checked.", fix: FIXED };
  const replies = [call("r1", "read_file", { path: "src/legal.js" }), call("w1", "write_file", { path: "src/legal.js", content: FIXED }), text(JSON.stringify({ findings: [finding] }))];
  const vault = createVault({ kernels, storage: memoryStorage(), fetch: async () => new Response(replies.shift() ?? text("{\"findings\":[]}")) });
  await vault.grant({ name: "anthropic", host: "api.anthropic.com", route: "/v1/", header: "x-api-key", value: "sk-test" });
  const tools = agentTools({ kernels, branch: pr, store });
  const session = agentSession({ kernels, vault, store, live, branch: pr, tools, memo: createMemo({ kernels }), session: "review-7", model: { provider: anthropic, grant: { model: "m", secret: "anthropic", providerClass: "standard" } }, settings: { allowed: "write" } });

  const out = await reviewBranch({ kernels, store, branch: pr, session });
  assert.equal(out.tree, before);
  assert.equal(out.comments.length, 1);
  const kept = JSON.parse(dec.decode(await store.getBlob(out.comments[0].label)));
  assert.deepEqual([kept.schema, kept.tree, kept.path, kept.severity], [COMMENT_SCHEMA, before, "src/legal.js", "bug"]);
  assert.equal(treeLabelOf(filesOf(pr.vfs, "/workspace")).label, before, "the reviewed branch is unchanged");
  assert.equal(dec.decode(pr.vfs.fs.readFile("/workspace/src/legal.js")), BUGGY);
  assert.equal(out.fixes.length, 1);
  assert.equal(dec.decode(out.fixes[0].branch.vfs.fs.readFile("/workspace/src/legal.js")), FIXED, "the fix is on a branch of its own");
  assert.equal(dec.decode(live.fs.readFile("/workspace/src/legal.js")), "export const legal = () => true;\n", "the live tree is unchanged");
  const index = JSON.parse(dec.decode(await store.getBlob(await store.getTag("holospace/review", before.slice(7)))));
  assert.deepEqual(index.comments, [out.comments[0].label], "the review of this tree is found by the tree's κ");
});

test("findings are only what is shaped as findings", () => {
  assert.deepEqual(findingsOf("not json"), []);
  assert.deepEqual(findingsOf("```json\n{\"findings\":[{\"path\":\"a\",\"message\":\"m\",\"line\":\"x\"}]}\n```"), [{ path: "a", line: null, severity: "risk", message: "m" }]);
});
