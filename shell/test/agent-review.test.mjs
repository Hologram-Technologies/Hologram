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
/** The project's check passed, on the branch's files as they are now. */
const checked = (branch) => branch.judged("", async () => ({ status: 0 }));
const unchecked = { code: "build.part-not-checked" };

async function setup() {
  const live = createVfs();
  // A Prism project, the person's: an agent writes only its LexLean modules (HK-71).
  live.fs.mkdir("/workspace/app/src", { recursive: true });
  live.fs.writeFile("/workspace/prism.toml", "[app]\nname = \"rev\"\n");
  live.fs.writeFile("/workspace/app/src/A.lex.tex", "one\ntwo\nthree\nfour\nfive\nsix\n");
  live.fs.writeFile("/workspace/app/src/B.lex.tex", "keep me\n");
  const branch = await openBranch({ kernels, store: openStore(memoryBacking(new Map()), kernels), live, session: "rev" });
  await branch.write("app/src/A.lex.tex", "one\nTWO\nthree\nfour\nfive and a half\nsix\n");
  await branch.write("app/src/C.lex.tex", "new file\n");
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
  assert.deepEqual(files.map((f) => [f.path, f.added, f.removed, f.created]), [["app/src/A.lex.tex", 2, 2, false], ["app/src/C.lex.tex", 2, 0, true]]);
  const [first, second] = files[0].hunks;
  assert.deepEqual([first.removed, first.added], [["two"], ["TWO"]]);
  // The whole change was checked; one hunk of it alone was not.
  await checked(branch);
  await assert.rejects(review.act("app/src/A.lex.tex", first.id, "accept"), unchecked);
  assert.equal(await review.act("app/src/A.lex.tex", second.id, "reject"), "rejected");
  assert.equal(read(branch.vfs, "app/src/A.lex.tex"), "one\nTWO\nthree\nfour\nfive\nsix\n");
  await review.file("app/src/C.lex.tex", "reject");
  await checked(branch);
  assert.equal(await review.act("app/src/A.lex.tex", first.id, "accept"), "accepted");
  assert.equal(read(live, "app/src/A.lex.tex"), "one\nTWO\nthree\nfour\nfive\nsix\n");
  await branch.write("app/src/C.lex.tex", "new file\n");
  assert.deepEqual(review.files().map((f) => f.path), ["app/src/C.lex.tex"], "A.lex.tex has nothing left to review");
});

test("an agent or an extension cannot keep its own change; a file that moved under the review is a conflict", async () => {
  const { live, review } = await setup();
  const [h] = review.files()[0].hunks;
  assert.equal(await review.act("app/src/A.lex.tex", h.id, "accept", "agent"), "refuse");
  assert.equal(await review.act("app/src/A.lex.tex", h.id, "accept", "extension"), "refuse");
  assert.equal(read(live, "app/src/A.lex.tex"), "one\ntwo\nthree\nfour\nfive\nsix\n");
  live.fs.writeFile("/workspace/app/src/A.lex.tex", "one\ntwo\nthree\nfour\nfive\nsix\nseven\n");
  const [again] = review.files()[0].hunks;
  assert.equal(await review.act("app/src/A.lex.tex", again.id, "accept"), "conflict");
  assert.equal(read(live, "app/src/A.lex.tex"), "one\ntwo\nthree\nfour\nfive\nsix\nseven\n");
});

test("keep a whole file, and a new file the agent made", async () => {
  const { live, branch, review } = await setup();
  await checked(branch);
  await assert.rejects(review.file("app/src/A.lex.tex", "accept"), unchecked, "the two files were checked together, not this one alone");
  await review.file("app/src/C.lex.tex", "reject");
  await checked(branch);
  assert.deepEqual(await review.file("app/src/A.lex.tex", "accept"), ["accepted", "accepted"]);
  assert.equal(read(live, "app/src/A.lex.tex"), "one\nTWO\nthree\nfour\nfive and a half\nsix\n");
  await branch.write("app/src/C.lex.tex", "new file\n");
  await checked(branch);
  await review.file("app/src/C.lex.tex", "accept");
  assert.equal(read(live, "app/src/C.lex.tex"), "new file\n");
  assert.deepEqual(review.files(), []);
});

test("a file that differs only in bytes that are no text is kept or undone whole, on the same word", async () => {
  const at = "/workspace/app/view/p.png", was = Uint8Array.of(0x89, 0xff), now = Uint8Array.of(0x89, 0xfe);
  const picture = async () => {
    const s = await setup();
    for (const [vfs, bytes] of [[s.live, was], [s.branch.vfs, now]]) { vfs.fs.mkdir("/workspace/app/view", { recursive: true }); vfs.fs.writeFile(at, bytes); }
    return { ...s, review: openReview({ kernels, branch: s.branch, live: s.live }) };
  };
  const kept = await picture();
  assert.deepEqual(kept.review.files().find((f) => f.path.endsWith(".png")).hunks, [], "the two read as the same text");
  assert.deepEqual(await kept.review.file("app/view/p.png", "accept", "agent"), ["refuse"]);
  await assert.rejects(kept.review.file("", "accept"), { code: "build.not-checked" });
  await checked(kept.branch);
  await kept.review.file("", "accept");
  assert.deepEqual([...kept.live.fs.readFile(at)], [...now]);
  assert.deepEqual(kept.review.files(), [], "Keep all kept everything");
  const undone = await picture();
  assert.deepEqual(await undone.review.file("app/view/p.png", "reject"), ["rejected"]);
  assert.deepEqual([[...undone.branch.vfs.fs.readFile(at)], [...undone.live.fs.readFile(at)]], [[...was], [...was]]);
  // One that moved under the review is a conflict; one with no change is no file of the review.
  const moved = await picture();
  moved.review.files();
  moved.live.fs.writeFile(at, Uint8Array.of(0x89, 0xfd));
  assert.deepEqual(await moved.review.file("app/view/p.png", "accept"), ["conflict"]);
  assert.deepEqual(await moved.review.file("app/src/B.lex.tex", "accept"), []);
});
