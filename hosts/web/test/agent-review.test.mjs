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
  // What the agent writes next is a change of the person's newer file, not of the one the review began with.
  await branch.write("app/src/A.lex.tex", "the person's\nand the agent's\n");
  await checked(branch);
  const [next] = review.files()[0].hunks;
  assert.equal(await review.act("app/src/A.lex.tex", next.id, "accept"), "accepted");
  assert.equal(read(live, "app/src/A.lex.tex"), "the person's\nand the agent's\n");
  // The same where the only part of a file is undone.
  await branch.write("app/src/A.lex.tex", "one more\n");
  review.files();
  live.fs.writeFile("/workspace/app/src/A.lex.tex", "theirs again\n");
  assert.equal(await review.act("app/src/A.lex.tex", review.files()[0].hunks[0].id, "reject"), "rejected");
  await branch.write("app/src/A.lex.tex", "theirs again\nand more\n");
  await checked(branch);
  assert.equal(await review.act("app/src/A.lex.tex", review.files()[0].hunks[0].id, "accept"), "accepted");
});

test("a file that changes while an undo is being judged: the undo is refused, and nothing anyone wrote is lost", async () => {
  const at = "/workspace/app/src/A.lex.tex";
  for (const whole of [false, true]) for (const who of ["agent", "person"]) {
    const { live, branch, review } = await setup();
    const [first] = review.files()[0].hunks;
    // Lines above the hunk, so its line numbers no longer name its lines.
    const tree = who === "agent" ? branch.vfs : live, text = `zero\nzero and a half\n${dec.decode(tree.fs.readFile(at))}`;
    const undone = whole ? review.file("", "reject") : review.act("app/src/A.lex.tex", first.id, "reject");
    tree.fs.writeFile(at, text);
    const other = read(who === "agent" ? live : branch.vfs, "app/src/A.lex.tex");
    await assert.rejects(undone, { code: "agent.conflict" });
    assert.equal(dec.decode(tree.fs.readFile(at)), text, `the ${who}'s lines stay`);
    assert.equal(read(who === "agent" ? live : branch.vfs, "app/src/A.lex.tex"), other);
    assert.equal(read(branch.vfs, "app/src/C.lex.tex"), "new file\n", "Undo all gives back all or none");
  }
});

test("what an agent may write follows the files put back, also where it writes while they are", async () => {
  const live = createVfs();
  live.fs.mkdir("/workspace", { recursive: true });
  live.fs.writeFile("/workspace/notes.txt", "a\n");
  // A store that lets the agent write right before a checkpoint's record is read: after the word, before the files.
  const kept = openStore(memoryBacking(new Map()), kernels);
  let meanwhile = async () => {};
  const store = { putBlob: (bytes) => kept.putBlob(bytes), setTag: (...tag) => kept.setTag(...tag), getBlob: async (label) => { await meanwhile(); return kept.getBlob(label); } };
  const branch = await openBranch({ kernels, store, live, session: "race" });
  await branch.checkpoint();
  const begun = async () => { await branch.write("prism.toml", "[app]\nname = \"race\"\n", { principal: "toolchain" }); await branch.write("First.lex.tex", "x\n"); };
  const review = openReview({ kernels, branch, live });
  for (const back of [() => review.file("", "reject"), () => branch.restore(0)]) {
    await begun();
    // The agent writes on and on until the files are back: the last of these may find the projects from the old files.
    let done = false;
    meanwhile = () => branch.write("notes.txt", "b\n").catch(() => {});
    const writing = (async () => { while (!done) { await branch.write("notes.txt", "b\n").catch(() => {}); await new Promise((r) => setImmediate(r)); } })();
    await back().finally(() => { done = true; });
    await writing;
    assert.equal(branch.vfs.fs.exists("/workspace/prism.toml"), false);
    await assert.rejects(branch.write("Second.lex.tex", "x\n"), { code: "agent.source" }, "no Prism project is left, so there an agent only reads");
  }
});

test("a file that changes while a Keep is being judged: nothing is kept, and nothing anyone wrote is lost", async () => {
  const at = "/workspace/app/src/A.lex.tex";
  for (const prism of [false, true]) for (const whole of [false, true]) for (const who of ["person", "agent"]) {
    const { live, branch, review } = await setup();
    if (prism) await checked(branch); else for (const vfs of [live, branch.vfs]) vfs.fs.rm("/workspace/prism.toml");
    const [first] = review.files()[0].hunks;
    const tree = who === "agent" ? branch.vfs : live, text = `zero\nzero and a half\n${dec.decode(tree.fs.readFile(at))}`;
    const keeping = whole ? review.file("", "accept") : review.act("app/src/A.lex.tex", first.id, "accept");
    tree.fs.writeFile(at, text);
    const other = read(live, "app/src/A.lex.tex");
    // Refused whole, or, where the hunk word saw the file move, that file answered a conflict and left (and the rest of a checked change refused as a part).
    const said = await keeping.catch((error) => [error.code]);
    assert.ok([said].flat().some((one) => ["conflict", "agent.conflict", "build.part-not-checked"].includes(one)), `${prism}, ${whole}, ${who}: ${said}`);
    assert.equal(dec.decode(tree.fs.readFile(at)), text, `the ${who}'s lines stay`);
    assert.equal(read(live, "app/src/A.lex.tex"), other);
    if (prism) assert.equal(live.fs.exists("/workspace/app/src/C.lex.tex"), false, "of a checked change all is kept, or none");
  }
});

test("a write judged on projects that an undo has since taken away is answered a conflict, and writes nothing", async () => {
  const live = createVfs();
  live.fs.mkdir("/workspace", { recursive: true });
  live.fs.writeFile("/workspace/notes.txt", "a\n");
  const branch = await openBranch({ kernels, store: openStore(memoryBacking(new Map()), kernels), live, session: "late" });
  await branch.write("prism.toml", "[app]\nname = \"late\"\n", { principal: "toolchain" });
  await branch.write("First.lex.tex", "x\n");
  const { labelOf } = await import("../store.mjs");
  // The undo asks one question and the write two, so it is done between them.
  const late = branch.write("Late.lex.tex", "x\n");
  late.catch(() => {});
  await branch.giveBack([["prism.toml", [null, labelOf(branch.vfs.fs.readFile("/workspace/prism.toml"))]]]);
  await assert.rejects(late, { code: "agent.conflict" });
  assert.deepEqual(["prism.toml", "Late.lex.tex"].map((path) => branch.vfs.fs.exists(`/workspace/${path}`)), [false, false]);
  await assert.rejects(branch.write("Late.lex.tex", "x\n"), { code: "agent.source" });
});
