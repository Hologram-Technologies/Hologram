// What the toolchain works out from a workspace's folder is kept by the label the workspace is at
// (docs/HOLO-BUILD-PLAN.md, step 1.15a): between two edits a stored workspace is asked one thing, its label, and no
// folder is listed again. A change is a new label, so nothing stale is ever given; a change that lands while a folder
// is being listed is not kept; a workspace with no label is asked every time, as before.
import assert from "node:assert/strict";
import test from "node:test";
import { labelOf } from "../store.mjs";
import { projectFiles, projectIn } from "../toolchain.mjs";

const enc = new TextEncoder();
/** A workspace of files in memory, counting what it is asked; its label is the label of its listing, as a stored one's is. */
function counted(files, { labelled = true } = {}) {
  const asked = { label: 0, readDirectory: 0, readFile: 0, stat: 0 };
  const paths = () => [...files.keys()].sort();
  const workspace = {
    asked, files,
    async stat(path) { asked.stat += 1; if (files.has(path)) return { dir: false, size: files.get(path).length, label: labelOf(files.get(path)) }; if (paths().some((p) => p.startsWith(`${path}/`))) return { dir: true, size: 0 }; throw Object.assign(new Error("absent"), { code: "fs.absent" }); },
    async readFile(path) { asked.readFile += 1; if (!files.has(path)) throw Object.assign(new Error("absent"), { code: "fs.absent" }); return files.get(path).slice(); },
    async readDirectory(folder) {
      asked.readDirectory += 1;
      await workspace.during?.();
      const names = new Map();
      for (const path of paths()) {
        if (folder !== "" && !path.startsWith(`${folder}/`)) continue;
        const rest = folder === "" ? path : path.slice(folder.length + 1);
        const name = rest.split("/")[0];
        names.set(name, rest.includes("/") ? { name, dir: true, size: 0 } : { name, dir: false, size: files.get(path).length, label: labelOf(files.get(path)) });
      }
      return [...names.values()];
    },
  };
  if (labelled) workspace.label = async () => { asked.label += 1; return labelOf(enc.encode(JSON.stringify(paths().map((p) => [p, labelOf(files.get(p))])))); };
  return workspace;
}
// (Each test has a project of its own: what is kept is kept by label, for any workspace at that label.)
let made = 0;
const project = () => new Map([["app/src/Only.lex.tex", enc.encode(`project ${made += 1}`)], ["app/prism.toml", enc.encode('[model]\nsource = "src"\n')], ["app/lexlean.toml", enc.encode('language = "1.2"\n')], ["app/src/App.lex.tex", enc.encode("one")], ["app/src/Proofs.lex.tex", enc.encode("two")]]);

test("at the same label, a project's files are listed once; the second time only the label is asked", async () => {
  const w = counted(project());
  const first = await projectFiles(w, "app");
  const listed = w.asked.readDirectory;
  assert.ok(listed >= 2, "the folders were walked");
  const second = await projectFiles(w, "app");
  assert.equal(w.asked.readDirectory, listed, "no folder is listed again");
  assert.deepEqual(second.map(([path]) => path), first.map(([path]) => path));
  assert.deepEqual(first.map(([path]) => path), ["/lexlean.toml", "/prism.toml", "/src/App.lex.tex", "/src/Only.lex.tex", "/src/Proofs.lex.tex"]);
});

test("a change is a new label: the folder is listed again and the new file is there", async () => {
  const w = counted(project());
  await projectFiles(w, "app");
  const listed = w.asked.readDirectory;
  w.files.set("app/src/New.lex.tex", enc.encode("three"));
  const after = await projectFiles(w, "app");
  assert.ok(w.asked.readDirectory > listed, "listed again");
  assert.ok(after.some(([path]) => path === "/src/New.lex.tex"));
  w.files.delete("app/src/New.lex.tex");
  assert.ok(!(await projectFiles(w, "app")).some(([path]) => path === "/src/New.lex.tex"), "and back at the first label, the first listing");
});

test("a change that lands while a folder is being listed is not kept under the label the listing began at", async () => {
  const w = counted(project());
  let once = true;
  w.during = async () => { if (once) { once = false; w.files.set("app/src/Late.lex.tex", enc.encode("late")); } };
  await projectFiles(w, "app");
  const listed = w.asked.readDirectory;
  w.during = null;
  const again = await projectFiles(w, "app");
  assert.ok(w.asked.readDirectory > listed, "what was listed across the change was not kept; the folder is listed again");
  assert.ok(again.some(([path]) => path === "/src/Late.lex.tex"));
});

test("which folder is the project's is found once per label, and what is given is the caller's own copy", async () => {
  const w = counted(project());
  const found = await projectIn(w, "app");
  assert.equal(typeof found.model, "string");
  const reads = w.asked.readFile + w.asked.stat;
  found.model = "changed by the caller";
  const again = await projectIn(w, "app");
  assert.notEqual(again.model, "changed by the caller");
  assert.equal(w.asked.readFile + w.asked.stat, reads, "nothing is read again at the same label");
  w.files.delete("app/lexlean.toml");
  w.files.delete("app/prism.toml");
  assert.notDeepEqual(await projectIn(w, "app"), again, "and a project that is gone is seen to be gone");
});

test("a workspace that names no label is asked every time, as before", async () => {
  const w = counted(project(), { labelled: false });
  await projectFiles(w, "app");
  const listed = w.asked.readDirectory;
  await projectFiles(w, "app");
  assert.equal(w.asked.readDirectory, listed * 2);
});
