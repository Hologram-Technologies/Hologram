// The person's words that run a Browser action without a model (Q's phrase book). Given the words, it answers one
// thing: exactly one action, or none. It never runs anything: a match becomes one tool call through the same path the
// model's calls take (agent-web-tools.mjs), so the tool word decides it and the Browser's judge (browser-act.mjs)
// judges it as an agent's, never as the person's own click.
//
// Exact means: lower case, spaces collapsed, ends trimmed, one end mark (. ! ?) dropped, nothing else. No stems, no
// near matches, no part of a phrase. Words that two entries share are no match at all.
//
// Two kinds of entry. Fixed phrases need no teaching ("read this page", "take a snapshot", "open example.org").
// Taught phrases pair the person's words with an action they just took ("open hacker news" with the page they were
// on). Fixed phrases also go back and forward, read a page by its parts ("outline", "next part", "part 3"), and follow
// a link or press a button by the words it shows ("follow sign in"). Taught phrases offer only open, read, snapshot. Never taught: typing, downloads, uploads
// (text and files do not belong in a phrase), nor a click, whose target is a page's own text.

/** The words as they are compared: lower case, spaces collapsed, trimmed, one end mark dropped. */
export function exactOf(text) {
  return String(text ?? "").toLowerCase().replace(/\s+/g, " ").trim().replace(/[.!?]$/, "").trim();
}

const FIXED = Object.freeze({
  "read this page": { verb: "read" },
  "read the page": { verb: "read" },
  "read this": { verb: "read" },
  "take a snapshot": { verb: "snapshot" },
  "snapshot the page": { verb: "snapshot" },
  "go back": { verb: "back" },
  "back": { verb: "back" },
  "go forward": { verb: "forward" },
  "forward": { verb: "forward" },
  "outline": { verb: "part", part: 0 },
  "outline this page": { verb: "part", part: 0 },
  "next part": { verb: "part", next: true },
  "read the next part": { verb: "part", next: true },
});

// "part" and a number: that part of the page by its headings (web.part). "follow" or "click" and the words a link or
// button shows: that one, matched by rule on the page as it is (web.follow), clicked only when exactly one matches.
const PART = /^(?:read )?part (\d{1,3})$/;
const FOLLOW = /^(?:follow|click) (.{1,120})$/;

// "open" and one address, said as one: https://… or a host with a dot, an optional path. The address is taken as
// written (its case kept), and nothing else may follow it.
const OPEN = /^open (https:\/\/[^\s]+|[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/[^\s]*)?)$/i;

/** An action as the tool that takes it: { name, input }. */
export function callOf(action) {
  if (action.verb === "read") return { name: "web.read", input: {} };
  if (action.verb === "snapshot") return { name: "browser_snapshot", input: {} };
  if (action.verb === "open") return { name: "web.open", input: { url: action.url } };
  if (action.verb === "back") return { name: "web.back", input: {} };
  if (action.verb === "forward") return { name: "web.forward", input: {} };
  if (action.verb === "part") return { name: "web.part", input: action.next ? { next: true } : { part: action.part } };
  if (action.verb === "follow") return { name: "web.follow", input: { words: action.words } };
  return null;
}

const TEACHABLE = new Set(["open", "read", "snapshot"]);

/** A taught phrase as it is kept: { kind: "phrase", words, action }. Throws on what may never be taught. */
export function phraseRecord(words, action) {
  const exact = exactOf(words);
  if (!exact) throw Object.assign(new Error("a phrase needs words"), { code: "phrase.empty" });
  if (!TEACHABLE.has(action?.verb)) throw Object.assign(new Error(`${action?.verb ?? "this"} is not taught as a phrase`), { code: "phrase.never" });
  if (Object.hasOwn(FIXED, exact)) throw Object.assign(new Error(`"${exact}" already does something: teach other words`), { code: "phrase.fixed" });
  if (PART.test(exact) || FOLLOW.test(exact)) throw Object.assign(new Error(`"${exact}" already does something: teach other words`), { code: "phrase.fixed" });
  if (OPEN.test(exact) || /^https?:\/\//.test(exact)) throw Object.assign(new Error("an address is said as it is, not taught"), { code: "phrase.address" });
  if (action.verb === "open" && !/^https:\/\/[^\s]+$/.test(String(action.url ?? ""))) throw Object.assign(new Error("a taught page is an https address"), { code: "phrase.url" });
  return Object.freeze({ kind: "phrase", words: exact, action: Object.freeze(action.verb === "open" ? { verb: "open", url: String(action.url) } : { verb: action.verb }) });
}

/**
 * The book: the fixed phrases and `taught` (records from phraseRecord). `match(text)` gives
 * { phrase, action, call: { name, input } } when exactly one entry is the words, otherwise null.
 */
export function phraseBook(taught = []) {
  const entries = [];
  for (const [words, action] of Object.entries(FIXED)) entries.push({ words, action });
  // Stored records are checked as teaching checks them: one it would refuse (an old or damaged file) is left out and
  // counted, never used, and never stops the book from answering.
  let refused = 0;
  const kept = [];
  for (const record of Array.isArray(taught) ? taught : []) {
    try { const ok = phraseRecord(record?.words, record?.action); kept.push(ok); entries.push({ words: ok.words, action: ok.action }); } catch { refused += 1; }
  }
  return Object.freeze({
    match(text) {
      const spaced = String(text ?? "").replace(/\s+/g, " ").trim().replace(/[.!?]$/, "").trim();
      const exact = exactOf(text);
      const found = entries.filter((e) => e.words === exact).map((e) => e.action);
      const open = OPEN.exec(spaced);
      if (open) found.push({ verb: "open", url: /^https:\/\//i.test(open[1]) ? open[1] : `https://${open[1]}` });
      const part = PART.exec(exact);
      if (part) found.push({ verb: "part", part: Number(part[1]) });
      const follow = !open && FOLLOW.exec(exact);
      if (follow) found.push({ verb: "follow", words: follow[1] });
      if (found.length !== 1) return null;
      return { phrase: exact, action: found[0], call: callOf(found[0]) };
    },
    taught: () => kept.slice(),
    refused: () => refused,
  });
}

/**
 * Settings without the phrase book and the pairing hooks: for a session that is not the person's own chat (a helper Q
 * starts, a task from another device), so its goals are never noted for pairing and never run as a phrase.
 */
export const withoutPhrases = (settings) => {
  if (!settings) return settings;
  const { browserInView, phrases, missed, acted, used, ...rest } = settings;
  return rest;
};

/** The fixed phrases' words, for what must not be shadowed (a kept skill never takes words a fixed phrase answers). */
export const fixedWords = () => Object.keys(FIXED).map((k) => k.split(" "));
