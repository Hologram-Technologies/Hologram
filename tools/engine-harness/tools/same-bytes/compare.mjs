// Same bytes on every machine: see README.md. Exit 1 unless every rule there holds.
import { readFileSync } from "node:fs";
const FIELDS = ["user", "job", "machine", "processor", "runner", "program", "input", "length", "result"], EMPTY = "blake3:af1349b9f5f9a1a6a0404dea36dcc9499bcb25c9adc112b7cc9a93cae41f3262", HASH = /^blake3:[0-9a-f]{64}$/;
const word = (t) => t.trim().split(/\s+/)[0].toLowerCase(), placeOf = (r) => `${word(r.machine)}/${word(r.processor)}/${word(r.runner)}`;
export function compare(expected, rows) {
  const wrong = [], seen = new Map();
  for (const [i, r] of rows.entries()) {
    const lacks = FIELDS.filter((f) => typeof r?.[f] !== "string" || !r[f].trim()); if (lacks.length) { wrong.push(`line ${i + 1}: no ${lacks.join(", ")}`); continue; }
    for (const f of ["program", "input", "result"]) if (!HASH.test(r[f])) wrong.push(`line ${i + 1}: ${f} is not a BLAKE3 address`);
    if (!/^[1-9][0-9]*$/.test(r.length)) wrong.push(`line ${i + 1}: length is not a whole number above 0`);
    if (r.result === EMPTY) wrong.push(`line ${i + 1}: the result is empty`);
    const k = `${r.user}/${r.job}`, m = seen.get(k) ?? seen.set(k, new Map()).get(k), p = placeOf(r); if (m.has(p)) wrong.push(`${k}: two lines from ${p}`); m.set(p, r);
  }
  if (!expected.length) wrong.push("nothing is expected, so nothing is shown");
  const want = new Map(expected.map((e) => [`${e.user}/${e.job}`, new Set(e.places)]));
  if (want.size !== expected.length) wrong.push("a job is expected twice");
  for (const user of new Set(expected.map((e) => e.user))) {
    if (!want.has(`${user}/planted`)) wrong.push(`${user}: no planted case`);
  }
  for (const e of expected) if (e.sameAs) { // another way of doing the same job: the program may differ, what goes in and comes out may not
    const a = [...(seen.get(`${e.user}/${e.job}`)?.values() ?? [])], b = [...(seen.get(`${e.user}/${e.sameAs}`)?.values() ?? [])];
    if (e.sameAs === e.job || e.sameAs === "planted" || !want.has(`${e.user}/${e.sameAs}`)) wrong.push(`${e.user}/${e.job}: ${e.sameAs} is not a job to compare with`);
    else for (const f of ["input", "length", "result"]) if (new Set([...a, ...b].map((r) => r[f])).size > 1) wrong.push(`${e.user}/${e.job}: ${f} differs from ${e.sameAs}`);
  }
  for (const [k, m] of seen) if (!want.has(k)) wrong.push(`${k}: not expected`); else for (const p of m.keys()) if (!want.get(k).has(p)) wrong.push(`${k}: ${p} not expected`);
  for (const [k, places] of want) {
    const m = seen.get(k) ?? new Map(); if (!k.endsWith("/planted") && new Set([...places].map((p) => p.split("/")[1])).size < 2) wrong.push(`${k}: fewer than two processors`);
    for (const p of places) if (!m.has(p)) wrong.push(`${k}: no line from ${p}`);
    const kinds = (f) => new Set([...m.values()].map((r) => r[f])).size;
    for (const f of ["program", "input", "length"]) if (kinds(f) > 1) wrong.push(`${k}: ${f} differs between places`);
    if (k.endsWith("/planted")) { if (kinds("result") < 2) wrong.push(`${k}: the planted difference was not seen`); }
    else if (kinds("result") > 1) wrong.push(`${k}: RESULT DIFFERS: ${[...m].map(([p, r]) => `${p} ${r.result.slice(7, 19)}`).join(", ")}`);
  }
  return wrong;
}
if (process.argv[1]?.endsWith("compare.mjs")) {
  const [e, ...files] = process.argv.slice(2), rows = files.flatMap((f) => readFileSync(f, "utf8").split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l))), wrong = compare(JSON.parse(readFileSync(e, "utf8")), rows);
  for (const w of wrong) console.log(w); console.log(wrong.length ? "FAILED" : `passed: ${rows.length} lines`); process.exitCode = wrong.length ? 1 : 0;
}
