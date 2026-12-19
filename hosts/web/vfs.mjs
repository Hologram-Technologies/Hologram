// The live file system of a holospace: one tree in memory that Node processes, WASI programs, the IDE and the API all
// see at once, so a file written by one is the file the next reads, with no copy in and out.
//
// It is synchronous at its core (a worker's readFileSync reaches it through blocking.mjs) and Node-shaped: paths are
// absolute and POSIX, errors carry Node's `code`, `errno`, `syscall` and `path`, and a change is announced to
// watchers as Node's fs.watch announces it ('rename' for a name that appears or goes, 'change' for content).
// Directories, files, symbolic links and hard links; modes; modification, change and birth times kept per inode.
// It decides nothing: whether a holospace may touch a path is the workspace and gate kernels' (workspace.mjs).
//
// Durability is not here: `snapshot()` and `restore()` give and take the whole tree as plain data, which the store
// keeps under its κ-label.

const ERRNO = { ENOENT: -2, EEXIST: -17, ENOTDIR: -20, EISDIR: -21, EINVAL: -22, ENOTEMPTY: -39, ELOOP: -40, EPERM: -1, EXDEV: -18 };
const MESSAGE = { ENOENT: "no such file or directory", EEXIST: "file already exists", ENOTDIR: "not a directory", EISDIR: "illegal operation on a directory", EINVAL: "invalid argument", ENOTEMPTY: "directory not empty", ELOOP: "too many symbolic links encountered", EPERM: "operation not permitted", EXDEV: "cross-device link not permitted" };
/** As Linux: at most this many symbolic links followed while resolving one path. */
// Taken when this module loads, before any process has put its own in the global's place.
const PLATFORM_MICROTASK = globalThis.queueMicrotask.bind(globalThis);

export const SYMLOOP_MAX = 40;

export function fsError(code, syscall, path, dest) {
  const error = new Error(`${code}: ${MESSAGE[code]}, ${syscall} '${path}'${dest === undefined ? "" : ` -> '${dest}'`}`);
  return Object.assign(error, { code, errno: ERRNO[code], syscall, path, ...(dest === undefined ? {} : { dest }) });
}

const S_IFDIR = 0o040000, S_IFREG = 0o100000, S_IFLNK = 0o120000;
const enc = new TextEncoder();
const bytesOf = (data, encoding) => (typeof data === "string" ? (encoding === "base64" ? Uint8Array.from(atob(data), (c) => c.charCodeAt(0)) : enc.encode(data)) : data instanceof Uint8Array ? data : new Uint8Array(data));

/** POSIX normalisation of an absolute path; a relative one is taken from `cwd`. Never above the root. */
export function normalize(path, cwd = "/") {
  if (typeof path !== "string" || path.includes("\0")) throw fsError("EINVAL", "path", String(path));
  const parts = [];
  for (const part of (path.startsWith("/") ? path : `${cwd}/${path}`).split("/")) {
    if (part === "" || part === ".") continue;
    if (part === "..") parts.pop(); else parts.push(part);
  }
  return `/${parts.join("/")}`;
}
const split = (path) => { const at = path.lastIndexOf("/"); return [path.slice(0, at) || "/", path.slice(at + 1)]; };

export function createVfs({ now = () => Date.now() } = {}) {
  let inodes = 0;
  const node = (type, mode) => { const t = now(); return { ino: (inodes += 1), type, mode, nlink: type === "dir" ? 2 : 1, atime: t, mtime: t, ctime: t, birthtime: t, ...(type === "dir" ? { children: new Map() } : type === "file" ? { data: new Uint8Array(0) } : { target: "" }) }; };
  let root = node("dir", 0o755);
  const watchers = new Set();
  // The platform's own microtask queue, taken when the tree is made. A Node process puts its own queueMicrotask in the
  // global's place, and that one runs nothing once the process has ended: a change written just before process.exit()
  // was then never announced, so it never left the process's copy of the tree (tsc ends that way after every build).
  const announce = PLATFORM_MICROTASK;

  // Resolve a path to { parent, name, node }: every component but the last always followed; the last only when
  // `follow`. `node` is null when the last component does not exist (its parent does).
  function walk(path, syscall, follow = true, depth = { links: 0 }) {
    const full = normalize(path);
    if (full === "/") return { parent: null, name: "", node: root, path: "/" };
    const parts = full.slice(1).split("/");
    let dir = root, at = "";
    for (let i = 0; i < parts.length; i += 1) {
      if (dir.type !== "dir") throw fsError("ENOTDIR", syscall, path);
      const name = parts[i];
      let next = dir.children.get(name) ?? null;
      const last = i === parts.length - 1;
      if (next?.type === "link" && (!last || follow)) {
        if ((depth.links += 1) > SYMLOOP_MAX) throw fsError("ELOOP", syscall, path);
        const target = walk(normalize(next.target, at || "/"), syscall, true, depth);
        if (!target.node) { if (last) return { ...target, path: target.path }; throw fsError("ENOENT", syscall, path); }
        next = target.node;
        if (last) return target;
        dir = next; at = target.path; continue;
      }
      if (last) return { parent: dir, name, node: next, path: `${at}/${name}` };
      if (!next) throw fsError("ENOENT", syscall, path);
      dir = next; at = `${at}/${name}`;
    }
    throw fsError("EINVAL", syscall, path);
  }
  const existing = (path, syscall, follow = true) => { const found = walk(path, syscall, follow); if (!found.node) throw fsError("ENOENT", syscall, path); return found; };

  // Watchers hear a change at `path` (a full path) as Node does: the name relative to the watched path.
  function tell(event, path) {
    for (const watcher of watchers) {
      const base = watcher.path;
      let relative = null;
      if (path === base) relative = split(path)[1];
      else if (path.startsWith(base === "/" ? "/" : `${base}/`)) {
        const rest = path.slice(base === "/" ? 1 : base.length + 1);
        if (watcher.recursive || !rest.includes("/")) relative = rest;
      }
      if (relative !== null) announce(() => { if (!watcher.closed) watcher.listener(event, relative); });
    }
  }
  const touch = (n) => { const t = now(); n.mtime = t; n.ctime = t; };

  function statOf(n) {
    const kind = n.type === "dir" ? S_IFDIR : n.type === "file" ? S_IFREG : S_IFLNK;
    // A file not yet read (its bytes still a Blob, see restore) is not read for its size.
    const size = n.type === "file" ? (n.blobSize ?? n.data.length) : n.type === "link" ? enc.encode(n.target).length : 4096;
    return {
      dev: 1, ino: n.ino, mode: kind | n.mode, nlink: n.nlink, uid: 1000, gid: 1000, rdev: 0, size, blksize: 4096, blocks: Math.ceil(size / 512),
      atimeMs: n.atime, mtimeMs: n.mtime, ctimeMs: n.ctime, birthtimeMs: n.birthtime,
      isFile: () => n.type === "file", isDirectory: () => n.type === "dir", isSymbolicLink: () => n.type === "link",
      isBlockDevice: () => false, isCharacterDevice: () => false, isFIFO: () => false, isSocket: () => false,
    };
  }

  const fs = {
    stat: (path) => statOf(existing(path, "stat").node),
    lstat: (path) => statOf(existing(path, "lstat", false).node),
    exists(path) { try { return Boolean(walk(path, "access").node); } catch { return false; } },
    realpath: (path) => existing(path, "realpath").path,
    readFile(path, encoding = null) {
      const { node: n } = existing(path, "open");
      if (n.type === "dir") throw fsError("EISDIR", "read", path);
      n.atime = now();
      const copy = n.data.slice();
      return encoding && encoding !== "buffer" ? new TextDecoder(encoding === "utf-8" ? "utf8" : encoding).decode(copy) : copy;
    },
    /** A file's bytes as held, not a copy: for a reader that takes a part at a time (a descriptor's read). Not to be changed. */
    view(path) { const { node: n } = existing(path, "open"); if (n.type === "dir") throw fsError("EISDIR", "read", path); n.atime = now(); return n.data; },
    writeFile(path, data, { encoding, mode = 0o644, flag = "w" } = {}) {
      const found = walk(path, "open");
      if (!found.parent && found.node === root) throw fsError("EISDIR", "open", path);
      const bytes = bytesOf(data, encoding);
      if (found.node) {
        if (found.node.type === "dir") throw fsError("EISDIR", "open", path);
        if (flag === "wx") throw fsError("EEXIST", "open", path);
        found.node.data = flag === "a" ? concat(found.node.data, bytes) : bytes.slice();
        touch(found.node);
        tell("change", found.path);
        return;
      }
      if (found.parent.type !== "dir") throw fsError("ENOTDIR", "open", path);
      const n = node("file", mode);
      n.data = bytes.slice();
      found.parent.children.set(found.name, n);
      touch(found.parent);
      tell("rename", found.path);
    },
    appendFile(path, data, options = {}) { fs.writeFile(path, data, { ...options, flag: "a" }); },
    mkdir(path, { recursive = false, mode = 0o755 } = {}) {
      const full = normalize(path);
      if (recursive) {
        let made;
        let at = "";
        for (const part of full.slice(1).split("/").filter(Boolean)) {
          at = `${at}/${part}`;
          const found = walk(at, "mkdir");
          if (found.node) { if (found.node.type !== "dir") throw fsError("ENOTDIR", "mkdir", path); continue; }
          found.parent.children.set(found.name, node("dir", mode)); found.parent.nlink += 1; touch(found.parent);
          made ??= at;
          tell("rename", at);
        }
        return made;
      }
      const found = walk(path, "mkdir", false);
      if (found.node) throw fsError("EEXIST", "mkdir", path);
      found.parent.children.set(found.name, node("dir", mode)); found.parent.nlink += 1; touch(found.parent);
      tell("rename", found.path);
      return undefined;
    },
    readdir(path, { withFileTypes = false } = {}) {
      const { node: n } = existing(path, "scandir");
      if (n.type !== "dir") throw fsError("ENOTDIR", "scandir", path);
      const names = [...n.children.keys()].sort();
      if (!withFileTypes) return names;
      return names.map((name) => { const c = n.children.get(name); return { name, isFile: () => c.type === "file", isDirectory: () => c.type === "dir", isSymbolicLink: () => c.type === "link" }; });
    },
    unlink(path) {
      const found = existing(path, "unlink", false);
      if (found.node.type === "dir") throw fsError("EISDIR", "unlink", path);
      found.parent.children.delete(found.name); found.node.nlink -= 1; found.node.ctime = now(); touch(found.parent);
      tell("rename", found.path);
    },
    rmdir(path) {
      const found = existing(path, "rmdir", false);
      if (found.node.type !== "dir") throw fsError("ENOTDIR", "rmdir", path);
      if (found.node === root) throw fsError("EPERM", "rmdir", path);
      if (found.node.children.size) throw fsError("ENOTEMPTY", "rmdir", path);
      found.parent.children.delete(found.name); found.parent.nlink -= 1; touch(found.parent);
      tell("rename", found.path);
    },
    rm(path, { recursive = false, force = false } = {}) {
      let found;
      try { found = existing(path, "rm", false); } catch (error) { if (force && error.code === "ENOENT") return; throw error; }
      if (found.node.type === "dir") {
        if (!recursive) throw Object.assign(fsError("EISDIR", "rm", path), { code: "ERR_FS_EISDIR" });
        for (const name of [...found.node.children.keys()]) fs.rm(`${found.path}/${name}`, { recursive, force });
        return fs.rmdir(found.path);
      }
      return fs.unlink(found.path);
    },
    rename(from, to) {
      const a = existing(from, "rename", false);
      const b = walk(to, "rename", false);
      if (a.node === root) throw fsError("EPERM", "rename", from, to);
      if (a.node.type === "dir" && (b.path === a.path || b.path.startsWith(`${a.path}/`))) { if (b.path === a.path) return; throw fsError("EINVAL", "rename", from, to); }
      if (b.node) {
        if (b.node.type === "dir" && a.node.type !== "dir") throw fsError("EISDIR", "rename", from, to);
        if (b.node.type !== "dir" && a.node.type === "dir") throw fsError("ENOTDIR", "rename", from, to);
        if (b.node.type === "dir" && b.node.children.size) throw fsError("ENOTEMPTY", "rename", from, to);
      }
      a.parent.children.delete(a.name);
      b.parent.children.set(b.name, a.node);
      a.node.ctime = now(); touch(a.parent); touch(b.parent);
      tell("rename", a.path); tell("rename", b.path);
    },
    copyFile(from, to) { fs.writeFile(to, fs.readFile(from), { mode: existing(from, "copyfile").node.mode }); },
    symlink(target, path) {
      const found = walk(path, "symlink", false);
      if (found.node) throw fsError("EEXIST", "symlink", target, path);
      const n = node("link", 0o777); n.target = target;
      found.parent.children.set(found.name, n); touch(found.parent);
      tell("rename", found.path);
    },
    readlink(path) {
      const { node: n } = existing(path, "readlink", false);
      if (n.type !== "link") throw fsError("EINVAL", "readlink", path);
      return n.target;
    },
    link(existingPath, path) {
      const a = existing(existingPath, "link", false);
      if (a.node.type === "dir") throw fsError("EPERM", "link", existingPath, path);
      const b = walk(path, "link", false);
      if (b.node) throw fsError("EEXIST", "link", existingPath, path);
      b.parent.children.set(b.name, a.node); a.node.nlink += 1; a.node.ctime = now(); touch(b.parent);
      tell("rename", b.path);
    },
    chmod(path, mode) { const { node: n } = existing(path, "chmod"); n.mode = mode & 0o7777; n.ctime = now(); },
    utimes(path, atime, mtime) { const { node: n } = existing(path, "utime"); n.atime = Number(atime) * (atime instanceof Date ? 1 : 1000); n.mtime = Number(mtime) * (mtime instanceof Date ? 1 : 1000); n.ctime = now(); },
    truncate(path, length = 0) { const { node: n, path: full } = existing(path, "open"); if (n.type !== "file") throw fsError("EISDIR", "open", path); const out = new Uint8Array(length); out.set(n.data.subarray(0, length)); n.data = out; touch(n); tell("change", full); },
    /** Node's fs.watch: returns { close() }. */
    watch(path, options, listener) {
      if (typeof options === "function") [options, listener] = [{}, options];
      const { path: full } = existing(path, "watch");
      const watcher = { path: full, recursive: Boolean(options?.recursive), listener: listener ?? (() => {}), closed: false };
      watchers.add(watcher);
      return { close() { watcher.closed = true; watchers.delete(watcher); } };
    },
  };

  /** The tree under `path` as WebContainers' FileSystemTree (files, directories, symbolic links). */
  function tree(path = "/", { includes = null, excludes = null } = {}) {
    const { node: start } = existing(path, "export");
    const walkTree = (n, at) => {
      const out = {};
      for (const [name, child] of [...n.children].sort(([a], [b]) => (a < b ? -1 : 1))) {
        const here = at ? `${at}/${name}` : name;
        if (excludes?.some((g) => glob(g, here)) && !includes?.some((g) => glob(g, here))) continue;
        if (child.type === "dir") out[name] = { directory: walkTree(child, here) };
        else if (child.type === "link") out[name] = { file: { symlink: child.target } };
        else out[name] = { file: { contents: child.data.slice() } };
      }
      return out;
    };
    return walkTree(start, "");
  }
  /** Writes a FileSystemTree under `at` (which must exist), as WebContainer.mount does. */
  function mount(treeIn, at = "/") {
    const { node: base, path: full } = existing(at, "mount");
    if (base.type !== "dir") throw fsError("ENOTDIR", "mount", at);
    const put = (t, dir) => {
      for (const [name, entry] of Object.entries(t)) {
        const path = dir === "/" ? `/${name}` : `${dir}/${name}`;
        if (entry.directory) { if (!fs.exists(path)) fs.mkdir(path); put(entry.directory, path); }
        else if (typeof entry.file?.symlink === "string") { if (fs.exists(path)) fs.rm(path, { recursive: true }); fs.symlink(entry.file.symlink, path); }
        else fs.writeFile(path, entry.file?.contents ?? "");
      }
    };
    put(treeIn, full);
  }

  /**
   * The whole tree as plain data, inodes and hard links kept, for the store. With `copy: false` a file's `data` is
   * its bytes as held, not a copy: the same array for as long as the file is not written, so a caller can know an
   * unchanged file by identity (persist.mjs). Such a caller must not change them.
   */
  function snapshot({ copy = true } = {}) {
    const seen = new Map();
    const list = [];
    const visit = (n) => {
      if (seen.has(n)) return seen.get(n);
      const id = list.length; seen.set(n, id);
      const entry = { type: n.type, mode: n.mode, atime: n.atime, mtime: n.mtime, ctime: n.ctime, birthtime: n.birthtime };
      list.push(entry);
      if (n.type === "dir") entry.children = [...n.children].map(([name, c]) => [name, visit(c)]);
      else if (n.type === "file") entry.data = copy ? n.data.slice() : n.data;
      else entry.target = n.target;
      return id;
    };
    visit(root);
    return { version: 1, inodes: list };
  }
  function restore(data) {
    if (data?.version !== 1 || !Array.isArray(data.inodes) || data.inodes[0]?.type !== "dir") throw fsError("EINVAL", "restore", "/");
    inodes = 0;
    const made = data.inodes.map((e) => { const n = node(e.type, e.mode); Object.assign(n, { atime: e.atime, mtime: e.mtime, ctime: e.ctime, birthtime: e.birthtime }); if (e.type === "file") { if (isBlob(e.data)) lazyBytes(n, e.data); else n.data = new Uint8Array(e.data); } if (e.type === "link") n.target = e.target; return n; });
    for (const n of made) if (n.type === "file" || n.type === "link") n.nlink = 0;
    data.inodes.forEach((e, i) => { if (e.type === "dir") for (const [name, id] of e.children) { made[i].children.set(name, made[id]); if (made[id].type === "dir") made[i].nlink += 1; else made[id].nlink += 1; } });
    root = made[0];
    tell("rename", "/");
  }

  return { fs, tree, mount, snapshot, restore };
}

// A file whose bytes came as a Blob (shared by reference, not copied, when a tree is sent to a worker): read when first
// used, with FileReaderSync (a worker's synchronous read of a Blob), and from then on held as bytes; written, it holds
// what was written. Its size is the Blob's until then.
const isBlob = (x) => typeof Blob === "function" && x instanceof Blob;
function lazyBytes(n, blob) {
  n.blobSize = blob.size;
  const hold = (bytes) => { delete n.blobSize; Object.defineProperty(n, "data", { value: bytes, writable: true, enumerable: true, configurable: true }); return bytes; };
  Object.defineProperty(n, "data", {
    get: () => hold(new Uint8Array(new FileReaderSync().readAsArrayBuffer(blob))),
    set: (bytes) => { hold(bytes); },
    enumerable: true, configurable: true,
  });
}

/**
 * A tree as a worker takes it, cheaply: its snapshot with each file's bytes as a Blob, made once per version of the
 * file (the same bytes give the same Blob), so a tree sent to many workers is held once, not once per worker.
 */
const blobs = new WeakMap();
export function sharedSnapshot(vfs) {
  const data = vfs.snapshot({ copy: false });
  for (const entry of data.inodes) {
    if (entry.type !== "file" || entry.data.length < 1024) continue;
    let blob = blobs.get(entry.data);
    if (!blob) { blob = new Blob([entry.data]); blobs.set(entry.data, blob); }
    entry.data = blob;
  }
  return data;
}

function concat(a, b) { const out = new Uint8Array(a.length + b.length); out.set(a); out.set(b, a.length); return out; }

/** The glob subset WebContainers' export takes: `*` within a name, `**` across names, `?` one character. */
export function glob(pattern, path) {
  // `dir/**` names the folder as well as everything in it, so excluding it leaves no empty folder behind.
  if (pattern.endsWith("/**") && glob(pattern.slice(0, -3), path)) return true;
  let re = "";
  for (let i = 0; i < pattern.length; i += 1) {
    const c = pattern[i];
    if (c === "*" && pattern[i + 1] === "*") { re += ".*"; i += 1; if (pattern[i + 1] === "/") i += 1; }
    else if (c === "*") re += "[^/]*";
    else if (c === "?") re += "[^/]";
    else re += c.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${re}(/.*)?$`).test(path);
}

/**
 * The live tree as the shell's workspace provider (workspace.mjs), rooted at `root`, so the gate (gatedProvider),
 * quotas, the workbench and WASI programs reach the same files Node processes do. Its paths are workspace paths
 * (no leading slash), held by checkPath there; `fs.request` for an op it does not know.
 */
export async function vfsProvider(vfs, root = "/") {
  const { workspaceProvider } = await import("./workspace.mjs");
  const at = (path) => normalize(path === "" ? root : `${root}/${path}`);
  const missing = (error) => { if (error?.code === "ENOENT" || error?.code === "ENOTDIR") return null; throw error; };
  const provider = workspaceProvider(async (_kind, { op, path, to, data, files }) => {
    const fs = vfs.fs;
    switch (op) {
      case "stat": try { const s = fs.stat(at(path)); return { dir: s.isDirectory(), size: s.isDirectory() ? 0 : s.size }; } catch (error) { return missing(error); }
      case "list": try {
        if (!fs.stat(at(path)).isDirectory()) return null;
        return fs.readdir(at(path)).map((name) => { const s = fs.stat(`${at(path)}/${name}`); return { name, dir: s.isDirectory(), size: s.isDirectory() ? 0 : s.size }; });
      } catch (error) { return missing(error); }
      case "read": try { return { bytes: fs.readFile(at(path)) }; } catch (error) { if (error?.code === "EISDIR") return null; return missing(error); }
      case "mkdir": fs.mkdir(at(path), { recursive: true }); return true;
      case "write": fs.writeFile(at(path), data); return true;
      case "writeAll": for (const [p, bytes] of files) { const full = at(p); fs.mkdir(full.slice(0, full.lastIndexOf("/")) || "/", { recursive: true }); fs.writeFile(full, bytes); } return true;
      case "delete": if (!fs.exists(at(path))) return false; fs.rm(at(path), { recursive: true }); return true;
      case "rename": if (!fs.exists(at(path))) return false; if (fs.exists(at(to))) fs.rm(at(to), { recursive: true }); fs.mkdir(at(to).slice(0, at(to).lastIndexOf("/")) || "/", { recursive: true }); fs.rename(at(path), at(to)); return true;
      default: throw Object.assign(new Error(`the live tree has no ${op}`), { code: "fs.request" });
    }
  });
  // The whole tree under the root in one synchronous walk, [path, bytes | null for a folder], for a program that is
  // given the workspace whole (wasi.mjs): one pass over memory instead of an asynchronous call per file and folder.
  // Symbolic links are followed as the provider's own reads follow them; a link that loops or dangles is left out.
  const files = ({ limit = Infinity } = {}) => {
    const out = [];
    const visit = (full, relative) => {
      for (const name of vfs.fs.readdir(full)) {
        if (out.length >= limit) return;
        const childFull = `${full === "/" ? "" : full}/${name}`;
        const childRelative = relative ? `${relative}/${name}` : name;
        let stat;
        try { stat = vfs.fs.stat(childFull); } catch { continue; }
        if (stat.isDirectory()) { out.push([childRelative, null]); visit(childFull, childRelative); }
        else out.push([childRelative, vfs.fs.readFile(childFull)]);
      }
    };
    visit(normalize(root), "");
    return out;
  };
  // Each change under the root, as the workspace path it is at, for a running program to be told of (wasi.mjs).
  const subscribe = (listener) => vfs.fs.watch(normalize(root), { recursive: true }, (_event, name) => listener(name));
  return Object.freeze({ ...provider, files, subscribe });
}
