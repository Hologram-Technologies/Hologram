// No-regression check for the desktop app. Sizes are compared with a small stated margin. Times and memory
// are compared from a same-job alternating run of base and head; the margin is the larger of a floor and
// the spread observed on identical code. A quantity marked ungated is reported and does not fail the check.
//
//   node tools/bench/test/desktop-gate.mjs --base base.json --head head.json [--margins margins.json]
//   node tools/bench/test/desktop-gate.mjs --self-test
import { readFileSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const defaultMargins = join(here, "desktop-margins.json");

export function loadMargins(path = defaultMargins) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function medianOf(side, key) {
  const v = side?.summary?.[key] ?? side?.[key];
  if (v && typeof v === "object" && v.unmeasured) return null;
  if (v && typeof v === "object" && "median" in v) return v.median;
  if (typeof v === "number") return v;
  return null;
}

function spreadOf(side, key) {
  const v = side?.summary?.[key] ?? side?.[key];
  if (v && typeof v === "object" && Number.isFinite(v.iqr)) return v.iqr;
  if (v && typeof v === "object" && Number.isFinite(v.p95) && Number.isFinite(v.median)) return v.p95 - v.median;
  return 0;
}

/** Compare one quantity. Returns { name, base, head, margin, gated, ok, why }. */
export function judgeOne(name, base, head, spec) {
  if (base === null || head === null || !Number.isFinite(base) || !Number.isFinite(head)) {
    return { name, base, head, margin: spec.margin, gated: spec.gated !== false, ok: spec.gated === false, why: "missing figure" };
  }
  const allowed = spec.kind === "size"
    ? base + spec.margin
    : base + Math.max(spec.margin, spec.spread_k ? spec.spread_k * (spec.observed_spread ?? 0) : 0);
  const ok = head <= allowed;
  return {
    name,
    base,
    head,
    allowed,
    margin: spec.margin,
    gated: spec.gated !== false,
    ok: spec.gated === false ? true : ok,
    why: spec.gated === false ? "reported, not gated" : (ok ? "within margin" : `head ${head} exceeds ${allowed}`),
  };
}

export function judge(baseDoc, headDoc, margins) {
  const rows = [];
  for (const [name, spec] of Object.entries(margins.quantities)) {
    const base = medianOf(baseDoc, name);
    const head = medianOf(headDoc, name);
    const observed = Math.max(spreadOf(baseDoc, name), spreadOf(headDoc, name), spec.observed_spread ?? 0);
    rows.push(judgeOne(name, base, head, { ...spec, observed_spread: observed }));
  }
  const failed = rows.filter((r) => r.gated && !r.ok);
  return { ok: failed.length === 0, rows, failed };
}

function selfTest() {
  const margins = {
    quantities: {
      installer_bytes: { kind: "size", margin: 65536, gated: true },
      cold_page_loaded_ms: { kind: "time", margin: 200, spread_k: 2, gated: true },
      idle_cpu_pct: { kind: "time", margin: 50, gated: false },
    },
  };
  const base = { summary: { installer_bytes: 1_000_000, cold_page_loaded_ms: { median: 700, iqr: 40 }, idle_cpu_pct: { median: 2, iqr: 1 } } };
  const same = { summary: { installer_bytes: 1_000_000, cold_page_loaded_ms: { median: 720, iqr: 40 }, idle_cpu_pct: { median: 40, iqr: 10 } } };
  const bigger = { summary: { installer_bytes: 1_000_000 + 200_000, cold_page_loaded_ms: { median: 720, iqr: 40 }, idle_cpu_pct: { median: 2, iqr: 1 } } };
  const slower = { summary: { installer_bytes: 1_000_000, cold_page_loaded_ms: { median: 1200, iqr: 40 }, idle_cpu_pct: { median: 2, iqr: 1 } } };
  const a = judge(base, same, margins);
  const b = judge(base, bigger, margins);
  const c = judge(base, slower, margins);
  const fails = [];
  if (!a.ok) fails.push("identical figures were refused");
  if (b.ok) fails.push("a planted size increase was not refused");
  if (c.ok) fails.push("a planted slowdown was not refused");
  if (!a.rows.find((r) => r.name === "idle_cpu_pct")?.ok) fails.push("an ungated quantity failed the check");
  if (fails.length) {
    console.error(fails.join("\n"));
    process.exit(1);
  }
  console.log("self-test: identical figures pass; planted size and slowdown fail; ungated idle CPU does not fail");
}

const argv = process.argv.slice(2);
const invoked = process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1]);
if (invoked && argv.includes("--self-test")) {
  selfTest();
} else if (invoked) {
  const opt = (name, fallback) => {
    const i = argv.indexOf(name);
    return i >= 0 ? argv[i + 1] : fallback;
  };
  const basePath = opt("--base");
  const headPath = opt("--head");
  const marginsPath = opt("--margins", defaultMargins);
  if (!basePath || !headPath || !existsSync(basePath) || !existsSync(headPath)) {
    console.error("usage: node tools/bench/test/desktop-gate.mjs --base base.json --head head.json [--margins margins.json]");
    process.exit(2);
  }
  const result = judge(JSON.parse(readFileSync(basePath, "utf8")), JSON.parse(readFileSync(headPath, "utf8")), loadMargins(marginsPath));
  console.log(JSON.stringify(result, null, 1));
  if (!result.ok) {
    for (const r of result.failed) console.error(`${r.name}: ${r.why}`);
    process.exit(1);
  }
}
