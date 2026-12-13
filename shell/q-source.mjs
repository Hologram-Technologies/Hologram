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
export const REASONS = Object.freeze(["found_in_source", "no_source", "range_outside_source", "quote_not_found", "source_changed"]);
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

// ---------------------------------------------------------------- the fact book, in Q's store
// Q's facts from files are one κ-addressed object in the person's store (hologram/q-factbook/1), its head a tag the
// store moves only by compare-and-set. Kept facts are those the kernel answered found_in_source, or that the person
// confirmed; held facts keep their reason until the person keeps or discards them. Nothing is dropped silently.
export const BOOK_SCHEMA = "hologram/q-factbook/1";
const dec = new TextDecoder();
const ordered = (v) => (Array.isArray(v) ? v.map(ordered) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, ordered(v[k])])) : v);
const idOf = (f) => labelOf(enc.encode(JSON.stringify(ordered({ name: f.name, source: f.source, begin: f.begin, stop: f.stop, quote: f.quote }))));

export function factBook(store, { repository = "q/facts-from-files", tag = "book" } = {}) {
  const read = async () => {
    const head = await store.getTag(repository, tag);
    if (!head) return { head: null, book: { schema: BOOK_SCHEMA, kept: [], held: [] } };
    const book = JSON.parse(dec.decode(await store.getBlob(head)));
    if (book?.schema !== BOOK_SCHEMA) throw new Error("Q's fact book is not one");
    return { head, book };
  };
  // One change at a time, each against the head it read: a change made elsewhere in between is read again, not lost.
  let turn = Promise.resolve();
  const change = (edit) => (turn = turn.then(async () => {
    for (let tries = 0; tries < 4; tries++) {
      const { head, book } = await read();
      const out = await edit(book);
      const bytes = enc.encode(JSON.stringify(ordered(book)));
      const { label } = await store.putBlob(bytes);
      try { await store.setTag(repository, tag, label, { expect: head }); return out; } catch (e) { if (!/ is .*, not /.test(String(e?.message ?? e))) throw e; }
    }
    throw new Error("Q's fact book kept changing under this write");
  }));
  const place = (book, f) => {
    book.kept = book.kept.filter((x) => x.id !== f.id);
    book.held = book.held.filter((x) => x.id !== f.id);
    (f.kept ? book.kept : book.held).push(f);
  };

  return {
    read: async () => (await read()).book,
    /** Judges a fact from a file by Q's kernel and keeps it, or holds it with its reason. */
    add: (kernels, { name, source, recorded, begin, stop, quote }) => change(async (book) => {
      const r = await judgeFact(kernels, { source, recorded, begin, stop, quote });
      const f = { ...r, name: String(name), source: recorded ?? null, by: "kernel" };
      f.id = idOf(f);
      place(book, f);
      return f;
    }),
    /** A file was read again: each fact kept from it is judged against its text as it is now; a changed file holds them. */
    recheck: (kernels, name, source) => change(async (book) => {
      const moved = [];
      for (const f of book.kept.filter((x) => x.name === name && x.by === "kernel")) {
        const r = await judgeFact(kernels, { source, recorded: f.source, begin: f.begin, stop: f.stop, quote: f.quote });
        if (!r.kept) { place(book, { ...f, kept: false, reason: r.reason, label: null }); moved.push(f.id); }
      }
      return moved;
    }),
    /** The person keeps a held fact: it is kept as theirs, never as found in source. */
    keep: (id) => change(async (book) => {
      const f = book.held.find((x) => x.id === id);
      if (!f) return null;
      place(book, { ...f, kept: true, by: "person", label: null });
      return f;
    }),
    discard: (id) => change(async (book) => { const n = book.held.length; book.held = book.held.filter((x) => x.id !== id); return n !== book.held.length; }),
  };
}

/**
 * The kept fact a "why do you think X?" is about: the one whose quote shares the most words with X (at least two, or
 * one when X has only one), or null. Finding it is a search, not a decision: whether the fact is kept was the kernel's.
 */
export function factAbout(book, question) {
  const words = (t) => new Set(String(t).toLowerCase().normalize("NFC").split(/[\s\p{P}]+/u).filter((w) => w.length > 1));
  const q = words(question);
  let best = null, score = 0;
  for (const f of book.kept) {
    const n = [...words(f.quote)].filter((w) => q.has(w)).length;
    if (n > score) { best = f; score = n; }
  }
  return score >= Math.min(2, q.size) && score > 0 ? best : null;
}
