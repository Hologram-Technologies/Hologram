// What a real Chromium view of Hologram's Browser may do (desktop/browser-views.cjs): the judge there is the one
// ui/app/src/BrowserViews.lex.tex states and whose guarantees Lean's kernel proves. This reads the model (its enum
// values, each rule's conditions, the judge's order and answers) and holds the JavaScript equal to it in every case.
import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { judge, SCHEME, WHO, KIND } = require("../../desktop/browser-views.cjs");

test("the Browser's judge in the Electron app is the LexLean judge, in all 72 cases", async () => {
  const model = await readFile(new URL("../../ui/app/src/BrowserViews.lex.tex", import.meta.url), "utf8");
  // The constants: definition{name: viewsWhoQ, parameters: [], result: Nat, body: 1}
  const value = Object.fromEntries([...model.matchAll(/definition\{name: (\w+), parameters: \[\], result: Nat, body: (\d+)\}/g)].map((m) => [m[1], Number(m[2])]));
  // Each rule: the conjunction of `(project request field) =? (constant)`.
  const rules = {};
  for (const m of model.matchAll(/name: viewsRule(\d),[\s\S]*?body: ([^\n]+)\n\}/g)) rules[m[1]] = [...m[2].matchAll(/\(project request (\w+)\) =\? \((\w+)\)/g)].map((c) => [c[1], value[c[2]]]);
  // The judge: rules in order, each with its answer, then the answer when none holds.
  const body = /name: viewsJudge,[\s\S]*?body: ([^\n]+)/.exec(model)[1];
  const order = [...body.matchAll(/viewsRule(\d) request\) then \((\w+)\)/g)].map((m) => [m[1], value[m[2]]]);
  const otherwise = value[/else \((viewsAnswer\w+)\)\)+$/.exec(body)[1]];
  assert.equal(order.length, 5);
  const ANSWER = Object.fromEntries(Object.entries(value).filter(([k]) => k.startsWith("viewsAnswer")).map(([k, v]) => [v, k.slice("viewsAnswer".length).toLowerCase()]));
  const modelJudge = (r) => { for (const [n, answer] of order) if (rules[n].every(([field, v]) => r[field] === v)) return ANSWER[answer]; return ANSWER[otherwise]; };
  // The JavaScript's enums are the model's.
  assert.deepEqual([SCHEME.web, SCHEME.other, WHO.person, WHO.q, WHO.page, KIND.navigate, KIND.popup, KIND.permission], [value.viewsSchemeWeb, value.viewsSchemeOther, value.viewsWhoPerson, value.viewsWhoQ, value.viewsWhoPage, value.viewsKindNavigate, value.viewsKindPopup, value.viewsKindPermission]);
  let cases = 0;
  for (const scheme of [0, 1]) for (const who of [0, 1, 2]) for (const host of [0, 1]) for (const tainted of [0, 1]) for (const kind of [0, 1, 2]) {
    const r = { scheme, who, host, tainted, kind };
    assert.equal(judge(r), modelJudge(r), JSON.stringify(r));
    cases += 1;
  }
  assert.equal(cases, 72);
});

test("what the guarantees say, as the judge answers them", () => {
  assert.equal(judge({ scheme: SCHEME.other, who: WHO.person, host: 0, tainted: 0, kind: KIND.navigate }), "refuse", "file:, chrome:, javascript: never load");
  assert.equal(judge({ scheme: SCHEME.web, who: WHO.page, host: 0, tainted: 0, kind: KIND.permission }), "refuse", "no device permission for a page");
  assert.equal(judge({ scheme: SCHEME.web, who: WHO.page, host: 0, tainted: 0, kind: KIND.popup }), "tab", "a popup is a Hologram tab");
  assert.equal(judge({ scheme: SCHEME.web, who: WHO.q, host: 1, tainted: 0, kind: KIND.navigate }), "refuse", "Q goes only where granted");
  assert.equal(judge({ scheme: SCHEME.web, who: WHO.q, host: 0, tainted: 1, kind: KIND.navigate }), "ask", "after untrusted content, Q asks");
  assert.equal(judge({ scheme: SCHEME.web, who: WHO.person, host: 1, tainted: 1, kind: KIND.navigate }), "allow", "the person goes anywhere on the web");
});
