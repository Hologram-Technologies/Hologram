// Feedback (feedback.mjs): a filled-in GitHub issue, with this computer's facts only when asked, never a name.
import assert from "node:assert/strict";
import test from "node:test";
import { issueAddress, shareable, titleOf } from "../feedback.mjs";

test("the title is the kind and the first sentence, kept short", () => {
  assert.equal(titleOf("idea", "Let windows tile in thirds. Also more."), "💡 Idea: Let windows tile in thirds.");
  assert.equal(titleOf("problem", "  "), "🐞 Problem: feedback");
  assert.equal(titleOf("love", "Snapping feels great."), "❤️ Love: Snapping feels great.");
  const long = titleOf("love", "word ".repeat(40));
  assert.ok(long.length <= 82 && long.endsWith("…"), long);
});

test("the issue is filled in on this project's GitHub, labelled for its kind", () => {
  const url = new URL(issueAddress({ kind: "problem", text: "The calendar opens off screen.", facts: [["Browser", "Chrome 156"]] }));
  assert.equal(url.origin + url.pathname, "https://github.com/Hologram-Technologies/holospace/issues/new");
  assert.equal(url.searchParams.get("labels"), "bug");
  assert.match(url.searchParams.get("body"), /The calendar opens off screen\.[\s\S]*- Browser: Chrome 156/);
  assert.ok(!new URL(issueAddress({ kind: "idea", text: "x" })).searchParams.get("body").includes("This computer"), "no facts unless asked");
});

test("only facts about the computer are shared, never the account", () => {
  const rows = [["Boot steps", "15 OK"], ["Account", "Ada Lovelace"], ["Browser", "Chrome 156"], ["Screen", "2560 × 1440"]];
  assert.deepEqual(shareable(rows).map(([name]) => name), ["Boot steps", "Browser", "Screen"]);
});
