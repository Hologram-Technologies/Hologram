// The review agent (docs/CURSOR-PARITY.md 3.4, Bugbot's role; HK-36 review, HK-27 tool, HK-29 apply): a branch reviewed
// by an agent that can only read. Each finding is a comment, a κ object naming the reviewed tree by its κ, kept in the
// store; a fix it proposes is a branch of its own, made from the reviewed one, which the person may promote or drop.
// The branch under review is never changed by its review, and nothing reaches the live tree.
import { ask, settle } from "./agent-kernel.mjs";
import { canonical } from "./agent-context.mjs";
import { openBranch, filesOf, treeLabelOf } from "./agent-branch.mjs";

export const COMMENT_SCHEMA = "holospace/review-comment/1";
const enc = new TextEncoder();
const refuse = (code, message, extra = {}) => { throw Object.assign(new Error(message), { code, ...extra }); };

const BRIEF = `Review the changes on this branch for bugs. Read what you need with the tools (they only read). Reply with JSON only:
{"findings": [{"path": "<file>", "line": <1-based line>, "severity": "bug" | "risk" | "nit", "message": "<what is wrong and why>", "fix": "<the whole corrected file, or omit>"}]}
An empty list when there is nothing to report.`;

/** The findings in a model's answer, or [] when it holds none; anything not shaped as a finding is left out. */
export function findingsOf(answer) {
  const text = String(answer ?? "").trim().replace(/^```(?:json)?\n?|\n?```$/g, "");
  let parsed; try { parsed = JSON.parse(text); } catch { return []; }
  return (Array.isArray(parsed?.findings) ? parsed.findings : []).filter((f) => typeof f?.path === "string" && typeof f?.message === "string")
    .map((f) => ({ path: f.path, line: Number.isSafeInteger(f.line) ? f.line : null, severity: ["bug", "risk", "nit"].includes(f.severity) ? f.severity : "risk", message: f.message.slice(0, 2000), ...(typeof f.fix === "string" ? { fix: f.fix } : {}) }));
}

/**
 * Review `branch` (agent-branch.mjs) with `session` (an agent session on that branch, agent-session.mjs), in review
 * mode (read only). Gives { tree, comments: [{ label, finding }], fixes: [{ finding, branch }] }: `tree` is the
 * reviewed tree's κ, each comment is kept in `store` by its label, each fix is a new branch opened over the reviewed
 * one (session name `fixOf(i)`), its file written through the apply word.
 */
export async function reviewBranch({ kernels, store, branch, session, root = "/workspace", fixOf = (i) => `review-fix-${i}` }) {
  const tree = treeLabelOf(filesOf(branch.vfs, root)).label;
  const out = await session.run(BRIEF, { mode: "review" });
  const comments = [], fixes = [];
  for (const [i, finding] of findingsOf(out.answer).entries()) {
    const said = await ask(kernels, "review", { action: "comment", target: "comments", effect: "read" });
    await settle(said, ["admit"], () => ["review.refused", `the review word answered ${said}`, { answer: said }]);
    const { label } = await store.putBlob(enc.encode(canonical({ schema: COMMENT_SCHEMA, tree, path: finding.path, line: finding.line, severity: finding.severity, message: finding.message })));
    comments.push({ label, finding });
    if (finding.fix !== undefined) {
      if ((await ask(kernels, "review", { action: "propose", target: "fixbranch", effect: "write" })) !== "admit") continue;
      const fix = await openBranch({ kernels, store, live: branch.vfs, session: fixOf(i), root });
      // A fix is an agent's write: one that is not a LexLean module is refused (HK-71), and the comment stands alone.
      try { await fix.write(finding.path, finding.fix); } catch (error) { if (error?.code !== "agent.source") throw error; continue; }
      await fix.checkpoint(`review fix: ${finding.message}`.slice(0, 200));
      fixes.push({ finding, branch: fix });
    }
  }
  if (comments.length) await store.setTag("holospace/review", tree.slice(7), (await store.putBlob(enc.encode(canonical({ schema: "holospace/review/1", tree, comments: comments.map((c) => c.label) })))).label);
  return { tree, comments, fixes };
}
