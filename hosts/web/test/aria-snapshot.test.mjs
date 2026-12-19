// What Q sees of any screen (aria-snapshot.mjs): Playwright's ARIA snapshot, computed from the surface, refs that are
// the model's own ids, a κ-label per snapshot, stale actions refused, each step a label in a chain.
import assert from "node:assert/strict";
import test from "node:test";
import { checkAct, snapshotOf, step } from "../aria-snapshot.mjs";
import { pageToSurface } from "../web-page.mjs";
import { SURFACES } from "../ui-surfaces.mjs";

const e = (id, parent, slot, text = "", variant = "", action = "") => ({ id, parent, slot, text, variant, action });
const SCREEN = [
  e("home", "", "page"),
  e("title", "home", "heading", "Habits"),
  e("box", "home", "group"),
  e("find", "box", "input", "Find a habit", "search"),
  e("add", "box", "button", "Add habit", "brand", "habit add"),
  e("docs", "home", "button", "Docs", "link", "web open https://example.org/docs"),
];

test("a surface is written as Playwright writes a page: roles, names, levels, and each element's ref", () => {
  const { yaml, label, refs } = snapshotOf(SCREEN);
  assert.equal(yaml, [
    '- main [ref=home]',
    '  - heading "Habits" [level=2] [ref=title]',
    '  - searchbox "Find a habit" [ref=find]',
    '  - button "Add habit" [ref=add]',
    '  - link "Docs" [url=https://example.org/docs] [ref=docs]',
  ].join("\n"));
  assert.match(label, /^blake3:[0-9a-f]{64}$/);
  assert.deepEqual(refs.find.acts, ["type"]);
  assert.equal(snapshotOf(SCREEN).label, label, "the same screen, the same label");
  assert.notEqual(snapshotOf(SCREEN, { values: { find: "run" } }).label, label, "what was typed is part of the screen");
});

test("an action on a snapshot that is no longer the screen is refused; on the current one it is checked", () => {
  const now = snapshotOf(SCREEN);
  assert.equal(checkAct(now, SCREEN, { snapshot: "blake3:00", ref: "add", act: "click" }).code, "snapshot.stale");
  assert.equal(checkAct(now, SCREEN, { snapshot: now.label, ref: "nope", act: "click" }).code, "snapshot.ref");
  assert.equal(checkAct(now, SCREEN, { snapshot: now.label, ref: "title", act: "click" }).code, "snapshot.act");
  assert.equal(checkAct(now, SCREEN, { snapshot: now.label, ref: "find", act: "type" }).code, "snapshot.value");
  const ok = checkAct(now, SCREEN, { snapshot: now.label, ref: "add", act: "click" });
  assert.equal(ok.ok, true);
  assert.equal(ok.element.action, "habit add");
});

test("each step is a label naming the one before: the trace replays and diffs", () => {
  let trace = [];
  trace = step(trace, "blake3:a", { ref: "find", act: "type", value: "run" }, "blake3:b");
  trace = step(trace, "blake3:b", { ref: "add", act: "click" }, "blake3:c");
  assert.equal(trace[1].prev, trace[0].label);
  assert.notEqual(trace[0].label, trace[1].label);
});

test("Hologram's own screens and any web page read the same way", () => {
  const settings = snapshotOf(SURFACES.AiSettingsSurface);
  assert.match(settings.yaml, /- heading "Agents" \[level=2\] \[ref=agents\]/);
  const web = snapshotOf(pageToSurface('<h1>News</h1><form action="/s"><input name="q" placeholder="Search"><button>Go</button></form><a href="/a">First story</a>', "https://example.org/").elements);
  assert.match(web.yaml, /- heading "News" \[level=2\]/);
  assert.match(web.yaml, /- textbox "Search" \[ref=w\d+\]/);
  assert.match(web.yaml, /- link "First story" \[url=https:\/\/example\.org\/a\] \[ref=w\d+\]/);
});

test("the act rule here is the one LexLean states and Lean's kernel proves (model/foundation/interface/app/src/QHands.lex.tex)", async () => {
  const { readFile } = await import("node:fs/promises");
  const model = await readFile(new URL("../../../model/foundation/interface/app/src/QHands.lex.tex", import.meta.url), "utf8");
  // The judge's order, read from the model: each rule and the answer it gives, then the act.
  const judge = /name: handsJudge,[\s\S]*?body: ([^\n]+)/.exec(model)[1];
  const order = [...judge.matchAll(/handsRule(\d) request\) then \(handsAnswer(\w+)\)/g)].map((m) => [Number(m[1]), m[2]]);
  assert.deepEqual(order, [[1, "Stale"], [2, "Unknown"], [3, "Cannot"], [4, "NoValue"]]);
  const rule = (n) => new RegExp(`name: handsRule${n},[\\s\\S]*?project request (\\w+)\\)`).exec(model)[1];
  assert.deepEqual([1, 2, 3, 4].map(rule), ["current", "known", "able", "valued"]);
  // Every case, the model's answer and checkAct's code, one for one.
  const CODE = { Stale: "snapshot.stale", Unknown: "snapshot.ref", Cannot: "snapshot.act", NoValue: "snapshot.value" };
  const now = snapshotOf(SCREEN);
  for (let bits = 0; bits < 16; bits += 1) {
    const r = { current: bits & 1, known: bits & 2, able: bits & 4, valued: bits & 8 };
    const modelSays = order.find(([n]) => !r[rule(n)])?.[1] ?? "Act";
    const asked = { snapshot: r.current ? now.label : "blake3:old", ref: r.known ? (r.able ? "find" : "title") : "gone", act: "type", value: r.valued ? "run" : undefined };
    const js = checkAct(now, SCREEN, asked);
    assert.equal(js.ok ? "Act" : Object.entries(CODE).find(([, c]) => c === js.code)?.[0], modelSays, JSON.stringify(r));
  }
});
