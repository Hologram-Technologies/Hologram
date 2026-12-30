// The project-origin rule as the shell asks it: the proved list, and the answers to a ready channel, no zone, pins
// that do not match, another frame, an unlisted message, an oversized message, and the shell origin.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { openAnswers } from "../browser-act.mjs";

const answers = await readFile(new URL("../project-origin.answers", import.meta.url), "utf8");
const judge = openAnswers(answers);

test("the project-origin list is the model's, and refuses each named case", () => {
  assert.equal(answers, "1 1 1 1 1 1\n1515151515151515151515151515151525252525252525253535353545454505");
  assert.equal(judge(1, 1, 1, 1, 1, 0), 0);
  assert.equal(judge(0, 1, 1, 1, 1, 0), 1);
  assert.equal(judge(1, 0, 1, 1, 1, 0), 2);
  assert.equal(judge(1, 1, 0, 1, 1, 0), 3);
  assert.equal(judge(1, 1, 1, 0, 1, 0), 4);
  assert.equal(judge(1, 1, 1, 1, 0, 0), 4);
  assert.equal(judge(1, 1, 1, 1, 1, 1), 5);
});
