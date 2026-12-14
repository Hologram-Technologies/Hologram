// The drop-in's tokenizer and chat template against what the original JavaScript answers
// (kernels-trial/vectors/tokenizer.json, made by the UORJ session from @huggingface/tokenizers and
// @huggingface/jinja run from source). A measurement: it counts equal rows, prints the first mismatches of each
// kind and exits 0, since the engine's tokenizer is hand-written Rust that has never been held to the original.
// Usage: node tokenizer-vectors.mjs <dir with r4-engine.wasm and r4-tokenizer.wasm>
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const v = JSON.parse(readFileSync(new URL("../vectors/tokenizer.json", import.meta.url), "utf8"));
const t = await import("./transformers.mjs");
const net = globalThis.fetch;
let commit = null;
t.env.fetch = async (url, ...rest) => {
  if (String(url).startsWith("file:")) return new Response(readFileSync(new URL(url)));
  const head = await net(url, { redirect: "manual" });
  commit ??= head.headers.get("x-repo-commit");
  return net(url, ...rest);
};
t.env.remoteHost = process.env.HOLOHUB || "https://holohub.io/";
t.env.engineUrl = pathToFileURL(join(process.argv[2], "r4-engine.wasm")).href;
t.env.tokenizerUrl = pathToFileURL(join(process.argv[2], "r4-tokenizer.wasm")).href;
const report = { model: v.model, vectorsRevision: v.revision, hubCommit: null };
const show = (x) => JSON.stringify(x).slice(0, 160);
try {
  const tok = await t.AutoTokenizer.from_pretrained(v.model);
  report.hubCommit = commit;
  report.sameRevision = commit === v.revision;
  const run = (rows, answer, want, key) => {
    const out = { rows: rows.length, equal: 0, first: [] };
    for (const row of rows) {
      let got, threw = false;
      try { got = answer(row); } catch { threw = true; }
      const ok = "error" in row ? threw : !threw && JSON.stringify(got) === JSON.stringify(want(row));
      if (ok) out.equal++;
      else if (out.first.length < 6) out.first.push(`${show(key(row))} want ${"error" in row ? "a refusal" : show(want(row))} got ${threw ? "a refusal" : show(got)}`);
    }
    return out;
  };
  report.encode = run(v.encode, (r) => tok.encode(r.text), (r) => r.ids, (r) => r.text);
  report.decode = run(v.decode.filter((r) => !r.skipSpecial), (r) => tok.decode(r.ids), (r) => r.text, (r) => r.ids);
  report.decodeSkippingSpecial = run(v.decode.filter((r) => r.skipSpecial), (r) => tok.decode(r.ids, { skip_special_tokens: true }), (r) => r.text, (r) => r.ids);
  report.chatPlain = run(v.chat.filter((r) => !r.extra), (r) => tok.apply_chat_template(r.messages, { add_generation_prompt: r.addGenerationPrompt }), (r) => r.text, (r) => r.messages);
  report.chatWithExtra = run(v.chat.filter((r) => r.extra), (r) => tok.apply_chat_template(r.messages, { add_generation_prompt: r.addGenerationPrompt, ...r.extra }), (r) => r.text, (r) => [r.extra, r.messages]);
} catch (e) { report.error = String(e?.stack || e).slice(0, 800); }
for (const k of ["encode", "decode", "decodeSkippingSpecial", "chatPlain", "chatWithExtra"]) {
  const r = report[k]; if (!r) continue;
  console.log(`tokenizer vectors, ${k}: ${r.equal} of ${r.rows} rows equal the original`);
  for (const m of r.first) console.log(`  differs: ${m}`);
}
console.log("tokenizer vectors: " + JSON.stringify({ ...report, encode: undefined, decode: undefined, decodeSkippingSpecial: undefined, chatPlain: undefined, chatWithExtra: undefined }));
