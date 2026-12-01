// Starts a Node process (node/runtime.mjs) in a worker of its own over the live tree, and gives it WebContainers'
// process shape: output (a ReadableStream of text, stdout and stderr as the terminal shows them), input, exit, kill.
// The process gets a copy of the tree and the runtime kernel's resolve answers; what it changes in its copy reaches
// the live tree while it runs (node-worker.mjs posts each change; they are applied here in order). Nothing here
// decides anything: resolution is the kernel's (HK-20), from its table of answers.
import { scriptURL } from "./trusted-types.mjs";

const inBrowser = () => typeof Worker === "function" && (typeof window === "object" || typeof WorkerGlobalScope !== "undefined");
const ENTRY = () => new URL(inBrowser() ? "./node-worker.bundle.mjs" : "./node-worker.mjs", import.meta.url);
let live = 0;
/** How many Node processes are running now. */
export const nodeProcesses = () => live;

async function startWorker(entry) {
  if (inBrowser()) {
    const worker = new Worker(scriptURL(entry), { type: "module" });
    return { post: (m) => worker.postMessage(m), end: () => worker.terminate(), set onmessage(f) { worker.onmessage = (e) => f(e.data); }, set onerror(f) { worker.onerror = (e) => { e.preventDefault?.(); f(new Error(e.message ?? "the Node worker failed")); }; } };
  }
  const { Worker: NodeWorker } = await import(/* @vite-ignore */ "node:worker_threads");
  const worker = new NodeWorker(entry);
  return { post: (m) => worker.postMessage(m), end: () => worker.terminate(), set onmessage(f) { worker.on("message", f); }, set onerror(f) { worker.on("error", f); } };
}

/** Applies one change the process made to the live tree: a file's bytes and mode, a folder, a link, or its removal. */
function apply(vfs, path, state) {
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

/**
 * Runs `argv` (after `node`) over `vfs` in `cwd`, the workspace at `root`, with `table` (the kernel's resolve
 * answers). Gives { output, input, exit, kill, resize }, as @holospace/api's spawn gives: `output` is stdout and stderr
 * together, as a terminal shows them; `onOutput(fd, text)` hears each write with its stream as well.
 */
export async function spawnNode({ vfs, argv, env = {}, cwd = "/", root = "/", table, entry = ENTRY(), onOutput = null, version }) {
  const port = await startWorker(entry);
  live += 1;
  let ended = false;
  let controller;
  const output = new ReadableStream({ start: (c) => { controller = c; } });
  let resolveExit;
  const exit = new Promise((resolve) => { resolveExit = resolve; });
  const finish = (code) => {
    if (ended) return;
    ended = true;
    live -= 1;
    port.end();
    try { controller.close(); } catch { /* closed */ }
    resolveExit(code);
  };
  port.onmessage = (message) => {
    if (ended) return;
    if (message.output !== undefined) { onOutput?.(message.output, message.text); controller.enqueue(message.text.replace(/\n/g, "\r\n")); }
    else if (message.changes) for (const [path, state] of message.changes) { try { apply(vfs, path, state); } catch (error) { controller.enqueue(`node: the change to ${path} was not taken: ${error.message}\r\n`); } }
    else if (message.exit !== undefined) finish(message.exit);
    else if (message.ready) port.post({ run: { snapshot: vfs.snapshot(), argv, env, cwd, root, table, ...(version ? { version } : {}) } });
  };
  port.onerror = (error) => { controller.enqueue(`node: ${error?.message ?? error}\r\n`); finish(1); };
  return {
    output,
    input: new WritableStream(),
    exit,
    kill: () => finish(143),
    resize() {},
  };
}
