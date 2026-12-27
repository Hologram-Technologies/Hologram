// Printed from Hologram's Browser model (model/network/browser/app/src/BrowserActText.lex.tex): never edit by hand.
// Change the rule in the model and print this file again: npx prism-code eval "file browser-act.mjs", in model/network/browser.
// CI prints it again and refuses any difference (pages.yml). Lean proves that the rule printed as actJudge gives the
// answer of BrowserAct's actJudge for every request; the printing itself, and the words around it, are tested, not proved.
//
// A request: who (person or agent), the action, whether the person granted the site, whether the agent has read text it
// cannot trust, whether the agent's snapshot of the page is current, and whether public read is on. The answer: go, ask
// the person, refused, or take a new snapshot first.
export const VERBS = Object.freeze(["open", "read", "snapshot", "extract", "screenshot", "click", "type", "scroll", "pdf", "download", "upload", "submit"]);
export const ANSWERS = Object.freeze(["go", "ask", "refuse", "snapshot again"]);

/** The model's actJudge on its six numbers: 0 go, 1 ask, 2 refused, 3 snapshot again. */
export function actJudge(who, verb, granted, tainted, fresh, publicRead = 0) {
  if (verb >= 12) {
    return 2;
  }
  if (who === 0) {
    return 0;
  }
  if (granted === 0) {
    if (publicRead === 1 && (verb === 0 || [1, 2, 3, 4, 8].includes(verb))) {
      if (verb === 0 && tainted === 1) {
        return 1;
      }
      return 0;
    }
    return 2;
  }
  if (verb === 11) {
    if (fresh === 0) {
      return 3;
    }
    return 1;
  }
  if ([9, 10].includes(verb)) {
    return 1;
  }
  if ([1, 2, 3, 4, 8].includes(verb)) {
    return 0;
  }
  if ([5, 6, 7].includes(verb) && fresh === 0) {
    return 3;
  }
  if (tainted === 1) {
    return 1;
  }
  return 0;
}

/** The same, in words: { who: "person"|"agent", verb: one of VERBS, granted, tainted, fresh } → one of ANSWERS. */
export function browserAct({ who, verb, granted, tainted, fresh, publicRead = false }) {
  const n = VERBS.indexOf(verb);
  return ANSWERS[actJudge(who === "person" ? 0 : 1, n < 0 ? 12 : n, granted ? 1 : 0, tainted ? 1 : 0, fresh ? 1 : 0, publicRead ? 1 : 0)];
}

/** The app's dispatch: six bytes in, one answer byte out, or the refusal text. */
export const REFUSED_SHAPE = "refused: a request is six bytes: who, action, host granted, page untrusted, snapshot current, public read";
export function dispatch(bytes) {
  if (bytes.length !== 6) return new TextEncoder().encode(REFUSED_SHAPE);
  return Uint8Array.of(actJudge(...bytes));
}
