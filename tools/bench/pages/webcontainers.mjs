// The WebContainers side of the baseline. Each step is timed with performance.now() in the page; results and the
// facts read along the way go to window.__bench, which tools/bench/run.mjs collects.
import { WebContainer } from "/webcontainer-api/index.js";
import { PROJECT, FILES_FOR_FS } from "./project.mjs";

const out = { steps: {}, facts: {}, errors: [] };
window.__bench = { done: false, out };
const time = async (name, run) => {
  const start = performance.now();
  try { return await run(); } finally { out.steps[name] = Math.round(performance.now() - start); }
};
const collect = async (process) => {
  let text = "";
  await process.output.pipeTo(new WritableStream({ write(chunk) { text += chunk; } }));
  return text;
};
const run = async (container, command, args, { until } = {}) => {
  const process = await container.spawn(command, args);
  if (!until) {
    const [text, code] = await Promise.all([collect(process), process.exit]);
    return { text, code };
  }
  return process;
};

try {
  const container = await time("boot", () => WebContainer.boot());
  container.on("error", (error) => out.errors.push(String(error?.message ?? error)));
  await time("mount", () => container.mount(PROJECT));
  // Node and the shell, as reported by the runtime itself.
  const node = await time("node -p", () => run(container, "node", ["-p", "JSON.stringify({version: process.version, platform: process.platform, arch: process.arch, versions: process.versions})"]));
  out.facts.node = node.text.trim();
  out.facts.shell = (await run(container, "jsh", ["-c", "echo $SHELL"])).text.trim();
  out.facts.npm = (await run(container, "npm", ["--version"])).text.trim();
  out.facts.path = container.path;
  out.facts.workdir = container.workdir;
  // File system: 1,000 small files written and read back through the API.
  await time("fs write 1000", async () => { for (const [name, text] of FILES_FOR_FS) await container.fs.writeFile(`/bench-${name}`, text); });
  await time("fs read 1000", async () => { for (const [name] of FILES_FOR_FS) await container.fs.readFile(`/bench-${name}`, "utf8"); });
  // Install, cold (no lockfile, so the package manager resolves first).
  const install = await time("npm install (vite, no lockfile)", () => run(container, "npm", ["install"]));
  out.facts.installExit = install.code;
  out.facts.installTail = install.text.slice(-400);
  // Dev server to server-ready.
  const ready = new Promise((resolve) => container.on("server-ready", (port, url) => resolve({ port, url })));
  const started = performance.now();
  await run(container, "npm", ["run", "dev"], { until: true });
  const served = await Promise.race([ready, new Promise((resolve) => setTimeout(() => resolve(null), 120_000))]);
  out.steps["vite dev to server-ready"] = served ? Math.round(performance.now() - started) : null;
  out.facts.preview = served;
  // Reinstall with the lockfile npm just wrote: the warm path.
  await run(container, "rm", ["-rf", "node_modules"]);
  const warm = await time("npm install (lockfile, warm cache)", () => run(container, "npm", ["install"]));
  out.facts.warmExit = warm.code;
  if (performance.memory) out.facts.jsHeapBytes = performance.memory.usedJSHeapSize;
} catch (error) {
  out.errors.push(String(error?.stack ?? error));
}
window.__bench.done = true;
