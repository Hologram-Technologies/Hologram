// Verified speculation (docs/CURSOR-PARITY.md 2.10; HK-38 claim): several candidate edits, each checked in its own
// scratch tree, and only a candidate whose own passing verdict names exactly the tree that is shown is badged
// verified. Best-of-n: verified first, then the model's order.
//
// A scratch tree is the branch's files with the candidate's written over them (copy on write: an unchanged file is
// the same bytes, so the same κ). Each tree is named by its κ (agent-branch.mjs treeLabelOf), and a verdict is kept
// with the κ it was made on; the claim word compares the two. Two candidates that make the same tree are checked
// once. `check(files)` runs prism-code's check on a tree (Map path -> bytes) and gives { ok, toolchain, report }; it
// is the caller's (a holospace project per tree, or a worker of the toolchain host), so candidates run side by side.
import { askAll } from "./agent-kernel.mjs";
import { filesOf, treeLabelOf } from "./agent-branch.mjs";

const enc = new TextEncoder();

/**
 * `candidates`: [{ id, files: { path: text }, note? }], in the model's order. `pinned`: the pinned toolchain's label.
 * Gives [{ id, tree, verdict: { tree, ok, toolchain } | null, claim: "verified" | "unverified" | "failed", report }],
 * best first.
 */
export async function speculate({ kernels, branch, root = "/workspace", candidates, check, pinned, most = 4 }) {
  const base = filesOf(branch.vfs, root);
  const trees = candidates.slice(0, most).map((c) => {
    const files = new Map(base);
    for (const [path, text] of Object.entries(c.files ?? {})) files.set(path.replace(/^\/+/, ""), typeof text === "string" ? enc.encode(text) : text);
    return { id: c.id, files, tree: treeLabelOf(files).label };
  });
  // One check per distinct tree, all at once.
  const verdicts = new Map();
  await Promise.all([...new Map(trees.map((t) => [t.tree, t])).values()].map(async (t) => {
    let out;
    try { out = await check(t.files); } catch (error) { out = { ok: false, toolchain: null, report: { error: String(error?.message ?? error) } }; }
    verdicts.set(t.tree, { tree: t.tree, ok: out.ok === true, toolchain: out.toolchain ?? null, scope: out.scope ?? "whole", report: out.report ?? null });
  }));
  const claims = await askAll(kernels, trees.map((t) => {
    const v = verdicts.get(t.tree) ?? null;
    return ["claim", { verdict: v === null ? "none" : v.ok ? "passed" : "failed", tree: v?.tree === t.tree ? "same" : "other", toolchain: v?.toolchain === pinned ? "pinned" : "other", scope: v?.scope === "whole" ? "whole" : "partial" }];
  }));
  const rank = { verified: 0, unverified: 1, failed: 2 };
  return trees.map((t, i) => ({ id: t.id, tree: t.tree, verdict: verdicts.get(t.tree) ?? null, claim: claims[i], report: verdicts.get(t.tree)?.report ?? null, order: i }))
    .sort((a, b) => (rank[a.claim] ?? 3) - (rank[b.claim] ?? 3) || a.order - b.order)
    .map(({ order, ...r }) => r);
}

/** The claim for one shown tree and a verdict that came with it (a badge in the UI). */
export const claimOf = async (kernels, { shown, verdict, pinned }) => (await askAll(kernels, [["claim", {
  verdict: !verdict ? "none" : verdict.ok ? "passed" : "failed", tree: verdict?.tree === shown ? "same" : "other",
  toolchain: verdict?.toolchain === pinned ? "pinned" : "other", scope: (verdict?.scope ?? "whole") === "whole" ? "whole" : "partial",
}]]))[0];
