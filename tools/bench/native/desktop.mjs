// The desktop apps, Tauri against Electron, on the machine this runs on (docs/prompts/TAURI-GPUI-PROMPT.md section 9;
// docs/TAURI-GPUI.md records the results). For each app, `runs` times, alternating the two so neither gets a warmer
// machine:
//   - start: from spawning the app to Hologram's main frame having finished loading. Each app writes the file named by
//     HOLOGRAM_BENCH at that moment (Electron's did-finish-load, Tauri's PageLoadEvent::Finished), and this polls for it.
//   - memory: 8 s after that, the sum over the app's whole process tree (its webview's processes included) of
//       Windows: private working set (Win32_PerfFormattedData_PerfProc_Process.WorkingSetPrivate);
//       Linux:   PSS (/proc/<pid>/smaps_rollup), so shared pages are counted once;
//       macOS:   RSS (ps), which counts a page shared by two processes twice. WKWebView's content and network
//                processes are launchd's XPC services, not the app's children, so on macOS every WebKit process that
//                appeared after the spawn is counted as the app's (one app runs at a time here).
// Both apps show the same page, https://gethologram.ai/agents.html, over the network.
//
//   node tools/bench/native/desktop.mjs <out.json> <runs> tauri=<path to binary> electron=<path to binary>
import { spawn, execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir, platform, cpus, totalmem, release } from "node:os";
import { join } from "node:path";

const [out, runsArg, ...apps] = process.argv.slice(2);
const runs = Number(runsArg);
const targets = Object.fromEntries(apps.map((a) => a.split(/=(.*)/s).slice(0, 2)));
const SETTLE_MS = 8000;
const LIMIT_MS = 60000;
// A process query that does not answer (Windows' CIM can stall) fails the run instead of hanging the bench.
const QUERY_MS = 60000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Every process as [pid, parent]. */
function processes() {
  if (platform() === "win32") {
    const text = execFileSync("powershell", ["-NoProfile", "-Command", "Get-CimInstance Win32_Process | ForEach-Object { \"$($_.ProcessId) $($_.ParentProcessId)\" }"], { encoding: "utf8", timeout: QUERY_MS });
    return text.trim().split(/\r?\n/).map((l) => l.trim().split(/\s+/).map(Number));
  }
  return execFileSync("ps", ["-A", "-o", "pid=,ppid="], { encoding: "utf8", timeout: QUERY_MS }).trim().split("\n").map((l) => l.trim().split(/\s+/).map(Number));
}

function tree(root) {
  const all = processes();
  const ids = new Set([root]);
  for (let grew = true; grew; ) {
    grew = false;
    for (const [pid, parent] of all) if (ids.has(parent) && !ids.has(pid)) { ids.add(pid); grew = true; }
  }
  return [...ids];
}

/** Bytes of the tree's memory, as the header says for each OS. */
function memoryOf(ids) {
  if (platform() === "win32") {
    const text = execFileSync("powershell", ["-NoProfile", "-Command", "Get-CimInstance Win32_PerfFormattedData_PerfProc_Process | ForEach-Object { \"$($_.IDProcess) $($_.WorkingSetPrivate)\" }"], { encoding: "utf8", timeout: QUERY_MS });
    const by = new Map(text.trim().split(/\r?\n/).map((l) => l.trim().split(/\s+/).map(Number)));
    return ids.reduce((sum, id) => sum + (by.get(id) ?? 0), 0);
  }
  if (platform() === "linux") {
    let sum = 0;
    for (const id of ids) {
      try { sum += 1024 * Number(/^Pss:\s+(\d+)/m.exec(readFileSync(`/proc/${id}/smaps_rollup`, "utf8"))[1]); } catch {}
    }
    return sum;
  }
  const text = execFileSync("ps", ["-o", "rss=", "-p", ids.join(",")], { encoding: "utf8", timeout: QUERY_MS });
  return 1024 * text.trim().split("\n").reduce((s, l) => s + (Number(l.trim()) || 0), 0);
}

function stop(child, ids) {
  for (const id of ids.reverse()) { try { process.kill(id, "SIGKILL"); } catch {} }
  try { child.kill("SIGKILL"); } catch {}
}

/** macOS: the WebKit XPC processes (com.apple.WebKit.*) now running. */
function webkitProcesses() {
  if (platform() !== "darwin") return [];
  try { return execFileSync("pgrep", ["-f", "com.apple.WebKit"], { encoding: "utf8", timeout: QUERY_MS }).trim().split(/\s+/).map(Number).filter(Boolean); } catch { return []; }
}

async function once(name, binary) {
  const before = new Set(webkitProcesses());
  const dir = mkdtempSync(join(tmpdir(), `bench-${name}-`));
  const marker = join(dir, "loaded");
  const started = performance.now();
  const child = spawn(binary, [], { env: { ...process.env, HOLOGRAM_BENCH: marker }, stdio: "ignore", detached: platform() !== "win32" });
  try {
    while (!existsSync(marker)) {
      // A start that fails is stopped too, so a run left open cannot hold the app's single instance for the next.
      if (performance.now() - started > LIMIT_MS) { stop(child, [...new Set([...tree(child.pid), ...webkitProcesses().filter((id) => !before.has(id))])]); throw new Error(`${name}: not loaded within ${LIMIT_MS} ms`); }
      if (child.exitCode !== null) throw new Error(`${name}: exited ${child.exitCode} before loading`);
      await sleep(5);
    }
    const start = performance.now() - started;
    await sleep(SETTLE_MS);
    const ids = [...new Set([...tree(child.pid), ...webkitProcesses().filter((id) => !before.has(id))])];
    let memory;
    try { memory = memoryOf(ids); } finally { stop(child, ids); }
    // The app's own account of its start, when it keeps one (Tauri: src/lib.rs `mark`).
    const timeline = existsSync(`${marker}.timeline`) ? readFileSync(`${marker}.timeline`, "utf8").trim().split(/\r?\n/) : undefined;
    return { start: Math.round(start), memory, processes: ids.length, ...(timeline ? { timeline } : {}) };
  } finally {
    // Whatever happened, the app is not left running to hold its single instance against the next start.
    try { child.kill("SIGKILL"); } catch {}
    await sleep(1500);
    rmSync(dir, { recursive: true, force: true });
  }
}

const quantile = (xs, q) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };

/** The medians of an app's own timeline across its runs: when each step came (ms since it began), and what serving
 * its files cost (how many, their bytes, the milliseconds spent reading and checking them, the first and last served). */
function timelineOf(rs) {
  const steps = {}, served = { files: [], bytes: [], check_ms: [], first: [], last: [] };
  for (const { timeline = [] } of rs) {
    const files = timeline.map((l) => l.split(" ")).filter((p) => p[1] === "served");
    for (const p of timeline.map((l) => l.split(" ")).filter((p) => p[1] !== "served")) (steps[p.slice(1).join(" ")] ??= []).push(+p[0]);
    if (!files.length) continue;
    served.files.push(files.length);
    served.bytes.push(files.reduce((n, p) => n + +p[3], 0));
    served.check_ms.push(files.reduce((n, p) => n + +p[4], 0) / 1000);
    served.first.push(+files[0][0]);
    served.last.push(+files.at(-1)[0]);
  }
  const median = (xs) => (xs.length ? +quantile(xs, 0.5).toFixed(1) : null);
  return {
    ...Object.fromEntries(Object.entries(steps).map(([step, xs]) => [step, median(xs)])),
    served_files: median(served.files), served_bytes: median(served.bytes), served_check_ms: median(served.check_ms),
    first_served: median(served.first), last_served: median(served.last),
  };
}
const raw = Object.fromEntries(Object.keys(targets).map((n) => [n, []]));
const failures = [];
for (let i = 0; i < runs; i++) {
  for (const name of i % 2 ? Object.keys(targets).reverse() : Object.keys(targets)) {
    console.log(`run ${i + 1}/${runs}: ${name}`);
    try { const r = await once(name, targets[name]); raw[name].push(r); console.log(`  started in ${r.start} ms, ${(r.memory / 2 ** 20).toFixed(1)} MB in ${r.processes} processes`); }
    catch (error) { failures.push(String(error.message)); console.error(error.message); }
  }
}
const summary = Object.fromEntries(Object.entries(raw).map(([name, rs]) => [name, {
  runs: rs.length,
  start_ms: { median: quantile(rs.map((r) => r.start), 0.5), p95: quantile(rs.map((r) => r.start), 0.95) },
  memory_mb: { median: +(quantile(rs.map((r) => r.memory), 0.5) / 2 ** 20).toFixed(1), p95: +(quantile(rs.map((r) => r.memory), 0.95) / 2 ** 20).toFixed(1) },
  processes: quantile(rs.map((r) => r.processes), 0.5),
  ...(rs.some((r) => r.timeline) ? { timeline_ms: timelineOf(rs) } : {}),
}]));
const machine = { os: platform(), release: release(), cpu: cpus()[0]?.model, cpus: cpus().length, memory_gb: +(totalmem() / 2 ** 30).toFixed(1), runner: process.env.ImageOS ? `${process.env.ImageOS} ${process.env.ImageVersion ?? ""}`.trim() : "local" };
writeFileSync(out, JSON.stringify({ schema: "holospace/desktop-bench/1", machine, settle_ms: SETTLE_MS, summary, raw, failures }, null, 1) + "\n");
console.log(JSON.stringify({ machine, summary, failures: failures.length }, null, 1));
if (Object.values(raw).some((rs) => rs.length < Math.ceil(runs / 2))) process.exit(1);
