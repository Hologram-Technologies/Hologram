// The promote lists (agent-branch.mjs) against the proved files. The hosts gate holds each file to Lean's proof; this
// holds the page's copies to those files, and every input of each list to the rule the host wrote before the lists.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { BASE_MOVE, RESET_PROJECTS, WRITE_GUARD } from "../agent-branch.mjs";
import { openAnswers } from "../browser-act.mjs";

const file = (name) => readFileSync(new URL(`../${name}`, import.meta.url), "utf8");

test("the page's lists are the proved files, byte for byte", () => {
  assert.equal(BASE_MOVE, file("promote-base.answers"));
  assert.equal(WRITE_GUARD, file("write-guard.answers"));
  assert.equal(RESET_PROJECTS, file("reset-projects.answers"));
});

test("every input of each list is the rule as the host wrote it before", () => {
  const move = openAnswers(BASE_MOVE);
  // Before the list: a path not kept kept its base; a kept path that was present took the new label; a kept path that
  // was gone left the base. Promote and undo did the same.
  for (const act of [0, 1]) for (const kept of [0, 1]) for (const present of [0, 1]) {
    const before = kept === 0 ? 0 : present === 0 ? 2 : 1;
    assert.equal(move(act, kept, present), before, `move ${act} ${kept} ${present}`);
  }

  const write = openAnswers(WRITE_GUARD);
  for (const principal of ["agent", "toolchain", "person", undefined]) {
    const before = principal === "agent" || principal === "toolchain" ? 1 : 0;
    assert.equal(write(Number(principal === "agent"), Number(principal === "toolchain")), before, String(principal));
  }
  for (const isAgent of [0, 1]) for (const isToolchain of [0, 1]) {
    assert.equal(write(isAgent, isToolchain), isAgent === 1 || isToolchain === 1 ? 1 : 0, `write ${isAgent} ${isToolchain}`);
  }

  const reset = openAnswers(RESET_PROJECTS);
  for (const kind of ["write", "remove"]) for (const rel of ["prism.toml", "app/prism.toml", "app/src/Note.lex.tex"]) {
    const before = kind === "remove" || rel === "prism.toml" || rel.endsWith("/prism.toml") ? 1 : 0;
    assert.equal(reset(Number(kind === "remove"), Number(rel === "prism.toml"), Number(rel.endsWith("/prism.toml"))), before, `${kind} ${rel}`);
  }
  for (const isRemove of [0, 1]) for (const isPrism of [0, 1]) for (const isNested of [0, 1]) {
    assert.equal(reset(isRemove, isPrism, isNested), isRemove === 1 || isPrism === 1 || isNested === 1 ? 1 : 0, `reset ${isRemove} ${isPrism} ${isNested}`);
  }
});

test("one digit changed is not the proved file, and a person would then be allowed to write", () => {
  const changed = WRITE_GUARD.replace("0111", "1111");
  assert.notEqual(changed, file("write-guard.answers"));
  assert.equal(openAnswers(changed)(0, 0), 1);
  assert.equal(openAnswers(WRITE_GUARD)(0, 0), 0);
});
