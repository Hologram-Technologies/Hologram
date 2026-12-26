// Builds the WDK signer bundle for a browser tab into out/. Spark is left out (7 MB on its own): a later, separate piece.
import { build } from "esbuild"; import { gzipSync } from "node:zlib"; import { readFileSync } from "node:fs";
const S = (f) => new URL(`./stand-ins/${f}`, import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1");
const alias = { net: S("none.cjs"), tls: S("none.cjs"), "node:tls": S("none.cjs"), events: S("events.cjs"), "sodium-native": S("sodium.cjs"), "@ledgerhq/ledger-bitcoin": S("none.cjs"), crypto: S("crypto.cjs") };
const r = await build({ entryPoints: ["signer-entry.mjs"], bundle: true, platform: "browser", format: "iife", globalName: "HoloWdk", minify: true, outfile: "out/signer.iife.js", metafile: true, logLevel: "error",
  inject: [S("buffer-shim.mjs")], define: { global: "globalThis" }, plugins: [{ name: "stand-ins", setup(b) { b.onResolve({ filter: /.*/ }, (a) => (alias[a.path] ? { path: alias[a.path] } : undefined)); } }] });
const b = readFileSync("out/signer.iife.js"); console.log(`signer ${(b.length / 1e6).toFixed(2)} MB, gzip ${(gzipSync(b).length / 1e3).toFixed(0)} KB`);
const by = {}; for (const [p, v] of Object.entries(r.metafile.outputs["out/signer.iife.js"].inputs)) { const m = p.match(/node_modules\/((?:@[^/]+\/)?[^/]+)/); const k = m ? m[1] : "(own)"; by[k] = (by[k] ?? 0) + v.bytesInOutput; }
console.log(Object.entries(by).sort((a, c) => c[1] - a[1]).slice(0, 12).map(([k, v]) => `${k} ${(v / 1e3).toFixed(0)} KB`).join(", ")); console.log("bundled packages:", Object.keys(by).length);
import("node:fs").then((f) => f.writeFileSync("out/bundled-packages.json", JSON.stringify(Object.keys(by).sort())));
