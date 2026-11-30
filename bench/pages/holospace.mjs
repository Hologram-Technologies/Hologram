// The Holospace side of the baseline: the same steps as webcontainers.mjs, through @holospace/api (shell/api.mjs),
// on a page with no cross-origin isolation. Steps Holospace cannot do yet (Node, npm, Vite) are reported null and
// named in facts.missing, never estimated.
import { WebContainer } from "../shell/api.mjs";
import { PROJECT, FILES_FOR_FS } from "./project.mjs";

const out = { steps: {}, facts: { missing: ["node -p", "npm install (vite, no lockfile)", "vite dev to server-ready", "npm install (lockfile, warm cache)"] }, errors: [] };
window.__bench = { done: false, out };
const time = async (name, run) => {
  const start = performance.now();
  try { return await run(); } finally { out.steps[name] = Math.round(performance.now() - start); }
};
const collect = async (process) => { let text = ""; await process.output.pipeTo(new WritableStream({ write(c) { text += c; } })); return text; };

try {
  out.facts.isolated = globalThis.crossOriginIsolated === true;
  const container = await time("boot", () => WebContainer.boot());
  await time("mount", () => container.mount(PROJECT));
  for (const step of out.facts.missing) out.steps[step] = null;
  await time("fs write 1000", async () => { for (const [name, text] of FILES_FOR_FS) await container.fs.writeFile(`/bench-${name}`, text); });
  await time("fs read 1000", async () => { for (const [name] of FILES_FOR_FS) await container.fs.readFile(`/bench-${name}`, "utf8"); });
  const probe = new Uint8Array(await (await fetch("../shell/fixtures/wasi/probe.wasm")).arrayBuffer());
  container.holospace.commands.add("probe", probe);
  // The first spawn opens the pinned kernels and loads jco; later spawns are warm.
  const first = await time("wasi spawn to exit, first", async () => { const p = await container.spawn("probe", ["args", "hi"]); const [text, code] = await Promise.all([collect(p), p.exit]); return { text, code }; });
  out.facts.firstExit = first.code;
  await time("wasi spawn to exit, warm", async () => { const p = await container.spawn("probe", ["args", "hi"]); await Promise.all([collect(p), p.exit]); });
  out.facts.workdir = container.workdir;
  if (performance.memory) out.facts.jsHeapBytes = performance.memory.usedJSHeapSize;
} catch (error) {
  out.errors.push(String(error?.stack ?? error));
}
window.__bench.done = true;
