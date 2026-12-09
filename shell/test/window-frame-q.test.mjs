// Q in the frame with no language model (window-frame-q.mjs): words find the frame's commands and the page's facts,
// and the rules a person's picks make are held by their model (ui/app/src/QRules.lex.tex), asked here through the
// ui kernel's rules word as the page asks it.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { openRules, openMatch, openWake, openMeans } from "../desk-kernel.mjs";
import { FRAME_CODES } from "../ui-surfaces.mjs";
import { qMatch, qRules, qHear, qWake, qMeans, wordNumber, numberWord, LISTEN, keptTable, ruleSet, commandNumber } from "../window-frame-q.mjs";

const shell = new URL("../", import.meta.url);
const bytes = async (path) => new Uint8Array(await readFile(new URL(path, shell)));
const ask = openRules({ bytes }), askMatch = openMatch({ bytes });
const { on: ON, theme: THEME, kind: KIND } = FRAME_CODES;
const COMMANDS = [["New chat", ON.newChat, 0], ["Settings", ON.settings, 0], ["Show or hide the column", ON.column, 0], ["Browser", ON.addTab, KIND.browser], ["Linux", ON.addTab, KIND.linux], ["Dark", ON.theme, THEME.dark], ["Light", ON.theme, THEME.light]].map(([say, kind, a]) => ({ say, kind, a }));
const DARK = COMMANDS[5];
const FACTS = "Time of day: afternoon\nWeather: 12°, Overcast, London\nHeadline: Vinyl in 2026 (Ars Technica)\nHeadline: Iran holds public holiday (FT)";
const match = qMatch({ ask: askMatch, commands: () => COMMANDS, facts: () => FACTS });
const first = async (words, ruled = 0) => (await match.answer(words, ruled)).find((o) => o.what === "do");
const factsOf = async (words) => (await match.answer(words)).filter((o) => o.what === "fact").map((o) => o.text);

test("the model names the command the words mean, whatever small words, capitals and marks are round them", async () => {
  const browser = await first("Open the BROWSER, please!");
  assert.deepEqual([browser.kind, browser.a, browser.from], [ON.addTab, KIND.browser, "words"]);
  assert.equal((await first("Settings please")).say, "Settings");
  assert.equal((await first("hide the column")).say, "Show or hide the column");
  assert.equal((await first("go dark")).say, "Dark");
  assert.equal((await first("brow")).say, "Browser", "the start of a word is enough");
  assert.equal(await first("zebra"), undefined, "words that name nothing find nothing");
  assert.equal(await first("настройки"), undefined, "letters the model does not read name nothing");
  assert.equal(await first("a".repeat(81)), undefined, "a phrase the model refuses as too long finds nothing");
  assert.deepEqual((await match.answer("")).map((o) => o.say), COMMANDS.map((c) => c.say), "no words lists every command");
});

test("every command the frame offers is found first by its own words, as the model reads them", async () => {
  const { FRAME_SAYS } = await import("../ui-surfaces.mjs");
  const model = await readFile(new URL("../../ui/app/src/QMatch.lex.tex", import.meta.url), "utf8");
  const texts = [...model.match(/name: textOf,[^\n]*/)[0].matchAll(/then 0x([0-9a-f]+)/g)].map((m) => Buffer.from(m[1], "hex").toString("utf8"));
  assert.equal(texts.length, 14);
  assert.equal(texts[13], LISTEN.say, "the fourteenth is Q's own switch");
  assert.equal(commandNumber(LISTEN), 2101);
  for (const text of texts.slice(0, 13)) assert.ok(FRAME_SAYS.includes(text), `"${text}" is one of the frame model's own words`);
  for (const c of COMMANDS) assert.ok(texts.includes(c.say));
  for (const c of COMMANDS) assert.equal((await first(c.say)).say, c.say);
});

test("the page's facts are found by name or value, and all of them when the page is asked about", async () => {
  assert.deepEqual(await factsOf("weather"), ["Weather: 12°, Overcast, London"]);
  assert.equal((await factsOf("headlines")).length, 2);
  assert.equal((await factsOf("what is on this page")).length, 4);
  assert.equal((await factsOf("settings")).length, 0);
});

test("the model keeps a person's pick as a rule, finds it for the same words, and lets it go when undone", async () => {
  let kept = null;
  const rules = qRules({ ask, keep: (t) => { kept = t; } });
  assert.equal(await rules.find("night mode"), 0);
  assert.equal(await rules.learn("night mode", DARK), commandNumber(DARK));
  assert.deepEqual(kept, [2, ...ruleSet("night mode"), commandNumber(DARK)]);
  const ruled = await rules.find("Night mode!");
  const byRule = await first("Night mode!", ruled);
  assert.deepEqual([byRule.say, byRule.from], ["Dark", "rule"]);
  await rules.learn("settings stuff", COMMANDS[1]);
  await rules.undo("night mode");
  assert.equal(await rules.find("night mode"), 0);
  assert.deepEqual(rules.table(), [2, ...ruleSet("settings stuff"), commandNumber(COMMANDS[1])], "the other rule is as it was");
});

test("the model makes no rule for a command that is not the frame's, and finds none through a table that names one", async () => {
  const rules = qRules({ ask });
  assert.equal(await rules.learn("do the thing", { kind: 99, a: 99 }), 0);
  assert.deepEqual(rules.table(), []);
  const planted = qRules({ ask, table: [1, ...ruleSet("terminal"), 9999] });
  assert.equal(await planted.find("terminal"), 0);
});

test("the model keeps forty-eight rules and lets the oldest go", async () => {
  const rules = qRules({ ask });
  for (let i = 0; i < 51; i += 1) await rules.learn(`phrase number ${i}`, DARK);
  assert.equal(rules.counts().rules, 48);
  assert.ok(rules.table().join(" ").length < 3900, "the whole table goes in one ask");
  assert.equal(await rules.find("phrase number 0"), 0);
  assert.equal(await rules.find("phrase number 50"), commandNumber(DARK));
  assert.equal(await rules.find("phrase number 3"), commandNumber(DARK));
});

test("a kept table that is not a table is refused by the model and let go; one that does not read is none", async () => {
  assert.match(await ask("1 2"), /^refused: ask rules with its numbers$/);
  const rules = qRules({ ask, table: [5] });
  assert.equal(await rules.find("anything"), 0);
  assert.deepEqual(rules.table(), []);
  const held = new Map([["holo.q.rules.4", "{not a table"]]);
  assert.deepEqual(keptTable({ getItem: (k) => held.get(k) ?? null }).table, []);
  held.set("holo.q.rules.4", "[7,1902]");
  assert.deepEqual(keptTable({ getItem: (k) => held.get(k) ?? null }).table, [], "a count with no words after it is no table");
  held.set("holo.q.rules.4", "[1,7,1902]");
  assert.deepEqual(keptTable({ getItem: (k) => held.get(k) ?? null }).table, [1, 7, 1902]);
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
  const planted = qRules({ ask: counted, table: [1, ...ruleSet("terminal"), 9999] });
  assert.equal(await planted.find("terminal"), 0);
});

test("what is said is done only when it is plainly a command; a question holding a command's word is passed on", async () => {
  const rules = qRules({ ask });
  const ears = qHear({ match, rules });
  const did = async (words) => (await ears.hear(words))?.say ?? null;
  assert.equal(await did("Open the browser, please."), "Browser");
  assert.equal(await did("Dark"), "Dark");
  assert.equal(await did("hide the column"), "Show or hide the column");
  assert.equal(await did("what is dark matter"), null, "one word names a command, another names none");
  assert.equal(await did("dark light"), null, "two words name two commands");
  assert.equal(await did("tell me about the weather"), null);
  assert.equal(await did("the"), null, "small words alone are no command");
  assert.equal(await did(""), null);
  assert.equal(await did("night mode"), null, "words never paired");
  await rules.learn("night mode", DARK);
  assert.equal(await did("Night mode."), "Dark", "the person's own pairing is done as said");
  assert.deepEqual(ears.counts(), { heard: 10, did: 4, told: 0, passed: 6 });
});

test("words that are no command are answered from the page only when they name a fact or ask for the page", async () => {
  const ears = qHear({ match, rules: qRules({ ask }), facts: () => FACTS });
  const told = async (words) => { const got = await ears.hear(words); return got?.what === "facts" ? got.say : got ? `did ${got.say}` : null; };
  assert.equal(await told("What's the weather?"), "Weather: 12°, Overcast, London");
  assert.equal(await told("Hey Q, what is the weather"), "Weather: 12°, Overcast, London");
  assert.equal(await told("Hey Q, open the browser"), "did Browser");
  assert.equal(await told("headlines"), "Headline: Vinyl in 2026 (Ars Technica). Headline: Iran holds public holiday (FT)");
  assert.equal((await told("what is on this page")).split(". ").length, 4);
  assert.equal(await told("tell me about Iran"), null, "a word only in a fact's value is a question for Q");
  assert.equal(await told("what is the weather on Mars"), null, "one word names no fact");
  assert.equal(await told("what is dark matter"), null);
  assert.equal(await told("dark"), "did Dark", "a command comes before the page");
  assert.equal(await qHear({ match, rules: qRules({ ask }) }).hear("weather"), null, "no page in view, nothing told");
  assert.deepEqual(ears.counts(), { heard: 9, did: 2, told: 4, passed: 3 });
});

test("while Q listens for its name, only words led by Hey Q are for Q, and they begin after it", async () => {
  const wakes = qWake({ ask: openWake({ bytes }) });
  const got = async (text, attending = false) => { const g = await wakes.heard(text, attending); return g.verdict === "yes" ? g.words : g.verdict; };
  assert.equal(await got("Hey Q, open the browser."), "open the browser.");
  assert.equal(await got("Hey, Q. What's the weather?"), "What's the weather?");
  assert.equal(await got("hey queue dark"), "dark");
  assert.equal(await got("Hey Q"), "attend");
  assert.equal(await got("Hey Q."), "attend");
  assert.equal(await got("open the browser"), "no");
  assert.equal(await got("I said hey Q yesterday"), "no");
  assert.equal(await got("Hey Kim, open the browser"), "no");
  assert.equal(await got(""), "no");
  assert.equal(await got("open the browser", true), "open the browser", "while Q attends, no name is needed");
  assert.equal(await got("Hey Q, " + "tell me a long story about the sea ".repeat(6)), ("tell me a long story about the sea ".repeat(6)).trim(), "only the start of long speech is put to the model");
  assert.equal(await got("Привет, open the browser"), "no");
  assert.equal(await got("Hey Q, что нового?"), "что нового?", "the words after are cut by bytes, whatever letters they are");
  assert.equal((await qWake({ ask: async () => "nonsense" }).heard("Hey Q dark")).verdict, "no", "an answer that is no verdict passes nothing on");
  assert.equal((await qWake({ ask: async () => { throw new Error("gone"); } }).heard("Hey Q dark")).verdict, "no");
  assert.deepEqual(wakes.counts(), { heard: 13, yes: 6, attend: 2, no: 5 });
});

test("Q's own switch is found by its words, typed or as Hey Q, and is never done because it was said", async () => {
  const all = [...COMMANDS, LISTEN];
  const m = qMatch({ ask: askMatch, commands: () => all, facts: () => "" });
  assert.equal((await m.answer("listen")).find((o) => o.what === "do").say, LISTEN.say);
  assert.equal((await m.answer("hey q")).find((o) => o.what === "do").say, LISTEN.say);
  for (const c of COMMANDS) assert.equal((await m.answer(c.say)).find((o) => o.what === "do").say, c.say, "the frame's commands are found as before");
  const ears = qHear({ match: m, rules: qRules({ ask }) });
  assert.equal(await ears.hear("listen"), null);
  assert.equal(await ears.hear("Listen for Hey Q"), null);
  assert.equal((await ears.hear("dark")).say, "Dark");
});

test("a rule is kept under the set of its weighty words: order and small words change nothing, another word does", async () => {
  assert.deepEqual(ruleSet("Night mode!"), [wordNumber("mode"), wordNumber("night")].sort((x, y) => x - y));
  for (const same of ["mode night", "the night mode, please", "night night mode"]) assert.deepEqual(ruleSet(same), ruleSet("night mode"));
  for (const other of ["night", "night mode again", "nightmode", "mode"]) assert.notDeepEqual(ruleSet(other), ruleSet("night mode"), other);
  for (const none of ["show me the", "", "one two three four five", "internationalization mode", "ночь mode"]) assert.equal(ruleSet(none), null, none);
  const rules = qRules({ ask });
  await rules.learn("night mode", DARK);
  assert.equal(await rules.find("mode night please"), commandNumber(DARK));
  assert.equal(await rules.find("night"), 0, "a part of the set is not the set");
  assert.equal(await rules.find("night mode again"), 0);
  // Said, a rule whose words name another command by themselves could mean two things: nothing is done.
  const ears = qHear({ match, rules });
  await rules.learn("light", DARK);
  assert.equal(await ears.hear("light"), null);
  assert.equal((await ears.hear("mode night"))?.say, "Dark");
});

test("that one word means another is kept by the model on a yes, and only for a word that names no command", async () => {
  const askMeans = openMeans({ bytes });
  for (const w of ["light", "brighter", "a1", "preference"]) assert.equal(numberWord(wordNumber(w)), w);
  assert.equal(wordNumber("preferences"), 0, "more than ten letters is no word to the model");
  assert.equal(wordNumber("été"), 0);
  let saved = null;
  const means = qMeans({ ask: askMeans, keep: (t) => { saved = t; } });
  assert.deepEqual(means.offer("brighter", { say: "Light" }), { x: "brighter", y: "light" });
  assert.deepEqual(means.offer("conceal the column", { say: "Show or hide the column" }), { x: "conceal", y: "hide" });
  assert.equal(means.offer("night mode", { say: "Dark" }), null, "two words for one is not one word's difference");
  assert.equal(means.offer("fresh start", { say: "New chat" }), null, "two words differ");
  assert.equal(means.offer("dark", { say: "Dark" }), null);
  assert.equal(means.canon("Make it Brighter!"), "Make it Brighter!", "nothing kept, nothing changed");
  assert.equal(await means.learn("brighter", "light"), "light");
  assert.deepEqual(saved, [wordNumber("brighter"), wordNumber("light")]);
  assert.equal(means.canon("Make it Brighter!"), "make it light");
  assert.equal(means.offer("brighter", { say: "Dark" }), null, "a word that already means another is not offered again");
  // The model's guards, through the built holo.
  assert.equal(await means.learn("dark", "light"), 0, "a word that names a command keeps its own meaning");
  assert.equal(await means.learn("listen", "light"), 0);
  assert.equal(await means.learn("the", "light"), 0, "a small word");
  assert.equal(await means.learn("sunny", "zebra"), 0, "only a word of the frame's commands is meant");
  assert.equal(await means.learn("sunny", "listen"), 0, "never Q's own switch");
  assert.equal(await means.learn("sunny", "brighter"), 0, "a meaning never leads to another");
  assert.deepEqual(means.pairs(), [["brighter", "light"]]);
  // It reaches the match and the rules, and what is said.
  const m = qMatch({ ask: askMatch, commands: () => COMMANDS, facts: () => "", canon: means.canon });
  assert.equal((await m.answer("brighter please")).find((o) => o.what === "do").say, "Light");
  assert.equal((await m.answer("sunny")).find((o) => o.what === "do"), undefined);
  const rules = qRules({ ask, canon: means.canon });
  assert.equal((await qHear({ match: m, rules }).hear("Brighter."))?.say, "Light");
  // Undone, it is gone alone.
  await means.learn("web", "browser");
  await means.undo("brighter");
  assert.deepEqual(means.pairs(), [["web", "browser"]]);
  assert.equal((await m.answer("brighter")).find((o) => o.what === "do"), undefined);
  assert.equal((await m.answer("the web")).find((o) => o.what === "do").say, "Browser");
  // A kept table that names what may not be kept is not followed.
  const planted = qMeans({ ask: askMeans, table: [wordNumber("dark"), wordNumber("light")] });
  assert.equal(planted.canon("dark"), "dark", "nothing is read before the model has kept it");
  await planted.settled();
  assert.deepEqual(planted.pairs(), [], "and the model keeps no such pair");
  const pm = qMatch({ ask: askMatch, commands: () => COMMANDS, facts: () => "", canon: planted.canon });
  assert.equal((await pm.answer("dark")).find((o) => o.what === "do").say, "Dark");
  const good = qMeans({ ask: askMeans, table: [wordNumber("web"), wordNumber("browser"), wordNumber("dark"), wordNumber("light")] });
  await good.settled();
  assert.deepEqual(good.pairs(), [["web", "browser"]], "what may be kept is kept; the rest is let go");
});

test("a command is plainly the words only by a rule or when every weighty word names it, said or entered", async () => {
  const ears = qHear({ match, rules: qRules({ ask }) });
  const plain = async (words) => (await ears.plainly(words))?.say ?? null;
  for (const [words, say] of [["dark", "Dark"], ["da", "Dark"], ["open the browser", "Browser"], ["new chat", "New chat"], ["settings please", "Settings"], ["hide the column", "Show or hide the column"]]) assert.equal(await plain(words), say, words);
  for (const words of ["what is dark matter", "dark chocolate recipe", "lights off", "turn off dark", "do not open the browser", "start a new chat", "browser history of the web", "", "the"]) assert.equal(await plain(words), null, words);
  assert.deepEqual(ears.counts(), { heard: 0, did: 0, told: 0, passed: 0 }, "asking whether is not hearing");
});

test("two different word sets never share a rule, and words the model has no number for keep none", async () => {
  // These two had one number when a rule was kept under 32 bits made of its words; found by the SI session.
  const rules = qRules({ ask });
  assert.equal(await rules.learn("raven raven zqyj9", DARK), commandNumber(DARK));
  assert.equal(await rules.find("flint ember zqz91"), 0);
  assert.equal(await rules.find("zqyj9 raven"), commandNumber(DARK));
  for (const near of ["raven", "zqyj9", "raven zqyj9 flint", "raven zqyj8"]) assert.equal(await rules.find(near), 0, near);
  for (const none of ["internationalization mode", "one two three four five", "the"]) { assert.equal(await rules.learn(none, DARK), 0, none); assert.equal(await rules.find(none), 0); }
  assert.equal(rules.counts().rules, 1);
  // A table whose set is out of order, or holds a word past the bound, is refused by the model and let go.
  const [a, b] = ruleSet("night mode");
  for (const bad of [[2, b, a, commandNumber(DARK)], [1, 37 ** 10, commandNumber(DARK)]]) {
    const planted = qRules({ ask, table: bad });
    assert.equal(await planted.find("night mode"), 0);
    await planted.learn("web", DARK);
    assert.deepEqual(planted.table(), [1, wordNumber("web"), commandNumber(DARK)]);
  }
});
