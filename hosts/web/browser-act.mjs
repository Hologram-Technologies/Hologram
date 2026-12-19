// Hologram's Browser decides every action an agent takes on a web page (model/network/browser/app/src/BrowserAct.lex.tex,
// BROWSER-01 to -09). This is that model's `actJudge`, rule for rule, so the shell can ask it without loading the app;
// test/browser-act.test.mjs replays the app's acceptance vectors against it and holds each proved rule over every
// input, so a change to either side that makes them differ fails.
//
// A request: who (person or agent), the action, whether the person granted the site, whether the agent has read text
// it cannot trust, whether the agent's snapshot of the page is current, and whether public read is on. The answer: go, ask the person, refused,
// or take a new snapshot first.
export const VERBS = Object.freeze(["open", "read", "snapshot", "extract", "screenshot", "click", "type", "scroll", "pdf", "download", "upload", "submit"]);
export const ANSWERS = Object.freeze(["go", "ask", "refuse", "snapshot again"]);

const READS = new Set([1, 2, 3, 4, 8]);
const ACTS = new Set([5, 6, 7]);
const FILES = new Set([9, 10]);
const SUBMIT = 11;

/** The model's actJudge on its five numbers: 0 go, 1 ask, 2 refused, 3 snapshot again. */
export function actJudge(who, verb, granted, tainted, fresh, publicRead = 0) {
  if (verb >= 12) return 2;
  if (who === 0) return 0;
  // Public read (the person's highest run mode): an agent may open and read a site they did not grant, never act on it;
  // an open after untrusted text still asks.
  if (granted === 0) return publicRead === 1 && (verb === 0 || READS.has(verb)) ? (verb === 0 && tainted === 1 ? 1 : 0) : 2;
  // A form sent is the person's word to a site: always theirs to give, and only on the page as the snapshot saw it.
  if (verb === SUBMIT) return fresh === 0 ? 3 : 1;
  if (FILES.has(verb)) return 1;
  if (READS.has(verb)) return 0;
  if (ACTS.has(verb) && fresh === 0) return 3;
  if (tainted === 1) return 1;
  return 0;
}

/** The same, in words: { who: "person"|"agent", verb: one of VERBS, granted, tainted, fresh } → one of ANSWERS. */
export function browserAct({ who, verb, granted, tainted, fresh, publicRead = false }) {
  const n = VERBS.indexOf(verb);
  return ANSWERS[actJudge(who === "person" ? 0 : 1, n < 0 ? 12 : n, granted ? 1 : 0, tainted ? 1 : 0, fresh ? 1 : 0, publicRead ? 1 : 0)];
}

/** The app's dispatch: five bytes in, one answer byte out, or the refusal text. */
export const REFUSED_SHAPE = "refused: a request is six bytes: who, action, host granted, page untrusted, snapshot current, public read";
export function dispatch(bytes) {
  if (bytes.length !== 6) return new TextEncoder().encode(REFUSED_SHAPE);
  return Uint8Array.of(actJudge(...bytes));
}
