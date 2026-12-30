// Holds the desktop no-regression gate: identical figures pass, a planted size increase fails, a planted
// slowdown fails, and an ungated quantity never fails the check. Run: node --test tools/bench/test/desktop-gate.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { judge } from "./desktop-gate.mjs";

const margins = {
  quantities: {
    installer_bytes: { kind: "size", margin: 65536, gated: true },
    installed_bytes: { kind: "size", margin: 65536, gated: true },
    cold_page_loaded_ms: { kind: "time", margin: 200, spread_k: 2, gated: true },
    memory_bytes: { kind: "time", margin: 20_000_000, spread_k: 2, gated: true },
    idle_cpu_pct: { kind: "time", margin: 50, gated: false },
  },
};

const base = {
  summary: {
    installer_bytes: 2_000_000,
    installed_bytes: 8_000_000,
    cold_page_loaded_ms: { median: 700, iqr: 50 },
    memory_bytes: { median: 110_000_000, iqr: 4_000_000 },
    idle_cpu_pct: { median: 1.5, iqr: 0.4 },
  },
};

test("identical figures pass", () => {
  const head = structuredClone(base);
  head.summary.cold_page_loaded_ms.median = 740;
  const r = judge(base, head, margins);
  assert.equal(r.ok, true, JSON.stringify(r.failed));
});

test("a planted size increase is refused", () => {
  const head = structuredClone(base);
  head.summary.installer_bytes = base.summary.installer_bytes + 200_000;
  const r = judge(base, head, margins);
  assert.equal(r.ok, false);
  assert.equal(r.failed[0].name, "installer_bytes");
});

test("a planted installed-size increase is refused", () => {
  const head = structuredClone(base);
  head.summary.installed_bytes = base.summary.installed_bytes + 200_000;
  const r = judge(base, head, margins);
  assert.equal(r.ok, false);
  assert.equal(r.failed[0].name, "installed_bytes");
});

test("a planted slowdown is refused", () => {
  const head = structuredClone(base);
  head.summary.cold_page_loaded_ms.median = 1200;
  const r = judge(base, head, margins);
  assert.equal(r.ok, false);
  assert.equal(r.failed[0].name, "cold_page_loaded_ms");
});

test("idle CPU is reported and not gated", () => {
  const head = structuredClone(base);
  head.summary.idle_cpu_pct.median = 80;
  const r = judge(base, head, margins);
  assert.equal(r.ok, true);
  assert.equal(r.rows.find((x) => x.name === "idle_cpu_pct").gated, false);
});

test("repeat of identical figures does not fail by chance", () => {
  for (let i = 0; i < 20; i++) {
    const head = structuredClone(base);
    head.summary.cold_page_loaded_ms.median = 700 + (i % 5) * 10;
    assert.equal(judge(base, head, margins).ok, true);
  }
});
