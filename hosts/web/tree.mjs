// What a tree from outside the holospace may hold: a FileSystemTree given to mount (or a snapshot or binary export
// read into one), a kept tree read back from the store (persist.mjs), an object pulled from a registry and opened.
//
// It decides nothing. Each entry is put to the runtime kernel's tree word (HK-21, route `tree`):
// `<entry> <name> <depth> <target>`, entry file dir link, name ok empty dot dotdot slash nul long, depth within over
// (256 folders), target none inside outside; answered admit, badname, deep, escapes or malformed. Any answer but admit
// refuses the whole tree (tree.refused, naming the entry and the answer) before any of it is taken in. This module
// only computes those four facts; each distinct request is asked once, so a tree of thousands of files is a handful
// of questions.
import { normalize } from "./vfs.mjs";

export const MAX_DEPTH = 256;
const utf8 = new TextEncoder();
const refuse = (code, message, more = {}) => { throw Object.assign(new Error(message), { code, ...more }); };

/** The kind of a name, as the kernel's `name` field states it. */
export function nameClass(name) {
  if (name === "") return "empty";
  if (name === ".") return "dot";
  if (name === "..") return "dotdot";
  if (name.includes("/")) return "slash";
  if (name.includes("\0")) return "nul";
  if (utf8.encode(name).length > 255) return "long";
  return "ok";
}

/** Whether a link at `at` (a full path) pointing at `target` stays inside the tree rooted at `root`. */
export function targetClass(at, target, root) {
  if (typeof target !== "string" || target === "") return "none";
  const resolved = normalize(target, at.slice(0, at.lastIndexOf("/")) || "/");
  const base = normalize(root);
  return base === "/" || resolved === base || resolved.startsWith(`${base}/`) ? "inside" : "outside";
}

/** The request line for one entry: { type: file|dir|link, name, depth (folders above it, in the tree), at, target, root }. */
export const treeLine = ({ type, name, depth, at, target, root }) =>
  `${type} ${nameClass(name)} ${depth <= MAX_DEPTH ? "within" : "over"} ${type === "link" ? targetClass(at, target, root) : target === undefined ? "none" : "inside"}`;

/** Puts every entry to `decide`; resolves when all are admitted, else refuses with the first refused entry. */
export async function admitEntries(entries, decide) {
  if (typeof decide !== "function") refuse("tree.decide", "a tree from outside needs the runtime kernel's tree word");
  const asked = new Map();
  for (const entry of entries) {
    const line = treeLine(entry);
    if (!asked.has(line)) asked.set(line, String(await decide(line)).trim());
    const answer = asked.get(line);
    if (answer !== "admit") refuse("tree.refused", `${entry.at}: the kernel answered ${answer} to "${line}"`, { answer, path: entry.at, line });
  }
  return { entries: entries.length, asked: asked.size };
}

/** The entries of a FileSystemTree to be mounted at `root` (a full path), for admitEntries. */
export function fileSystemTreeEntries(tree, root = "/") {
  const out = [];
  const walk = (t, at, depth) => {
    if (depth > MAX_DEPTH + 1) return; // deep enough to be refused; the walk goes no further
    for (const name of Object.keys(t)) {
      const entry = t[name];
      const full = at === "/" ? `/${name}` : `${at}/${name}`;
      if (entry?.directory) { out.push({ type: "dir", name, depth, at: full, root }); walk(entry.directory, full, depth + 1); }
      else if (typeof entry?.file?.symlink === "string") out.push({ type: "link", name, depth, at: full, target: entry.file.symlink, root });
      else out.push({ type: "file", name, depth, at: full, root });
    }
  };
  walk(tree, normalize(root), 0);
  return out;
}

/** The entries of a kept tree (vfs.mjs snapshot form: inodes, folders by children) rooted at "/", for admitEntries. */
export function inodeEntries(table) {
  const out = [];
  const walk = (id, at, depth, seen) => {
    const node = table.inodes[id];
    if (node?.type !== "dir" || seen.has(id) || depth > MAX_DEPTH + 1) return;
    seen.add(id);
    for (const [name, child] of node.children) {
      const entry = table.inodes[child];
      const full = at === "/" ? `/${name}` : `${at}/${name}`;
      out.push({ type: entry?.type === "dir" ? "dir" : entry?.type === "link" ? "link" : "file", name, depth, at: full, target: entry?.type === "link" ? entry.target : undefined, root: "/" });
      if (entry?.type === "dir") walk(child, full, depth + 1, seen);
    }
  };
  walk(0, "/", 0, new Set());
  return out;
}
