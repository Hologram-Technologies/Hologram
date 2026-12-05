// Q's scoreboard (docs/Q-HARNESS.md, feature 2): "self-improving" measured, not claimed. Hermes Agent keeps usage
// counts for its skills but has no measure of whether one makes a task better; here a fixed task is run again with
// and without the skills Q learned, and each run's time, model calls, tool calls and checks passed are kept as one
// record in the store, named by its κ, under the κ of the task. The rows are the evidence; nothing here judges them.
import { canonical } from "./agent-context.mjs";

const enc = new TextEncoder();
const dec = new TextDecoder();
const REPOSITORY = "q/scoreboard";
const CHECKS = new Set(["prism.check", "prism.build", "lexlean_check", "prism.verify"]);

/** What one run cost and achieved: { ms, modelCalls, toolCalls, checksPassed, answered, gates (times the person was asked) }. */
export function costOf(out, ms) {
  const calls = out.calls ?? [];
  return {
    ms: Math.round(ms),
    modelCalls: out.turns ?? 0,
    // Each step a skill ran is a tool call; the skill.run call that names them is not one more.
    toolCalls: calls.filter((c) => c.name !== "skill.run").length,
    checksPassed: calls.filter((c) => CHECKS.has(c.name) && c.answer === "ok" && c.result?.status === 0).length,
    answered: typeof out.answer === "string" && out.answer.length > 0,
    gates: out.gates ?? 0,
  };
}

/**
 * Held-out tasks run without and with a change, as the improve word (HK-93) takes them. Worse when any task passed
 * fewer checks or did not answer, or when the calls rose and none fell; better when every task passed as many checks
 * and, over the tasks, neither model calls nor tool calls rose and one fell; else the same (no clear gain: the person
 * decides). Model calls are the round trips the person waits on; the time is kept on each row but does not decide, as
 * it varies with the machine and the provider.
 */
export function verdictOf(rows) {
  if (!rows.length) return "none";
  if (rows.some((r) => r.with.checksPassed < r.without.checksPassed || (r.without.answered && !r.with.answered))) return "worse";
  const sum = (key, side) => rows.reduce((n, r) => n + r[side][key], 0);
  const model = sum("modelCalls", "with") - sum("modelCalls", "without"), tool = sum("toolCalls", "with") - sum("toolCalls", "without");
  if (model <= 0 && tool <= 0 && (model < 0 || tool < 0)) return "better";
  if (model >= 0 && tool >= 0 && (model > 0 || tool > 0)) return "worse";
  return "same";
}

/** Runs `goal` on `session` and gives its cost (costOf), measured from the request to the answer. */
export async function measure(session, goal, options = {}) {
  const t0 = performance.now();
  const out = await session.run(goal, options);
  return { out, cost: costOf(out, performance.now() - t0) };
}

/**
 * The scoreboard in `store`. `keep({ task, model, skills, cost })` keeps one row (skills: the names of the skills that
 * were on, [] for none) and gives its label; `rows(task)` gives every row kept for a task, oldest first;
 * `compare(task)` gives the latest row without skills and with, side by side.
 */
export function openScoreboard(store) {
  const taskTag = (task) => store.putBlob(enc.encode(canonical({ task }))).then((r) => r.label.slice(7, 23));
  async function keep({ task, model, skills = [], cost }) {
    const row = { schema: "q/score/1", task, model, skills: [...skills].sort(), cost, at: new Date().toISOString() };
    const { label } = await store.putBlob(enc.encode(canonical(row)));
    const tag = await taskTag(task);
    const head = await store.getTag(REPOSITORY, tag);
    const list = head ? JSON.parse(dec.decode(await store.getBlob(head))) : { rows: [] };
    const next = await store.putBlob(enc.encode(canonical({ rows: [...list.rows, label] })));
    await store.setTag(REPOSITORY, tag, next.label, { expect: head });
    return label;
  }
  async function rows(task) {
    const head = await store.getTag(REPOSITORY, await taskTag(task));
    if (!head) return [];
    const { rows: labels } = JSON.parse(dec.decode(await store.getBlob(head)));
    return Promise.all(labels.map(async (l) => ({ label: l, ...JSON.parse(dec.decode(await store.getBlob(l))) })));
  }
  async function compare(task) {
    const all = await rows(task);
    const without = all.filter((r) => r.skills.length === 0).at(-1) ?? null;
    const withSkills = all.filter((r) => r.skills.length > 0).at(-1) ?? null;
    return { task, without, with: withSkills };
  }
  return Object.freeze({ keep, rows, compare });
}
