// Q in the frame with no language model (window-frame-q.mjs): words find the frame's commands and the page's facts,
// and a choice the words did not find is kept as a rule.
import test from "node:test";
import assert from "node:assert/strict";
import { qMind, keptRules, phrase, RULES_MOST } from "../window-frame-q.mjs";

const COMMANDS = [["New chat", 8, 0], ["Settings", 5, 0], ["Show or hide the column", 1, 0], ["Browser", 14, 2], ["Linux", 14, 5], ["Dark", 19, 1], ["Light", 19, 2], ["Ask Q", 20, 0]].map(([say, kind, a]) => ({ say, kind, a }));
const FACTS = "Time of day: afternoon\nWeather: 12°, Overcast, London\nHeadline: Vinyl in 2026 (Ars Technica)\nHeadline: Iran holds public holiday (FT)";
const mind = (over = {}) => qMind({ commands: () => COMMANDS, facts: () => FACTS, ...over });
const first = (m, words) => m.answer(words).find((o) => o.what === "do");

test("words name a command by the model's own words, whatever small words are round them", () => {
  const m = mind();
  assert.deepEqual([first(m, "open the browser").kind, first(m, "open the browser").a], [14, 2]);
  assert.equal(first(m, "Settings please").say, "Settings");
  assert.equal(first(m, "hide the column").say, "Show or hide the column");
  assert.equal(first(m, "go dark").say, "Dark");
  assert.equal(first(m, "brow").say, "Browser", "the start of a word is enough");
  assert.equal(first(m, "zebra"), undefined, "words that name nothing find nothing");
});

test("no words lists every command, in the model's order", () => {
  assert.deepEqual(mind().answer("").map((o) => o.say), COMMANDS.map((c) => c.say));
});

test("the page's facts are found by name or value, and all of them when the page is asked about", () => {
  const m = mind();
  assert.deepEqual(m.answer("weather").filter((o) => o.what === "fact").map((o) => o.text), ["Weather: 12°, Overcast, London"]);
  assert.equal(m.answer("headlines").filter((o) => o.what === "fact").length, 2);
  assert.equal(m.answer("what is on this page").filter((o) => o.what === "fact").length, 4);
  assert.equal(m.answer("settings").filter((o) => o.what === "fact").length, 0);
});

test("a choice the words did not put first is kept as a rule, and found at once the next time", () => {
  let kept = null;
  const m = mind({ keep: (r) => { kept = [...r]; } });
  assert.equal(first(m, "night mode"), undefined);
  assert.equal(m.learn("night mode", "Dark"), true);
  assert.deepEqual([first(m, "Night mode!").say, first(m, "night mode").from], ["Dark", "rule"]);
  assert.deepEqual(kept, [["night mode", "Dark"]]);
  assert.equal(m.learn("go dark", "Dark"), false, "words that already find it teach nothing");
  assert.equal(m.learn("night mode", "No such command"), false, "only one of the model's commands can be learned");
});

test("a rule whose command is no longer the model's is dropped, not followed", () => {
  const rules = new Map([["terminal", "Terminal"]]);
  const m = mind({ rules });
  assert.equal(first(m, "terminal"), undefined);
  assert.equal(rules.size, 0);
});

test("the rules are bounded, and read back from the device's store", () => {
  const held = new Map();
  const store = { getItem: (k) => held.get(k) ?? null, setItem: (k, v) => held.set(k, v) };
  const { rules, keep } = keptRules(store);
  const m = mind({ rules, keep });
  for (let i = 0; i < RULES_MOST + 20; i += 1) m.learn(`phrase number ${i}`, "Dark");
  assert.equal(rules.size, RULES_MOST);
  const again = keptRules(store).rules;
  assert.equal(again.size, RULES_MOST);
  assert.equal(again.get(phrase(`phrase number ${RULES_MOST + 19}`)), "Dark");
  assert.equal(keptRules({ getItem: () => "{not rules" }).rules.size, 0);
});
