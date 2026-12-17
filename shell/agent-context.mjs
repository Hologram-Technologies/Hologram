// Context packs (docs/CURSOR-PARITY.md 1.4, HK-26): what a model is shown, as one object named by its κ.
//
// A pack is built from items (files of the live tree, a terminal's output, diagnostics, remote pages). Each item is
// put to the agent kernel's context word with facts this module computes: whether its path is inside the workspace,
// whether an ignore file names it, whether it is of a secret-bearing class, its size against the cap, whether it is
// the person's own or fetched. Only what the kernel admits enters; what it refuses is named in the pack, by path and
// answer, never by content. The pack's bytes are canonical (sorted keys, items in the order given), so the same items
// make the same pack and the same κ on every device.
import { labelOf } from "./store.mjs";
import { ask } from "./agent-kernel.mjs";

export const PACK_SCHEMA = "holospace/context-pack/1";
export const ITEM_CAP = 262144;
export const IGNORE_FILES = Object.freeze([".cursorignore", ".holoignore", ".gitignore"]);
/** Ignored whatever the ignore files say, as Cursor ignores them by default (section 2): environment files, git's own folder, lock files. */
export const DEFAULT_IGNORES = Object.freeze([".env", ".env.*", ".git/", "package-lock.json", "pnpm-lock.yaml", "yarn.lock"]);
/** The secret-bearing classes: such a file enters only by the person's grant. */
export const SECRET_PATTERNS = Object.freeze(["id_*", "!id_*.*", "!id_*/", "id_rsa*", "id_dsa*", "id_ecdsa*", "id_ed25519*", "!id_*.pub", ".env", ".env.*", "*.pem", "*.key", "*.p12", "*.pfx", "*.ppk", ".ssh/", ".aws/", ".npmrc", ".netrc", ".git-credentials", ".pgpass", ".pypirc", "**/.docker/config.json", "**/.kube/config", "credentials.json", "service-account*.json", "*.keystore"]);

const enc = new TextEncoder();
const dec = new TextDecoder();
const refuse = (code, message) => { throw Object.assign(new Error(message), { code }); };

/** JSON with keys sorted at every level: one byte string per value. */
export function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(",")}}`;
  return JSON.stringify(value);
}
export const kappaOf = (value) => labelOf(enc.encode(canonical(value)));

/** One gitignore-style pattern as a test of a path relative to the root ("a/b.txt"); `dir` says the path is a folder. */
function compile(raw) {
  let pattern = raw.trim();
  if (pattern === "" || pattern.startsWith("#")) return null;
  const negate = pattern.startsWith("!");
  if (negate) pattern = pattern.slice(1);
  const dirOnly = pattern.endsWith("/");
  if (dirOnly) pattern = pattern.slice(0, -1);
  const anchored = pattern.startsWith("/") || pattern.slice(0, -1).includes("/");
  if (pattern.startsWith("/")) pattern = pattern.slice(1);
  let re = "";
  for (let i = 0; i < pattern.length; i += 1) {
    const c = pattern[i];
    if (c === "*" && pattern[i + 1] === "*") { re += pattern[i + 2] === "/" ? "(?:.*/)?" : ".*"; i += pattern[i + 2] === "/" ? 2 : 1; }
    else if (c === "*") re += "[^/]*";
    else if (c === "?") re += "[^/]";
    else re += c.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  const test = new RegExp(anchored ? `^${re}$` : `(?:^|/)${re}$`);
  return { negate, dirOnly, test };
}

/** A matcher over ignore-file text: `(path, dir)` is true when the path, or a folder above it, is ignored. */
export function ignoreMatcher(...texts) {
  const rules = texts.flatMap((t) => String(t ?? "").split(/\r?\n/)).map(compile).filter(Boolean);
  const one = (path, dir) => {
    let ignored = false;
    for (const r of rules) if ((!r.dirOnly || dir) && r.test.test(path)) ignored = !r.negate;
    return ignored;
  };
  return (path, dir = false) => {
    const parts = path.split("/");
    for (let i = 1; i < parts.length; i += 1) if (one(parts.slice(0, i).join("/"), true)) return true;
    return one(path, dir);
  };
}
const secretMatcher = ignoreMatcher(SECRET_PATTERNS.join("\n"));
export const isSecretClass = (path) => secretMatcher(path);

/**
 * Reads the workspace's ignore files from `fs` (a vfs's fs: readFile, exists), under `root`, and gives a matcher of
 * paths relative to the root. Defaults come first, so an ignore file can only add.
 */
export function workspaceIgnores(fs, root = "/") {
  const texts = [DEFAULT_IGNORES.join("\n")];
  for (const name of IGNORE_FILES) {
    const path = `${root.replace(/\/$/, "")}/${name}`;
    if (fs.exists(path)) texts.push(dec.decode(fs.readFile(path)));
  }
  return ignoreMatcher(...texts);
}

/** A path inside the workspace: relative, no empty, "." or ".." parts, no NUL or backslash. Null when it is not one. */
export function insideOf(root, path) {
  const base = root.replace(/\/$/, "");
  if (typeof path !== "string" || path.includes("\0") || path.includes("\\")) return null;
  const full = path.startsWith("/") ? path : `${base}/${path}`;
  if (!full.startsWith(`${base}/`)) return null;
  const rel = full.slice(base.length + 1);
  return rel.split("/").every((p) => p !== "" && p !== "." && p !== "..") ? rel : null;
}

/**
 * Builds a pack. `items` are { path, lines? } (a file of `fs`, or lines [from, to] of it), or { name, text, origin: "remote", fetch } (fetched content;
 * fetch is what the egress word answered: "allowed" or "refused"), or { name, text } (the person's own: a terminal's
 * output, diagnostics). `grants` is the set of secret-bearing paths the person granted. `privacy` is the pack's class
 * ("open", "private", "local"), the person's setting for this holospace. Gives { label, bytes, pack, text }:
 * `text` is the prompt the items render to, `label` the κ of the canonical pack, which names the items by their κ.
 */
export async function buildPack({ kernels, fs, root = "/workspace", items, grants = new Set(), privacy = "open", cap = ITEM_CAP }) {
  if (!["open", "private", "local"].includes(privacy)) refuse("agent.pack", `${JSON.stringify(privacy)} is not a privacy class`);
  const ignored = workspaceIgnores(fs, root);
  const admitted = [];
  const refused = [];
  for (const item of items) {
    let rel = null, bytes, facts;
    if (typeof item.path === "string") {
      rel = insideOf(root, item.path);
      const full = rel === null ? null : `${root.replace(/\/$/, "")}/${rel}`;
      // `text`: the editor's copy of a file of the workspace (what the person has typed, saved or not); the facts are
      // still the path's, so an ignored or secret-bearing file is refused whatever text comes with it.
      const edited = typeof item.text === "string" && full !== null;
      const present = edited || (full !== null && fs.exists(full) && fs.stat(full).isFile());
      bytes = edited ? enc.encode(item.text) : present ? fs.readFile(full) : new Uint8Array(0);
      // A range of lines (1-based, inclusive): the facts are the file's; only the lines asked for are carried.
      if (Array.isArray(item.lines) && present) bytes = enc.encode(dec.decode(bytes).split("\n").slice(item.lines[0] - 1, item.lines[1]).join("\n"));
      facts = {
        place: rel !== null && present ? "workspace" : "outside",
        ignored: rel !== null && ignored(rel) ? "yes" : "no",
        kind: rel !== null && isSecretClass(rel) ? "secret" : "plain",
        grant: rel !== null && grants.has(rel) ? "granted" : "none",
        origin: "local", fetch: "none",
        size: bytes.length <= cap ? "within" : "over",
      };
    } else {
      bytes = enc.encode(String(item.text ?? ""));
      const remote = item.origin === "remote";
      facts = {
        place: "workspace", ignored: "no", kind: "plain", grant: "none",
        origin: remote ? "remote" : "local",
        fetch: remote ? (item.fetch === "allowed" ? "allowed" : item.fetch === "refused" ? "refused" : "none") : "none",
        size: bytes.length <= cap ? "within" : "over",
      };
    }
    const name = (rel ?? item.path ?? item.name ?? "") + (Array.isArray(item.lines) && typeof item.path === "string" ? `:${item.lines[0]}-${item.lines[1]}` : "");
    const answer = await ask(kernels, "context", facts);
    if (answer === "admit" || answer === "untrusted") admitted.push({ name, label: labelOf(bytes), size: bytes.length, trust: answer === "admit" ? "own" : "untrusted", bytes });
    else refused.push({ name: String(name), answer });
  }
  const pack = {
    schema: PACK_SCHEMA, privacy,
    items: admitted.map(({ name, label, size, trust }) => ({ name, label, size, trust })),
    refused,
    untrusted: admitted.some((i) => i.trust === "untrusted"),
  };
  const bytes = enc.encode(canonical(pack));
  const text = admitted.map((i) => `<item name=${JSON.stringify(i.name)} label="${i.label}" trust="${i.trust}">\n${dec.decode(i.bytes)}\n</item>`).join("\n");
  return { label: labelOf(bytes), bytes, pack, text };
}
