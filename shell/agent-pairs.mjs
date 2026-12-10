// Words paired with a Browser action, with no model. Short command words (at most 6 words, no question mark) that
// match no phrase while the Browser is in front, followed within 2 minutes by the person's own open of a page from
// the address bar, are noted. When the same words are followed twice by the person's own open of the same host, they
// are paired with that page: from then on the words open it. Words a model answered with tools are never noted, since
// the open may follow from what Q did. The person is the origin of both halves, so a pair is saved as the kernel's
// remember word answers for the person (HK-62); nothing is paired from a page's text, a model's reply or another device.
//
// The record only grows: every event is a blob named by its BLAKE3 label, each naming the one before, and one tag in
// the store's registry (holospace/pairs, tag person) names the newest. A pairing ends by a later event, never by
// deleting one: after two failed uses in a row, or when the person removes it. A pair passes agent-phrases.mjs's
// checks as a taught phrase does, so it can only open, read or snapshot, and an open still goes through the person's
// grants and browser-act at every use.
import { ask } from "./agent-kernel.mjs";
import { exactOf, phraseRecord } from "./agent-phrases.mjs";

export const PAIRS_SCHEMA = "hologram.pairs/1";
export const PAIRS_REPOSITORY = "holospace/pairs";
const enc = new TextEncoder();
const dec = new TextDecoder();
const MOST = 20000; // events read back, newest first
const FAILS = 2; // failed uses in a row that end a pairing
const TIMES = 2; // the person's own opens of one host after the same words that make a pair
const WORDS_MOST = 6;

const keyOf = (action) => { try { return action.verb === "open" ? `open ${new URL(action.url).host}` : action.verb; } catch { return null; } };

/**
 * The pairs of one person, kept in `store` under `tag`. `kernels` answer the remember word.
 * Gives { load, records, missed, acted, personDid, used, remove, events }.
 */
export function openPairs({ store, kernels, tag = "person", now = Date.now, within = 120000 }) {
  let events = null; // oldest first
  let head = null;
  let pending = null; // { words, at }: the person's last command words that matched no phrase
  let writing = Promise.resolve();

  async function load() {
    if (events) return events;
    const chain = [];
    let label = await store.getTag(PAIRS_REPOSITORY, tag);
    head = label ?? null;
    while (label && chain.length < MOST) {
      let event;
      try { event = JSON.parse(dec.decode(await store.getBlob(label))); } catch { break; }
      if (event?.schema !== PAIRS_SCHEMA) break;
      chain.push(event);
      label = event.prev;
    }
    events = chain.reverse();
    return events;
  }

  const append = (event) => (writing = writing.then(async () => {
    await load();
    const full = { schema: PAIRS_SCHEMA, prev: head, at: now(), ...event };
    const { label } = await store.putBlob(enc.encode(JSON.stringify(full)));
    await store.setTag(PAIRS_REPOSITORY, tag, label);
    head = label;
    events.push(full);
    return { ...full, label };
  }));

  /** The live pairs, as phrase records, each with its uses so far. */
  async function records() {
    const live = new Map();
    for (const e of await load()) {
      if (e.kind === "pair") live.set(e.words, { kind: "phrase", words: e.words, action: e.action, paired: true, uses: 0, fails: 0 });
      else if (e.kind === "end") live.delete(e.words);
      else if (e.kind === "use" && live.has(e.words)) { const r = live.get(e.words); r.uses += 1; r.fails = e.ok ? 0 : r.fails + 1; }
    }
    return [...live.values()];
  }

  /** The person's words that matched no phrase while the Browser was in front: noted only if they are a short command. */
  function missed(words) {
    const exact = exactOf(words);
    const command = exact && !String(words ?? "").includes("?") && exact.split(" ").length <= WORDS_MOST && !/^[a-z][a-z0-9+.-]*:/.test(exact);
    pending = command ? { words: exact, at: now() } : null;
  }

  /** A model answered those words and Q used tools: the person's next open may follow from that, so it is not noted. */
  function acted() { pending = null; }

  /**
   * The person's own action in the Browser ({ verb: "open", url }). After noted words it is noted; the same words
   * followed TIMES times by an open of the same host make a pair. Gives the event ({ kind: "note" | "pair" }) or null.
   */
  async function personDid(action) {
    const miss = pending;
    pending = null;
    if (!miss || now() - miss.at > within) return null;
    let record;
    try { record = phraseRecord(miss.words, action); } catch { return null; }
    const key = keyOf(record.action);
    if (!key || (await records()).some((r) => r.words === record.words)) return null;
    // Notes of these words to this host since a pairing of them last ended.
    let seen = 0;
    for (const e of await load()) {
      if (e.words !== record.words) continue;
      if (e.kind === "end") seen = 0;
      else if (e.kind === "note" && keyOf(e.action) === key) seen += 1;
    }
    if (seen + 1 < TIMES) return append({ kind: "note", words: record.words, action: record.action, origin: "person" });
    if ((await ask(kernels, "remember", { principal: "person", consent: "none", tainted: "no" })) !== "save") return null;
    return append({ kind: "pair", words: record.words, action: record.action, origin: "person" });
  }

  /** A pair was used: kept while it works, ended after FAILS failures in a row. */
  async function used(words, ok) {
    const exact = exactOf(words);
    const r = (await records()).find((x) => x.words === exact);
    if (!r) return null;
    await append({ kind: "use", words: exact, ok: ok === true });
    if (!ok && r.fails + 1 >= FAILS) return append({ kind: "end", words: exact, reason: "failed" });
    return null;
  }

  /** The person removes a pair (Remove, or Undo on the status line). */
  async function remove(words) {
    const exact = exactOf(words);
    if (!(await records()).some((r) => r.words === exact)) return null;
    return append({ kind: "end", words: exact, reason: "person" });
  }

  return { load, records, missed, acted, personDid, used, remove, events: async () => (await load()).slice() };
}
