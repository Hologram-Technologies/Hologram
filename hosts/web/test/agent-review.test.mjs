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
  const at = "/workspace/app/src/P.lex.tex", was = Uint8Array.of(0x89, 0xff), now = Uint8Array.of(0x89, 0xfe);
  const picture = async () => {
    const s = await setup();
    for (const [vfs, bytes] of [[s.live, was], [s.branch.vfs, now]]) vfs.fs.writeFile(at, bytes);
    return { ...s, review: openReview({ kernels, branch: s.branch, live: s.live }) };
  };
  const kept = await picture();
  assert.deepEqual(kept.review.files().find((f) => f.path.endsWith("P.lex.tex")).hunks, [], "the two read as the same text");
  assert.deepEqual(await kept.review.file("app/src/P.lex.tex", "accept", "agent"), ["refuse"]);
  await assert.rejects(kept.review.file("", "accept"), { code: "build.not-checked" });
  await checked(kept.branch);
  await kept.review.file("", "accept");
  assert.deepEqual([...kept.live.fs.readFile(at)], [...now]);
  assert.deepEqual(kept.review.files(), [], "Keep all kept everything");
  const undone = await picture();
  assert.deepEqual(await undone.review.file("app/src/P.lex.tex", "reject"), ["rejected"]);
  assert.deepEqual([[...undone.branch.vfs.fs.readFile(at)], [...undone.live.fs.readFile(at)]], [[...was], [...was]]);
  // One that moved under the review is a conflict; one with no change is no file of the review.
  const moved = await picture();
  moved.review.files();
  moved.live.fs.writeFile(at, Uint8Array.of(0x89, 0xfd));
  assert.deepEqual(await moved.review.file("app/src/P.lex.tex", "accept"), ["conflict"]);
  assert.deepEqual(await moved.review.file("app/src/B.lex.tex", "accept"), []);
});

test("Undo all gives back every changed file in one step, whoever wrote it; an agent undoes none", async () => {
  const { live } = await setup();
  live.fs.writeFile("/workspace/CONFORMANCE.md", "as it was\n");
  const own = await openBranch({ kernels, store: openStore(memoryBacking(new Map()), kernels), live, session: "undo" });
  // What a build writes, and what a command changed: none of it is a LexLean module of the agent's.
  await own.write("app/src/A.lex.tex", "one\n2\nthree\nfour\n5\nsix\n");
  await own.write("CONFORMANCE.md", "built\n", { principal: "toolchain" });
  await own.write(".prism/build/out.json", "{}\n", { principal: "toolchain" });
  own.vfs.fs.mkdir("/workspace/view", { recursive: true });
  own.vfs.fs.writeFile("/workspace/view/index.html", "<p>page</p>\n");
  own.vfs.fs.rm("/workspace/app/src/B.lex.tex");
  const review = openReview({ kernels, branch: own, live });
  const paths = [".prism/build/out.json", "CONFORMANCE.md", "app/src/A.lex.tex", "app/src/B.lex.tex", "view/index.html"];
  assert.deepEqual(review.files().map((f) => f.path), paths);
  assert.deepEqual([...new Set(await review.file("", "reject", "agent"))], ["refuse"]);
  assert.deepEqual([...new Set(await review.file("", "reject", "extension"))], ["refuse"]);
  assert.deepEqual(review.files().map((f) => f.path), paths, "an agent's Undo changed nothing");
  // One hunk of a file only the toolchain writes, then everything that is left.
  const [hunk] = review.files()[1].hunks;
  assert.equal(await review.act("CONFORMANCE.md", hunk.id, "reject"), "rejected");
  assert.equal(read(own.vfs, "CONFORMANCE.md"), "as it was\n");
  assert.deepEqual([...new Set(await review.file("", "reject"))], ["rejected"]);
  assert.deepEqual([review.files(), own.diff()], [[], []], "the branch is the live tree again");
  assert.equal(own.vfs.fs.exists("/workspace/.prism/build/out.json"), false);
  // The right to write is not wider for it: the agent still writes only its modules.
  await assert.rejects(own.write("view/index.html", "x"), { code: "agent.source" });
});

test("Undo in a folder with no Prism project gives a file back, whole or one part of it", async () => {
  const live = createVfs();
  live.fs.mkdir("/workspace", { recursive: true });
  live.fs.writeFile("/workspace/notes.js", "a\nb\nc\nd\n");
  const branch = await openBranch({ kernels, store: openStore(memoryBacking(new Map()), kernels), live, session: "plain" });
  branch.vfs.fs.writeFile("/workspace/notes.js", "A\nb\nc\nD\n");
  branch.vfs.fs.writeFile("/workspace/new.js", "new\n");
  const review = openReview({ kernels, branch, live });
  const [first] = review.files().find((f) => f.path === "notes.js").hunks;
  assert.equal(await review.act("notes.js", first.id, "reject"), "rejected");
  assert.equal(read(branch.vfs, "notes.js"), "a\nb\nc\nD\n", "only that part is given back");
  await review.file("", "reject");
  assert.deepEqual(branch.diff(), []);
});

test("Undo all over a file the person changed meanwhile: the branch takes theirs, and their file is not written", async () => {
  const { live, branch, review } = await setup();
  review.files();
  live.fs.writeFile("/workspace/app/src/A.lex.tex", "the person's\n");
  assert.deepEqual([...new Set(await review.file("", "reject"))], ["rejected"]);
  assert.equal(read(branch.vfs, "app/src/A.lex.tex"), "the person's\n");
  assert.deepEqual(review.files(), []);
  assert.deepEqual([read(live, "app/src/A.lex.tex"), live.fs.exists("/workspace/app/src/C.lex.tex")], ["the person's\n", false]);
});
