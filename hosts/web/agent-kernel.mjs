// The agent kernel's words, as the agent surface asks them (docs/CURSOR-PARITY.md, section 7).
//
// Each word is one request line: the word, then its fields in order, each one of the values the kernel admits.
// This module only puts facts in the kernel's order and reads its one-word answer: it decides nothing. A fact the
// caller did not give, or gave as something the kernel does not know, is not guessed: the line goes to the kernel as
// it is and the kernel answers `invalid`, which every caller here treats as a refusal (fail closed).
//
// The field order is the wire format of HK-23 to HK-29, HK-34 to HK-39, HK-60 to HK-68, HK-71, HK-75, HK-76, HK-77, HK-79, HK-80, HK-92, HK-93, HK-94, HK-95, HK-96, HK-97 and HK-1033 (test/specs/<word>.json); the rules are only
// in the kernel.

import { labelOf } from "./store.mjs";

export const FIELDS = Object.freeze({
  egress: ["host", "scheme", "cors", "relay", "pack"],
  secret: ["principal", "action", "host", "consent"],
  model: ["grant", "pack", "privacy", "provider", "weights", "budget"],
  context: ["place", "ignored", "kind", "grant", "origin", "fetch", "size"],
  tool: ["granted", "live", "signed", "bound", "scoped", "effect", "allowed", "offline", "tainted", "consent", "controls"],
  bridge: ["key", "signature", "nonce", "time", "session", "channel", "frame"],
  apply: ["principal", "action", "target", "base", "accept", "grant"],
  memo: ["inputs", "step", "source", "signed", "rederived"],
  toolchain: ["files", "integrity", "version", "approval", "chooser", "pins"],
  hunk: ["principal", "action", "state", "base"],
  ghost: ["version", "cursor", "cancelled", "pack", "model"],
  instruct: ["source", "kind", "matched", "mention"],
  exec: ["mode", "listed", "network", "inside", "tainted", "consent"],
  taint: ["state", "event", "principal"],
  index: ["place", "ignored", "kind", "grant", "target", "privacy"],
  claim: ["verdict", "tree", "toolchain", "scope"],
  remember: ["principal", "consent", "tainted"],
  weights: ["table", "pieces", "engine", "licence", "approval"],
  review: ["action", "target", "effect"],
  policy: ["signer", "signature", "change"],
  delegate: ["stage", "to", "grant", "expiry", "signature", "shape", "proof"],
  ingest: ["source", "ignored", "kind", "format", "parser", "size"],
  extract: ["extractor", "privacy", "budget", "consent"],
  ground: ["cites", "held", "found", "by", "origin"],
  cite: ["refs", "held", "quote", "base"],
  publish: ["host", "privacy", "sealed", "consent"],
  curate: ["principal", "consent", "action"],
  project: ["kind", "writer", "app", "bytes", "target", "certificate"],
  steer: ["sender", "run", "kind"],
  compact: ["item", "fill", "original", "call"],
  drive: ["target", "action", "destination", "mode", "listed", "session", "secret"],
  source: ["path", "principal", "mode"],
  door: ["reversible", "core", "principal", "consent", "checks", "alternative"],
  extend: ["kind", "origin", "pin", "trust", "reach", "proof", "consent"],
  improve: ["proposer", "checks", "heldout", "seen", "target", "standing", "consent", "tainted"],
  repair: ["origin", "checks", "claims", "harm", "principal", "tainted", "consent"],
  roster: ["action", "principal", "target", "name", "reach", "consent"],
  hold: ["holder", "event", "principal"],
  account: ["act", "kind", "presence", "signature", "by", "grant", "expiry"],
  arrive: ["party", "proof", "revoked", "scope", "consent"],
  voice: ["principal", "action", "engine", "privacy", "consent"],
  turn: ["state", "event"],
  relay: ["step", "mark", "waiting", "text"],
  place: ["engine", "gpu", "canary"],
  hear: ["device", "opened"],
  speak: ["threads", "check"],
  tongue: ["family", "large", "whisper"],
  utter: ["family", "kokoro", "system"],
  end: ["quiet", "sounds"],
  manner: ["cue", "loaded"],
});

/** What each word answers when the call may go ahead. Anything else is not "go ahead". */
export const GO = Object.freeze({ egress: ["direct", "relay"], secret: ["allow"], model: ["call"], context: ["admit", "untrusted"], tool: ["ok"], bridge: ["admit"], apply: ["apply"], memo: ["reuse"], toolchain: ["run"], hunk: ["accepted", "rejected", "pending"], ghost: ["show"], instruct: ["include"], exec: ["run"], taint: ["clean", "tainted"], index: ["index"], claim: ["verified"], remember: ["save"], weights: ["run"], review: ["admit"], policy: ["apply"], delegate: ["send", "run", "keep"], ingest: ["ingest"], extract: ["extract"], ground: ["admit", "mark"], cite: ["grounded"], publish: ["push"], curate: ["apply"], source: ["write"], extend: ["load"], improve: ["keep"], repair: ["keep"], roster: ["allow"], hold: ["agent", "person"], budget: ["spend", "start", "finish"], door: ["go"], account: ["go"], arrive: ["pair"], project: ["projected", "intact", "bindings"], steer: ["start", "hold", "interrupt", "stop"], compact: ["summarise"], drive: ["do"], voice: ["allow"], turn: ["idle", "listening", "hearing", "transcribing", "thinking", "speaking", "stay"], relay: ["send", "speak"], place: ["gpu", "try"], hear: ["large"], speak: ["stream", "try"], end: ["end"], manner: ["lively", "gentle"], tongue: ["moonshine", "parakeet", "whisper"], utter: ["kokoro", "system"] });

const WORD = /^[a-z]+$/;
const enc = new TextEncoder();
const refuse = (code, message, extra = {}) => { throw Object.assign(new Error(message), { code, ...extra }); };

/** The request line for `word` from `facts` ({ field: value }). A missing or malformed fact makes a line the kernel refuses. */
export function lineOf(word, facts) {
  const fields = FIELDS[word] ?? refuse("agent.word", `${JSON.stringify(word)} is not a word of the agent kernel`);
  return fields.map((name) => {
    const value = facts?.[name];
    return typeof value === "string" && WORD.test(value) ? value : "?";
  }).join(" ");
}

/** Asks one word. Gives the kernel's answer word, "invalid" included. */
export async function ask(kernels, word, facts) {
  const kernel = kernels?.[word] ?? refuse("agent.kernel", `the agent kernel's ${word} word is not open`);
  return kernel.decide(lineOf(word, facts));
}

/**
 * Whether what stands now is what an answer was given on: the apply model's standing word (HolospaceApply), asked
 * with the κ of each side's text. Gives its answer word, "current", "stale" or "invalid": this module compares nothing.
 */
export async function standingWord(kernels, now, seen) {
  const kernel = kernels?.standing ?? refuse("agent.kernel", "the agent kernel's standing word is not open");
  const hex = (text) => `0x${labelOf(enc.encode(String(text))).slice("blake3:".length)}`;
  return kernel.decide(`${hex(now)} ${hex(seen)}`);
}

/**
 * Takes the model's answer as it is: gives it when it is one of `go`, and otherwise throws what `told[answer]` names
 * ([code, message, extra]), or else what `otherwise(answer)` does. The one place an answer is read, so no caller
 * branches on one.
 */
export async function settle(asked, go, otherwise, told = {}) {
  const answer = await asked;
  const [code, message, extra] = told[answer] ?? otherwise(answer);
  if (!go.includes(answer)) refuse(code, message, { answer, ...extra });
  return answer;
}

/** Asks many words at once (one turn's calls), answers in the same order: the kernel opens once and answers each. */
export const askAll = (kernels, asks) => Promise.all(asks.map(([word, facts]) => ask(kernels, word, facts)));

/**
 * Asks and demands a go-ahead: gives the answer when it is one of GO[word] (or one of `go`), and otherwise throws
 * `agent.<word>` with the kernel's answer as `answer` and the line asked as `line`.
 */
export async function demand(kernels, word, facts, go = GO[word]) {
  return settle(ask(kernels, word, facts), go, (answer) => [`agent.${word}`, `the agent kernel's ${word} word answered ${answer} for ${word} ${lineOf(word, facts)}`, { line: `${word} ${lineOf(word, facts)}` }]);
}
