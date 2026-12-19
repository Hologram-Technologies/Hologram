// What a tree from outside may hold (tree.mjs over HK-21): the facts it computes for each entry, read again here by
// hand, and the runtime kernel's answer for every request held to the spec's rules (test/specs/tree.json), read again
// by the reference in helpers.mjs, which shares no code with the kernel.
import assert from "node:assert/strict";
import test from "node:test";
import { admitEntries, fileSystemTreeEntries, inodeEntries, nameClass, targetClass, treeLine } from "../tree.mjs";
import { everyRequest, json, kernels, line, reference } from "./helpers.mjs";

const decide = (request) => kernels.tree.decide(request);

test("every request is answered by the kernel as the spec's rules answer it", async () => {
  const spec = await json("./specs/tree.json");
  const judge = reference(spec);
  let n = 0;
  for (const request of everyRequest(spec)) { assert.equal(await decide(line(spec, request)), judge(request), line(spec, request)); n += 1; }
  assert.equal(n, 126);
  for (const bad of ["file ok within", "file ok within none file", "maybe ok within none", ""]) assert.equal(await decide(bad), "invalid", bad);
});

test("the facts of an entry, as the kernel's fields state them", () => {
  assert.deepEqual(["a", "", ".", "..", "a/b", "a\u0000b", "x".repeat(255), "x".repeat(256), "é".repeat(128)].map(nameClass), ["ok", "empty", "dot", "dotdot", "slash", "nul", "ok", "long", "long"]);
  assert.equal(targetClass("/model/foundation/home/p/link", "src/a.js", "/model/foundation/home/p"), "inside");
  assert.equal(targetClass("/model/foundation/home/p/sub/link", "../a.js", "/model/foundation/home/p"), "inside");
  assert.equal(targetClass("/model/foundation/home/p/link", "../q/a.js", "/model/foundation/home/p"), "outside");
  assert.equal(targetClass("/model/foundation/home/p/link", "/etc/passwd", "/model/foundation/home/p"), "outside");
  assert.equal(targetClass("/model/foundation/home/p/link", "/model/foundation/home/p/a", "/model/foundation/home/p"), "inside");
  assert.equal(targetClass("/link", "/anything", "/"), "inside", "the whole tree's root holds everything");
  assert.equal(treeLine({ type: "dir", name: "src", depth: 256, at: "/x" }), "dir ok within none");
  assert.equal(treeLine({ type: "dir", name: "src", depth: 257, at: "/x" }), "dir ok over none");
});

test("a tree is admitted only whole: one entry refused refuses it, naming the entry and the kernel's answer", async () => {
  const good = { src: { directory: { "a.js": { file: { contents: "1" } } } }, link: { file: { symlink: "src/a.js" } } };
  const report = await admitEntries(fileSystemTreeEntries(good, "/model/foundation/home/p"), decide);
  assert.deepEqual(report, { entries: 3, asked: 3 });
  await assert.rejects(admitEntries(fileSystemTreeEntries({ ...good, out: { file: { symlink: "../../x" } } }, "/model/foundation/home/p"), decide), (e) => e.code === "tree.refused" && e.answer === "escapes" && e.path === "/model/foundation/home/p/out");
  let deep = {}; const top = deep; for (let i = 0; i < 300; i += 1) { deep.d = { directory: {} }; deep = deep.d.directory; }
  await assert.rejects(admitEntries(fileSystemTreeEntries(top, "/"), decide), (e) => e.answer === "deep");
  // A kept tree whose folder names a file "..".
  const kept = { inodes: [{ type: "dir", children: [["..", 1]] }, { type: "file" }] };
  await assert.rejects(admitEntries(inodeEntries(kept), decide), (e) => e.answer === "badname");
  await assert.rejects(admitEntries([], null), { code: "tree.decide" });
  // Thousands of entries are a handful of questions.
  const many = Object.fromEntries(Array.from({ length: 3000 }, (_, i) => [`f${i}.js`, { file: { contents: "" } }]));
  assert.deepEqual(await admitEntries(fileSystemTreeEntries(many, "/"), decide), { entries: 3000, asked: 1 });
});
