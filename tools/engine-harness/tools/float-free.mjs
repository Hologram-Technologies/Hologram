// float-free: asks the hub model whether a WebAssembly module may run in Hologram, which computes with whole numbers only.
// It decides nothing itself. It walks every instruction of every function and every type, local, global and block type,
// tallies each as kind.op.count (kind 0 a plain instruction, 252, 253 and 254 the 0xfc, 0xfd and 0xfe instructions,
// 1 a value type), and asks the hub's route /int/verdict/<κ>/<tally>, κ being the BLAKE3 of the file's whole bytes.
// The model (IntegerOnly.Exempt, INT-01 and INT-04) answers "pass", "exempt <row>" or "refused <first float>".
// Usage: node float-free.mjs --hub <hub.holo> <file.wasm>... ; exit 1 when any is refused, or when nothing was asked.
// node float-free.mjs --hub <hub.holo> --self-test shows that the gate can fail: a float and a relaxed instruction are refused.
import { readFileSync } from "node:fs";
import { blake3 } from "../../../hosts/web/vendor/prism-code/src/blake3.mjs";
import { loadArchive } from "../../../hosts/web/vendor/prism-code/src/index.mjs";

export function tally(bytes, seen = new Map()) {
  const add = (kind, op) => { const k = `${kind}.${op}`; seen.set(k, (seen.get(k) || 0) + 1); };
  let p = 8;
  if (bytes[6] === 0x01) { // a component: tally each core module it carries
    while (p < bytes.length) { const id = bytes[p++]; let r = 0, s = 0, b; do { b = bytes[p++]; r += (b & 0x7f) * 2 ** s; s += 7; } while (b & 0x80);
      if (id === 1) tally(bytes.subarray(p, p + r), seen); p += r; }
    return seen;
  }
  const u = () => { let r = 0, s = 0, b; do { b = bytes[p++]; r += (b & 0x7f) * 2 ** s; s += 7; } while (b & 0x80); return r; };
  const sleb = () => { let b; do { b = bytes[p++]; } while (b & 0x80); };
  const memarg = () => { const a = u(); if (a & 0x40) u(); u(); };
  const valtype = () => { const t = bytes[p++]; add(1, t); if (t === 0x63 || t === 0x64) sleb(); };
  const blocktype = () => { const t = bytes[p]; if (t === 0x40) p++; else if (t >= 0x6f || t === 0x7b || t === 0x7c || t === 0x7d || t === 0x7e || t === 0x7f || t === 0x63 || t === 0x64) valtype(); else sleb(); };
  const code = (end, untilEnd = false) => {
    while (p < end) {
      if (untilEnd && bytes[p] === 0x0b) { p++; return; }
      const op = bytes[p++];
      if (op === 0xfc) { const s = u(); add(252, s); if ([8, 10, 12, 14].includes(s)) { u(); u(); } else if (s === 9 || s === 11 || s === 13 || (s >= 15 && s <= 17)) u(); else if (s > 17) throw new Error(`0xfc ${s}`); continue; }
      if (op === 0xfe) { const s = u(); add(254, s); if (s === 3) p++; else memarg(); continue; }
      if (op === 0xfd) { const s = u(); add(253, s);
        if (s <= 11 || s === 0x5c || s === 0x5d) memarg(); else if (s === 12 || s === 13) p += 16; else if (s >= 0x15 && s <= 0x22) p++; else if (s >= 0x54 && s <= 0x5b) { memarg(); p++; } continue; }
      add(0, op);
      if (op === 0x43) p += 4; else if (op === 0x44) p += 8;
      else if (op === 0x02 || op === 0x03 || op === 0x04 || op === 0x06) blocktype();
      else if ([0x07, 0x08, 0x09, 0x0c, 0x0d, 0x10, 0x12, 0x14, 0x15, 0x18, 0x20, 0x21, 0x22, 0x23, 0x24, 0x25, 0x26, 0x3f, 0x40, 0xd2, 0xd5, 0xd6].includes(op)) u();
      else if (op === 0x0e) { const n = u(); for (let i = 0; i <= n; i++) u(); }
      else if (op === 0x11 || op === 0x13) { u(); u(); }
      else if (op === 0x1c) { const n = u(); for (let i = 0; i < n; i++) valtype(); }
      else if (op >= 0x28 && op <= 0x3e) memarg();
      else if (op === 0x41 || op === 0x42 || op === 0xd0) sleb();
      else if (op === 0x1f || op === 0xfb) throw new Error(`unsupported prefix 0x${op.toString(16)}`);
      else if ((op > 0x1b && op < 0x20 && op !== 0x1c) || (op > 0xc4 && op < 0xd0) || op > 0xd6) throw new Error(`unknown op 0x${op.toString(16)} at ${p - 1}`);
    }
  };
  while (p < bytes.length) {
    const id = bytes[p++], size = u(), end = p + size;
    if (id === 1) { const n = u(); for (let i = 0; i < n; i++) { if (bytes[p] === 0x60) { p++; for (let k = 0; k < 2; k++) { const m = u(); for (let j = 0; j < m; j++) valtype(); } } else { p = end; break; } } }
    else if (id === 6) { const n = u(); for (let i = 0; i < n; i++) { valtype(); p++; code(end, true); } p = end; }
    else if (id === 10) { const n = u(); for (let i = 0; i < n; i++) { const len = u(), fend = p + len; const g = u(); for (let j = 0; j < g; j++) { u(); valtype(); } code(fend - 1); p = fend; } }
    p = end;
  }
  return seen;
}

/** The question for one module: its whole-bytes κ and its tally, in a fixed order. */
export function question(bytes) {
  const hex = [...blake3(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
  const rows = [...tally(bytes)].map(([k, n]) => [...k.split(".").map(Number), n]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return `/int/verdict/${hex}/${rows.map(([k, o, n]) => `${k}.${o}.${n},`).join("")}`;
}

/** The hub model's answer: "pass", "exempt <row>" or "refused <entry>". */
export async function verdict(hub, bytes) {
  return new TextDecoder().decode(await hub.dispatch(new TextEncoder().encode(question(bytes)))).trim();
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, "/").replace(/^\//, "")}` || process.argv[1]?.endsWith("float-free.mjs")) {
  const args = process.argv.slice(2), at = args.indexOf("--hub");
  let bad = 0;
  if (at < 0 || !args[at + 1]) { console.log("FAILED: no hub model was given (--hub <hub.holo>), so nothing was asked"); process.exit(1); }
  const archive = await loadArchive(new Uint8Array(readFileSync(args[at + 1])), {});
  if (archive.identities?.verified !== true) { console.log("FAILED: the hub model is not the build it says it is"); process.exit(1); }
  const rest = args.filter((_, i) => i !== at && i !== at + 1);
  if (rest[0] === "--self-test") {
    // One function of no parameters and no result, its instructions given; each module is first compiled, so it is real.
    const module = (code) => new Uint8Array([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0, 1, 4, 1, 0x60, 0, 0, 3, 2, 1, 0, 10, code.length + 4, 1, code.length + 2, 0, ...code, 0x0b]);
    const v128 = [0xfd, 0x0c, ...new Array(16).fill(0)];
    const cases = [
      ["whole numbers only", [0x41, 1, 0x41, 2, 0x6a, 0x1a], "pass"], ["a whole-number vector instruction", [...v128, ...v128, 0xfd, 0xae, 0x01, 0x1a], "pass"],
      ["a float addition", [0x43, 0, 0, 0, 0, 0x43, 0, 0, 0, 0, 0x92, 0x1a], "refused 0.67.2"], ["a relaxed whole-number vector instruction", [...v128, ...v128, 0xfd, 0x80, 0x02, 0x1a], "refused 253.256.1"],
    ];
    for (const [name, code, want] of cases) {
      const bytes = module(code), real = WebAssembly.validate(bytes), got = await verdict(archive, bytes), ok = got === want && (real || name.includes("relaxed"));
      console.log(`${ok ? "ok    " : "FAILED"} ${name}: ${got}, expected ${want}${real ? "" : " (this runtime does not compile it)"}`);
      if (!ok) bad = 1;
    }
  } else if (!rest.length) { console.log("FAILED: no file was given, so nothing was asked"); bad = 1; }
  for (const f of rest[0] === "--self-test" ? [] : rest) {
    const got = await verdict(archive, new Uint8Array(readFileSync(f)));
    console.log(`${got} ${f}`);
    if (!(got === "pass" || got.startsWith("exempt "))) bad = 1;
  }
  process.exitCode = bad;
}
