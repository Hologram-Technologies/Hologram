// What use changes in the search box, counted on a fixed script (window-frame-q.mjs, the rules word). The claim this
// holds is narrow and is the only one made: a phrase the person paired once with a command is answered from the kept
// rule afterwards. Every number is printed, the zeros too: nothing carries to a phrase that was not taught.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { openRules, openMatch, openMeans } from "../desk-kernel.mjs";
import { FRAME_CODES } from "../ui-surfaces.mjs";
import { qMatch, qRules, qMeans, qHear, keptTable, commandNumber } from "../window-frame-q.mjs";

const shell = new URL("../", import.meta.url);
const bytes = async (path) => new Uint8Array(await readFile(new URL(path, shell)));
const ask = openRules({ bytes }), askMatch = openMatch({ bytes });
const { on: ON, theme: THEME, kind: KIND } = FRAME_CODES;
const COMMANDS = Object.fromEntries([["New chat", ON.newChat, 0], ["Settings", ON.settings, 0], ["Show or hide the column", ON.column, 0], ["Browser", ON.addTab, KIND.browser], ["Linux", ON.addTab, KIND.linux], ["Files", ON.addTab, KIND.files], ["Dark", ON.theme, THEME.dark], ["Light", ON.theme, THEME.light]].map(([say, kind, a]) => [say, { say, kind, a }]));
const FACTS = "Weather: 12°, Overcast, London\nHeadline: Night mode arrives for city trams (FT)";
const match = qMatch({ ask: askMatch, commands: () => Object.values(COMMANDS), facts: () => FACTS });

// The script: what a person types, and the command they mean (null: not a command, it goes to Q's chat).
const TAUGHT = [["night mode", "Dark"], ["bright", "Light"], ["web", "Browser"], ["prefs", "Settings"], ["fresh start", "New chat"], ["penguin", "Linux"], ["my documents", "Files"], ["tidy up", "Show or hide the column"]];
const BY_WORDS = [["open the browser", "Browser"], ["settings please", "Settings"], ["go dark", "Dark"], ["new chat", "New chat"]];
const TO_CHAT = [["why is the sky blue", null], ["write me a poem", null], ["summarise my week", null]];
const SCRIPT = [...TAUGHT, ...BY_WORDS, ...TO_CHAT];
const REWORDED = { "night mode": ["evening look", "lights off"], bright: ["daytime", "sunny"], web: ["internet", "surf"], prefs: ["options", "configure"], "fresh start": ["begin again", "blank slate"], penguin: ["tux", "unix"], "my documents": ["paperwork", "folders"], "tidy up": ["declutter", "more room"] };

// One use, as the page does it: the model's rule first, then the words, then the person's pick (kept), else the chat.
async function use(rules, words, meant) {
  const ruled = await rules.find(words);
  const first = (await match.answer(words, ruled)).find((o) => o.what === "do");
  if (first && first.say === meant) return first.from === "rule" ? "rule" : "match";
  if (meant === null) return first?.from === "rule" ? "wrong" : "chat";
  await rules.learn(words, COMMANDS[meant]);
  return "person";
}
const pass = async (rules) => { const by = { match: 0, rule: 0, person: 0, chat: 0, wrong: 0 }; for (const [words, meant] of SCRIPT) by[await use(rules, words, meant)] += 1; return by; };

test("on a script of 15 uses, the 8 the person had to pick the first time are answered by their rule the second time", async (t) => {
  const rules = qRules({ ask });
  const first = await pass(rules), second = await pass(rules);
  t.diagnostic(`script of ${SCRIPT.length}: first pass ${JSON.stringify(first)}, second pass ${JSON.stringify(second)}`);
  assert.deepEqual(first, { match: 4, rule: 0, person: 8, chat: 3, wrong: 0 });
  assert.deepEqual(second, { match: 4, rule: 8, person: 0, chat: 3, wrong: 0 });
});

// A second 16, written before the word-set key was run on them: how a person might say a taught phrase again.
const SAID_AGAIN = { "night mode": ["mode night please", "switch to night mode"], bright: ["make it bright", "brighter"], web: ["the web please", "open web page"], prefs: ["my prefs", "preferences"], "fresh start": ["start fresh", "a fresh start please"], penguin: ["the penguin", "penguins"], "my documents": ["documents", "show my document"], "tidy up": ["tidy it up", "tidying"] };

test("a taught phrase said again in another order or with small words is answered by its rule; another word is not", async (t) => {
  const rules = qRules({ ask });
  await pass(rules);
  let right = 0, wrong = 0, asked = 0;
  const missed = [];
  for (const [taught, again] of Object.entries(SAID_AGAIN)) for (const words of again) {
    asked += 1;
    const meant = commandNumber(COMMANDS[TAUGHT.find(([w]) => w === taught)[1]]);
    const got = await rules.find(words);
    if (got === meant) right += 1; else if (got) wrong += 1; else missed.push(words);
  }
  t.diagnostic(`said again: ${right} of ${asked} answered by the rule, ${wrong} wrongly; not answered: ${missed.join(", ")}`);
  assert.equal(wrong, 0);
  assert.deepEqual([right, asked], [10, 16]);
});

test("with meanings: where a pick differs from the command by one word the person says what it means, and both sets are measured again", async (t) => {
  const means = qMeans({ ask: openMeans({ bytes }) });
  const rules = qRules({ ask, canon: means.canon });
  const m = qMatch({ ask: askMatch, commands: () => Object.values(COMMANDS), facts: () => FACTS, canon: means.canon });
  const first = async (words) => (await m.answer(words, await rules.find(words))).find((o) => o.what === "do");
  const by = { match: 0, rule: 0, meaning: 0, person: 0, chat: 0, wrong: 0 };
  for (const [words, meant] of SCRIPT) {
    const got = await first(words);
    if (got && got.say === meant) { by[got.from === "rule" ? "rule" : "match"] += 1; continue; }
    if (meant === null) { by[got ? "wrong" : "chat"] += 1; continue; }
    const offer = means.offer(words, COMMANDS[meant]);
    if (offer && await means.learn(offer.x, offer.y)) by.meaning += 1; else { await rules.learn(words, COMMANDS[meant]); by.person += 1; }
  }
  t.diagnostic(`first pass with meanings ${JSON.stringify(by)}; kept ${JSON.stringify(means.pairs())}`);
  const measure = async (set) => {
    let right = 0, wrong = 0, asked = 0; const missed = [], wrongly = [];
    for (const [taught, again] of Object.entries(set)) for (const words of again) {
      asked += 1;
      const meant = TAUGHT.find(([w]) => w === taught)[1], got = await first(words);
      if (got?.say === meant) right += 1; else if (got) { wrong += 1; wrongly.push(`${words} -> ${got.say} (${got.from})`); } else missed.push(words);
    }
    return { right, wrong, asked, missed, wrongly };
  };
  const again = await measure(SAID_AGAIN), other = await measure(REWORDED);
  t.diagnostic(`said again: ${again.right} of ${again.asked}, ${again.wrong} wrong; not answered: ${again.missed.join(", ")}`);
  t.diagnostic(`other words: ${other.right} of ${other.asked}, ${other.wrong} wrong ${other.wrongly.join("; ")}`);
  for (const [words] of TO_CHAT) assert.equal(await first(words), undefined, "words for the chat still find no command");
  // One of the other-words set is answered wrongly, and not by a meaning or a rule: the match reads "lights off" as
  // Light by its own word. In the search box it is a row the person sees before pressing; said aloud it is not done.
  assert.deepEqual([again.wrong, by.wrong, other.wrongly], [0, 0, ["lights off -> Light (words)"]]);
  assert.equal(await qHear({ match: m, rules }).plainly("lights off"), null);
  assert.deepEqual({ meaning: by.meaning, person: by.person, again: again.right, other: other.right }, { meaning: 5, person: 3, again: 12, other: 0 });
});

test("nothing carries to a phrase that was not taught: of 16 rewordings, a rule answers 0", async (t) => {
  const rules = qRules({ ask });
  await pass(rules);
  let answered = 0, asked = 0;
  for (const words of Object.values(REWORDED).flat()) { asked += 1; if (await rules.find(words)) answered += 1; }
  t.diagnostic(`rewordings never taught: ${answered} of ${asked} answered by a rule`);
  assert.deepEqual([answered, asked], [0, 16]);
});

test("a rule never fires where it should not", async () => {
  const rules = qRules({ ask });
  await pass(rules);
  for (const [words] of TO_CHAT) assert.equal(await rules.find(words), 0, "words never paired");
  // A taught phrase that is also in a page's fact lines: the fact line is shown as a fact, and makes no rule.
  const fresh = qRules({ ask });
  assert.equal(await fresh.find("night mode"), 0);
  assert.ok((await match.answer("night mode")).some((o) => o.what === "fact"), "the line is found as a fact");
  assert.deepEqual(fresh.table(), [], "and reading it kept nothing");
  // A rule whose command has left the frame, planted in the kept table.
  assert.equal(await qRules({ ask, table: [...rules.table().slice(0, rules.table()[0] + 1), 9999] }).find(TAUGHT[0][0]), 0);
  // After undo.
  await rules.undo("night mode");
  assert.equal(await rules.find("night mode"), 0);
  // The guarded commands cannot be a rule's target.
  for (const guarded of [{ kind: ON.closeTab, a: 1 }, { kind: ON.account, a: 0 }, { kind: ON.close, a: 0 }, { kind: ON.menu, a: 1 }]) assert.equal(await rules.learn("do it", guarded), 0);
  assert.equal(await rules.find("do it"), 0);
});

test("a wrong pick is undone and the right one stands", async () => {
  const rules = qRules({ ask });
  await rules.learn("night mode", COMMANDS.Light);
  await rules.undo("night mode");
  await rules.learn("night mode", COMMANDS.Dark);
  assert.equal(await use(rules, "night mode", "Dark"), "rule");
  assert.equal(await rules.find("night mode"), commandNumber(COMMANDS.Dark));
});

test("the rules are there after the page is loaded again, and the 49th pairing lets the oldest go", async () => {
  const held = new Map();
  const store = { getItem: (k) => held.get(k) ?? null, setItem: (k, v) => held.set(k, v) };
  const before = qRules({ ask, ...keptTable(store) });
  await pass(before);
  const after = qRules({ ask, ...keptTable(store) });
  assert.deepEqual(await pass(after), { match: 4, rule: 8, person: 0, chat: 3, wrong: 0 });
  for (let i = 0; i < 41; i += 1) await after.learn(`filler ${i}`, COMMANDS.Dark);
  assert.equal(after.counts().rules, 48, "8 and 41 make 49, and 48 are kept");
  assert.equal(await after.find(TAUGHT[0][0]), 0, "the oldest went");
  assert.equal(await after.find(TAUGHT[1][0]), commandNumber(COMMANDS.Light), "the next oldest is still there");
});
