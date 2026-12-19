// Q's look is projected from Q's LexLean model, never written by hand: q.css must be exactly what the pinned kernel
// answers, its tokens for each mode and every part of its sheet, and draw with no colour or font of the host's.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { projectStyle, TARGET } from "../../../model/foundation/agent/tools/q/project_style.mjs";

test("q.css is the pinned kernel's stylesheet", async () => {
  const css = await readFile(TARGET, "utf8");
  assert.equal(css, await projectStyle());
  assert.doesNotMatch(css, /var\(--hh-|var\(--background|var\(--font-/);
  assert.match(css, /:root\[data-q-mode="light"\]/);
});
