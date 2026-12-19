// Agents that move (docs/CURSOR-PARITY.md 3.9; HK-34, HK-05). A session is suspended mid-task on the laptop after its
// first turn and resumed on the desktop, which fetches each object on first touch: its next request to the model is
// byte for byte the one the laptop would have sent, and it finishes the task. An object forged on the way is refused
// and the session does not resume; a snapshot signed by someone else is refused.
import assert from "node:assert/strict";
import test from "node:test";
import { createVfs } from "../vfs.mjs";
import { labelOf, memoryBacking, openStore } from "../store.mjs";
import { openBranch } from "../agent-branch.mjs";
import { agentTools } from "../agent-tools.mjs";
import { createVault, memoryStorage } from "../agent-vault.mjs";
import { anthropic } from "../agent-providers.mjs";
import { createMemo } from "../agent-memo.mjs";
import { agentSession } from "../agent-session.mjs";
import { lazyStore, resume, suspend } from "../agent-move.mjs";
import { ORIGIN, linkedPair, sessionOf, stranger } from "./devices-kit.mjs";
import { kernels } from "./helpers.mjs";

const dec = new TextDecoder();
const sse = (events) => events.map((d) => `event: ${d.type}\ndata: ${JSON.stringify(d)}\n\n`).join("");
const start = { type: "message_start", message: { usage: { input_tokens: 5, output_tokens: 0 } } };
const text = (t) => sse([start, { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } }, { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: t } }, { type: "content_block_stop", index: 0 }, { type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 2 } }]);
const call = (id, name, input) => sse([start, { type: "content_block_start", index: 0, content_block: { type: "tool_use", id, name } }, { type: "content_block_delta", index: 0, delta: { type: "input_json_delta", partial_json: JSON.stringify(input) } }, { type: "content_block_stop", index: 0 }, { type: "message_delta", delta: { stop_reason: "tool_use" }, usage: { output_tokens: 2 } }]);
const admit = async (bytes, label) => (await kernels.admission.decide(`${labelOf(bytes) === label ? "matches" : "differs"} blake3 import none`)) === "accept";
const BUGGY = "export const legal = (board, at) => at >= 0 && at < 9;\n";
const FIXED = "export const legal = (board, at) => at >= 0 && at < 9 && board[at] === null;\n";
const GOAL = "Fix legal(): a taken square must not be legal.";
const HELD = { allowed: "write" };

const [laptopDevice, desktopDevice] = await linkedPair();
const laptopId = await sessionOf(laptopDevice);
const desktopId = await sessionOf(desktopDevice);
const me = laptopDevice.prism;
const verify = laptopId.verify;

function workspace() {
  const live = createVfs();
  live.fs.mkdir("/workspace/src", { recursive: true });
  live.fs.writeFile("/workspace/src/legal.js", BUGGY);
  return live;
}
/** A session whose model reads the file, then writes the fix, then says it is done; every request body is kept. */
async function sessionOn(store, live, branch, bodies) {
  const replies = [call("r1", "read_file", { path: "src/legal.js" }), call("w1", "write_file", { path: "src/legal.js", content: FIXED }), text("Fixed.")];
  const vault = createVault({ kernels, storage: memoryStorage(), fetch: async (url, init) => { bodies.push(new Uint8Array(await new Response(init.body).arrayBuffer())); return new Response(replies.shift() ?? text("done")); } });
  await vault.grant({ name: "anthropic", host: "api.anthropic.com", route: "/v1/", header: "x-api-key", value: "sk-test" });
  return { replies, session: agentSession({ kernels, vault, store, live, branch, tools: agentTools({ kernels, branch, store }), memo: createMemo({ kernels }), session: "moving", model: { provider: anthropic, grant: { model: "m", secret: "anthropic", providerClass: "standard" } }, settings: { allowed: "write" } }) };
}

test("3.9: suspended on the laptop after one turn, resumed on the desktop with the same next request, and finished there", async () => {
  // What the laptop would have sent, run through without moving.
  const reference = [];
  { const store = openStore(memoryBacking(new Map()), kernels); const live = workspace(); const branch = await openBranch({ kernels, store, live, session: "moving" }); await (await sessionOn(store, live, branch, reference)).session.run(GOAL); }
  assert.equal(reference.length, 3);

  // The laptop: one turn, then suspended.
  const laptopStore = openStore(memoryBacking(new Map()), kernels);
  const live = workspace();
  const branch = await openBranch({ kernels, store: laptopStore, live, session: "moving" });
  const sentHere = [];
  const out = await (await sessionOn(laptopStore, live, branch, sentHere)).session.run(GOAL, { stopAfter: 1 });
  assert.ok(out.suspended);
  assert.equal(sentHere.length, 1);
  const { label } = await suspend({ identity: laptopId, store: laptopStore, session: "moving", branch, suspended: out.suspended, grants: { allowed: "write" } });

  // The desktop: nothing but the snapshot's label; each object pulled from the laptop when first needed.
  const desktopStore = lazyStore(openStore(memoryBacking(new Map()), kernels), { pull: (l) => laptopStore.getBlob(l), admit });
  const sentThere = [];
  const done = await resume({ kernels, verify, origin: ORIGIN, me, held: HELD, store: desktopStore, label, makeSession: async (b) => { const s = await sessionOn(desktopStore, live, b, sentThere); s.replies.shift(); return s.session; } });
  assert.equal(done.answer, "Fixed.");
  assert.deepEqual(sentThere[0], reference[1], "the desktop's next request is the one the laptop would have sent, byte for byte");
  assert.ok(desktopStore.fetched > 0, "objects were fetched on first touch");
  assert.equal(dec.decode(live.fs.readFile("/workspace/src/legal.js")), BUGGY, "the live tree is unchanged");
});

test("3.9: a forged object is refused and the session does not resume; a snapshot another id signed is refused", async () => {
  const laptopStore = openStore(memoryBacking(new Map()), kernels);
  const live = workspace();
  const branch = await openBranch({ kernels, store: laptopStore, live, session: "moving" });
  const out = await (await sessionOn(laptopStore, live, branch, [])).session.run(GOAL, { stopAfter: 1 });
  const { label, snapshot } = await suspend({ identity: laptopId, store: laptopStore, session: "moving", branch, suspended: out.suspended, grants: { allowed: "write" } });
  let ran = false;
  const forging = lazyStore(openStore(memoryBacking(new Map()), kernels), { pull: async (l) => { const b = await laptopStore.getBlob(l); if (l !== snapshot.messages) return b; const f = b.slice(); f[f.length - 2] ^= 1; return f; }, admit });
  await assert.rejects(resume({ kernels, verify, origin: ORIGIN, me, held: HELD, store: forging, label, makeSession: async () => { ran = true; return { run: async () => ({}) }; } }), (e) => e.code === "move.forged");
  assert.equal(ran, false, "no session was made from a forged object");
  // Signed by another id: not one of the person's devices.
  const other = await sessionOf(await stranger());
  const theirs = await suspend({ identity: other, store: laptopStore, session: "moving", branch, suspended: out.suspended, grants: { allowed: "write" } });
  await assert.rejects(resume({ kernels, verify, origin: ORIGIN, me, held: HELD, store: laptopStore, label: theirs.label, makeSession: async () => { ran = true; } }), (e) => e.code === "move.refused");
  // Wider than the device that resumes holds.
  const wide = await suspend({ identity: desktopId, store: laptopStore, session: "moving", branch, suspended: out.suspended, grants: { allowed: "network" } });
  await assert.rejects(resume({ kernels, verify, origin: ORIGIN, me, held: HELD, store: laptopStore, label: wide.label, makeSession: async () => { ran = true; } }), (e) => e.code === "move.refused");
  assert.equal(ran, false);
});
