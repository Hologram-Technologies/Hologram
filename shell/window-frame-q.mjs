// Q in the window frame, with no language model: words in, and either one of the frame's own commands or a fact the
// page in view has handed over. Nothing here can do what a press cannot: a command is one of the model's events, sent
// the way a press sends it, and the model refuses what is not allowed.
//
// Acting: the words are matched against the commands' own words (the model's). Knowing: the facts are lines of plain
// text, "Name: value", from the page in view; they are that page's text, only ever shown as text. Learning: when the
// person types words and then picks a command the words did not put first, that pairing is kept as a rule, and the
// same words find that command at once next time. A rule is used only while its command is still one of the model's;
// a rule whose command is gone is dropped. The rules are bounded and are the person's own, kept on this device.

export const RULES_MOST = 200;
const SMALL = new Set(["a", "an", "the", "to", "me", "my", "please", "q", "hey", "can", "you", "i", "want", "is", "on", "in", "of", "this", "that", "it", "what", "whats", "show", "open", "go", "tell", "about", "and", "or", "for", "with", "now"]);

/** The words as they are compared: lower case, letters and digits only, plurals folded, small words left out. */
export const tokens = (text) => String(text ?? "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim().split(" ").filter(Boolean).map((w) => (w.length > 3 && w.endsWith("s") ? w.slice(0, -1) : w));
const weighty = (text) => tokens(text).filter((w) => !SMALL.has(w));
/** What a rule is kept under: every word, in order, so "open the browser" and "browser" are different rules. */
export const phrase = (text) => tokens(text).join(" ");

// How well the asked words name a line: the share of the asked words found in it, a whole word above a word's start.
const fit = (asked, line) => {
  if (!asked.length) return 0;
  const have = tokens(line);
  let hit = 0;
  for (const w of asked) hit += have.includes(w) ? 1 : have.some((h) => h.startsWith(w) && w.length > 1) ? 0.6 : 0;
  return hit / asked.length;
};

/**
 * `commands()` gives the frame's commands now, each { say, kind, a }; `facts()` the page's fact lines as one string;
 * `rules` is a Map of phrase to a command's words; `keep(rules)` is called when the rules change.
 * Gives { answer(words), learn(words, say), rules }. An answer is a list of { what: "do", say, kind, a, from } and
 * { what: "fact", text }.
 */
export function qMind({ commands, facts = () => "", rules = new Map(), keep = () => {} }) {
  const known = () => new Map(commands().map((c) => [c.say, c]));

  function answer(words) {
    const all = commands(), by = known(), asked = weighty(words), key = phrase(words);
    if (!key) return all.map((c) => ({ what: "do", ...c, from: "all" }));
    const out = [];
    // A kept rule first, while its command is still one of the model's; otherwise the rule is let go.
    const ruled = rules.get(key);
    if (ruled !== undefined) { if (by.has(ruled)) out.push({ what: "do", ...by.get(ruled), from: "rule" }); else { rules.delete(key); keep(rules); } }
    const scored = all.map((c) => [fit(asked.length ? asked : tokens(words), c.say), c]).filter(([n]) => n > 0).sort((x, y) => y[0] - x[0]);
    for (const [, c] of scored) if (!out.some((o) => o.say === c.say)) out.push({ what: "do", ...c, from: "words" });
    // The page's facts: a line whose name or value the words name; every line when the words ask about the page.
    const lines = String(facts() ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
    const whole = /\b(page|here|summary|summarise|summarize|everything)\b/.test(key) || (!asked.length && /\bwhat\b/.test(key));
    for (const line of lines) if (whole || (asked.length && fit(asked, line) >= 0.5)) out.push({ what: "fact", text: line.slice(0, 240) });
    return out;
  }

  /** The person typed `words` and chose the command that says `say`: kept, unless the words already put it first. */
  function learn(words, say) {
    const key = phrase(words);
    if (!key || !known().has(say)) return false;
    const first = answer(words).find((o) => o.what === "do");
    if (first?.say === say) return false;
    rules.delete(key); rules.set(key, say);
    while (rules.size > RULES_MOST) rules.delete(rules.keys().next().value);
    keep(rules);
    return true;
  }

  return { answer, learn, rules };
}

/** The rules read from the device's store, and the way to keep them. Text that does not read as rules is no rules. */
export function keptRules(store, name = "holo.q.rules") {
  let rules = new Map();
  try { const read = JSON.parse(store?.getItem(name) ?? "[]"); if (Array.isArray(read)) rules = new Map(read.filter((p) => Array.isArray(p) && typeof p[0] === "string" && typeof p[1] === "string").slice(-RULES_MOST)); } catch { /* none kept */ }
  const keep = (now) => { try { store?.setItem(name, JSON.stringify([...now])); } catch { /* not kept */ } };
  return { rules, keep };
}
