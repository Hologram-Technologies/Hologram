// The diff review (HK-60): hunks computed by a line diff; the person keeps or undoes each, or a whole file; an agent
// or an extension is refused; a live file that moved makes a keep a conflict.
import assert from "node:assert/strict";
import test from "node:test";
import { memoryBacking, openStore } from "../store.mjs";
import { createVfs } from "../vfs.mjs";
import { openBranch } from "../agent-branch.mjs";
import { hunksOf, openReview } from "../agent-review.mjs";
import { kernels } from "./helpers.mjs";

const dec = new TextDecoder();
const read = (vfs, p) => dec.decode(vfs.fs.readFile(`/workspace/${p}`));

async function setup() {
  const live = createVfs();
  live.fs.mkdir("/workspace", { recursive: true });
  live.fs.writeFile("/workspace/a.js", "one\ntwo\nthree\nfour\nfive\nsix\n");
  live.fs.writeFile("/workspace/b.js", "keep me\n");
  const branch = await openBranch({ kernels, store: openStore(memoryBacking(new Map()), kernels), live, session: "rev" });
  await branch.write("a.js", "one\nTWO\nthree\nfour\nfive and a half\nsix\n");
  await branch.write("c.js", "new file\n");
  return { live, branch, review: openReview({ kernels, branch, live }) };
}

test("a line diff finds each run of changed lines", () => {
  assert.deepEqual(hunksOf(["a", "b", "c"], ["a", "B", "c"]), [{ from: [1, 2], to: [1, 2] }]);
  assert.deepEqual(hunksOf(["a", "c"], ["a", "b", "c"]), [{ from: [1, 1], to: [1, 2] }]);
  assert.deepEqual(hunksOf(["a", "b", "c", "d"], ["x", "b", "c", "y"]), [{ from: [0, 1], to: [0, 1] }, { from: [3, 4], to: [3, 4] }]);
  assert.deepEqual(hunksOf([], []), []);
});

test("keep one hunk and undo the other: the live file takes the kept lines, the branch gives back the undone ones", async () => {
  const { live, branch, review } = await setup();
  const files = review.files();
  assert.deepEqual(files.map((f) => [f.path, f.added, f.removed, f.created]), [["a.js", 2, 2, false], ["c.js", 2, 0, true]]);
  const [first, second] = files[0].hunks;
  assert.deepEqual([first.removed, first.added], [["two"], ["TWO"]]);
  assert.equal(await review.act("a.js", first.id, "accept"), "accepted");
  assert.equal(read(live, "a.js"), "one\nTWO\nthree\nfour\nfive\nsix\n");
  assert.equal(await review.act("a.js", second.id, "reject"), "rejected");
  assert.equal(read(branch.vfs, "a.js"), "one\nTWO\nthree\nfour\nfive\nsix\n");
  assert.deepEqual(review.files().map((f) => f.path), ["c.js"], "a.js has nothing left to review");
});

test("an agent or an extension cannot keep its own change; a file that moved under the review is a conflict", async () => {
  const { live, review } = await setup();
  const [h] = review.files()[0].hunks;
  assert.equal(await review.act("a.js", h.id, "accept", "agent"), "refuse");
  assert.equal(await review.act("a.js", h.id, "accept", "extension"), "refuse");
  assert.equal(read(live, "a.js"), "one\ntwo\nthree\nfour\nfive\nsix\n");
  live.fs.writeFile("/workspace/a.js", "one\ntwo\nthree\nfour\nfive\nsix\nseven\n");
  const [again] = review.files()[0].hunks;
  assert.equal(await review.act("a.js", again.id, "accept"), "conflict");
  assert.equal(read(live, "a.js"), "one\ntwo\nthree\nfour\nfive\nsix\nseven\n");
});

test("keep a whole file, and a new file the agent made", async () => {
  const { live, review } = await setup();
  assert.deepEqual(await review.file("a.js", "accept"), ["accepted", "accepted"]);
  assert.equal(read(live, "a.js"), "one\nTWO\nthree\nfour\nfive and a half\nsix\n");
  await review.file("c.js", "accept");
  assert.equal(read(live, "c.js"), "new file\n");
  assert.deepEqual(review.files(), []);
});
