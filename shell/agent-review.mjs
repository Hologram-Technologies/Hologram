// Reviewing an agent's change, hunk by hunk and file by file (docs/CURSOR-PARITY.md 1.7; HK-60, HK-29).
//
// The agent wrote its branch; the live tree is the person's. For each changed file the change is cut into hunks
// (runs of lines added, removed or replaced, by a line diff), each pending until the person keeps or undoes it.
// Every keep, undo and take-back is put to the agent kernel's hunk word first: only the person decides (an agent or
// an extension never does), and a hunk over a live file that moved since the review began is a conflict, never kept.
// Keep writes that hunk into the live file; undo takes it out of the branch. A file is kept or undone as all its
// pending hunks at once. Nothing here decides: it computes the hunks and the facts, and acts on the word.
import { ask } from "./agent-kernel.mjs";
import { filesOf } from "./agent-branch.mjs";
import { labelOf } from "./store.mjs";

const enc = new TextEncoder();
const dec = new TextDecoder();
const refuse = (code, message, extra = {}) => { throw Object.assign(new Error(message), { code, ...extra }); };
const linesOf = (bytes) => (bytes === null ? [] : dec.decode(bytes).split("\n"));

/** Line diff (longest common subsequence): hunks [{ from: [start, end) in a, to: [start, end) in b }]. */
export function hunksOf(a, b) {
  const n = a.length, m = b.length;
  // Trim the common head and tail first: an agent's edit is usually small in a large file.
  let head = 0; while (head < n && head < m && a[head] === b[head]) head += 1;
  let tail = 0; while (tail < n - head && tail < m - head && a[n - 1 - tail] === b[m - 1 - tail]) tail += 1;
  const A = a.slice(head, n - tail), B = b.slice(head, m - tail);
  const W = B.length + 1;
  const L = new Uint32Array((A.length + 1) * W);
  for (let i = A.length - 1; i >= 0; i -= 1) for (let j = B.length - 1; j >= 0; j -= 1) L[i * W + j] = A[i] === B[j] ? L[(i + 1) * W + j + 1] + 1 : Math.max(L[(i + 1) * W + j], L[i * W + j + 1]);
  const out = [];
  let i = 0, j = 0, open = null;
  const close = () => { if (open) { out.push({ from: [open.i + head, i + head], to: [open.j + head, j + head] }); open = null; } };
  while (i < A.length || j < B.length) {
    if (i < A.length && j < B.length && A[i] === B[j]) { close(); i += 1; j += 1; }
    else { open ??= { i, j }; if (j < B.length && (i >= A.length || L[i * W + j + 1] >= L[(i + 1) * W + j])) j += 1; else i += 1; }
  }
  close();
  return out;
}

/**
 * Opens a review of `branch` (agent-branch.mjs) against `live` (a vfs), under `root`. Gives { files(), act(path, id,
 * action, principal), file(path, action, principal) }. A hunk is { id, state, from, to, removed, added }.
 */
export function openReview({ kernels, branch, live, root = "/workspace" }) {
  const base = new Map(); // path -> κ of the live file when the review began (null: absent)
  const decided = new Map(); // `${path}#${id}` -> state
  const full = (path) => `${root.replace(/\/$/, "")}/${path}`;
  const liveBytes = (path) => (live.fs.exists(full(path)) ? live.fs.readFile(full(path)) : null);
  const branchBytes = (path) => (branch.vfs.fs.exists(full(path)) ? branch.vfs.fs.readFile(full(path)) : null);
  const kappaOrNull = (bytes) => (bytes === null ? null : labelOf(bytes));

  function changed() {
    const paths = new Set([...filesOf(live, root).keys(), ...filesOf(branch.vfs, root).keys()]);
    return [...paths].filter((p) => kappaOrNull(liveBytes(p)) !== kappaOrNull(branchBytes(p))).sort();
  }
  function hunksFor(path) {
    if (!base.has(path)) base.set(path, kappaOrNull(liveBytes(path)));
    const a = linesOf(liveBytes(path)), b = linesOf(branchBytes(path));
    return hunksOf(a, b).map((h) => {
      const id = labelOf(enc.encode(JSON.stringify([a.slice(...h.from), b.slice(...h.to)]))).slice(7, 19);
      return { id, state: decided.get(`${path}#${id}`) ?? "pending", ...h, removed: a.slice(...h.from), added: b.slice(...h.to) };
    });
  }
  /** Every changed file with its hunks, and how many lines it adds and removes. */
  function files() {
    return changed().map((path) => {
      const hunks = hunksFor(path);
      return { path, hunks, added: hunks.reduce((s, h) => s + h.added.length, 0), removed: hunks.reduce((s, h) => s + h.removed.length, 0), created: liveBytes(path) === null, deleted: branchBytes(path) === null };
    });
  }

  /** One hunk: the hunk word first, then the write the answer means. Gives the word's answer. */
  async function act(path, id, action, principal = "person") {
    const hunks = hunksFor(path);
    const h = hunks.find((x) => x.id === id) ?? refuse("review.hunk", `no hunk ${id} in ${path}`);
    const moved = kappaOrNull(liveBytes(path)) !== base.get(path);
    const answer = await ask(kernels, "hunk", { principal, action, state: h.state, base: moved ? "stale" : "current" });
    if (answer === "accepted") {
      // Keep: the live file takes this hunk's lines; if the branch deletes the file and nothing remains, it goes.
      const a = linesOf(liveBytes(path));
      const next = [...a.slice(0, h.from[0]), ...h.added, ...a.slice(h.from[1])];
      const deleting = branchBytes(path) === null && hunks.length === 1;
      if (deleting) live.fs.rm(full(path));
      else { const dir = full(path).slice(0, full(path).lastIndexOf("/")); if (!live.fs.exists(dir)) live.fs.mkdir(dir, { recursive: true }); live.fs.writeFile(full(path), enc.encode(next.join("\n"))); }
      base.set(path, kappaOrNull(liveBytes(path)));
    } else if (answer === "rejected") {
      // Undo: the branch gives this hunk's lines back as the live file has them.
      const b = linesOf(branchBytes(path));
      const next = [...b.slice(0, h.to[0]), ...h.removed, ...b.slice(h.to[1])];
      if (liveBytes(path) === null && hunks.length === 1) await branch.remove(path);
      else await branch.write(path, next.join("\n"));
    }
    if (["accepted", "rejected", "pending"].includes(answer)) decided.delete(`${path}#${id}`);
    return answer;
  }

  /** A whole file: every pending hunk kept or undone, each through the word. Gives the answers. */
  async function file(path, action, principal = "person") {
    const out = [];
    for (;;) {
      const next = hunksFor(path).find((h) => h.state === "pending");
      if (!next) return out;
      const answer = await act(path, next.id, action, principal);
      out.push(answer);
      if (!["accepted", "rejected"].includes(answer)) return out;
    }
  }

  /**
   * The review begun again from the live tree as it is now. For when the person themself moved the live files under
   * it (Undo after Keep all, agent-host.mjs): without this every hunk of a file the undo put back was held to the
   * label from before the undo, called stale by the hunk word, and Keep all then kept nothing and said nothing.
   */
  const rebase = () => { base.clear(); decided.clear(); };

  return Object.freeze({ files, act, file, rebase });
}
