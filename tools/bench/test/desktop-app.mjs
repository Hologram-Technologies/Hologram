// The Hologram desktop app, measured on the machine this runs on. Extends the start, memory and timeline
// methods of tools/bench/native/desktop.mjs (HOLOGRAM_BENCH, process-tree memory per OS) with first paint,
// warm start, idle CPU, installer and installed size, web view version, and the runner's own identity.
//
// The core writes <marker>.timeline when HOLOGRAM_BENCH names a file (hosts/desktop/src-tauri/src/lib.rs `mark`).
// First paint is taken from outside the app: the first screenshot of its window that is not a blank frame.
//
//   node tools/bench/test/desktop-app.mjs --out out.json --runs 12 --binary PATH --installer PATH [--installed PATH]
import { spawn, execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync, readFileSync, statSync, readdirSync, mkdirSync } from "node:fs";
import { tmpdir, platform, cpus, totalmem, release, arch } from "node:os";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const invoked = process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1]);

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};
const out = opt("--out");
const runs = Number(opt("--runs", "12"));
const binary = opt("--binary");
const installer = opt("--installer");
const installed = opt("--installed");
const commit = opt("--commit", process.env.GITHUB_SHA || gitHead());
if (invoked && (!out || !binary || !existsSync(binary))) {
  console.error("usage: node tools/bench/test/desktop-app.mjs --out out.json --runs N --binary PATH --installer PATH [--installed PATH]");
  process.exit(2);
}

const SETTLE_MS = 8000;
const IDLE_MS = 5000;
const LIMIT_MS = 60000;
const QUERY_MS = 60000;
const POLL_MS = 16;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function gitHead() {
  try { return execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8", timeout: 10000 }).trim(); } catch { return "unknown"; }
}

function processes() {
  if (platform() === "win32") {
    const text = execFileSync("powershell", ["-NoProfile", "-Command", "Get-CimInstance Win32_Process | ForEach-Object { \"$($_.ProcessId) $($_.ParentProcessId) $($_.Name)\" }"], { encoding: "utf8", timeout: QUERY_MS });
    return text.trim().split(/\r?\n/).map((l) => {
      const p = l.trim().split(/\s+/);
      return [Number(p[0]), Number(p[1]), p.slice(2).join(" ")];
    });
  }
  return execFileSync("ps", ["-A", "-o", "pid=,ppid="], { encoding: "utf8", timeout: QUERY_MS }).trim().split("\n").map((l) => l.trim().split(/\s+/).map(Number));
}

function tree(root) {
  const all = processes();
  const ids = new Set([root]);
  for (let grew = true; grew; ) {
    grew = false;
    for (const row of all) {
      const [pid, parent, name] = row;
      if (!ids.has(parent) || ids.has(pid)) continue;
      // A bad parent parse once walked most of the Windows runner. Keep the app and its web view only.
      if (platform() === "win32" && name && !/hologram-desktop|msedgewebview2|webview/i.test(name)) continue;
      ids.add(pid);
      grew = true;
    }
  }
  return [...ids];
}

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

function cpuSeconds(ids) {
  if (platform() === "linux") {
    let ticks = 0;
    for (const id of ids) {
      try {
        const st = readFileSync(`/proc/${id}/stat`, "utf8");
        const rest = st.slice(st.lastIndexOf(")") + 2).split(" ");
        ticks += Number(rest[11]) + Number(rest[12]);
      } catch {}
    }
    return ticks / 100;
  }
  if (platform() === "win32") {
    const list = ids.filter((id) => Number.isFinite(id) && id > 0).join(",");
    if (!list) return 0;
    try {
      const text = execFileSync("powershell", ["-NoProfile", "-Command", `Get-Process -Id ${list} -ErrorAction SilentlyContinue | ForEach-Object { $_.CPU }`], { encoding: "utf8", timeout: QUERY_MS });
      return text.trim().split(/\r?\n/).reduce((s, l) => s + (Number(l.trim()) || 0), 0);
    } catch { return 0; }
  }
  const text = execFileSync("ps", ["-o", "cputime=", "-p", ids.join(",")], { encoding: "utf8", timeout: QUERY_MS });
  return text.trim().split("\n").reduce((s, l) => {
    const p = l.trim().split(":").map(Number);
    if (p.length === 3) return s + p[0] * 3600 + p[1] * 60 + p[2];
    if (p.length === 2) return s + p[0] * 60 + p[1];
    return s + (p[0] || 0);
  }, 0);
}

function webkitProcesses() {
  if (platform() !== "darwin") return [];
  try { return execFileSync("pgrep", ["-f", "com.apple.WebKit"], { encoding: "utf8", timeout: QUERY_MS }).trim().split(/\s+/).map(Number).filter(Boolean); } catch { return []; }
}

function stop(child, ids) {
  for (const id of [...ids].reverse()) { try { process.kill(id, "SIGKILL"); } catch {} }
  try { child.kill("SIGKILL"); } catch {}
  if (platform() === "win32") {
    try { execFileSync("taskkill", ["/pid", String(child.pid), "/t", "/f"], { timeout: 15000, stdio: "ignore" }); } catch {}
  }
}

function dropCaches() {
  if (platform() !== "linux") return false;
  try { execFileSync("sudo", ["-n", "sh", "-c", "sync; echo 3 > /proc/sys/vm/drop_caches"], { timeout: 15000, stdio: "ignore" }); return true; } catch { return false; }
}

function windowVisible() {
  try {
    if (platform() === "linux") {
      const text = execFileSync("xwininfo", ["-root", "-tree"], { encoding: "utf8", timeout: 5000 });
      return /Hologram/.test(text);
    }
    if (platform() === "win32") {
      const text = execFileSync("powershell", ["-NoProfile", "-Command", "Get-Process hologram-desktop -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 } | Measure-Object | Select-Object -ExpandProperty Count"], { encoding: "utf8", timeout: QUERY_MS });
      return Number(text.trim()) > 0;
    }
    const text = execFileSync("osascript", ["-e", "tell application \"System Events\" to get name of every window of (every process whose name contains \"Hologram\" or name contains \"hologram\")"], { encoding: "utf8", timeout: 5000 });
    return text.trim().length > 0 && !/^\s*$/.test(text);
  } catch { return false; }
}

/** True when a screenshot of the display is not a single flat colour: the window has painted something. */
function framePainted(shotPath) {
  try {
    if (platform() === "linux") {
      execFileSync("import", ["-window", "root", shotPath], { timeout: 5000, stdio: "ignore" });
      const colors = execFileSync("identify", ["-format", "%k", shotPath], { encoding: "utf8", timeout: 5000 }).trim();
      return Number(colors) > 8;
    } else if (platform() === "win32") {
      execFileSync("powershell", ["-NoProfile", "-Command", `
        Add-Type -AssemblyName System.Windows.Forms,System.Drawing
        $b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
        $bmp = New-Object System.Drawing.Bitmap $b.Width, $b.Height
        $g = [System.Drawing.Graphics]::FromImage($bmp)
        $g.CopyFromScreen($b.Location, [System.Drawing.Point]::Empty, $b.Size)
        $bmp.Save('${shotPath.replace(/\\/g, "\\\\")}', [System.Drawing.Imaging.ImageFormat]::Png)
      `], { timeout: QUERY_MS, stdio: "ignore" });
    } else {
      execFileSync("screencapture", ["-x", "-t", "png", shotPath], { timeout: 5000, stdio: "ignore" });
    }
    if (!existsSync(shotPath)) return false;
    const bytes = readFileSync(shotPath);
    if (bytes.length < 200) return false;
    // A blank framebuffer compresses tightly; a painted Hologram window does not. 12 KiB is well above a flat PNG of a runner desktop.
    return bytes.length > 12 * 1024;
  } catch { return false; }
}

function dirBytes(dir) {
  if (!dir || !existsSync(dir)) return null;
  const st = statSync(dir);
  if (st.isFile()) return st.size;
  let sum = 0;
  for (const name of readdirSync(dir, { withFileTypes: true, recursive: true })) {
    if (!name.isFile()) continue;
    const parent = name.parentPath ?? name.path;
    try { sum += statSync(join(parent, name.name)).size; } catch {}
  }
  return sum;
}

function webviewVersion() {
  try {
    if (platform() === "linux") {
      try { return execFileSync("pkg-config", ["--modversion", "webkit2gtk-4.1"], { encoding: "utf8", timeout: 5000 }).trim(); } catch {}
      return execFileSync("dpkg-query", ["-W", "-f=${Version}", "libwebkit2gtk-4.1-0"], { encoding: "utf8", timeout: 5000 }).trim();
    }
    if (platform() === "win32") {
      const text = execFileSync("powershell", ["-NoProfile", "-Command", `
        $p = Get-ItemProperty 'HKLM:\\SOFTWARE\\WOW6432Node\\Microsoft\\EdgeUpdate\\Clients\\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}' -ErrorAction SilentlyContinue
        if (-not $p) { $p = Get-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\EdgeUpdate\\Clients\\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}' -ErrorAction SilentlyContinue }
        if ($p) { $p.pv } else { (Get-AppxPackage *WebView2*).Version }
      `], { encoding: "utf8", timeout: QUERY_MS });
      return text.trim() || "unmeasured";
    }
    const text = execFileSync("defaults", ["read", "/System/Library/Frameworks/WebKit.framework/Resources/Info.plist", "CFBundleVersion"], { encoding: "utf8", timeout: 5000 });
    return text.trim();
  } catch (e) { return `unmeasured: ${e.message}`; }
}

function osVersion() {
  try {
    if (platform() === "win32") return execFileSync("powershell", ["-NoProfile", "-Command", "(Get-CimInstance Win32_OperatingSystem).Caption + ' ' + (Get-CimInstance Win32_OperatingSystem).Version"], { encoding: "utf8", timeout: QUERY_MS }).trim();
    if (platform() === "darwin") return execFileSync("sw_vers", ["-productVersion"], { encoding: "utf8", timeout: 5000 }).trim();
    return readFileSync("/etc/os-release", "utf8").split("\n").find((l) => l.startsWith("PRETTY_NAME="))?.slice(13).replace(/"/g, "") || release();
  } catch { return release(); }
}

function parseTimeline(lines) {
  const steps = {};
  const served = [];
  for (const line of lines) {
    const p = line.split(" ");
    if (p[1] === "served") served.push({ t: +p[0], path: p[2], bytes: +p[3], us: +p[4] });
    else steps[p.slice(1).join(" ")] = +p[0];
  }
  const served_bytes = served.reduce((n, s) => n + s.bytes, 0);
  const served_check_ms = served.reduce((n, s) => n + s.us, 0) / 1000;
  const finished = steps["page finished"] ?? null;
  const before = finished == null ? served : served.filter((s) => s.t <= finished);
  const after = finished == null ? [] : served.filter((s) => s.t > finished);
  const sum = (xs) => xs.reduce((n, s) => n + s.bytes, 0);
  return {
    steps,
    served_files: served.length,
    served_bytes,
    served_check_ms: +served_check_ms.toFixed(3),
    first_served: served[0]?.t ?? null,
    last_served: served.at(-1)?.t ?? null,
    served_before_finished: { files: before.length, bytes: sum(before) },
    served_after_finished: { files: after.length, bytes: sum(after) },
    served: served.map((s) => ({ t: s.t, path: s.path, bytes: s.bytes })),
  };
}

async function once({ cold, binary: bin = binary }) {
  if (cold) dropCaches();
  const before = new Set(webkitProcesses());
  const dir = mkdtempSync(join(tmpdir(), "bench-hologram-"));
  const marker = join(dir, "loaded");
  const shot = join(dir, "frame.png");
  const started = performance.now();
  const abs = resolve(bin);
  const child = spawn(abs, [], { env: { ...process.env, HOLOGRAM_BENCH: marker }, stdio: ["ignore", "ignore", "inherit"], detached: platform() !== "win32" });
  let first_window_ms = null, first_paint_ms = null, paint_method = "screenshot of the display once the Hologram window is visible";
  try {
    while (!existsSync(marker)) {
      if (performance.now() - started > LIMIT_MS) {
        stop(child, [...new Set([...tree(child.pid), ...webkitProcesses().filter((id) => !before.has(id))])]);
        throw new Error(`not loaded within ${LIMIT_MS} ms`);
      }
      if (child.exitCode !== null) throw new Error(`exited ${child.exitCode} before loading`);
      if (first_window_ms === null && windowVisible()) first_window_ms = Math.round(performance.now() - started);
      if (first_paint_ms === null && first_window_ms !== null && framePainted(shot)) first_paint_ms = Math.round(performance.now() - started);
      await sleep(POLL_MS);
    }
    const page_loaded_ms = Math.round(performance.now() - started);
    if (first_window_ms === null && windowVisible()) first_window_ms = page_loaded_ms;
    if (first_paint_ms === null) {
      paint_method = first_window_ms !== null
        ? "unmeasured: the window appeared but the screenshot stayed blank or the capture tool failed; first_window_ms is the stand-in"
        : "unmeasured: no Hologram window was seen and the screenshot stayed blank or the capture tool failed";
    }
    await sleep(SETTLE_MS);
    const ids = [...new Set([...tree(child.pid), ...webkitProcesses().filter((id) => !before.has(id))])];
    const memory = memoryOf(ids);
    const memory_by_process = ids.map((id) => {
      let name = String(id), rss = 0, pss = 0;
      try {
        if (platform() === "linux") {
          name = readFileSync(`/proc/${id}/comm`, "utf8").trim();
          const roll = readFileSync(`/proc/${id}/smaps_rollup`, "utf8");
          rss = 1024 * Number(/^Rss:\s+(\d+)/m.exec(roll)?.[1] ?? 0);
          pss = 1024 * Number(/^Pss:\s+(\d+)/m.exec(roll)?.[1] ?? 0);
        }
      } catch {}
      return { pid: id, name, rss, pss };
    });
    const cpu0 = cpuSeconds(ids);
    await sleep(IDLE_MS);
    const ids2 = [...new Set([...tree(child.pid), ...webkitProcesses().filter((id) => !before.has(id))])];
    const cpu1 = cpuSeconds(ids2);
    const idle_cpu_pct = +(((cpu1 - cpu0) / (IDLE_MS / 1000)) * 100).toFixed(2);
    const timeline = existsSync(`${marker}.timeline`) ? parseTimeline(readFileSync(`${marker}.timeline`, "utf8").trim().split(/\r?\n/)) : null;
    stop(child, ids2);
    return {
      cold,
      first_window_ms,
      first_paint_ms,
      paint_method,
      page_loaded_ms,
      memory,
      memory_by_process,
      processes: ids2.length,
      idle_cpu_pct,
      timeline,
    };
  } finally {
    try { child.kill("SIGKILL"); } catch {}
    await sleep(1500);
    rmSync(dir, { recursive: true, force: true });
  }
}

const quantile = (xs, q) => {
  const s = [...xs].filter((x) => x !== null && x !== undefined && Number.isFinite(x)).sort((a, b) => a - b);
  if (!s.length) return null;
  return s[Math.min(s.length - 1, Math.floor(q * (s.length - 1)))];
};
const spreadOf = (xs) => {
  const s = xs.filter((x) => x !== null && x !== undefined && Number.isFinite(x));
  if (!s.length) return null;
  const med = quantile(s, 0.5);
  return { median: med, p95: quantile(s, 0.95), min: Math.min(...s), max: Math.max(...s), iqr: +(quantile(s, 0.75) - quantile(s, 0.25)).toFixed(3), n: s.length };
};

function timelineSummary(rows) {
  const names = new Set();
  for (const r of rows) for (const k of Object.keys(r.timeline?.steps ?? {})) names.add(k);
  const steps = {};
  for (const name of names) steps[name] = spreadOf(rows.map((r) => r.timeline?.steps?.[name]));
  return {
    steps,
    served_files: spreadOf(rows.map((r) => r.timeline?.served_files)),
    served_bytes: spreadOf(rows.map((r) => r.timeline?.served_bytes)),
    served_check_ms: spreadOf(rows.map((r) => r.timeline?.served_check_ms)),
    first_served: spreadOf(rows.map((r) => r.timeline?.first_served)),
    last_served: spreadOf(rows.map((r) => r.timeline?.last_served)),
  };
}

export { once, spreadOf, parseTimeline, dirBytes, webviewVersion, osVersion };

if (!invoked) {
  // Imported by the alternating compare; the caller drives the runs.
} else {
const raw = [];
const failures = [];
for (let i = 0; i < runs; i++) {
  console.log(`run ${i + 1}/${runs}: cold`);
  try {
    const cold = await once({ cold: true });
    console.log(`  cold paint ${cold.first_paint_ms} ms, loaded ${cold.page_loaded_ms} ms, ${(cold.memory / 2 ** 20).toFixed(1)} MB, idle CPU ${cold.idle_cpu_pct}%`);
    console.log(`run ${i + 1}/${runs}: warm`);
    const warm = await once({ cold: false });
    console.log(`  warm paint ${warm.first_paint_ms} ms, loaded ${warm.page_loaded_ms} ms`);
    raw.push({ cold, warm });
  } catch (error) {
    failures.push(String(error.message));
    console.error(error.message);
  }
}

const colds = raw.map((r) => r.cold);
const warms = raw.map((r) => r.warm);
const installer_bytes = installer && existsSync(installer) ? statSync(installer).size : null;
const installed_bytes = dirBytes(installed) ?? (binary && existsSync(binary) ? statSync(binary).size : null);
const paintMeasured = colds.filter((r) => r.first_paint_ms !== null).length;

const unmeasured = {
  linux_boot_hardware: platform() !== "linux"
    ? "unmeasured: hardware-virtualised Linux boot is a Linux measurement; this runner is not Linux"
    : !existsSync("/dev/kvm")
      ? "unmeasured: this runner has no /dev/kvm, so a hardware-virtualised Linux boot cannot start"
      : "unmeasured: this bench measures the desktop app start, not a guest boot; /dev/kvm is present but the published Linux image was not started",
  input_to_pixel: "unmeasured: hosted runners have no reliable path from a trusted input event to a captured pixel of the Linux guest or the Hologram window",
  phone: "unmeasured: this bench runs the desktop app on GitHub-hosted Windows, macOS and Linux runners; phones are not on those runners",
};

const machine = {
  os: platform(),
  os_version: osVersion(),
  arch: arch(),
  release: release(),
  cpu: cpus()[0]?.model,
  cpus: cpus().length,
  memory_gb: +(totalmem() / 2 ** 30).toFixed(1),
  runner: process.env.ImageOS ? `${process.env.ImageOS} ${process.env.ImageVersion ?? ""}`.trim() : "local",
  runner_name: process.env.RUNNER_NAME ?? null,
  webview: webviewVersion(),
  commit,
  date: new Date().toISOString().slice(0, 10),
};

const summary = {
  runs: raw.length,
  installer_bytes,
  installed_bytes,
  cold_first_paint_ms: paintMeasured ? spreadOf(colds.map((r) => r.first_paint_ms)) : { unmeasured: colds[0]?.paint_method ?? "unmeasured: no successful run" },
  cold_first_window_ms: spreadOf(colds.map((r) => r.first_window_ms)),
  cold_page_loaded_ms: spreadOf(colds.map((r) => r.page_loaded_ms)),
  warm_first_paint_ms: spreadOf(warms.map((r) => r.first_paint_ms)),
  warm_page_loaded_ms: spreadOf(warms.map((r) => r.page_loaded_ms)),
  memory_bytes: spreadOf(colds.map((r) => r.memory)),
  idle_cpu_pct: spreadOf(colds.map((r) => r.idle_cpu_pct)),
  processes: quantile(colds.map((r) => r.processes), 0.5),
  timeline: timelineSummary(colds),
};

mkdirSync(dirname(out) === "" ? "." : dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify({
  schema: "hologram/desktop-app-bench/1",
  method: "tools/bench/test/desktop-app.mjs, extending tools/bench/native/desktop.mjs",
  settle_ms: SETTLE_MS,
  idle_ms: IDLE_MS,
  machine,
  summary,
  unmeasured,
  raw,
  failures,
}, null, 1) + "\n");
console.log(JSON.stringify({ machine, summary, failures: failures.length, unmeasured }, null, 1));
if (raw.length < Math.ceil(runs / 2)) process.exit(1);
}
