// The Browser's rule as the shell asks it (browser-act.mjs, browser-act.answers) against its model
// (model/network/browser/app/src/). The hosts gate holds the list's file to Lean's proof; this holds the page's copy to that file, and its reading.
import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { actJudge as judge, browserAct, LIST, openAnswers, VERBS } from "../browser-act.mjs";

const actJudge = (who, verb, granted, tainted, fresh, publicRead = 0) => judge(who, verb, granted, tainted, fresh, publicRead);

const app = await readFile(new URL("../../../model/network/browser/app/src/App.lex.tex", import.meta.url), "utf8");
// A request that is not six bytes is the app's own to refuse (BROWSER-09), and prism-code build replays that.
const vectors = [...app.matchAll(/request := 0x([0-9a-f]{12}), response := 0x([0-9a-f]{2})\b/g)].map(([, request, response]) => [Buffer.from(request, "hex"), parseInt(response, 16)]);
test("every acceptance vector of the Browser app gives the model's answer", () => {
  assert.ok(vectors.length >= 9, "the vectors are found");
  for (const [request, response] of vectors) assert.equal(judge(...request), response, `request ${request.toString("hex")}`);
});

test("the page's list is the proved file, byte for byte", async () => {
  assert.equal(LIST, await readFile(new URL("../browser-act.answers", import.meta.url), "utf8"));
});
// The reader cannot know another list of the same form from the proved one: these tests refuse it, before a release.
test("another list in its place: a cut one and a web page are refused by the reader, all zeros by the file and the vectors", () => {
  assert.throws(() => openAnswers(LIST.slice(0, -1)), /not one answer for each request/);
  assert.throws(() => openAnswers("<!doctype html><title>404</title>"), /not a rule's list of answers/);
  const zeros = LIST.replace(/\d+$/, (digits) => "0".repeat(digits.length)), go = openAnswers(zeros);
  assert.notEqual(zeros, LIST);
  assert.ok(vectors.some(([request, response]) => go(...request) !== response), "a vector tells it from the rule");
});
test("the list and its reader are in the page's own module, so nothing about them is fetched apart", async () => {
  assert.doesNotMatch(await readFile(new URL("../browser-act.mjs", import.meta.url), "utf8"), /\bfetch\s*\(|\bimport\b|import\.meta/);
  for (const name of ["site-files.txt", "precache.mjs"]) assert.doesNotMatch(await readFile(new URL(`../${name}`, import.meta.url), "utf8"), /browser-act\.answers/, name);
});
test("a number past the last one listed is read as the last one, and each other number in its own place", () => {
  const two = openAnswers("1 2\n012345");
  assert.deepEqual([two(0, 0), two(0, 1), two(0, 2), two(1, 0), two(1, 1), two(1, 2)], [0, 1, 2, 3, 4, 5]);
  assert.deepEqual([two(9, 0), two(0, 9), two(Number.MAX_SAFE_INTEGER, 3)], [3, 2, 5]);
});
test("what is not one whole number from 0 up for each input is refused, never answered", () => {
  for (const given of [[], [1, 1, 1, 0, 1], [1, 1, 1, 0, 1, 0, 0], [1, 1, 1, 0, 1, undefined], [1, 1, null, 0, 1, 0], [1, -1, 1, 0, 1, 0], [1, 1.5, 1, 0, 1, 0], [1, NaN, 1, 0, 1, 0], [1, "1", 1, 0, 1, 0], [1, 1, true, 0, 1, 0], [1, 2 ** 53, 1, 0, 1, 0]])
    assert.throws(() => judge(...given), /not one whole number from 0 up for each input/, JSON.stringify(given));
});
test("bytes of another form are no list", () => {
  for (const text of ["", "1 1", "1 1\n", "1 1\n333", "1 1\n33333", "1 1\n3333\n", "01 1\n3333", "1  1\n3333", "1 1\r\n3333", "1 1\n33x3", "<!doctype html>"]) assert.throws(() => openAnswers(text), RangeError, JSON.stringify(text));
});

// Every input: who 0-1, action 0-12, the three facts 0-1. Each proved theorem of BrowserActProofs, checked here too.
const all = [];
for (const who of [0, 1]) for (let verb = 0; verb <= 12; verb += 1) for (const g of [0, 1]) for (const t of [0, 1]) for (const f of [0, 1]) all.push([who, verb, g, t, f]);

test("the person is never refused their own browser (BROWSER-01)", () => {
  for (const [, verb, g, t, f] of all) if (verb < 12) assert.equal(actJudge(0, verb, g, t, f), 0);
});
test("an agent never touches a site the person did not grant (BROWSER-02)", () => {
  for (const [, verb, , t, f] of all) assert.equal(actJudge(1, verb, 0, t, f), 2);
});
test("an agent asks before a download or an upload (BROWSER-03)", () => {
  for (const verb of [9, 10]) for (const t of [0, 1]) for (const f of [0, 1]) assert.equal(actJudge(1, verb, 1, t, f), 1);
});
test("an agent clicks or types only on a current snapshot (BROWSER-04), asks after untrusted text (BROWSER-05)", () => {
  for (const verb of [5, 6]) for (const t of [0, 1]) assert.equal(actJudge(1, verb, 1, t, 0), 3);
  assert.equal(actJudge(1, 0, 1, 1, 0), 1);
  assert.equal(actJudge(1, 5, 1, 1, 1), 1);
});
test("an agent reads a granted page without asking (BROWSER-06); action 12 is refused (BROWSER-08)", () => {
  for (const t of [0, 1]) for (const f of [0, 1]) assert.equal(actJudge(1, 1, 1, t, f), 0);
  for (const [who, , g, t, f] of all) assert.equal(actJudge(who, 12, g, t, f), 2);
});
test("with public read on, an agent opens and reads any site, never acts there, and a tainted open asks (BROWSER-11)", () => {
  for (const t of [0, 1]) for (const f of [0, 1]) {
    for (const v of [1, 2, 3, 4, 8]) assert.equal(actJudge(1, v, 0, t, f, 1), 0);
    for (const v of [5, 6, 7, 9, 10, 11]) assert.equal(actJudge(1, v, 0, t, f, 1), 2);
    assert.equal(actJudge(1, 0, 0, t, f, 1), t === 1 ? 1 : 0);
    for (let v = 0; v <= 12; v += 1) assert.equal(actJudge(1, v, 0, t, f, 0), 2, "with it off, nothing on a site not granted");
    for (let v = 0; v <= 12; v += 1) assert.equal(actJudge(1, v, 1, t, f, 1), actJudge(1, v, 1, t, f, 0), "on a granted site it changes nothing");
  }
});
test("an agent submits a form only on the person's word, and only on a current snapshot (BROWSER-10)", () => {
  for (const t of [0, 1]) { assert.equal(actJudge(1, 11, 1, t, 1), 1); assert.equal(actJudge(1, 11, 1, t, 0), 3); assert.equal(actJudge(1, 11, 0, t, 1), 2); }
  for (const g of [0, 1]) for (const t of [0, 1]) for (const f of [0, 1]) assert.notEqual(actJudge(1, 11, g, t, f), 0);
});
test("in words, as the agent tools ask it", () => {
  assert.equal(browserAct({ who: "agent", verb: "click", granted: true, tainted: false, fresh: false }), "snapshot again");
  assert.equal(browserAct({ who: "agent", verb: "fly", granted: true, tainted: false, fresh: true }), "refuse");
  assert.equal(browserAct({ who: "agent", verb: "read", granted: false, tainted: false, fresh: true, publicRead: true }), "go");
  assert.equal(VERBS.length, 12);
  assert.equal(browserAct({ who: "agent", verb: "submit", granted: true, tainted: false, fresh: true }), "ask");
});
test("with public read not said, it is off; and only the person is the person", () => {
  assert.equal(browserAct({ who: "agent", verb: "read", granted: false, tainted: false, fresh: true }), "refuse");
  for (const who of ["agent", undefined, "Person", 0]) assert.equal(browserAct({ who, verb: "submit", granted: false, tainted: false, fresh: true }), "refuse", String(who));
  for (const verb of [undefined, null, "", "Open", 0]) assert.equal(browserAct({ who: "person", verb, granted: true, tainted: false, fresh: true }), "refuse", String(verb));
});
