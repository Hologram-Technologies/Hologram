// The System Console's verdict (shell.mjs, console.html) as a host for its model, ui/app/src/ConsolePage.lex.tex, asked
// through the ui kernel's console word. The model decides the status line, each fact's line and whether it is good,
// the verdict line, the build's line, the link and its note, whether the app may be asked, whether its View is
// mounted and whether the registry is offered. This module reads the facts the shell's worker gives, as numbers, and
// draws the view; the words' {fills} are the worker's data. Nothing here decides anything.
import { openConsole } from "./desk-kernel.mjs";
import { sayFrom, sender } from "./page-word.mjs";
import { CONSOLE_CODES, CONSOLE_SAYS } from "./ui-surfaces.mjs";

const { on: ON, vectors: VECTORS, signature: SIGNATURE, error: ERROR, route: ROUTE, shown: SHOWN } = CONSOLE_CODES;
export const consoleSay = sayFrom(CONSOLE_SAYS);
export const SHOWN_AS = Object.freeze({ [SHOWN.wait]: "wait", [SHOWN.good]: "good", [SHOWN.bad]: "bad" });
/** The console word's view, by name. */
export const consoleView = (n) => ({
  status: n[0], statusTail: n[1], statusShown: n[2], verdictShown: n[3], verdict: n[4], verdictShownAs: n[5], signer: n[6],
  facts: n.slice(7, 12), factsShown: n.slice(12, 17), built: n[17], how: n[18], link: n[19], linkNote: n[20], ask: n[21],
  mount: n[22], example: n[23], registry: n[24], effect: n[25],
});
const FACT_KEYS = ["seal", "members", "provenance", "vectors", "signature"];
// An event of the console word: its kind, then its facts by name (the others 0).
const EVENT = ["seal", "members", "provenance", "vectors", "signature", "verified", "error", "stateful", "route", "named", "hasView", "single", "later", "linked"];

// Who signed, as the statements say: a certificate's identity and issuer, or a key's hint. Data, not a policy.
const signersOf = (opened) => [...new Set((opened.signatures ?? []).map((s) => s.signer?.kind === "certificate" ? `${s.signer.identity ?? "an unnamed identity"} (${s.signer.issuer ?? "no issuer"})` : `the key ${String(s.signer?.keyId ?? "unnamed").slice(0, 16)}`))].join(", ");

/** What the shell's worker says of an opened holo, as the console word's facts, and the data its words are filled with. */
export function factsOf(opened) {
  const facts = opened.facts ?? {};
  // A link by the app's SHA-256 name and its https source, when admission checked it so.
  const named = opened.admitted?.checked && /^https:\/\//.test(opened.admitted.trail?.at(-1)?.source ?? "") ? `${opened.admitted.checked}@${opened.admitted.trail.at(-1).source}` : null;
  const error = opened.error ?? null;
  return {
    facts: {
      seal: facts.seal === "intact", members: facts.members === "match", provenance: facts.provenance === "consistent",
      vectors: { passed: VECTORS.passed, skipped: VECTORS.skipped }[facts.vectors] ?? VECTORS.failed,
      signature: { absent: SIGNATURE.absent, valid: SIGNATURE.valid, unjudged: SIGNATURE.unjudged }[facts.signature] ?? SIGNATURE.bad,
      verified: opened.verdict === "verified",
      error: error === null ? ERROR.none : error === "format.hologram" ? ERROR.hologram : error === "signature.unjudged" ? ERROR.unjudged : error.startsWith("signature.") ? ERROR.signature : ERROR.other,
      stateful: opened.stateful, route: !opened.build ? ROUTE.none : { sdk: ROUTE.sdk, evaluator: ROUTE.evaluator }[opened.build.route] ?? ROUTE.other,
      named: named !== null, hasView: Boolean(opened.view), single: opened.attestations === 1,
    },
    fill: { error, signers: signersOf(opened), attestations: opened.attestations, passed: opened.replay?.passed, total: opened.replay?.total, builder: opened.build?.builder, link: named ?? opened.label },
  };
}

/**
 * The verdict's host: `$` finds the page's elements by id, `say(id, text, state)` writes one, `page` is
 * window.holospace. Returns { opening, opened, couldNot, kernels, kernelsFailed, last, settled }, each event's answer
 * the view.
 */
export function consoleVerdict({ $, say, page, ask = openConsole() }) {
  const fill = {};
  const words = sender({ word: "console", codes: CONSOLE_CODES, ask, view: consoleView, draw: (view) => {
    say("status", consoleSay(view.status, fill) + consoleSay(view.statusTail, fill), SHOWN_AS[view.statusShown]);
    $("registry-load").disabled = !view.registry;
    $("verdict").hidden = !view.verdictShown;
    $("ask").hidden = !view.ask;
    $("mount").hidden = !view.mount;
    page.runs = Boolean(view.ask);
    if (!view.verdictShown) return;
    $("facts").replaceChildren(...view.facts.map((n, i) => {
      const li = $.create("li");
      li.dataset.state = SHOWN_AS[view.factsShown[i]];
      li.dataset.fact = FACT_KEYS[i];
      li.textContent = consoleSay(n, fill);
      return li;
    }));
    say("verdict-line", consoleSay(view.verdict, { ...fill, signer: consoleSay(view.signer, fill) }), SHOWN_AS[view.verdictShownAs]);
    say("built", consoleSay(view.built, { how: consoleSay(view.how, fill) }));
    $("app-link").hidden = !view.link;
    if (view.link) {
      $("app-link-a").href = `#${fill.link}`;
      say("app-link-note", consoleSay(view.linkNote));
    }
  } });
  const tell = (kind, facts = {}) => words.send(kind, ...EVENT.map((key) => Number(facts[key] ?? 0)));
  return {
    opening: () => tell(ON.opening),
    opened: (opened) => { const read = factsOf(opened); Object.assign(fill, read.fill); return tell(ON.opened, read.facts); },
    couldNot: (error, linked = false) => { fill.error = error.code ?? error.message; page.opened = { error: fill.error }; return tell(ON.failed, { linked }); },
    kernels: ({ count, vectors, later }) => { Object.assign(fill, { count, vectors, later }); return tell(ON.kernels, { later: later > 0 }); },
    kernelsFailed: (error) => { fill.error = error.code ?? error.message; return tell(ON.kernelsFailed); },
    last: words.last, settled: words.settled,
  };
}
