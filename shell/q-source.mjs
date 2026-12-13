// A fact Q would keep from a person's file carries its source: the file's κ (BLAKE3 of its bytes), a character range
// [begin, stop) and the quote. Whether it is kept is Q's kernel's (the word q, request 6; HolospaceQ::qFactJudge, with
// four theorems in HolospaceQProofs): kept only if it names a source, the source is the one it was recorded against, the
// range lies inside it and the quote is that range's text exactly. Otherwise it is held, with one reason from a closed
// list, for the person to confirm or discard. A kept fact is "found in source", never "verified": the check catches
// invented text, not a wrong reading of a real sentence.
//
// This file only adapts: it reads the range from the source and passes the bytes; the kernel compares and decides.
import { labelOf } from "./store.mjs";

const enc = new TextEncoder();
export const REASONS = Object.freeze(["found_in_source", "no_source", "range_outside_source", "quote_not_found"]);
export const FOUND = "found in source";
const MOST = 1024; // the agent kernel's longest request
const NONE = "0".repeat(64);
const hexOf = (kappa) => (/^blake3:[0-9a-f]{64}$/.test(String(kappa ?? "")) ? kappa.slice(7) : NONE);

/** The κ a source is named by: BLAKE3 of its bytes as stored. */
export const sourceKappa = (source) => labelOf(typeof source === "string" ? enc.encode(source) : source);

/**
 * Asks Q's kernel whether to keep a fact. `source` is the file's text as it is now; `recorded` the κ the fact names
 * (null when it names none); `begin` and `stop` count characters (code points). Gives { kept, reason, label, ... }.
 */
export async function judgeFact(kernels, { source, recorded, begin, stop, quote }) {
  const chars = Array.from(String(source ?? ""));
  const text = begin <= stop && stop <= chars.length ? chars.slice(begin, stop).join("") : "";
  const q = String(quote ?? "");
  const head = `6 ${begin} ${stop} ${chars.length} ${enc.encode(q).length}\n`;
  const request = head + hexOf(recorded) + hexOf(sourceKappa(String(source ?? ""))) + q + text;
  if (enc.encode(`q ${request}`).length > MOST) throw new Error(`a fact's quote and its range fit ${MOST} bytes with their source: split it`);
  const answer = await kernels.q.decide(request);
  const [n, reason] = answer.trim().split(" ");
  if (!REASONS.includes(reason) || REASONS.indexOf(reason) !== Number(n)) throw new Error(`Q's kernel refused the fact: ${answer.trim()}`);
  const kept = reason === REASONS[0];
  return { kept, reason, label: kept ? FOUND : null, source: recorded ?? null, begin, stop, quote: q };
}

/** What Q shows when asked why it thinks something: the quote, the file and where in it. */
export const whyFact = (fact, name) => fact.kept
  ? `“${fact.quote}” — ${name}, characters ${fact.begin}–${fact.stop} (${FOUND})`
  : `Held (${fact.reason.replaceAll("_", " ")}): “${fact.quote}” — ${name}`;
