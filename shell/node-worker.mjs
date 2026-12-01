// The worker of one Node process (node/runtime.mjs), started by node-host.mjs and ended when the process exits.
// It is given { run: { snapshot, argv, env, cwd, root, table } }: a copy of the live tree (vfs.snapshot()), and the
// runtime kernel's resolve answers. Everything the process does to its files is synchronous here, as Node's fs is,
// and each change is posted back as it happens ({ changes: [[path, state]] }, gathered within one turn), so the page
// takes it into the live tree while the program runs. Output goes as { output: fd, text }, then { exit: code }.
import { createVfs } from "./vfs.mjs";
import { runNode } from "./node/runtime.mjs";

const port = await (async () => {
  if (typeof self === "object" && typeof self.postMessage === "function" && typeof WorkerGlobalScope !== "undefined") {
    return { on: (take) => { self.onmessage = (event) => take(event.data); }, post: (message) => self.postMessage(message) };
  }
  const { parentPort } = await import(/* @vite-ignore */ "node:worker_threads");
  return { on: (take) => parentPort.on("message", take), post: (message) => parentPort.postMessage(message) };
})();

/** A path's state now, as the page applies it: a file's bytes and mode, a folder, a link's target, or null (gone). */
function stateOf(vfs, path) {
  let stat;
  try { stat = vfs.fs.lstat(path); } catch { return null; }
  if (stat.isDirectory()) return { type: "dir", mode: stat.mode & 0o7777 };
  if (stat.isSymbolicLink()) return { type: "link", target: vfs.fs.readlink(path) };
  return { type: "file", mode: stat.mode & 0o7777, data: vfs.fs.readFile(path) };
}

port.on(({ run }) => {
  if (!run) return;
  const vfs = createVfs();
  vfs.restore(run.snapshot);
  // Changes, gathered for one turn and sent in order of first change; a folder's own entries follow it.
  const pending = new Set();
  let timer = null;
  const flush = () => {
    timer = null;
    if (pending.size === 0) return;
    const paths = [...pending];
    pending.clear();
    port.post({ changes: paths.map((path) => [path, stateOf(vfs, path)]) });
  };
  vfs.fs.watch("/", { recursive: true }, (_event, name) => {
    const path = `/${name}`;
    pending.add(path);
    // A folder made with entries in it: its entries are posted too (the watch names the folder once).
    try { if (vfs.fs.stat(path).isDirectory()) for (const entry of walk(vfs, path)) pending.add(entry); } catch { /* gone */ }
    timer ??= setTimeout(flush, 0);
  });
  const process = runNode({ ...run, vfs, write: (fd, text) => port.post({ output: fd, text }) });
  process.exit.then((code) => { flush(); port.post({ exit: code }); });
});
port.post({ ready: true });

function* walk(vfs, dir) {
  for (const name of vfs.fs.readdir(dir)) {
    const path = `${dir === "/" ? "" : dir}/${name}`;
    yield path;
    try { if (vfs.fs.lstat(path).isDirectory()) yield* walk(vfs, path); } catch { /* gone */ }
  }
}
