// What the agent knows, shared between the person's devices (docs/CURSOR-PARITY.md 3.7, 3.10; HK-32, HK-37). The
// laptop indexes a tree by meaning and shares the index root over device sync; the desktop, a tab of its own (its own
// module instance, so nothing is shared in memory), adopts it and searches the same tree with the same results and no
// chunk embedded, only the query. An index root for another tree is not adopted. Memo entries signed by one of the
// person's devices are reused; a peer's, or an unsigned one, are not (computed again).
import assert from "node:assert/strict";
import test from "node:test";
import { createVfs } from "../vfs.mjs";
import { labelOf, memoryBacking, openStore } from "../store.mjs";
import { deviceSync } from "../device-sync.mjs";
import { createMemo } from "../agent-memo.mjs";
import { signObject } from "../agent-capsule.mjs";
import { canonical } from "../agent-context.mjs";
import { adoptIndex, shareIndex, shareMemo, takeMemo, MEMO_SHARE_SCHEMA } from "../agent-sync.mjs";
import { ORIGIN, linkedPair, relayInMemory, sessionOf, stranger, until } from "./devices-kit.mjs";
import { kernels } from "./helpers.mjs";
import { netKernel } from "../net-kernel.mjs";

const net = netKernel(kernels);

const admit = async (bytes, label) => (await kernels.admission.decide(`${labelOf(bytes) === label ? "matches" : "differs"} blake3 import none`)) === "accept";
const [laptopDevice, desktopDevice] = await linkedPair();
const laptopId = await sessionOf(laptopDevice);
const desktopId = await sessionOf(desktopDevice);
const me = laptopDevice.prism;
const verify = laptopId.verify;
const MODEL = "bge-small-en-v1.5@test";

/** A stand-in embedder (letter counts), counting what it embeds. */
function embedder() {
  const counts = { chunks: 0, queries: 0 };
  const vec = (t) => { const v = new Float32Array(26); for (const ch of t.toLowerCase()) { const i = ch.charCodeAt(0) - 97; if (i >= 0 && i < 26) v[i] += 1; } return v; };
  return { model: MODEL, batch: 8, counts, embed: async (texts, { query = false } = {}) => { if (query) counts.queries += texts.length; else counts.chunks += texts.length; return texts.map(vec); } };
}
function tree() {
  const vfs = createVfs();
  vfs.fs.mkdir("/workspace/src", { recursive: true });
  vfs.fs.writeFile("/workspace/src/board.js", "export const empty = () => Array(9).fill(null);\n\nexport function winner(board) {\n  return lines.find(([a, b, c]) => board[a] && board[a] === board[b] && board[a] === board[c]);\n}\n");
  vfs.fs.writeFile("/workspace/src/legal.js", "export const legal = (board, at) => at >= 0 && at < 9 && board[at] === null;\n");
  vfs.fs.writeFile("/workspace/README.md", "Tic-tac-toe, in a holospace.\n");
  return vfs;
}

test("3.10: a second device searches a tree it knows with no chunk embedded, the same results as the first", async () => {
  const relay = relayInMemory();
  const stores = [openStore(memoryBacking(new Map()), kernels), openStore(memoryBacking(new Map()), kernels)];
  const sync = [deviceSync({ net, identity: laptopId, channel: relay.channel, store: stores[0], admit, RTC: null, origin: ORIGIN }), deviceSync({ net, identity: desktopId, channel: relay.channel, store: stores[1], admit, RTC: null, origin: ORIGIN })];
  const heard = new Set();
  sync[1].on("received", (e) => heard.add(e.label));
  await sync[1].start(); await sync[0].start();

  const laptop = await import("../agent-index.mjs?laptop");
  const a = laptop.openIndex({ kernels, vfs: tree() }); await a.refresh();
  const ea = embedder();
  const first = await a.semantic("who won the board", { embedder: ea });
  assert.ok(ea.counts.chunks > 0);
  const shared = await shareIndex({ index: a, model: MODEL, identity: laptopId, store: stores[0] });
  for (const label of [...shared.blobs, shared.label]) await sync[0].share(label);
  assert.ok(await until(() => heard.has(shared.label)));

  const desktop = await import("../agent-index.mjs?desktop");
  const b = desktop.openIndex({ kernels, vfs: tree() }); await b.refresh();
  assert.equal(b.label, a.label, "the same tree, the same index κ");
  const took = await adoptIndex({ kernels, verify, origin: ORIGIN, me, store: stores[1], label: shared.label, index: b, model: MODEL });
  assert.equal(took.answer, "reuse");
  assert.ok(took.adopted > 0);
  const eb = embedder();
  const second = await b.semantic("who won the board", { embedder: eb });
  assert.deepEqual(eb.counts, { chunks: 0, queries: 1 }, "only the query was embedded");
  assert.deepEqual(second, first);

  // An index root for another tree is not adopted.
  const other = (await import("../agent-index.mjs?other")).openIndex({ kernels, vfs: (() => { const v = tree(); v.fs.writeFile("/workspace/README.md", "changed\n"); return v; })() });
  await other.refresh();
  assert.deepEqual(await adoptIndex({ kernels, verify, origin: ORIGIN, me, store: stores[1], label: shared.label, index: other, model: MODEL }), { answer: "compute", adopted: 0 });
  sync.forEach((s) => s.stop());
});

test("3.10: memo entries from one of the person's devices are reused; a peer's or an unsigned one never are", async () => {
  const store = openStore(memoryBacking(new Map()), kernels);
  const inputs = { tree: `blake3:${"1".repeat(64)}`, tool: "symbols" };
  const laptopMemo = createMemo({ kernels });
  await laptopMemo.run("pure", inputs, async () => ["winner", "legal"]);
  const fromDevice = await shareMemo({ memo: laptopMemo, identity: laptopId, store });
  const peer = await sessionOf(await stranger());
  const fromPeer = await shareMemo({ memo: laptopMemo, identity: peer, store });
  const unsigned = (await store.putBlob(new TextEncoder().encode(canonical({ kind: "holospace/signed/1", text: canonical({ schema: MEMO_SHARE_SCHEMA, entries: laptopMemo.own() }) })))).label;

  for (const [label, reused] of [[fromDevice.label, true], [fromPeer.label, false], [unsigned, false]]) {
    const desktopMemo = createMemo({ kernels });
    assert.equal(await takeMemo({ verify, origin: ORIGIN, me, store, label, memo: desktopMemo }), 1);
    let computed = 0;
    const value = await desktopMemo.run("pure", inputs, async () => { computed += 1; return ["winner", "legal"]; });
    assert.deepEqual(value, ["winner", "legal"]);
    assert.equal(computed, reused ? 0 : 1, `${label}: ${reused ? "reused" : "computed again"}`);
  }
});
