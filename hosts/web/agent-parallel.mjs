// Parallel agents and best-of-n (docs/CURSOR-PARITY.md 2.11): several agent loops in one tab at once, each on a
// branch of its own over the same live tree (opening one is a snapshot of the live tree's κ listing: unchanged files
// are the same bytes), none touching the live tree; then, with a judge, the branches ranked by the claim word
// (agent-speculate.mjs), verified first. The person keeps one by promoting it; the others are left as branches.
import { openBranch, filesOf } from "./agent-branch.mjs";
import { speculate } from "./agent-speculate.mjs";

const dec = new TextDecoder();

/**
 * `runs`: [{ name, model }] (a session name each; the model grant each agent uses). `session({ name, model, branch })`
 * makes an agent session (agent-session.mjs) on that branch. Runs `goal` in every session at once. With `check` and
 * `pinned`, ranks the branches by their own verdicts (best-of-n). Gives [{ name, model, branch, result, changed,
 * claim? }], best first when judged, else in the order given.
 */
export async function runParallel({ kernels, store, live, root = "/workspace", runs, session, goal, options = {}, check = null, pinned = null }) {
  const opened = await Promise.all(runs.map(async (r) => {
    const branch = await openBranch({ kernels, store, live, session: r.name, root });
    return { ...r, branch, agent: session({ ...r, branch }) };
  }));
  const results = await Promise.all(opened.map(async (o) => {
    let result;
    try { result = await o.agent.run(goal, options); } catch (error) { result = { error: error?.code ?? "failed", message: String(error?.message ?? error) }; }
    return { name: o.name, model: o.model, branch: o.branch, result, changed: o.branch.diff().map((d) => d.path) };
  }));
  if (!check) return results;
  // Best-of-n: each branch's changed files as a candidate over the live tree, judged by its own verdict.
  const base = await openBranch({ kernels, store, live, session: `judge-${runs.length}`, root });
  const candidates = results.map((r) => {
    const files = filesOf(r.branch.vfs, root);
    return { id: r.name, files: Object.fromEntries(r.changed.filter((p) => files.has(p)).map((p) => [p, dec.decode(files.get(p))])) };
  });
  const ranked = await speculate({ kernels, branch: base, root, candidates, check, pinned, most: candidates.length });
  return ranked.map((j) => ({ ...results.find((r) => r.name === j.id), claim: j.claim, tree: j.tree }));
}
