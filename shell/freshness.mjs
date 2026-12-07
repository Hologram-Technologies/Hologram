// How fresh what a page shows is, and what it may honestly say about it.
//
// The rule is the one VerdantUI's observer uses for knowledge it has fetched (observerChronology.ts,
// computeKnowledgeFreshnessQ10), carried over as it is: freshness is a whole number from 0 to 1024 that falls with
// the age of the last answer, measured against how long that kind of source usually stays the same. It reads 512
// exactly when the answer is as old as that span, and never reaches zero: an old answer is still an answer.
//
// What a page says comes from two facts only: how the last asking ended, and how old the answer shown is. A source
// that did not answer is never shown as current: the page says it could not be reached and how old what it shows is.

/** Freshness of an answer `age` old, for a source whose answers stay good for `span` (same unit): 0..1024. */
export function freshness(age, span) {
  if (!(span > 0) || !(age >= 0)) return 0;
  const r = age / span;
  return Math.round(r <= 1 ? 1024 - r * 512 : Math.max(64, 512 - Math.min(1, (r - 1) / 2) * 448));
}

/** fresh at 768 and over, current at 512 and over, else stale. */
export const freshnessState = (q) => q >= 768 ? "fresh" : q >= 512 ? "current" : "stale";

/** How long a source's answers usually stay the same, in milliseconds: a minute for one that carries posts as of now, a day for the rest. */
export const spanOf = (source) => source?.live ? 60000 : 86400000;

const span = (ms) => ms < 45000 ? "just now" : ms < 3600000 ? `${Math.max(1, Math.round(ms / 60000))} min ago` : ms < 86400000 ? `${Math.round(ms / 3600000)} h ago` : `${Math.round(ms / 86400000)} d ago`;

/** The longest a source is left alone after it did not answer. */
export const HOLD_MAXIMUM = 900000;
/**
 * How long to leave a source alone after `failures` askings in a row went unanswered: its span, doubled for each
 * failure after the first, never over HOLD_MAXIMUM, and moved up to a quarter either way by chance so that pages do
 * not all ask again at once (the rule VerdantUI's transport uses for a gateway that did not answer). A tab is not
 * told why a source on another origin failed, nor shown its Retry-After, so the count of failures is all it goes by.
 */
export function holdAfter(failures, span = 60000, random = Math.random) {
  if (!(failures > 0) || !(span > 0)) return 0;
  return Math.round(Math.min(HOLD_MAXIMUM, span * 2 ** Math.min(failures - 1, 16)) * (0.75 + random() * 0.5));
}

/**
 * What a part of a page says of itself, in plain words. `seen` is what is known of its source:
 * { answered, changed, failed, due } as times in milliseconds (or null): when the answer shown arrived, when an answer
 * last differed from the one before it, when an asking last went unanswered after that, and when it is next asked.
 */
export function standing(seen, now, source = null) {
  if (!seen || seen.answered === null || seen.answered === undefined) return { state: "unknown", text: "" };
  const age = Math.max(0, now - seen.answered);
  const q = freshness(age, spanOf(source));
  if (seen.failed !== null && seen.failed !== undefined && seen.failed > seen.answered) return { state: "unknown", q, text: `Not reached ${span(Math.max(0, now - seen.failed))}; showing what answered ${span(age)}${seen.due > now + 90000 ? `; asking again in ${Math.round((seen.due - now) / 60000)} min` : ""}` };
  if (seen.changed !== null && seen.changed !== undefined && seen.changed === seen.answered && seen.first !== seen.answered) return { state: freshnessState(q), q, text: `New ${span(age)}` };
  return { state: freshnessState(q), q, text: seen.first === seen.answered ? `Answered ${span(age)}` : `Checked ${span(age)}, unchanged` };
}
