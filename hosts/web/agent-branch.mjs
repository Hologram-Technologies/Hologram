// An agent's branch over the live tree, its checkpoints, and how its work reaches the live tree
// (docs/CURSOR-PARITY.md 1.6 to 1.8, HK-29).
//
// A branch is a second live tree (vfs.mjs) started from the live tree as it was, the branch's base. The agent writes
// only there. After each step a checkpoint names the branch's files: each file a blob of the store under its κ, the
// checkpoint a blob listing path to κ and its parent, kept under a tag (agent/<session>, cp-<n>) so the store keeps
// it. Restore puts a checkpoint back into the branch. Promote writes the branch's changes into the live tree, file by
// file, only when the agent kernel's apply word answers apply: never over a live tree that moved since the base (a
// conflict, never an overwrite), and only on the person's accept or promote grant (otherwise the answer is ask).
//
// Whatever is kept, by promote or by the review (agent-review.mjs), is written by one step, keep: a file of a Prism
// project only when the claim word (HK-38) says the project is verified as it would then be, file for file. What a
// check said is held in memory by the label of the exact files it was run on (judged), so files that are those again
// need no second check.
import { createVfs } from "./vfs.mjs";
import { labelOf } from "./store.mjs";
import { ask, settle, standingWord } from "./agent-kernel.mjs";
import { canonical } from "./agent-context.mjs";
import { decideDoor, isCore, isCoreProject, projectName } from "./door.mjs";
import { sourceKind } from "./source-kind.mjs";
import { openAnswers } from "./browser-act.mjs";

export const CHECKPOINT_SCHEMA = "holospace/agent-checkpoint/1";
// BASE_MOVE is promote-base.answers, the list of PromoteBase.moveBase (model/network/browser/app/src/PromoteBase.lex.tex).
// WRITE_GUARD is write-guard.answers, the list of PromoteBase.writeAllowed. RESET_PROJECTS is reset-projects.answers, the list of PromoteBase.resetsProjects.
// The hosts gate holds each file to Lean's proof; test/promote-lists.test.mjs holds each constant here to its file.
export const BASE_MOVE = "1 1 1\n00210021";
export const WRITE_GUARD = "1 1\n0111";
export const RESET_PROJECTS = "1 1 1\n01111111";
const moveBase = openAnswers(BASE_MOVE);
const writeAllowed = openAnswers(WRITE_GUARD);
const resetsProjects = openAnswers(RESET_PROJECTS);
const LIVE_SCHEMA = "holospace/agent-live/1";
const enc = new TextEncoder();
const dec = new TextDecoder();
const refuse = (code, message, extra = {}) => { throw Object.assign(new Error(message), { code, ...extra }); };
/** Why a change is not kept: its check did not pass, or there is none of it as it would be kept. */
const FAILED = ["build.check-failed", "Not kept: this change did not pass its check. Repair it and check it again. Nothing of it is lost."];
const UNCHECKED = ["build.not-checked", "Not kept: this change has not been checked as it would be kept. Check it, then keep it. Nothing of it is lost."];
const PART = ["build.part-not-checked", "Not kept: only the whole change was checked. Keep all of it, or undo the rest and check again."];
/**
 * What a check said, [verdict, its reason]: passed when it ended well, failed only when its own report (prism-code's
 * --json) says so. A run that broke off or gave no report says nothing of the change: no verdict, and why.
 */
const verdictOf = ({ status, out = "", err = "" }) => {
  let report = {};
  try { report = { ...JSON.parse(out) }; } catch { /* no report */ }
  const { ok = null, diagnostics: [first = { message: "" }] = [] } = report;
  const verdict = status === 0 ? "passed" : ok === false ? "failed" : "none";
  return [verdict, { passed: "", failed: String(first.message).slice(0, 400), none: `The last check did not finish (${status}). ${`${err} ${out}`.trim().slice(-400)}`.trim() }[verdict]];
};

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

/** The person keeping what they were shown, as the apply word is asked of it. */
export const PERSON = Object.freeze({ principal: "person", action: "promote", target: "live", accept: "yes" });

/** Files of a tree as they stand, in one line to compare: the label of each, or that there is none. */
export const standingOf = (files, paths = [...files.keys()]) => JSON.stringify(paths.map((path) => (files.has(path) ? labelOf(files.get(path)) : "gone")));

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
export { sourceKind } from "./source-kind.mjs";
/** The Prism project folders of a tree's files (path -> bytes), relative to its root. */
export const prismProjects = (files) => new Set([...files.keys()].filter((p) => p === "prism.toml" || p.endsWith("/prism.toml")).map((p) => p.slice(0, -"prism.toml".length).replace(/\/$/, "")));

/** One file of a vfs as it is to be: these bytes, its folder made when there is none, or null, no file. */
const put = (vfs, at, bytes) => {
  if (bytes === null) return vfs.fs.rm(at, { recursive: true, force: true });
  vfs.fs.mkdir(at.slice(0, at.lastIndexOf("/")) || "/", { recursive: true });
  return vfs.fs.writeFile(at, bytes);
};
/** The folder of `projects` that holds a path: the nearest one ("" for the workspace), or null. */
const holderOf = (rel, projects) => { const parts = rel.split("/"); for (let i = parts.length - 1; i >= 0; i -= 1) { const dir = parts.slice(0, i).join("/"); if (projects.has(dir)) return dir; } return null; };
/** The files one project holds itself, without those of a project inside it. */
const heldBy = (files, dir, projects) => new Map([...files].filter(([path]) => holderOf(path, projects) === dir));

/**
 * `save(writes, done)` stores what is kept or undone where the person's files are, before the live tree takes it
 * (agent-host.mjs): [[path, bytes | null]], all of it or none. Where it refuses, nothing is kept here either. With none
 * given, the live tree is itself where the files are.
 */
export async function openBranch({ kernels, store, live, session, root = "/workspace", save = async () => {} }) {
  if (!/^[a-z0-9][a-z0-9-]{0,62}$/.test(session ?? "")) refuse("agent.branch", `${JSON.stringify(session)} is not a session name`);
  const known = new WeakMap();
  const vfs = createVfs();
  vfs.restore(live.snapshot());
  const base = treeLabelOf(filesOf(live, root), known);
  const repository = `agent/${session}`;
  const points = [];
  let projects = null;
  const keepBase = (listing) => {
    Object.assign(base, { listing, label: labelOf(enc.encode(canonical(listing))) });
  };

  const full = (path) => {
    const base = root.replace(/\/$/, "");
    if (typeof path !== "string" || path.includes("\0") || path.split("/").some((p) => p === "..")) refuse("agent.path", `${JSON.stringify(path)} is not a path inside the workspace`);
    return path.startsWith(`${base}/`) ? path : `${base}/${path.replace(/^\/+/, "")}`;
  };
  // The Prism project that holds a path (its folder, "" for the workspace) and that project's name, read from the branch.
  const nameOf = (dir) => { const at = full(dir ? `${dir}/prism.toml` : "prism.toml"); return vfs.fs.exists(at) ? projectName(dec.decode(vfs.fs.readFile(at))) : null; };
  /**
   * A change to the branch: source word, apply word, then the write. `expect` is the checkpoint the agent read, if it
   * says one. `principal` is who writes: "agent" unless the caller carries out a prism-code verb's own output, which
   * is the pinned toolchain's ("toolchain").
   */
  async function change(kind, path, bytes, expect, principal = "agent") {
    // The model is the source (HK-71): an agent writes only LexLean modules, and only where the tree holds a Prism
    // project; what is derived from the model (under .prism/) is written only by the toolchain.
    if (writeAllowed(Number(principal === "agent"), Number(principal === "toolchain")) === 0) refuse("agent.source", `${JSON.stringify(principal)} does not write on an agent's branch`);
    const rel = full(path).slice(root.replace(/\/$/, "").length + 1);
    // The tree's Prism projects, found once and again only when a write touches a prism.toml.
    const held = (projects ??= prismProjects(filesOf(vfs, root)));
    const projectOf = (path) => holderOf(path, held);
    const said = await ask(kernels, "source", { path: sourceKind(rel, held), principal, mode: held.size ? "modelfirst" : "open" });
    if (said !== "write") {
      const kind = sourceKind(rel, held);
      const why = kind === "derived" ? `${rel} is derived from the model: change the model, and build or generate it again`
        : principal !== "agent" ? `the source word answered ${said} to ${principal} for ${rel}`
        : held.size === 0 ? `${rel} is a file of a project whose files are code, and there an agent only reads`
        : kind === "lexlean" ? `${rel} is a LexLean module, and the source word answered ${said}`
        : kind === "register" ? `${rel} is a register or manifest of the project: the person writes it, an agent writes only LexLean modules (.lex.tex). To register a capability the model proves, call prism_register`
        : kind === "page" ? `${rel} is the app's page, which is code: an agent writes only LexLean modules (.lex.tex)`
        : `${rel} is not a LexLean module: an agent writes only LexLean modules (.lex.tex)`;
      refuse("agent.source", why, { answer: said });
    }
    // Hologram's frozen core (HK-92 door): an agent never changes its kernel words or a template's bound files, even
    // on its own branch. Such a change is a person's, proposed as its own pull request.
    // prism-code's own init making a new project writes the template's bound files as the template has them: that is
    // the toolchain creating them, not an agent changing the core. Any other write of them, and any write in a kernel
    // project, is the door word's.
    const bound = ["template.lock", "template-contract.json"].includes(rel.split("/").pop());
    const made = principal === "toolchain" && kind === "write" && bound && !vfs.fs.exists(full(path)) && !isCoreProject(nameOf(projectOf(rel) ?? ""));
    if (!made && isCore(rel, projectOf, nameOf)) {
      const door = await decideDoor(kernels, { reversible: "yes", core: "yes", principal: "agent", consent: "none", checks: "none", alternative: "none" });
      if (door !== "go") refuse("agent.door", `${rel} is Hologram's frozen core: an agent never changes it. Propose the change as its own pull request, for a person to review`, { answer: door });
    }
    const head = points.length ? points[points.length - 1].label : null;
    // Still the checkpoint the agent read, and the projects judged above: an undo or another write may change them meanwhile.
    await standing(() => projects === held && (expect === undefined || expect === head), true, `the branch moved past what was read, or changed while ${rel} was being written; read it again`, { principal: "agent", action: "write", target: "branch", accept: "none" });
    const at = full(path);
    put(vfs, at, typeof bytes === "string" ? enc.encode(bytes) : bytes);
    if (resetsProjects(Number(kind === "remove"), Number(rel === "prism.toml"), Number(rel.endsWith("/prism.toml"))) === 1) projects = null;
  }

  async function checkpoint(note = "") {
    const files = filesOf(vfs, root);
    const { label: tree, listing } = treeLabelOf(files, known);
    for (const bytes of files.values()) await store.putBlob(bytes);
    const record = { schema: CHECKPOINT_SCHEMA, session, n: points.length, parent: points.length ? points[points.length - 1].label : null, base: base.label, tree, files: listing, note: String(note) };
    const { label } = await store.putBlob(enc.encode(canonical(record)));
    await store.setTag(repository, `cp-${points.length}`, label);
    points.push({ label, tree, n: record.n, note: record.note });
    return points[points.length - 1];
  }

  /**
   * What makes a tree exactly the one `files` names (path to label), as [[path, bytes | null]]: a file it does not name goes, and only one whose bytes
   * are not already its label is read from the store, which hashes it again. So it costs what differs, not the size of
   * the project (540 store reads for Hologram's own; over 15 s in Firefox; docs/SELF-EDIT-STRESS.md). With `only`, those paths and no other.
   */
  async function towards(tree, files, only = Object.keys({ ...treeLabelOf(filesOf(tree, root), known).listing, ...files })) {
    const now = treeLabelOf(filesOf(tree, root), known).listing;
    const writes = [];
    for (const path of only) {
      if (now[path] === files[path]) continue;
      writes.push([path, path in files ? await store.getBlob(files[path]) ?? refuse("store.missing", `${files[path]} is not in the store`) : null]);
    }
    return writes;
  }

  /**
   * Whether what will be written over is still what the answer was given on, and stayed so while the word was asked, is
   * one decision, the apply word's (a stale base is a conflict, before every rule but the first). Each place hands in
   * `now`, how it stands, and `seen`, how it stood when the answer was given, and decides nothing itself; `why` is what
   * the person is told. `as` is who asks for what: by default putting back what was there, which is no write.
   */
  async function standing(now, seen, why, as = { principal: "agent", action: "restore", target: "branch", accept: "none" }) {
    const meanwhile = ["agent.conflict", why];
    await settle(ask(kernels, "apply", { ...as, base: await standingWord(kernels, now(), seen), grant: "none" }), ["apply"], (answer) => ["agent.apply", `the apply word answered ${answer}`], { conflict: meanwhile });
    // Asked again while what stands moved during the wait for the answer: the last answer is on what stands now.
    for (let at; at !== now();) await settle(standingWord(kernels, (at = now()), seen), ["current"], (answer) => ["agent.standing", `the standing word answered ${answer}`], { stale: meanwhile });
  }

  /**
   * Gives the branch back what the live tree has, for a change the person undid: `what` is [[path, seen, hunk]], the whole file,
   * or only the lines of a hunk (agent-review.mjs hunksOf, the live file's against the branch's). `seen` is the label of the
   * live file and of the branch's as the person's answer was given on them (null: no file): where one is another by now,
   * nothing is given back. It takes places and never bytes, so nothing but the live tree's own content comes in this way,
   * and all of `what` is given back in one step.
   */
  async function giveBack(what) {
    const bytesOf = (tree, path) => (tree.fs.exists(full(path)) ? tree.fs.readFile(full(path)) : null);
    const labelAt = (tree, path) => (tree.fs.exists(full(path)) ? labelOf(tree.fs.readFile(full(path))) : null);
    const labelsNow = () => JSON.stringify(what.map(([path]) => [live, vfs].map((tree) => labelAt(tree, path))));
    // From here to the last write there is no wait.
    await standing(labelsNow, JSON.stringify(what.map(([, seen]) => seen)), "Nothing was undone: the files changed while they were being undone. Look at the change again.");
    const linesOf = (tree, path) => dec.decode(bytesOf(tree, path)).split("\n");
    try {
      for (const [path, , hunk] of what) {
        if (!hunk) { put(vfs, full(path), bytesOf(live, path)); continue; }
        const lines = linesOf(vfs, path);
        lines.splice(hunk.to[0], hunk.to[1] - hunk.to[0], ...linesOf(live, path).slice(...hunk.from));
        put(vfs, full(path), enc.encode(lines.join("\n")));
      }
    } finally { projects = null; }
  }

  /** Puts checkpoint `n` back into the branch: every file of it re-read from the store by its κ (the store re-hashes). */
  async function restore(n) {
    const point = points[n] ?? refuse("agent.checkpoint", `there is no checkpoint ${n}`);
    await standing(() => point, point, "");
    const record = JSON.parse(dec.decode(await store.getBlob(point.label)));
    // The projects are found again from the files put back: a write in between may have found them from the old ones.
    const writes = await towards(vfs, record.files);
    try { for (const [path, bytes] of writes) put(vfs, full(path), bytes); } finally { projects = null; }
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

  // What a check said (verdictOf), and of one that broke off why, by the project's folder and the label of the files it was run on.
  const verdicts = new Map(), broken = new Map();
  const treeOf = (files, dir, projects = prismProjects(files)) => `${dir} ${treeLabelOf(heldBy(files, dir, projects), known).label}`;
  /**
   * Runs a check of the branch's project `dir` (`run` gives { status, out, err }) and holds what it said of the files it was run
   * on. Files that moved while it ran (a build writes its CONFORMANCE.md) have no verdict from it: `settle`, when
   * given, checks them once as they then are. A run with no verdict takes none away that these files had.
   */
  async function judged(dir, run, settle = null) {
    const tree = treeOf(filesOf(vfs, root), dir);
    const out = await run();
    const said = verdictOf(out);
    if (treeOf(filesOf(vfs, root), dir) === tree) (said[0] === "none" ? broken : verdicts).set(tree, said);
    else if (settle) await judged(dir, settle);
    return out;
  }

  /**
   * The one step that writes what is kept into the live tree: `writes` is [[path, bytes, or null to remove]]. First
   * each Prism project they touch, with these writes in it, is put to the claim word; one it does not call verified
   * keeps nothing of them. Files in no project carry no claim. `first` runs when all may be kept and before any is
   * (promote keeps the live tree there, for Undo); what it gives is given back.
   */
  async function keep(writes, first = async () => null) {
    const before = filesOf(live, root);
    const after = new Map(before);
    for (const [path, bytes] of writes) bytes === null ? after.delete(path) : after.set(path, bytes);
    const projects = new Set([...prismProjects(before), ...prismProjects(after)]);
    const claims = [];
    const touched = new Set(writes.map(([path]) => holderOf(path, projects)));
    touched.delete(null);
    for (const project of touched) {
      // Removed whole: there is nothing left of it to check.
      if (heldBy(after, project, projects).size === 0) continue;
      const [verdict, reason] = new Map([...broken, ...verdicts]).get(treeOf(after, project, projects)) ?? ["none", ""];
      // The branch as it stands passed, and this is not it: a part of it, which checking the branch again cannot help.
      const [whole] = verdicts.get(treeOf(filesOf(vfs, root), project, projects)) ?? ["none"];
      claims.push({ project, reason, unverified: { passed: PART, failed: UNCHECKED, none: UNCHECKED }[whole], failed: FAILED, claim: await ask(kernels, "claim", { verdict, tree: "same", toolchain: "pinned", scope: "whole" }) });
    }
    // One project that is not verified, and nothing at all is written. One that failed is said first.
    const open = claims.filter((c) => c.claim !== "verified").sort((a, b) => a.claim.localeCompare(b.claim));
    for (const { claim, reason, [claim]: [code, why] } of open) {
      refuse(code, `${why} ${reason}`.trim(), { answer: claim, reason, projects: open.map((c) => c.project) });
    }
    const given = await first();
    await standing(() => treeLabelOf(filesOf(live, root), known).label, treeLabelOf(before, known).label, "the files changed while they were being kept; look at the change again", PERSON);
    await save(writes, "kept");
    for (const [path, bytes] of writes) put(live, full(path), bytes);
    return given;
  }

  /**
   * Writes the branch's changes into the live tree when the apply word answers apply. `accept`: the person accepted
   * this promote; `grant`: the person granted this agent promote. Gives { answer, changes }.
   */
  async function promote({ accept = false, grant = false, only = null } = {}) {
    const current = await standingWord(kernels, treeLabelOf(filesOf(live, root), known).label, base.label);
    const answer = await ask(kernels, "apply", { principal: "agent", action: "promote", target: "live", base: current, accept: accept ? "yes" : "none", grant: grant ? "promote" : "none" });
    if (answer !== "apply") return { answer, changes: [] };
    const changes = diff().filter((c) => only === null || only.includes(c.path));
    // A promote is a two-way door: the live tree as it was just before is kept by its label, so Undo puts it back.
    const undo = await keep(changes.map((c) => [c.path, c.change === "deleted" ? null : vfs.fs.readFile(full(c.path))]), keepLive);
    const listing = { ...base.listing };
    for (const change of changes) {
      const move = moveBase(0, 1, Number(change.to !== null));
      if (move === 2) delete listing[change.path];
      else listing[change.path] = change.to;
    }
    keepBase(listing);
    return { answer, changes, undo };
  }

  /** The live tree under `root`, every file kept in the store, and a record naming each by its label: the undo of a promote. */
  async function keepLive() {
    const files = filesOf(live, root);
    const { label: tree, listing } = treeLabelOf(files, known);
    for (const bytes of files.values()) await store.putBlob(bytes);
    const { label } = await store.putBlob(enc.encode(canonical({ schema: LIVE_SCHEMA, session, tree, files: listing })));
    await store.setTag(repository, `live-${tree.slice(-16)}`, label);
    return label;
  }

  /**
   * Undo a promote: the live tree back to the one kept just before it (`label`, from promote), exactly. The person asks
   * (`accept`, and `only`, the paths that were kept: what they wrote elsewhere since stays); the door word sees a two-way door, and the apply word a promote of the person's. Gives { answer, restored }.
   */
  async function undoPromote(label, { accept = false, only, as } = {}) {
    const door = await decideDoor(kernels, { reversible: "yes", core: "no", principal: "person", consent: accept ? "fresh" : "none", checks: "none", alternative: "none" });
    if (door !== "go") return { answer: door, restored: 0 };
    // `as`: the files of `only` as they were kept (standingOf). One the person has written in since is theirs: a stale base.
    const now = () => standingOf(filesOf(live, root), only);
    await standing(now, as, "Not undone: you changed these files after keeping them, and Undo would lose that.", { ...PERSON, accept: accept ? "yes" : "none" });
    const record = JSON.parse(dec.decode(await store.getBlob(label) ?? refuse("store.missing", `${label} is not in the store`)));
    if (record.schema !== LIVE_SCHEMA) refuse("agent.undo", `${label} is not a live tree kept by a promote`);
    const writes = await towards(live, record.files, only);
    await save(writes, "undone");
    for (const [path, bytes] of writes) put(live, full(path), bytes);
    const listing = { ...base.listing };
    let paths = only;
    if (only === undefined) paths = Object.keys({ ...listing, ...record.files });
    for (const path of paths) {
      const move = moveBase(1, 1, Number(path in record.files));
      if (move === 2) delete listing[path];
      else listing[path] = record.files[path];
    }
    keepBase(listing);
    return { answer: "apply", restored: writes.filter(([, bytes]) => bytes !== null).length };
  }

  return Object.freeze({
    vfs, get base() { return base.label; }, repository,
    write: (path, bytes, { expect, principal } = {}) => change("write", path, bytes, expect, principal),
    remove: (path, { expect, principal } = {}) => change("remove", path, null, expect, principal),
    checkpoint, restore, giveBack, standing, diff, judged, keep, promote, undoPromote,
    /** The live tree kept by its label now, for an Undo of what follows (a Keep that accepts file by file). */
    snapshot: keepLive,
    checkpoints: () => points.slice(),
  });
}
