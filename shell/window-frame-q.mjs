// Q in the window frame, with no language model: words in, and either one of the frame's own commands or a fact the
// page in view has handed over. Nothing here can do what a press cannot: a command is one of the model's events, sent
// the way a press sends it, and the model refuses what is not allowed.
//
// Acting: which command the words name is decided by its model, ui/app/src/QMatch.lex.tex, asked through the ui
// kernel's match word with the words as typed: it answers the frame's commands the words name, best first. Knowing:
// the facts are lines of plain text, "Name: value", from the page in view; they are that page's text, only ever shown
// as text. Keeping: when the person types words and then picks a command the words did not put first, that pairing is
// kept as a rule.
//
// The rules are decided by their model, ui/app/src/QRules.lex.tex, asked through the rules word: what makes a rule
// (only a person's pick of one of the frame's commands), what a lookup may answer (only a command that is still the
// frame's), what undoing does and how many are kept. This file hands the model the table as numbers and keeps the
// table it answers; it decides none of that.
//
// What IS this file's, and trusted hand-written code: the matching of words to a page's fact lines, the number a
// phrase is known by, and the two shortcuts qRules names. The model reads the letters a to z and the digits; any
// other letter ends a word there, so words in other scripts name no command and go to Q's chat.

const SMALL = new Set(["a", "an", "the", "to", "me", "my", "please", "q", "hey", "can", "you", "i", "want", "is", "on", "in", "of", "this", "that", "it", "what", "whats", "show", "open", "go", "tell", "about", "and", "or", "for", "with", "now"]);
const OP = { find: 0, keep: 1, undo: 2 }, BY_PERSON = 1;

/** The words as they are compared: lower case, letters and digits only, plurals folded. */
export const tokens = (text) => String(text ?? "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim().split(" ").filter(Boolean).map((w) => (w.length > 3 && w.endsWith("s") ? w.slice(0, -1) : w));
const weighty = (text) => tokens(text).filter((w) => !SMALL.has(w));
/** The words of a phrase, every one, in order. */
export const phrase = (text) => tokens(text).join(" ");
/** The most words a rule's set may hold; the model's bound (QKept.setMost). */
export const SET_MOST = 4;
/**
 * What a rule is kept under: the set of the words that are not small ones, whatever their order and however often
 * said, as the model's own numbers of those words, ascending. So "night mode", "mode night please" and "the night
 * mode" are one rule, and "night" alone is another; the model compares the sets themselves, so two different sets
 * never share a rule. No set, and so no rule, for words that are all small ones, for more than four weighty words,
 * and for a word the model has no number for (over ten letters, or not a to z and the digits): the person picks.
 */
export const ruleSet = (text) => {
  const set = [...new Set(weighty(text))].map(wordNumber);
  if (!set.length || set.length > SET_MOST || set.includes(0)) return null;
  return set.sort((x, y) => x - y);
};
/** A command as the model numbers it: its event's kind and argument. */
export const commandNumber = ({ kind, a }) => kind * 100 + a;

// How well the asked words name a fact line: the share of the asked words found in it, a whole word above a word's start.
const fit = (asked, line) => {
  if (!asked.length) return 0;
  const have = tokens(line);
  let hit = 0;
  for (const w of asked) hit += have.includes(w) ? 1 : have.some((h) => h.startsWith(w) && w.length > 1) ? 0.6 : 0;
  return hit / asked.length;
};

/** An answer of the match word read: the numbers of the commands found, best first. Too long a phrase finds none. */
export function readMatchAnswer(text) {
  if (/^refused/.test(text)) return [];
  const n = text.trim().split(" ").map(Number);
  if (n.some((x) => !Number.isSafeInteger(x) || x < 0) || n.length !== n[0] + 1) throw Object.assign(new Error("the match word answered what is not a list"), { code: "match.answer" });
  return n.slice(1);
}

/**
 * `ask(line)` is the match word; `commands()` gives the frame's commands now, each { say, kind, a }; `facts()` the
 * page's fact lines as one string. `answer(words, ruled)` lists { what: "do", say, kind, a, from } and
 * { what: "fact", text }; `ruled` is the number of the command the model's rule names for these words, or 0. The
 * commands and their order are the model's; a command the model names that the frame does not show now is left out.
 */
export function qMatch({ ask, commands, facts = () => "", canon = (text) => text }) {
  async function answer(words, ruled = 0) {
    const all = commands(), key = phrase(words);
    if (!key) return all.map((c) => ({ what: "do", ...c, from: "all" }));
    const out = [];
    const byRule = ruled ? all.find((c) => commandNumber(c) === ruled) : null;
    if (byRule) out.push({ what: "do", ...byRule, from: "rule" });
    for (const n of readMatchAnswer(await ask(String(canon(words)).replace(/[\u0000-\u001f]+/g, " ").trim()))) { const c = all.find((x) => commandNumber(x) === n); if (c && !out.some((o) => o.say === c.say)) out.push({ what: "do", ...c, from: "words" }); }
    const asked = weighty(words), lines = String(facts() ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
    const whole = /\b(page|here|summary|summarise|summarize|everything)\b/.test(key) || (!asked.length && /\bwhat\b/.test(key));
    for (const line of lines) if (whole || (asked.length && fit(asked, line) >= 0.5)) out.push({ what: "fact", text: line.slice(0, 240) });
    return out;
  }
  return { answer };
}

/**
 * What was said, heard as a command or not: `hear(words)` gives the command to do now, or null for words to pass on
 * to Q's chat. Speech is acted on only when it is plainly a command, since a question may hold a command's word
 * ("what is dark matter"): either the person paired these very words with a command (a rule), or every word that
 * is not a small one names the same command first when asked alone. The rule and each naming are the models'; that
 * all of them must agree is this file's, and it only ever holds back.
 *
 * Words that are no command may still be answered from the page in view, with no language model: `hear` then gives
 * { what: "facts", say } with the page's own lines. That too is held back to the plain case: the page as a whole is
 * asked about, or every word that is not a small one is in the NAME of a fact ("weather" names "Weather: 12°"), never
 * only in its value, since a question about a headline's subject is a question for Q. At most SAID_MOST lines.
 */
export const SAID_MOST = 4;
const named = (asked, line) => {
  const at = line.indexOf(":");
  if (at < 1) return false;
  const name = tokens(line.slice(0, at));
  return asked.every((w) => name.some((n) => n === w || n + "s" === w || (w.length > 2 && n.startsWith(w))));
};
export function qHear({ match, rules, facts = () => "" }) {
  const counts = { heard: 0, did: 0, told: 0, passed: 0 };
  function told(words) {
    const asked = weighty(words).filter((w) => w.length > 1), key = phrase(words); // "what's" leaves an s
    const lines = String(facts() ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
    const whole = /\b(page|here|summary|summarise|summarize|everything)\b/.test(key);
    const mine = whole ? lines : asked.length ? lines.filter((l) => named(asked, l)) : [];
    return mine.slice(0, SAID_MOST).map((l) => l.slice(0, 140).replace(/[.\s]+$/, ""));
  }
  // The command the words plainly are, or null: the one test for doing a thing with no further look from the person,
  // whether the words were said or Enter was pressed on them in the search box.
  async function plainly(words) {
    if (!phrase(words)) return null;
    const ruled = await rules.find(words).catch(() => 0);
    const first = (await match.answer(words, ruled)).find((o) => o.what === "do");
    if (!first) return null;
    if (first.kind === LISTEN.kind) return null; // whether Q listens for its name is never switched this way
    if (first.from === "rule") {
      // A rule and the words' own command that disagree could mean two things: neither is done, and the person picks.
      const own = (await match.answer(words)).find((o) => o.what === "do");
      return own && own.say !== first.say ? null : first;
    }
    const each = weighty(words);
    if (!each.length) return null;
    for (const w of each) if ((await match.answer(w)).find((o) => o.what === "do")?.say !== first.say) return null;
    return first;
  }
  async function hear(words) {
    counts.heard += 1;
    const first = await plainly(words);
    if (first) { counts.did += 1; return first; }
    const lines = phrase(words) ? told(words) : [];
    if (!lines.length) { counts.passed += 1; return null; }
    counts.told += 1;
    return { what: "facts", say: lines.join(". ") };
  }
  return { hear, plainly, counts: () => ({ ...counts }) };
}

/** Q's own switch among the commands: whether Q listens for its name. Its words and number are QMatch's (2101). */
export const LISTEN = { say: "Listen for Hey Q", kind: 21, a: 1 };
export const HEARD_MOST = 80;

/** An answer of the wake word read: the verdict (0 not for Q, 1 for Q, 2 attend), then where the words begin. */
export function readWakeAnswer(text) {
  if (/^refused/.test(text)) return { verdict: 0, skip: 0 };
  const n = text.trim().split(" ").map(Number);
  if (n.length !== 2 || n.some((x) => !Number.isSafeInteger(x) || x < 0) || n[0] > 2) throw Object.assign(new Error("the wake word answered what is not a verdict"), { code: "wake.answer" });
  return { verdict: n[0], skip: n[1] };
}

/**
 * Whether what was heard is for Q, while Q listens for its name: `heard(text, attending)` gives { verdict: "no",
 * "yes" or "attend", words }. The verdict and where the words begin are the wake word's (QWake.lex.tex); this file
 * gives it the first HEARD_MOST bytes of what was heard and cuts the words where it says. What the model does not
 * answer, or answers wrongly, is not for Q: nothing overheard is passed on by a fault.
 */
export function qWake({ ask }) {
  const counts = { heard: 0, yes: 0, attend: 0, no: 0 };
  const enc = new TextEncoder(), dec = new TextDecoder();
  async function heard(text, attending = false) {
    counts.heard += 1;
    const clean = String(text ?? "").replace(/[\u0000-\u001f]+/g, " ").trim();
    const bytes = enc.encode(clean);
    let head = clean.slice(0, HEARD_MOST);
    while (enc.encode(head).length > HEARD_MOST) head = head.slice(0, -1);
    const got = await Promise.resolve().then(() => ask(`${attending ? 1 : 0} ${head}`)).then(readWakeAnswer).catch(() => ({ verdict: 0, skip: 0 }));
    if (got.verdict === 0 || got.skip > bytes.length) { counts.no += 1; return { verdict: "no", words: "" }; }
    const words = dec.decode(bytes.slice(got.skip)).replace(/^[\s,.!?:;—-]+/, "");
    // Both other verdicts say Q was spoken to. Whether words follow is read here, since the model reads only a to z
    // and the digits as words: words in other letters after Q's name are still words for Q.
    if (!/[\p{L}\p{N}]/u.test(words)) { counts.attend += 1; return { verdict: "attend", words: "" }; }
    counts.yes += 1;
    return { verdict: "yes", words };
  }
  return { heard, counts: () => ({ ...counts }) };
}

/** A word as the models number it: a to z as 1 to 26, the digits as 27 to 36, in base 37; 0 for a word they do not read or of more than ten letters. */
export const WORD_MOST = 37 ** 10;
export const wordNumber = (word) => {
  let n = 0;
  for (const ch of String(word)) {
    const c = ch.charCodeAt(0), d = c >= 97 && c <= 122 ? c - 96 : c >= 48 && c <= 57 ? c - 21 : 0;
    if (!d || ch.length !== 1) return 0;
    n = n * 37 + d;
    if (n >= WORD_MOST) return 0;
  }
  return n;
};
export const numberWord = (n) => { let s = ""; for (let x = n; x > 0; x = Math.floor(x / 37)) { const d = x % 37; s = String.fromCharCode(d <= 26 ? 96 + d : 21 + d) + s; } return s; };

/** An answer of the means word read: the meaning found (0 for none), then the table after. */
export function readMeansAnswer(text) {
  if (/^refused/.test(text)) throw Object.assign(new Error(text), { code: "means.refused" });
  const n = text.trim().split(" ").map(Number);
  if (n.some((x) => !Number.isSafeInteger(x) || x < 0) || n.length % 2 !== 1) throw Object.assign(new Error("the means word answered what is not a table"), { code: "means.answer" });
  return { found: n[0], table: n.slice(1) };
}

/**
 * That one word means another, held by the model (QMeans.lex.tex): `ask(line)` is the means word, `table` the pairs
 * last kept, `keep(table)` is called when the model's answer changes it. Whether a pair may be kept is the model's:
 * the word must not be a small one nor name a command, and it means only a word of the frame's own commands. Nothing
 * here makes a pair without `learn`, which the frame calls only at the person's own yes.
 *
 * `canon(text)` gives the words with each kept word replaced by what it means, read from the table the model last
 * answered; text none of whose words is kept is given back as it was. `offer(typed, command)` gives { x, y } when
 * what was typed and the command's own words differ by exactly one word that is not a small one, else null.
 */
export function qMeans({ ask, table = [], from = null, fresh = null, keep = () => {} }) {
  const counts = { asked: 0, kept: 0, undone: 0 };
  if (table.length % 2) table = [];
  let map = new Map();
  const took = () => { map = new Map(); for (let i = 0; i < table.length; i += 2) map.set(table[i], table[i + 1]); };
  took();
  let chain = Promise.resolve();
  const one = (op, x, y, quiet = false) => {
    const next = chain.then(async () => {
      counts.asked += 1;
      let said;
      try { said = readMeansAnswer(await ask(`${op} ${x} ${y}${table.length ? ` ${table.join(" ")}` : ""}`)); }
      catch (error) { if (error?.code !== "means.refused" || !table.length) throw error; table = []; took(); said = readMeansAnswer(await ask(`${op} ${x} ${y}`)); }
      if (said.table.length !== table.length || said.table.some((v, i) => v !== table[i])) { const was = table; table = said.table; took(); if (!quiet && (await keep(table)) === false) { table = was; took(); throw Object.assign(new Error("another window changed this first"), { code: "memory.conflict" }); } }
      return said.found;
    });
    chain = next.catch(() => {});
    return next;
  };
  // A table read from the device is not followed as it stands: each of its pairs is put to the model again, from an
  // empty table, and only what the model keeps is read. Until that is done no word is replaced.
  // Putting it again is reading, not a change: nothing is kept for it.
  const again = (read) => { table = []; took(); for (let i = 0; i < read.length; i += 2) one(OP.keep, read[i], read[i + 1], true).catch(() => {}); };
  const pairs = (v) => Array.isArray(v) && v.length % 2 === 0 && v.every((x) => Number.isSafeInteger(x) && x >= 0);
  // Before a change, the table that stands now is read again (another window may have changed it since this one
  // loaded), and put to the model again; the change is then made on top of it, so neither window's is lost.
  const renewed = async () => { if (!fresh) return; await chain; const now = await Promise.resolve().then(fresh).catch(() => null); if (pairs(now) && (now.length !== table.length || now.some((v, i) => v !== table[i]))) again(now); };
  if (table.length) again(table);
  // A table that comes later (Q's memory, read from the store) is put to the model the same way, before any other ask.
  let came = Promise.resolve();
  if (from) came = chain = chain.then(() => from).then((later) => { if (Array.isArray(later) && later.length && later.length % 2 === 0 && later.every((x) => Number.isSafeInteger(x) && x >= 0)) again(later); }).catch(() => {});
  // A change another window got in before is made again on top of that window's, a few times at most.
  const changed = async (change) => { for (let turn = 0; ; turn += 1) { await renewed(); try { return await change(); } catch (error) { if (error?.code !== "memory.conflict" || turn === 3) throw error; } } };
  const single = (list) => [...new Set(list)];
  return {
    canon: (text) => { const was = tokens(text); let any = false; const now = was.map((w) => { const y = map.get(wordNumber(w)); if (!y) return w; any = true; return numberWord(y); }); return any ? now.join(" ") : text; },
    offer: (typed, command) => {
      const a = single(weighty(typed)), c = single(weighty(command?.say ?? ""));
      if (!a.length || a.length !== c.length) return null;
      const x = a.filter((w) => !c.includes(w)), y = c.filter((w) => !a.includes(w));
      return x.length === 1 && y.length === 1 && wordNumber(x[0]) && wordNumber(y[0]) && !map.has(wordNumber(x[0])) ? { x: x[0], y: y[0] } : null;
    },
    learn: async (x, y) => { const nx = wordNumber(x), ny = wordNumber(y); if (!nx || !ny) return 0; const got = await changed(() => one(OP.keep, nx, ny)); if (got) counts.kept += 1; return got ? numberWord(got) : 0; },
    undo: async (x) => { counts.undone += 1; const nx = wordNumber(x); if (!nx) return 0; return changed(() => one(OP.undo, nx, 0)); },
    settled: () => came.then(() => chain),
    table: () => [...table],
    pairs: () => [...map].map(([x, y]) => [numberWord(x), numberWord(y)]),
    counts: () => ({ ...counts, meanings: table.length / 2 }),
  };
}

/** An answer of the rules word read: the command found (0 for none), then the table after. */
export function readRulesAnswer(text) {
  if (/^refused/.test(text)) throw Object.assign(new Error(text), { code: "rules.refused" });
  const n = text.trim().split(" ").map(Number);
  if (!n.length || n.some((x) => !Number.isSafeInteger(x) || x < 0) || recordsOf(n.slice(1)) === null) throw Object.assign(new Error("the rules word answered what is not a table"), { code: "rules.answer" });
  return { found: n[0], table: n.slice(1) };
}
// A table is records, each a count, that many word numbers, and a command. The key of each, or null when it is not one.
function recordsOf(table) {
  const keys = [];
  for (let i = 0; i < table.length;) {
    const n = table[i];
    if (!(n >= 1 && n <= SET_MOST) || i + n + 2 > table.length) return null;
    keys.push(table.slice(i + 1, i + 1 + n).join(" "));
    i += n + 2;
  }
  return keys;
}

/**
 * The rules, held by the model: `ask(line)` is the rules word; `table` the numbers last kept; `keep(table)` is called
 * with each table the model answers. Gives { find(words), learn(words, command), undo(words), table(), counts() }.
 * A table the model refuses (one this device kept that is not a table) is let go, and the ask made again with none.
 *
 * Two things here answer a lookup without the model, and both are this file's trusted code, not the model's. Words
 * whose number is nowhere in the table the model last answered are answered "none" at once: the model finds a rule
 * only under a number its table holds. And what the model found for a number is kept while the table is the one it
 * answered from, since the model answers the same table and number the same way; the kept answers go when the table
 * changes. Every rule that is found was found by the model, and keeping and undoing always ask it.
 */
export function qRules({ ask, table = [], from = null, fresh = null, keep = () => {}, canon = (text) => text }) {
  const counts = { asked: 0, found: 0, kept: 0, undone: 0, absent: 0, again: 0 };
  if (recordsOf(table) === null) table = []; // not records: not a table, and the model would refuse it
  let held = new Set(), foundFor = new Map();
  const took = () => { held = new Set(recordsOf(table) ?? []); foundFor = new Map(); };
  took();
  // A table that comes later (Q's memory, read from the store) is taken before the first ask; one that is not a table is not.
  let chain = Promise.resolve(from).then((later) => { if (Array.isArray(later) && later.every((x) => Number.isSafeInteger(x) && x >= 0) && recordsOf(later) !== null) { table = later; took(); } }).catch(() => {});
  const one = (op, set, command, by) => {
    const next = chain.then(async () => {
      counts.asked += 1;
      // Before a change, the table that stands now is read again: another window may have changed it since this one
      // loaded. The change is the model's answer on top of that table, so neither window's rules are lost.
      if (fresh && op !== OP.find) { const now = await Promise.resolve().then(fresh).catch(() => null); if (Array.isArray(now) && now.every((x) => Number.isSafeInteger(x) && x >= 0) && recordsOf(now) !== null && (now.length !== table.length || now.some((x, i) => x !== table[i]))) { table = now; took(); } }
      const head = `${op} ${command} ${by} ${set.length} ${set.join(" ")}`;
      let said;
      try { said = readRulesAnswer(await ask(`${head}${table.length ? ` ${table.join(" ")}` : ""}`)); }
      catch (error) { if (error?.code !== "rules.refused" || !table.length) throw error; table = []; took(); said = readRulesAnswer(await ask(head)); }
      if (said.table.length !== table.length || said.table.some((x, i) => x !== table[i])) { const was = table; table = said.table; took(); if ((await keep(table)) === false) { table = was; took(); throw Object.assign(new Error("another window changed this first"), { code: "memory.conflict" }); } }
      return said.found;
    });
    chain = next.catch(() => {});
    return next;
  };
  // A change another window got in before is made again on top of that window's (`one` reads the table again), a few times at most.
  const changed = async (change) => { for (let turn = 0; ; turn += 1) { try { return await change(); } catch (error) { if (error?.code !== "memory.conflict" || turn === 3) throw error; } } };
  return {
    find: async (words) => {
      const set = ruleSet(canon(words)), key = set?.join(" ");
      await chain;
      if (!set || !held.has(key)) { counts.absent += 1; return 0; }
      if (foundFor.has(key)) { counts.again += 1; return foundFor.get(key); }
      const from = table, c = await one(OP.find, set, 0, 0);
      if (table === from) foundFor.set(key, c);
      if (c) counts.found += 1;
      return c;
    },
    learn: async (words, command) => { const set = ruleSet(canon(words)); if (!set) return 0; const c = await changed(() => one(OP.keep, set, commandNumber(command), BY_PERSON)); if (c) counts.kept += 1; return c; },
    undo: async (words) => { const set = ruleSet(canon(words)); if (!set) return 0; counts.undone += 1; return changed(() => one(OP.undo, set, 0, 0)); },
    table: () => [...table],
    counts: () => ({ ...counts, rules: held.size }),
  };
}
export function keptTable(store, name = "holo.q.rules.4") {
  let table = [];
  try { const read = JSON.parse(store?.getItem(name) ?? "[]"); if (Array.isArray(read) && read.every((x) => Number.isSafeInteger(x) && x >= 0) && recordsOf(read) !== null) table = read; } catch { /* none kept */ }
  const keep = (now) => { try { store?.setItem(name, JSON.stringify(now)); } catch { /* not kept */ } };
  return { table, keep };
}
