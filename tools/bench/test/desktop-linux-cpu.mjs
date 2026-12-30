// Linux idle-CPU probe: start the app, wait until the page has loaded, then name the busy threads and
// whether drawing is software. Does not change the app.
//
//   node tools/bench/test/desktop-linux-cpu.mjs <binary> [seconds]
import { spawn, execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const bin = process.argv[2];
const seconds = Number(process.argv[3] ?? 8);
if (!bin || !existsSync(bin)) {
  console.error("usage: node tools/bench/test/desktop-linux-cpu.mjs <binary> [seconds]");
  process.exit(2);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const dir = mkdtempSync(join(tmpdir(), "cpu-"));
const marker = join(dir, "loaded");
const child = spawn(bin, [], { env: { ...process.env, HOLOGRAM_BENCH: marker }, stdio: "ignore", detached: true });

const started = Date.now();
while (!existsSync(marker)) {
  if (Date.now() - started > 60000) throw new Error("not loaded");
  await sleep(20);
}
await sleep(seconds * 1000);

function threads(pid) {
  const out = [];
  let tasks = [];
  try { tasks = readdirSync(`/proc/${pid}/task`); } catch { return out; }
  for (const tid of tasks) {
    try {
      const st = readFileSync(`/proc/${pid}/task/${tid}/stat`, "utf8");
      const rest = st.slice(st.lastIndexOf(")") + 2).split(" ");
      const ticks = Number(rest[11]) + Number(rest[12]);
      const comm = readFileSync(`/proc/${pid}/task/${tid}/comm`, "utf8").trim();
      let stack = "";
      try { stack = readFileSync(`/proc/${pid}/task/${tid}/stack`, "utf8").trim().split("\n").slice(0, 8).join(" | "); } catch { stack = "stack unreadable"; }
      out.push({ pid, tid: Number(tid), comm, ticks, stack });
    } catch {}
  }
  return out;
}

function tree(root) {
  const all = execFileSync("ps", ["-A", "-o", "pid=,ppid=,comm="], { encoding: "utf8" }).trim().split("\n").map((l) => {
    const p = l.trim().split(/\s+/);
    return { pid: Number(p[0]), ppid: Number(p[1]), comm: p.slice(2).join(" ") };
  });
  const ids = new Set([root]);
  for (let grew = true; grew; ) {
    grew = false;
    for (const row of all) if (ids.has(row.ppid) && !ids.has(row.pid)) { ids.add(row.pid); grew = true; }
  }
  return all.filter((r) => ids.has(r.pid));
}

const procs = tree(child.pid);
const sample1 = procs.flatMap((p) => threads(p.pid));
await sleep(2000);
const sample2 = procs.flatMap((p) => threads(p.pid));
const before = new Map(sample1.map((t) => [`${t.pid}:${t.tid}`, t.ticks]));
const busy = sample2.map((t) => ({ ...t, delta: t.ticks - (before.get(`${t.pid}:${t.tid}`) ?? t.ticks) })).filter((t) => t.delta > 0).sort((a, b) => b.delta - a.delta);

let gl = "unmeasured";
try { gl = execFileSync("bash", ["-lc", "glxinfo -B 2>/dev/null | head -20 || true"], { encoding: "utf8" }); } catch {}

console.log(JSON.stringify({
  procs,
  busy: busy.slice(0, 20),
  env: {
    LIBGL_ALWAYS_SOFTWARE: process.env.LIBGL_ALWAYS_SOFTWARE ?? null,
    WEBKIT_DISABLE_COMPOSITING_MODE: process.env.WEBKIT_DISABLE_COMPOSITING_MODE ?? null,
    HV_PREFETCH: process.env.HV_PREFETCH ?? null,
  },
  gl,
}, null, 1));

try { process.kill(-child.pid, "SIGKILL"); } catch {}
rmSync(dir, { recursive: true, force: true });
