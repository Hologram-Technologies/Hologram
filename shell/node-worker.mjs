// The worker of one Node process (node/runtime.mjs), started by node-host.mjs and ended when the process exits.
// It is given { run: { snapshot, argv, env, cwd, root, table } }: a copy of the live tree (vfs.snapshot()), and the
// runtime kernel's resolve answers. Everything the process does to its files is synchronous here, as Node's fs is,
// and each change is posted back as it happens ({ changes: [[path, state]] }, gathered within one turn), so the page
// takes it into the live tree while the program runs. What others change in the live tree comes the other way
// ({ external: [[path, state]] }) and is applied here, not posted back. Output goes as { output: fd, text }, then
// { exit: code }. A child process (child_process) is asked of the page ({ spawn }) and answered by it ({ child },
// { childExit }, { childError }).
import { createVfs } from "./vfs.mjs";
import { runNode } from "./node/runtime.mjs";
import { applyState, stateOf } from "./node/tree-state.mjs";

const port = await (async () => {
  if (typeof self === "object" && typeof self.postMessage === "function" && typeof WorkerGlobalScope !== "undefined") {
    return { on: (take) => { self.onmessage = (event) => take(event.data); }, post: (message) => self.postMessage(message) };
  }
  const { parentPort } = await import(/* @vite-ignore */ "node:worker_threads");
  return { on: (take) => parentPort.on("message", take), post: (message) => parentPort.postMessage(message) };
})();

let vfs = null;
const incoming = new Set(); // paths changed by others, applied here: their announcements are not posted back
const children = new Map(); // id -> the child's handlers
let nextChild = 0;

port.on((message) => {
  if (message.external && vfs) { for (const [path, state] of message.external) { incoming.add(path); try { applyState(vfs, path, state); } catch { /* a change that cannot be taken here is left */ } } return; }
  if (message.child) { children.get(message.child.id)?.output(message.child.fd, message.child.text); return; }
  if (message.childExit) { const c = children.get(message.childExit.id); children.delete(message.childExit.id); c?.exit(message.childExit.code); return; }
  if (message.childError) { const c = children.get(message.childError.id); children.delete(message.childError.id); c?.error(Object.assign(new Error(message.childError.message), { code: message.childError.code ?? "ENOENT" })); return; }
  const run = message.run;
  if (!run) return;
  vfs = createVfs();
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
    if (incoming.delete(path)) return;
    pending.add(path);
    // A folder made with entries in it: its entries are posted too (the watch names the folder once).
    try { if (vfs.fs.stat(path).isDirectory()) for (const entry of walk(vfs, path)) pending.add(entry); } catch { /* gone */ }
    timer ??= setTimeout(flush, 0);
  });
  const spawnChild = (spec, handlers) => {
    const id = (nextChild += 1);
    children.set(id, handlers);
    // The child must see what this process has written so far.
    flush();
    port.post({ spawn: { id, ...spec } });
    return { input: (text) => port.post({ childInput: { id, text } }), end: () => port.post({ childEnd: { id } }), kill: () => port.post({ childKill: { id } }) };
  };
  const process = runNode({ ...run, vfs, spawnChild, write: (fd, text) => port.post({ output: fd, text }) });
  process.exit.then((code) => { flush(); port.post({ exit: code }); });
});
port.post({ ready: true });

function* walk(tree, dir) {
  for (const name of tree.fs.readdir(dir)) {
    const path = `${dir === "/" ? "" : dir}/${name}`;
    yield path;
    try { if (tree.fs.lstat(path).isDirectory()) yield* walk(tree, path); } catch { /* gone */ }
  }
}
