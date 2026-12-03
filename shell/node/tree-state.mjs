// One path's state in a file tree (vfs.mjs), and applying it to another tree: how a Node process's worker and the page
// (node-host.mjs) tell each other what changed, a file's bytes and mode, a folder, a link, or that it is gone.
/** A path's state now, as the page applies it: a file's bytes and mode, a folder, a link's target, or null (gone). */
export function stateOf(vfs, path) {
  let stat;
  try { stat = vfs.fs.lstat(path); } catch { return null; }
  if (stat.isDirectory()) return { type: "dir", mode: stat.mode & 0o7777 };
  if (stat.isSymbolicLink()) return { type: "link", target: vfs.fs.readlink(path) };
  return { type: "file", mode: stat.mode & 0o7777, data: vfs.fs.readFile(path) };
}

/** Applies one change to a tree: a file's bytes and mode, a folder, a link, or its removal. */
export function applyState(vfs, path, state) {
  const fs = vfs.fs;
  const there = (() => { try { return fs.lstat(path); } catch { return null; } })();
  if (state === null) { if (there) fs.rm(path, { recursive: true, force: true }); return; }
  const parent = path.slice(0, path.lastIndexOf("/")) || "/";
  if (!fs.exists(parent)) fs.mkdir(parent, { recursive: true });
  if (state.type === "dir") { if (there && !there.isDirectory()) fs.rm(path, { force: true }); if (!there || !there.isDirectory()) fs.mkdir(path, { mode: state.mode }); return; }
  if (there && (there.isDirectory() || there.isSymbolicLink() !== (state.type === "link"))) fs.rm(path, { recursive: true, force: true });
  if (state.type === "link") { if (there?.isSymbolicLink() && fs.readlink(path) === state.target) return; if (there) fs.rm(path, { force: true }); fs.symlink(state.target, path); return; }
  const now = there?.isFile() ? fs.readFile(path) : null;
  if (!now || now.length !== state.data.length || !now.every((b, i) => b === state.data[i])) fs.writeFile(path, state.data, { mode: state.mode });
  if (state.mode !== undefined && there && (there.mode & 0o7777) !== state.mode) fs.chmod(path, state.mode);
}
