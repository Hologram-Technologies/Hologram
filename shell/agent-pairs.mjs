// Words paired with a Browser action, with no model. Short command words (at most 6 words, no question mark) that
// match no phrase in the person's own chat while the Browser is in front, followed within 2 minutes by the person's
// own open of a page from the address bar, are noted. When the same words are followed twice by the person's own open
// of the same host, they are paired with that page: from then on the words open it. Words a model answered with tools
// are never noted, since the open may follow from what Q did; nor are a helper's or another device's (agent-phrases.mjs
// withoutPhrases). The person is the origin of both halves, so a pair is saved as the kernel's remember word answers
// for the person (HK-62); nothing is paired from a page's text, a model's reply or another device.
//
// A note keeps only the BLAKE3 label of the words and the host, not the words. A pair keeps its words, since it must
// match and show them; those words stay in the record after the pairing ends, as they do in the chat's transcript.
//
// The record only grows: every event is a blob named by its BLAKE3 label, each naming the one before, and one tag in
// the store's registry (holospace/pairs, tag person) names the newest. Each write is conditional on the tag still
// naming the event it follows, so two windows never drop each other's events; on a conflict the record is read again
// and the event appended after the other. Every CHECK events a checkpoint holds the live pairs and the note counts,
// and reading stops at the newest checkpoint, so a long record is read in bounded time and loses nothing.
//
// A pairing ends by a later event, never by deleting one: after two failed uses in a row, or when the person removes
// it. A use fails when the action fails, or when within 30 seconds of it the person opens, themselves, the page they
// were on before it or another page on the pair's host (it was not what they wanted). Any other open is ordinary
// browsing and leaves the use counted.
//
// Limits: a pair keeps its words plainly, for as long as the record lasts. A note's label of six or fewer words can be
// guessed for common words by someone who tries; it hides them only from a casual read. Words said while a model is
// still working, followed by the person's own open before the model acts, are noted; two such are needed for a pair. A pair passes agent-phrases.mjs's checks as a taught phrase does, so it can only open, read or
// snapshot, and an open still goes through the person's grants and browser-act at every use.
import { ask } from "./agent-kernel.mjs";
import { exactOf, phraseRecord } from "./agent-phrases.mjs";
import { labelOf } from "./store.mjs";

export const PAIRS_SCHEMA = "hologram.pairs/1";
export const PAIRS_REPOSITORY = "holospace/pairs";
const enc = new TextEncoder();
const dec = new TextDecoder();
const FAILS = 2; // failed uses in a row that end a pairing
const TIMES = 2; // the person's own opens of one host after the same words that make a pair
const WORDS_MOST = 6;
const UNWANTED = 30000; // the person's own open this soon after a use counts the use as failed
const TRIES = 8; // conditional writes tried before giving up

const keyOf = (action) => { try { return action.verb === "open" ? `open ${new URL(action.url).host}` : action.verb; } catch { return null; } };
const noteOf = (words, key) => `${labelOf(enc.encode(words))} ${key}`;

/**
 * The pairs of one person, kept in `store` under `tag`. `kernels` answer the remember word.
 * Gives { load, records, missed, acted, personDid, used, remove, events }.
 */
export function openPairs({ store, kernels, tag = "person", now = Date.now, within = 120000, check = 500, where = () => null }) {
  let events = null; // from the newest checkpoint (or the first event), oldest first
  let head = null;
  let pending = null; // { words, at }: the person's last command words that matched no phrase
  let lastUse = null; // { words, at, from }: the last pair used with success, and the page in front before it
  let before = null; // the page in front when the words were said
  let writing = Promise.resolve();

  async function load() {
    if (events) return events;
    const chain = [];
    let label = await store.getTag(PAIRS_REPOSITORY, tag);
    head = label ?? null;
    while (label) {
      let event;
      try { event = JSON.parse(dec.decode(await store.getBlob(label))); } catch { break; }
      if (event?.schema !== PAIRS_SCHEMA) break;
      chain.push(event);
      if (event.kind === "checkpoint") break;
      label = event.prev;
    }
    events = chain.reverse();
    return events;
  }

  // The state the events give: the live pairs and, per words-and-host, the notes since a pairing of those words ended.
  function stateOf(list) {
    const live = new Map();
    const notes = new Map();
    for (const e of list) {
      if (e.kind === "checkpoint") {
        for (const p of e.live ?? []) live.set(p.words, { ...p });
        for (const [k, n] of Object.entries(e.notes ?? {})) notes.set(k, n);
      } else if (e.kind === "note") notes.set(e.note, (notes.get(e.note) ?? 0) + 1);
      else if (e.kind === "pair") live.set(e.words, { kind: "phrase", words: e.words, action: e.action, paired: true, uses: 0, fails: 0 });
      else if (e.kind === "end") {
        live.delete(e.words);
        const words = labelOf(enc.encode(e.words));
        for (const k of [...notes.keys()]) if (k.startsWith(`${words} `)) notes.delete(k);
      } else if (e.kind === "use" && live.has(e.words)) {
        // The person opening a page soon after a use undoes that use's success: it counts as failed in its place.
        const r = live.get(e.words);
        if (e.ok) { r.uses += 1; r.before = r.fails; r.fails = 0; } else if (e.by === "person") { r.fails = (r.before ?? 0) + 1; r.before = r.fails; } else { r.uses += 1; r.fails += 1; }
      }
    }
    return { live, notes };
  }

  async function put(event) {
    const full = { schema: PAIRS_SCHEMA, prev: head, at: now(), ...event };
    const { label } = await store.putBlob(enc.encode(JSON.stringify(full)));
    await store.setTag(PAIRS_REPOSITORY, tag, label, { expect: head });
    head = label;
    events.push(full);
    return { ...full, label };
  }

  // The event is written once: a conflict before its write lands reads again and appends it after the other window's;
  // once it has landed, only the checkpoint is tried again, recomputed from the newest head, so no event is ever doubled.
  const append = (event) => (writing = writing.then(async () => {
    let done;
    for (let tries = 0; ; tries += 1) {
      await load();
      try { done = await put(event); break; } catch (error) {
        if (error?.code !== "store.conflict" || tries + 1 >= TRIES) throw error;
        events = null; // another window wrote first: read again and append after it
      }
    }
    await checkpoint();
    return done;
  }));

  // A checkpoint when CHECK events follow the last one. If it cannot be written now, the next event tries again.
  async function checkpoint() {
    for (let tries = 0; tries < TRIES; tries += 1) {
      await load();
      if (events.length < check) return;
      try {
        const { live, notes } = stateOf(events);
        await put({ kind: "checkpoint", live: [...live.values()], notes: Object.fromEntries(notes) });
        events = events.slice(-1);
        return;
      } catch (error) {
        if (error?.code !== "store.conflict") return;
        events = null;
      }
    }
  }

  /** The live pairs, as phrase records, each with its uses so far. */
  async function records() { return [...stateOf(await load()).live.values()]; }

  /** The person's words that matched no phrase while the Browser was in front: noted only if they are a short command. */
  function missed(words) {
    const exact = exactOf(words);
    const command = exact && !String(words ?? "").includes("?") && exact.split(" ").length <= WORDS_MOST && !/^[a-z][a-z0-9+.-]*:/.test(exact);
    pending = command ? { words: exact, at: now() } : null;
  }

  /** A model answered with tools, or a phrase ran: the person's next open is not paired with the words before. */
  function acted() { pending = null; before = where(); }

  /**
   * The person's own action in the Browser ({ verb: "open", url }). Soon after a pair's use, it counts that use as
   * failed. After noted words it is noted; the same words followed TIMES times by an open of the same host make a
   * pair. Gives the event ({ kind: "note" | "pair" | "use" }) or null.
   */
  async function personDid(action) {
    const miss = pending;
    pending = null;
    const use = lastUse;
    lastUse = null;
    if (!miss) return use && now() - use.at <= UNWANTED && await undid(use, action) ? used(use.words, false, { by: "person" }) : null;
    if (now() - miss.at > within) return null;
    let record;
    try { record = phraseRecord(miss.words, action); } catch { return null; }
    const key = keyOf(record.action);
    if (!key) return null;
    const { live, notes } = stateOf(await load());
    if (live.has(record.words)) return null;
    const note = noteOf(record.words, key);
    if ((notes.get(note) ?? 0) + 1 < TIMES) return append({ kind: "note", note, origin: "person" });
    if ((await ask(kernels, "remember", { principal: "person", consent: "none", tainted: "no" })) !== "save") return null;
    return append({ kind: "pair", words: record.words, action: record.action, origin: "person" });
  }

  // The person's open soon after a use undoes it only when it goes back to the page in front before the use, or to
  // another page on the pair's own host. Opening anything else soon after is ordinary browsing; the use stays counted.
  async function undid(use, action) {
    const hostOf = (u) => { try { return new URL(u).host; } catch { return null; } };
    const to = action?.verb === "open" ? action.url : null;
    if (!to) return false;
    const pair = stateOf(await load()).live.get(use.words);
    if (use.from && to === use.from) return true;
    if (use.from && hostOf(to) && hostOf(to) === hostOf(use.from) && hostOf(to) !== hostOf(pair?.action?.url)) return true;
    return Boolean(pair?.action?.url) && hostOf(to) === hostOf(pair.action.url) && to !== pair.action.url;
  }

  /** A pair was used: kept while it works, ended after FAILS failures in a row. */
  async function used(words, ok, { by = "tool" } = {}) {
    const exact = exactOf(words);
    if (!stateOf(await load()).live.has(exact)) return null;
    lastUse = ok ? { words: exact, at: now(), from: before } : null;
    before = null;
    const event = await append({ kind: "use", words: exact, ok: ok === true, ...(ok ? {} : { by }) });
    const r = stateOf(await load()).live.get(exact);
    if (r && r.fails >= FAILS) return append({ kind: "end", words: exact, reason: "failed" });
    return event;
  }

  /** The person removes a pair (Remove, or Undo on the status line). */
  async function remove(words) {
    const exact = exactOf(words);
    if (!stateOf(await load()).live.has(exact)) return null;
    return append({ kind: "end", words: exact, reason: "person" });
  }

  return { load, records, missed, acted, personDid, used, remove, events: async () => (await load()).slice() };
}
