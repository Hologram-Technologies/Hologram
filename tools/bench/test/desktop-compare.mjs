// Base and head of the desktop app, started alternately on the same runner, then judged by desktop-gate.mjs.
//
//   node tools/bench/test/desktop-compare.mjs --runs 8 --base-bin PATH --head-bin PATH \
//     --base-installer PATH --head-installer PATH --base-installed PATH --head-installed PATH \
//     --out-base base.json --out-head head.json
import { writeFileSync, statSync, existsSync } from "node:fs";
import { platform, cpus, totalmem, release, arch } from "node:os";
import { once, spreadOf, dirBytes, webviewVersion, osVersion } from "./desktop-app.mjs";
import { judge, loadMargins } from "./desktop-gate.mjs";

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};
const runs = Number(opt("--runs", "8"));
const sides = {
  base: { binary: opt("--base-bin"), installer: opt("--base-installer"), installed: opt("--base-installed"), out: opt("--out-base", "base.json") },
  head: { binary: opt("--head-bin"), installer: opt("--head-installer"), installed: opt("--head-installed"), out: opt("--out-head", "head.json") },
};
if (!sides.base.binary || !sides.head.binary || !existsSync(sides.base.binary) || !existsSync(sides.head.binary)) {
  console.error("usage: node tools/bench/test/desktop-compare.mjs --runs N --base-bin PATH --head-bin PATH ...");
  console.error(`base-bin=${sides.base.binary} exists=${sides.base.binary ? existsSync(sides.base.binary) : false}`);
  console.error(`head-bin=${sides.head.binary} exists=${sides.head.binary ? existsSync(sides.head.binary) : false}`);
  process.exit(2);
}

const raw = { base: [], head: [] };
const failures = [];
for (let i = 0; i < runs; i++) {
  const order = i % 2 ? ["head", "base"] : ["base", "head"];
  for (const name of order) {
    console.log(`run ${i + 1}/${runs}: ${name} cold`);
    try {
      const cold = await once({ cold: true, binary: sides[name].binary });
      console.log(`  ${name} loaded ${cold.page_loaded_ms} ms, paint ${cold.first_paint_ms} ms`);
      const warm = await once({ cold: false, binary: sides[name].binary });
      raw[name].push({ cold, warm });
    } catch (error) {
      failures.push(`${name}: ${error.message}`);
      console.error(error.message);
    }
  }
}

function docOf(name) {
  const rows = raw[name];
  const colds = rows.map((r) => r.cold);
  const warms = rows.map((r) => r.warm);
  const paintMeasured = colds.filter((r) => r.first_paint_ms !== null).length;
  const installer = sides[name].installer;
  return {
    schema: "hologram/desktop-app-bench/1",
    machine: {
      os: platform(),
      os_version: osVersion(),
      arch: arch(),
      release: release(),
      cpu: cpus()[0]?.model,
      cpus: cpus().length,
      memory_gb: +(totalmem() / 2 ** 30).toFixed(1),
      runner: process.env.ImageOS ? `${process.env.ImageOS} ${process.env.ImageVersion ?? ""}`.trim() : "local",
      webview: webviewVersion(),
      commit: opt(`--${name}-commit`, process.env.GITHUB_SHA || "unknown"),
      date: new Date().toISOString().slice(0, 10),
    },
    summary: {
      runs: rows.length,
      installer_bytes: installer && existsSync(installer) ? statSync(installer).size : null,
      installed_bytes: dirBytes(sides[name].installed),
      cold_first_paint_ms: paintMeasured ? spreadOf(colds.map((r) => r.first_paint_ms)) : { unmeasured: "first paint was not captured" },
      cold_page_loaded_ms: spreadOf(colds.map((r) => r.page_loaded_ms)),
      warm_page_loaded_ms: spreadOf(warms.map((r) => r.page_loaded_ms)),
      memory_bytes: spreadOf(colds.map((r) => r.memory)),
      idle_cpu_pct: spreadOf(colds.map((r) => r.idle_cpu_pct)),
    },
    raw: rows,
    failures: failures.filter((f) => f.startsWith(name)),
  };
}

const baseDoc = docOf("base");
const headDoc = docOf("head");
writeFileSync(sides.base.out, JSON.stringify(baseDoc, null, 1) + "\n");
writeFileSync(sides.head.out, JSON.stringify(headDoc, null, 1) + "\n");

if (args.includes("--identical")) {
  // Same-job noise: judge head against itself after splitting odd and even runs.
  const even = { summary: { ...headDoc.summary, cold_page_loaded_ms: spreadOf(headDoc.raw.filter((_, i) => i % 2 === 0).map((r) => r.cold.page_loaded_ms)), warm_page_loaded_ms: spreadOf(headDoc.raw.filter((_, i) => i % 2 === 0).map((r) => r.warm.page_loaded_ms)), memory_bytes: spreadOf(headDoc.raw.filter((_, i) => i % 2 === 0).map((r) => r.cold.memory)), installer_bytes: headDoc.summary.installer_bytes, installed_bytes: headDoc.summary.installed_bytes, cold_first_paint_ms: headDoc.summary.cold_first_paint_ms } };
  const odd = { summary: { ...headDoc.summary, cold_page_loaded_ms: spreadOf(headDoc.raw.filter((_, i) => i % 2 === 1).map((r) => r.cold.page_loaded_ms)), warm_page_loaded_ms: spreadOf(headDoc.raw.filter((_, i) => i % 2 === 1).map((r) => r.warm.page_loaded_ms)), memory_bytes: spreadOf(headDoc.raw.filter((_, i) => i % 2 === 1).map((r) => r.cold.memory)), installer_bytes: headDoc.summary.installer_bytes, installed_bytes: headDoc.summary.installed_bytes, cold_first_paint_ms: headDoc.summary.cold_first_paint_ms } };
  const noise = judge(even, odd, loadMargins());
  writeFileSync(opt("--out-noise", "noise.json"), JSON.stringify(noise, null, 1) + "\n");
  console.log(JSON.stringify({ noise_ok: noise.ok, noise }, null, 1));
  if (!noise.ok) process.exit(1);
}

const result = judge(baseDoc, headDoc, loadMargins());
writeFileSync(opt("--out-gate", "gate.json"), JSON.stringify(result, null, 1) + "\n");
console.log(JSON.stringify(result, null, 1));
if (!result.ok) process.exit(1);
if (raw.base.length < Math.ceil(runs / 2) || raw.head.length < Math.ceil(runs / 2)) process.exit(1);
