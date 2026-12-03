// An agent's branch over the live tree, its checkpoints, and how its work reaches the live tree
// (docs/CURSOR-PARITY.md 1.6 to 1.8, HK-29).
//
// A branch is a second live tree (vfs.mjs) started from the live tree as it was, the branch's base. The agent writes
// only there. After each step a checkpoint names the branch's files: each file a blob of the store under its κ, the
// checkpoint a blob listing path to κ and its parent, kept under a tag (agent/<session>, cp-<n>) so the store keeps
// it. Restore puts a checkpoint back into the branch. Promote writes the branch's changes into the live tree, file by
// file, only when the agent kernel's apply word answers apply: never over a live tree that moved since the base (a
// conflict, never an overwrite), and only on the person's accept or promote grant (otherwise the answer is ask).
import { createVfs } from "./vfs.mjs";
import { labelOf } from "./store.mjs";
import { ask } from "./agent-kernel.mjs";
import { canonical } from "./agent-context.mjs";

export const CHECKPOINT_SCHEMA = "holospace/agent-checkpoint/1";
const enc = new TextEncoder();
const dec = new TextDecoder();
const refuse = (code, message, extra = {}) => { throw Object.assign(new Error(message), { code, ...extra }); };

/** Every file under `root` of a vfs, path relative to root -> bytes as held (not copied). */
export function filesOf(vfs, root = "/") {
  const out = new Map();
  const base = root.replace(/\/$/, "");
  const walk = (dir, rel) => {
    for (const entry of vfs.fs.readdir(dir || "/", { withFileTypes: true })) {
      const full = `${dir}/${entry.name}`, here = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) walk(full, here);
      else if (entry.isFile()) out.set(here, vfs.fs.readFile(full));
    }
  };
  if (vfs.fs.exists(base || "/")) walk(base, "");
  return out;
}

/** The κ of a tree's files: the canonical list of path and file κ. Labels of bytes seen before are remembered by identity. */
export function treeLabelOf(files, known = new WeakMap()) {
  const listing = {};
  for (const [path, bytes] of [...files].sort(([a], [b]) => (a < b ? -1 : 1))) {
    let label = known.get(bytes);
    if (label === undefined) { label = labelOf(bytes); known.set(bytes, label); }
    listing[path] = label;
  }
  return { label: labelOf(enc.encode(canonical(listing))), listing };
}

/**
 * Opens a branch for `session` over `live` (a vfs), under `root` (the workspace folder). `store` keeps checkpoints.
 * Gives { vfs, base, write, remove, checkpoint, checkpoints, restore, diff, promote }.
 */
/**
 * What a path holds, for the source word (HK-71): "derived" under any .prism/ folder (builds, generated clients);
 * "lexlean" for a LexLean module (.lex.tex), the one thing an agent writes; inside a Prism project (a folder that holds
 * prism.toml) "register" for its registers and manifests (prism.toml, lexlean.toml, model/*.toml,
 * features/suites/*.feature) and "page" for its view/ folder; else "other".
 * `projects` is the set of Prism project folders, relative to the workspace ("" for the workspace itself).
 */
export function sourceKind(path, projects) {
  const parts = path.split("/");
  const name = parts[parts.length - 1];
  if (parts.includes(".prism")) return "derived";
  // A LexLean module is one wherever it lies; whether an agent may write it is the mode's to say (HK-71).
  if (name.endsWith(".lex.tex")) return "lexlean";
  // A prism.toml declares a project: it is that project's manifest from the first write.
  if (name === "prism.toml") return "register";
  for (let i = parts.length - 1; i >= 0; i -= 1) {
    if (!projects.has(parts.slice(0, i).join("/"))) continue;
    const inside = parts.slice(i);
    // The app's page: a view/ folder of the project (the template's app/view/), HTML, JavaScript and styles.
    if (inside.slice(0, -1).includes("view")) return "page";
    // The registers and manifests a build reads beside the model.
    if (name === "lexlean.toml") return "register";
    if (inside.length === 2 && inside[0] === "model" && name.endsWith(".toml")) return "register";
    if (inside.length === 3 && inside[0] === "features" && inside[1] === "suites" && name.endsWith(".feature")) return "register";
    return "other";
  }
  return "other";
}
/** The Prism project folders of a tree's files (path -> bytes), relative to its root. */
export const prismProjects = (files) => new Set([...files.keys()].filter((p) => p === "prism.toml" || p.endsWith("/prism.toml")).map((p) => p.slice(0, -"prism.toml".length).replace(/\/$/, "")));

export async function openBranch({ kernels, store, live, session, root = "/workspace" }) {
  if (!/^[a-z0-9][a-z0-9-]{0,62}$/.test(session ?? "")) refuse("agent.branch", `${JSON.stringify(session)} is not a session name`);
  const known = new WeakMap();
  const vfs = createVfs();
  vfs.restore(live.snapshot());
  const base = treeLabelOf(filesOf(live, root), known);
  const repository = `agent/${session}`;
  const points = [];
  let projects = null;

  const full = (path) => {
    const base = root.replace(/\/$/, "");
    if (typeof path !== "string" || path.includes("\0") || path.split("/").some((p) => p === "..")) refuse("agent.path", `${JSON.stringify(path)} is not a path inside the workspace`);
    return path.startsWith(`${base}/`) ? path : `${base}/${path.replace(/^\/+/, "")}`;
  };
  /**
   * A change to the branch: source word, apply word, then the write. `expect` is the checkpoint the agent read, if it
   * says one. `principal` is who writes: "agent" unless the caller carries out a prism-code verb's own output, which
   * is the pinned toolchain's ("toolchain").
   */
  async function change(kind, path, bytes, expect, principal = "agent") {
    // The model is the source (HK-71): an agent writes only LexLean modules, and only where the tree holds a Prism
    // project; what is derived from the model (under .prism/) is written only by the toolchain.
    if (principal !== "agent" && principal !== "toolchain") refuse("agent.source", `${JSON.stringify(principal)} does not write on an agent's branch`);
    const rel = full(path).slice(root.replace(/\/$/, "").length + 1);
    // The tree's Prism projects, found once and again only when a write touches a prism.toml.
    projects ??= prismProjects(filesOf(vfs, root));
    const said = await ask(kernels, "source", { path: sourceKind(rel, projects), principal, mode: projects.size ? "modelfirst" : "open" });
    if (said !== "write") {
      const kind = sourceKind(rel, projects);
      const why = kind === "derived" ? `${rel} is derived from the model: change the model, and build or generate it again`
        : principal !== "agent" ? `the source word answered ${said} to ${principal} for ${rel}`
        : projects.size === 0 ? `${rel} is a file of a project whose files are code, and there an agent only reads`
        : kind === "lexlean" ? `${rel} is a LexLean module, and the source word answered ${said}`
        : kind === "register" ? `${rel} is a register or manifest of the project: the person writes it, an agent writes only LexLean modules (.lex.tex)`
        : kind === "page" ? `${rel} is the app's page, which is code: an agent writes only LexLean modules (.lex.tex)`
        : `${rel} is not a LexLean module: an agent writes only LexLean modules (.lex.tex)`;
      refuse("agent.source", why, { answer: said });
    }
    const head = points.length ? points[points.length - 1].label : null;
    const answer = await ask(kernels, "apply", { principal: "agent", action: "write", target: "branch", base: expect === undefined || expect === head ? "current" : "stale", accept: "none", grant: "none" });
    if (answer === "conflict") refuse("agent.conflict", `the branch moved past ${expect}; read it again`, { answer });
    if (answer !== "apply") refuse("agent.apply", `the apply word answered ${answer}`, { answer });
    const at = full(path);
    if (kind === "write") {
      const dir = at.slice(0, at.lastIndexOf("/")) || "/";
      if (!vfs.fs.exists(dir)) vfs.fs.mkdir(dir, { recursive: true });
      vfs.fs.writeFile(at, typeof bytes === "string" ? enc.encode(bytes) : bytes);
      if (rel === "prism.toml" || rel.endsWith("/prism.toml")) projects = null;
    } else if (vfs.fs.exists(at)) { vfs.fs.rm(at, { recursive: true }); projects = null; }
  }

  async function checkpoint(note = "") {
    const files = filesOf(vfs, root);
    const { label: tree, listing } = treeLabelOf(files, known);
    for (const [path, bytes] of files) await store.putBlob(bytes);
    const record = { schema: CHECKPOINT_SCHEMA, session, n: points.length, parent: points.length ? points[points.length - 1].label : null, base: base.label, tree, files: listing, note: String(note) };
    const { label } = await store.putBlob(enc.encode(canonical(record)));
    await store.setTag(repository, `cp-${points.length}`, label);
    points.push({ label, tree, n: record.n, note: record.note });
    return points[points.length - 1];
  }

  /** Puts checkpoint `n` back into the branch: every file of it re-read from the store by its κ (the store re-hashes). */
  async function restore(n) {
    const point = points[n] ?? refuse("agent.checkpoint", `there is no checkpoint ${n}`);
    const answer = await ask(kernels, "apply", { principal: "agent", action: "restore", target: "branch", base: "current", accept: "none", grant: "none" });
    if (answer !== "apply") refuse("agent.apply", `the apply word answered ${answer}`, { answer });
    const record = JSON.parse(dec.decode(await store.getBlob(point.label)));
    projects = null;
    for (const path of filesOf(vfs, root).keys()) if (!(path in record.files)) vfs.fs.rm(full(path));
    for (const [path, label] of Object.entries(record.files)) {
      const bytes = await store.getBlob(label) ?? refuse("store.missing", `${label} is not in the store`);
      const at = full(path), dir = at.slice(0, at.lastIndexOf("/"));
      if (!vfs.fs.exists(dir)) vfs.fs.mkdir(dir, { recursive: true });
      vfs.fs.writeFile(at, bytes);
    }
    return point;
  }

  /** The branch's changes against its base: [{ path, change: "added" | "modified" | "deleted", from, to }]. */
  function diff() {
    const now = treeLabelOf(filesOf(vfs, root), known).listing;
    const out = [];
    for (const path of new Set([...Object.keys(base.listing), ...Object.keys(now)])) {
      const from = base.listing[path] ?? null, to = now[path] ?? null;
      if (from !== to) out.push({ path, change: from === null ? "added" : to === null ? "deleted" : "modified", from, to });
    }
    return out.sort((a, b) => (a.path < b.path ? -1 : 1));
  }

  /**
   * Writes the branch's changes into the live tree when the apply word answers apply. `accept`: the person accepted
   * this promote; `grant`: the person granted this agent promote. Gives { answer, changes }.
   */
  async function promote({ accept = false, grant = false, only = null } = {}) {
    const current = treeLabelOf(filesOf(live, root), known).label === base.label ? "current" : "stale";
    const answer = await ask(kernels, "apply", { principal: "agent", action: "promote", target: "live", base: current, accept: accept ? "yes" : "none", grant: grant ? "promote" : "none" });
    if (answer !== "apply") return { answer, changes: [] };
    const changes = diff().filter((c) => only === null || only.includes(c.path));
    for (const c of changes) {
      const at = full(c.path);
      if (c.change === "deleted") { if (live.fs.exists(at)) live.fs.rm(at); continue; }
      const dir = at.slice(0, at.lastIndexOf("/"));
      if (!live.fs.exists(dir)) live.fs.mkdir(dir, { recursive: true });
      live.fs.writeFile(at, vfs.fs.readFile(at));
    }
    return { answer, changes };
  }

  return Object.freeze({
    vfs, base: base.label, repository,
    write: (path, bytes, { expect, principal } = {}) => change("write", path, bytes, expect, principal),
    remove: (path, { expect, principal } = {}) => change("remove", path, null, expect, principal),
    checkpoint, restore, diff, promote,
    checkpoints: () => points.slice(),
  });
}
