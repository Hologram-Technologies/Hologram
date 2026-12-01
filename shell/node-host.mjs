// Starts a Node process (node/runtime.mjs) in a worker of its own over the live tree, and gives it WebContainers'
// process shape: output (a ReadableStream of text, stdout and stderr as the terminal shows them), input, exit, kill.
// The process gets a copy of the tree and the runtime kernel's resolve answers. What it changes in its copy reaches
// the live tree while it runs (node-worker.mjs posts each change; they are applied here in order), and what anyone
// else changes in the live tree is sent to it while it runs, so a parent sees what its child wrote. A child process
// it asks for is started by `onSpawn`. Nothing here decides anything: resolution is the kernel's (HK-20), from its
// table of answers.
import { scriptURL } from "./trusted-types.mjs";
import { applyState, stateOf } from "./node/tree-state.mjs";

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

/**
 * Runs `argv` (after `node`) over `vfs` in `cwd`, the workspace at `root`, with `table` (the kernel's resolve
 * answers). Gives { output, input, exit, kill, resize }, as @holospace/api's spawn gives: `output` is stdout and stderr
 * together, as a terminal shows them; `onOutput(fd, text)` hears each write with its stream as well. `onSpawn(spec,
 * { output(fd, text), exit(code), error(error) })` starts a child process and gives { input(text), end(), kill() }.
 */
export async function spawnNode({ vfs, argv, env = {}, cwd = "/", root = "/", table, entry = ENTRY(), onOutput = null, onSpawn = null, version }) {
  const port = await startWorker(entry);
  live += 1;
  let ended = false;
  let controller;
  const output = new ReadableStream({ start: (c) => { controller = c; } });
  let resolveExit;
  const exit = new Promise((resolve) => { resolveExit = resolve; });
  // What this process changed is applied here; the live tree's own announcement of it is not sent back.
  const own = new Set();
  let watcher = null;
  const children = new Map();
  const finish = (code) => {
    if (ended) return;
    ended = true;
    live -= 1;
    watcher?.close();
    for (const child of children.values()) { try { child.kill(); } catch { /* ended */ } }
    port.end();
    try { controller.close(); } catch { /* closed */ }
    resolveExit(code);
  };
  // Every other change to the live tree reaches the process, gathered within one turn.
  const outgoing = new Set();
  let sending = null;
  const send = () => { sending = null; if (ended || outgoing.size === 0) return; const paths = [...outgoing]; outgoing.clear(); port.post({ external: paths.map((path) => [path, stateOf(vfs, path)]) }); };
  port.onmessage = (message) => {
    if (ended) return;
    if (message.output !== undefined) { onOutput?.(message.output, message.text); controller.enqueue(message.text.replace(/\n/g, "\r\n")); }
    else if (message.changes) for (const [path, state] of message.changes) { own.add(path); try { applyState(vfs, path, state); } catch (error) { own.delete(path); controller.enqueue(`node: the change to ${path} was not taken: ${error.message}\r\n`); } }
    else if (message.spawn) {
      const { id, ...spec } = message.spawn;
      if (!onSpawn) { port.post({ childError: { id, message: `spawn ${spec.command} ENOENT: this process cannot start others here`, code: "ENOENT" } }); return; }
      Promise.resolve(onSpawn(spec, {
        output: (fd, text) => { if (!ended) port.post({ child: { id, fd, text } }); },
        // What the child wrote reaches this process before its exit does, as in Node: changes still waiting go first.
        exit: (code) => { children.delete(id); if (ended) return; clearTimeout(sending); send(); port.post({ childExit: { id, code } }); },
        error: (error) => { children.delete(id); if (!ended) port.post({ childError: { id, message: String(error?.message ?? error), code: error?.code } }); },
      })).then((child) => { if (child) children.set(id, child); }, (error) => { if (!ended) port.post({ childError: { id, message: String(error?.message ?? error), code: error?.code } }); });
    }
    else if (message.childInput) children.get(message.childInput.id)?.input(message.childInput.text);
    else if (message.childEnd) children.get(message.childEnd.id)?.end();
    else if (message.childKill) children.get(message.childKill.id)?.kill();
    else if (message.exit !== undefined) finish(message.exit);
    else if (message.ready) {
      port.post({ run: { snapshot: vfs.snapshot(), argv, env, cwd, root, table, ...(version ? { version } : {}) } });
      watcher = vfs.fs.watch("/", { recursive: true }, (_event, name) => {
        const path = `/${name}`;
        if (own.delete(path)) return;
        outgoing.add(path);
        sending ??= setTimeout(send, 0);
      });
    }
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
