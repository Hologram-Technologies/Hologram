// Hologram's Browser decides every action an agent takes on a web page (model/network/browser/app/src/BrowserAct.lex.tex,
// BROWSER-01 to -12). The rule is not written here: LIST is its complete list of answers, and openAnswers reads it. LIST is
// the text of browser-act.answers, which Lean proves is the model's (tools/hub/hosts.py holds that file to the proof);
// test/browser-act.test.mjs holds LIST to the file. It stands in this module, and so in the page's one bundle, on purpose:
// it is never fetched by itself, so the page never holds one release's list with another's code.
//
// A request: who (person or agent), the action, whether the person granted the site, whether the agent has read text
// it cannot trust, whether the agent's snapshot of the page is current, and whether public read is on. The answer: go,
// ask the person, refused, or take a new snapshot first.
export const VERBS = Object.freeze(["open", "read", "snapshot", "extract", "screenshot", "click", "type", "scroll", "pdf", "download", "upload", "submit"]);
export const ANSWERS = Object.freeze(["go", "ask", "refuse", "snapshot again"]);

export const LIST = "1 12 1 2 1 2\n000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000222222222222222222222222222222222222202202212212202202000000111111000000202202202202202202000000000000000000202202202202202202000000000000000000202202202202202202000000000000000000202202202202202202000000000000000000222222222222222222333000333111333000222222222222222222333000333111333000222222222222222222333000333111333000202202202202202202000000000000000000222222222222222222111111111111111111222222222222222222111111111111111111222222222222222222333111333111333111222222222222222222222222222222222222";

// The one reader for every rule that ships as its complete list of answers (a *.answers file): the last number listed for
// each input, a line end, one digit for each request. It holds no rule. It is hand-written, counted and trusted for four
// things: to refuse bytes of another form, to refuse what is not one whole number from 0 up for each input, to read a
// number past the last one listed as the last one, and to find the request's digit. Lean proves the list and that
// reading of larger numbers of the model (tools/hub/hosts.py); no proof reaches this file.
export function openAnswers(list) {
  const [, lasts, digits] = /^((?:0|[1-9]\d*)(?: (?:0|[1-9]\d*))*)\n(\d+)$/.exec(list) ?? refuse("not a rule's list of answers");
  const last = lasts.split(" ").map(Number);
  if (digits.length !== last.reduce((size, most) => size * (most + 1), 1)) refuse("not one answer for each request");
  return (...given) => {
    if (given.length !== last.length || given.some((n) => !Number.isSafeInteger(n) || n < 0)) refuse("not one whole number from 0 up for each input");
    return Number(digits[given.reduce((at, n, i) => at * (last[i] + 1) + Math.min(n, last[i]), 0)]);
  };
}
function refuse(why) { throw new RangeError(why); }

/** The model's actJudge on its six numbers: 0 go, 1 ask, 2 refused, 3 snapshot again. */
export const actJudge = openAnswers(LIST);

/** The same, in words: { who: "person"|"agent", verb: one of VERBS, granted, tainted, fresh, publicRead } → one of ANSWERS. An action outside the twelve is the number after them. */
export const browserAct = ({ who, verb, granted, tainted, fresh, publicRead = false }) =>
  ANSWERS[actJudge(Number(who !== "person"), [...VERBS, verb].indexOf(verb), Number(Boolean(granted)), Number(Boolean(tainted)), Number(Boolean(fresh)), Number(Boolean(publicRead)))];
