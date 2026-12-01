// The memo (docs/CURSOR-PARITY.md 1.13, HK-37): a step's result kept under the κ of all its inputs, and reused only
// when the agent kernel's memo word says so.
//
// A key is the κ of the canonical record { step, inputs } (inputs: the κ of the pack, the model or its weights, the
// tool and its code, the tree, the toolchain; whatever the step reads). Entries live in memory, least recently used
// first out, and may also be taken from another of the person's devices or a peer, marked as such: the word decides
// whether such an entry may be used as it is. A verify is never reused and a step with effects always runs: the word
// answers compute for both, so `run` calls `compute` for them every time.
import { ask } from "./agent-kernel.mjs";
import { kappaOf } from "./agent-context.mjs";

export const STEPS = Object.freeze(["pure", "suggestion", "verify", "effect"]);

export function createMemo({ kernels, max = 1024 } = {}) {
  const entries = new Map(); // key -> { value, source, signed, rederived }
  const touch = (key, entry) => { entries.delete(key); entries.set(key, entry); while (entries.size > max) entries.delete(entries.keys().next().value); };
  const stats = { hits: 0, misses: 0, refused: 0 };

  const keyOf = (step, inputs) => kappaOf({ step, inputs });

  /** The kept value for (step, inputs) when the memo word answers reuse; otherwise undefined. */
  async function get(step, inputs) {
    const key = keyOf(step, inputs);
    const entry = entries.get(key);
    if (entry === undefined) { stats.misses += 1; return undefined; }
    const answer = await ask(kernels, "memo", { inputs: entry.key === key ? "match" : "differ", step, source: entry.source, signed: entry.signed ? "yes" : "no", rederived: entry.rederived ? "yes" : "no" });
    if (answer !== "reuse") { stats.refused += 1; return undefined; }
    stats.hits += 1;
    touch(key, entry);
    return entry.value;
  }

  /** Keeps `value` for (step, inputs). `source` is "own", "device" or "peer"; `signed` and `rederived` say what is known of it. */
  function put(step, inputs, value, { source = "own", signed = false, rederived = false } = {}) {
    const key = keyOf(step, inputs);
    touch(key, { key, value, source, signed, rederived });
    return key;
  }

  /** The kept result when the word allows it, else `compute()`, kept for next time (a verify or an effect is not kept). */
  async function run(step, inputs, compute) {
    if (!STEPS.includes(step)) throw Object.assign(new Error(`${JSON.stringify(step)} is not a step`), { code: "agent.memo" });
    const kept = await get(step, inputs);
    if (kept !== undefined) return kept;
    const value = await compute();
    if (step === "pure" || step === "suggestion") put(step, inputs, value);
    return value;
  }

  /** This tab's own pure entries, as another of the person's devices may take them (3.10): [{ key, value }]. */
  const own = () => [...entries.values()].filter((e) => e.source === "own").map((e) => ({ key: e.key, value: e.value }));
  /** Keeps an entry another device or a peer kept under `key`, marked as such; the memo word decides each use. */
  function take(key, value, { source, signed }) { touch(key, { key, value, source, signed, rederived: false }); }

  return Object.freeze({ keyOf, get, put, run, own, take, stats: () => ({ ...stats, size: entries.size }) });
}
