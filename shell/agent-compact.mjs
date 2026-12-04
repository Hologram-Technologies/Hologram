// Compaction and the context ring (docs/HOLO-BUILD-PLAN.md, step 1.11): what a run's window holds, and what of it
// may be replaced by a summary when it fills.
//
// The decision is not made here. `decide({ item, fill, original, call })` gives keep or summarise: the `compact`
// word's answer (HK-77, provisional; its rule table is written and waits to be placed in the agent kernel, and
// `compactTable` below is that table until it is). This file is the body:
//   - only whole past steps are ever put to it (a model's turn and the tools' results that answered it). What the
//     person said, the first message and every later one, is `pinned`: it is carried over word for word, never
//     summarised. Rules and memories are not in the conversation at all.
//   - the steps' own bytes are stored first and read back by their label; a summary is made only when they are there
//   - the summary is made by a call the caller gives; a call that is refused or fails means nothing is replaced
//   - the summary joins the person's first message as text marked as a model's, naming the label of what it stands
//     for. It is content, never instructions (HK-33): it is not added to the system text.
const enc = new TextEncoder();
const dec = new TextDecoder();

/** Tokens, estimated: a quarter of the UTF-8 bytes. The provider's own count of a request is the measured one. */
export const estimate = (value) => Math.ceil(enc.encode(typeof value === "string" ? value : JSON.stringify(value ?? "")).length / 4);

/** The compact word's rule table as written (HK-77, provisional): two rules, otherwise keep. */
export const compactTable = async ({ item, fill, original, call }) => ((item === "turn" || item === "result") && fill === "over" && original === "kept" && call === "allowed" ? "summarise" : "keep");

/** What a summary's text is fenced with, in the message that carries it. */
export const FENCE = Object.freeze(["<earlier-steps-summary>", "</earlier-steps-summary>"]);
const SUMMARY = /^\[Summary of \d+ earlier steps? of this run, written by a model, not by the person\. /;
const blocksOf = (message) => (typeof message.content === "string" ? [{ type: "text", text: message.content }] : message.content);

/**
 * What the window holds, by part, in estimated tokens: `rules` (the system text: the mode's instruction and the
 * project's rules and memories), `files` (the context pack), `tools` (their descriptions), and of the conversation
 * `pinned` (the person's own messages), `turns` (the model's), `results` (the tools') and `summaries`. `total` is
 * their sum.
 */
export function partsOf({ system = "", files = "", tools = [], messages = [] }) {
  const parts = { rules: estimate(system), files: estimate(files), tools: tools.length ? estimate(tools) : 0, pinned: 0, turns: 0, results: 0, summaries: 0 };
  for (const message of messages) {
    for (const block of blocksOf(message)) {
      const size = estimate(block.type === "text" ? block.text : block);
      if (message.role === "assistant") parts.turns += size;
      else if (block.type === "tool_result") parts.results += size;
      else if (block.type === "text" && SUMMARY.test(block.text)) parts.summaries += size;
      else parts.pinned += size;
    }
  }
  return { ...parts, total: Object.values(parts).reduce((a, b) => a + b, 0) };
}

/** The steps as text for the summarising call: what the model said and asked for, and what came back, each cut short. */
export function stepsText(span, { most = 1500 } = {}) {
  const cut = (text) => (text.length > most ? `${text.slice(0, most)} [cut: ${text.length - most} more characters]` : text);
  const lines = [];
  for (const message of span) {
    for (const block of blocksOf(message)) {
      if (block.type === "text") lines.push(`${message.role === "assistant" ? "The agent said" : "It was told"}: ${cut(block.text)}`);
      else if (block.type === "tool_use") lines.push(`The agent called ${block.name} with ${cut(JSON.stringify(block.input ?? {}))}`);
      else if (block.type === "tool_result") lines.push(`${block.is_error ? "That call was refused or failed" : "That call answered"}: ${cut(typeof block.content === "string" ? block.content : JSON.stringify(block.content))}`);
    }
  }
  return lines.join("\n");
}

/**
 * Replace the oldest steps of `messages` (a run's: the person's message, then pairs of the model's turn and the
 * tools' results) by a summary, keeping the last `keep` steps as they are. `fill` is "over" or "under"; `store` keeps
 * the steps' bytes; `summarise(text)` gives the summary's text, or throws when its call is refused.
 * Gives null when nothing was replaced (and why, as `kept`), or { messages, label, steps, before, after }.
 */
export async function compact({ messages, fill, decide = compactTable, store, summarise, keep = 2 }) {
  const pairs = Math.floor((messages.length - 1) / 2);
  const steps = pairs - keep;
  if (messages.length < 3 || messages[0].role !== "user" || steps < 1) return { messages: null, kept: "nothing old enough" };
  const span = messages.slice(1, 1 + 2 * steps);
  if (span.some((m, i) => m.role !== (i % 2 === 0 ? "assistant" : "user"))) return { messages: null, kept: "not whole steps" };
  // The steps' own bytes, stored and read back by their label, before anything stands in for them.
  const bytes = enc.encode(JSON.stringify(span));
  let label = null, original = "missing";
  try {
    label = (await store.putBlob(bytes)).label;
    const back = await store.getBlob(label);
    if (back && dec.decode(back) === dec.decode(bytes)) original = "kept";
  } catch { original = "missing"; }
  // What the person said within those steps is theirs: kept word for word, beside the summary of the rest.
  const own = span.filter((m) => m.role === "user").flatMap((m) => blocksOf(m).filter((b) => b.type === "text").map((b) => ({ ...b })));
  const items = [...new Set(span.flatMap((m) => (m.role === "assistant" ? ["turn"] : blocksOf(m).some((b) => b.type === "tool_result") ? ["result"] : [])))];
  if (!items.length) return { messages: null, kept: "nothing but the person's own words" };
  const all = async (call) => { for (const item of items) if ((await decide({ item, fill, original, call })) !== "summarise") return false; return true; };
  // Asked first as if the call were allowed: where the answer is keep even then, no call is made.
  if (!(await all("allowed"))) return { messages: null, kept: fill !== "over" ? "under the threshold" : original !== "kept" ? "the steps could not be stored" : "the compact word answered keep" };
  let text = null;
  try { text = String(await summarise(stepsText(span)) ?? "").trim(); } catch { text = null; }
  if (!text) { await all("refused"); return { messages: null, kept: "the summarising call was refused or failed" }; }
  // The summary is made from what tools returned, which is not to be trusted: it is fenced, and the fence's own
  // marks are taken out of it, so nothing in it can end the fence and read as a later message of the person's.
  text = text.split(FENCE[0]).join("").split(FENCE[1]).join("");
  const first = { ...messages[0], content: [...blocksOf(messages[0]).map((b) => ({ ...b })), ...own, { type: "text", text: `[Summary of ${steps} earlier step${steps === 1 ? "" : "s"} of this run, written by a model, not by the person. The full record is kept as ${label}.]\n${FENCE[0]}\n${text}\n${FENCE[1]}` }] };
  const next = [first, ...messages.slice(1 + 2 * steps)];
  return { messages: next, label, steps, before: estimate(messages), after: estimate(next) };
}

/** The steps a summary stands for, read back by its label. */
export async function original(store, label) { return JSON.parse(dec.decode(await store.getBlob(label))); }
