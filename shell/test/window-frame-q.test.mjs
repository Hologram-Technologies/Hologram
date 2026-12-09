// Q in the frame with no language model (window-frame-q.mjs): words find the frame's commands and the page's facts,
// and the rules a person's picks make are held by their model (ui/app/src/QRules.lex.tex), asked here through the
// ui kernel's rules word as the page asks it.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { openRules } from "../desk-kernel.mjs";
import { FRAME_CODES } from "../ui-surfaces.mjs";
import { qMatch, qRules, keptTable, phraseNumber, commandNumber } from "../window-frame-q.mjs";

const shell = new URL("../", import.meta.url);
const ask = openRules({ bytes: async (path) => new Uint8Array(await readFile(new URL(path, shell))) });
const { on: ON, theme: THEME, kind: KIND } = FRAME_CODES;
const COMMANDS = [["New chat", ON.newChat, 0], ["Settings", ON.settings, 0], ["Show or hide the column", ON.column, 0], ["Browser", ON.addTab, KIND.browser], ["Linux", ON.addTab, KIND.linux], ["Dark", ON.theme, THEME.dark], ["Light", ON.theme, THEME.light]].map(([say, kind, a]) => ({ say, kind, a }));
const DARK = COMMANDS[5];
const FACTS = "Time of day: afternoon\nWeather: 12°, Overcast, London\nHeadline: Vinyl in 2026 (Ars Technica)\nHeadline: Iran holds public holiday (FT)";
const match = qMatch({ commands: () => COMMANDS, facts: () => FACTS });
const first = (words, ruled = 0) => match.answer(words, ruled).find((o) => o.what === "do");

test("words name a command by the model's own words, whatever small words are round them", () => {
  assert.deepEqual([first("open the browser").kind, first("open the browser").a], [ON.addTab, KIND.browser]);
  assert.equal(first("Settings please").say, "Settings");
  assert.equal(first("hide the column").say, "Show or hide the column");
  assert.equal(first("go dark").say, "Dark");
  assert.equal(first("brow").say, "Browser", "the start of a word is enough");
  assert.equal(first("zebra"), undefined, "words that name nothing find nothing");
  assert.deepEqual(match.answer("").map((o) => o.say), COMMANDS.map((c) => c.say), "no words lists every command");
});

test("the page's facts are found by name or value, and all of them when the page is asked about", () => {
  assert.deepEqual(match.answer("weather").filter((o) => o.what === "fact").map((o) => o.text), ["Weather: 12°, Overcast, London"]);
  assert.equal(match.answer("headlines").filter((o) => o.what === "fact").length, 2);
  assert.equal(match.answer("what is on this page").filter((o) => o.what === "fact").length, 4);
  assert.equal(match.answer("settings").filter((o) => o.what === "fact").length, 0);
});

test("the model keeps a person's pick as a rule, finds it for the same words, and lets it go when undone", async () => {
  let kept = null;
  const rules = qRules({ ask, keep: (t) => { kept = t; } });
  assert.equal(await rules.find("night mode"), 0);
  assert.equal(await rules.learn("night mode", DARK), commandNumber(DARK));
  assert.deepEqual(kept, [phraseNumber("night mode"), commandNumber(DARK)]);
  const ruled = await rules.find("Night mode!");
  assert.deepEqual([first("Night mode!", ruled).say, first("Night mode!", ruled).from], ["Dark", "rule"]);
  await rules.learn("settings stuff", COMMANDS[1]);
  await rules.undo("night mode");
  assert.equal(await rules.find("night mode"), 0);
  assert.deepEqual(rules.table(), [phraseNumber("settings stuff"), commandNumber(COMMANDS[1])], "the other rule is as it was");
});

test("the model makes no rule for a command that is not the frame's, and finds none through a table that names one", async () => {
  const rules = qRules({ ask });
  assert.equal(await rules.learn("do the thing", { kind: 99, a: 99 }), 0);
  assert.deepEqual(rules.table(), []);
  const planted = qRules({ ask, table: [phraseNumber("terminal"), 9999] });
  assert.equal(await planted.find("terminal"), 0);
});

test("the model keeps two hundred rules and lets the oldest go", async () => {
  const rules = qRules({ ask });
  for (let i = 0; i < 203; i += 1) await rules.learn(`phrase number ${i}`, DARK);
  assert.equal(rules.table().length, 400);
  assert.equal(await rules.find("phrase number 0"), 0);
  assert.equal(await rules.find("phrase number 202"), commandNumber(DARK));
});

test("a kept table that is not a table is refused by the model and let go; one that does not read is none", async () => {
  assert.match(await ask("1 2"), /^refused: ask rules with its numbers$/);
  const rules = qRules({ ask, table: [5] });
  assert.equal(await rules.find("anything"), 0);
  assert.deepEqual(rules.table(), []);
  const held = new Map([["holo.q.rules.2", "{not a table"]]);
  assert.deepEqual(keptTable({ getItem: (k) => held.get(k) ?? null }).table, []);
  held.set("holo.q.rules.2", "[7,1902]");
  assert.deepEqual(keptTable({ getItem: (k) => held.get(k) ?? null }).table, [7, 1902]);
});

test("words with no rule are answered without the model, a found rule is asked once per table, and a change asks again", async () => {
  let asks = 0;
  const counted = (line) => { asks += 1; return ask(line); };
  const rules = qRules({ ask: counted });
  assert.equal(await rules.find("no such words"), 0);
  assert.equal(asks, 0, "nothing in the table, nothing asked");
  await rules.learn("night mode", DARK);
  asks = 0;
  assert.equal(await rules.find("night mode"), commandNumber(DARK));
  assert.equal(await rules.find("night mode"), commandNumber(DARK));
  assert.equal(await rules.find("other words"), 0);
  assert.equal(asks, 1, "the model was asked once for the words that have a rule");
  await rules.learn("night mode", COMMANDS[6]);
  asks = 0;
  assert.equal(await rules.find("night mode"), commandNumber(COMMANDS[6]), "the kept answer went with the table");
  assert.equal(asks, 1);
  // A planted rule naming a command that is not the frame's is still judged by the model, not by the copy.
  const planted = qRules({ ask: counted, table: [phraseNumber("terminal"), 9999] });
  assert.equal(await planted.find("terminal"), 0);
});
