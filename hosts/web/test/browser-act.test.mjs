// The Browser's judge as its model prints it for the shell (browser-act.mjs), against that model (model/network/browser/app/src/).
import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { actJudge, browserAct, dispatch, VERBS } from "../browser-act.mjs";

const hex = (bytes) => Buffer.from(bytes).toString("hex");

test("every acceptance vector of the Browser app gives the model's answer", async () => {
  const app = await readFile(new URL("../../../model/network/browser/app/src/App.lex.tex", import.meta.url), "utf8");
  const vectors = [...app.matchAll(/request := 0x([0-9a-f]+), response := 0x([0-9a-f]+)/g)];
  assert.ok(vectors.length >= 9, "the vectors are found");
  for (const [, request, response] of vectors) assert.equal(hex(dispatch(Buffer.from(request, "hex"))), response, `request ${request}`);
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
