// Holospace's own hot paths, measured on one page: what a process costs to start (first and warm), how fast its
// output streams, and how the cost of a spawn grows with the workspace. tools/bench/run.mjs opens this page twice in the
// same browser profile (`visit` 1 and 2), so what a returning visit keeps is measured too.
import { WebContainer } from "../shell/api.mjs";

const out = { steps: {}, facts: {}, errors: [] };
window.__bench = { done: false, out };
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor((xs.length - 1) / 2)];
const run = async (container, args) => {
  const p = await container.spawn("probe", args);
  let bytes = 0;
  await p.output.pipeTo(new WritableStream({ write(c) { bytes += c.length; } }));
  return { code: await p.exit, bytes };
};
const timed = async (run) => { const t = performance.now(); const value = await run(); return [performance.now() - t, value]; };

try {
  const container = await WebContainer.boot({ warm: new URLSearchParams(location.search).get("warm") !== "0" });
  container.holospace.commands.add("probe", new Uint8Array(await (await fetch("../shell/fixtures/wasi/probe.wasm")).arrayBuffer()));
  // Start: the first spawn on this page (kernels, jco, transpile, compile), then warm spawns.
  out.steps["spawn first"] = Math.round((await timed(() => run(container, ["args", "x"])))[0]);
  const warm = [];
  for (let i = 0; i < 10; i += 1) warm.push((await timed(() => run(container, ["args", "x"])))[0]);
  out.steps["spawn warm, median of 10"] = Math.round(median(warm));
  // Throughput: an 8 MiB file read and written to stdout.
  const big = new Uint8Array(8 << 20).map((_, i) => 97 + (i % 26));
  await container.fs.writeFile("big.txt", big);
  const [catMs, cat] = await timed(() => run(container, ["cat", "big.txt"]));
  out.steps["cat 8 MiB to stdout"] = Math.round(catMs);
  out.facts.catBytes = cat.bytes;
  out.facts["stdout MB/s"] = Math.round((cat.bytes / (1 << 20)) / (catMs / 1000));
  await container.fs.rm("big.txt");
  // Scale: a spawn over a workspace of 5,000 small files (a small node_modules).
  for (let i = 0; i < 5000; i += 1) await container.fs.writeFile(`node_modules/p${i % 50}/f${i}.js`.replace(/^/, ""), "module.exports = 1;\n").catch(async () => { await container.fs.mkdir(`node_modules/p${i % 50}`, { recursive: true }); await container.fs.writeFile(`node_modules/p${i % 50}/f${i}.js`, "module.exports = 1;\n"); });
  out.steps["spawn over 5,000 files"] = Math.round((await timed(() => run(container, ["args", "x"])))[0]);
  container.teardown();
} catch (error) {
  out.errors.push(String(error?.stack ?? error));
}
window.__bench.done = true;
