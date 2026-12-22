// The making side: one kept LexLean (build 8cc842abbc, as WebAssembly, the file the home page prototype already
// carries) over one game's model, in this tab. The model's files are read by the addresses the game's record names.
// Each edit is projected again; when it projects, the code is made exactly as make.mjs makes it and handed back with
// its address and a new record for the game it now is.
// In:  { open: { record, address, base, wasm } }   wasm: one address or a list, tried in order   -> { ready: { ms, wasmBytes, text } }
//      open.pack: the address of the shelf's pack of model files, if it has one.
//      { save: { text, seq } }                    -> { made: { seq, ms, code, codeAddress, record, recordBytes, recordAddress } } or { refused: { seq, ms, problems } }
import { keptServe } from "./lib/kept-wasi.mjs";
import { eraseModelPart, parts } from "./lib/erase.mjs";
import { RUNTIME, RUNTIME_KAPPA, RUNTIME_LENGTH } from "./lib/ts-runtime.mjs";
import { kappa } from "../vendor/prism-code-0.11.14/src/blake3.mjs";
import { canonical } from "./lib/kappa.mjs";
import { piece, unpackSources } from "./lib/pieces.mjs";

const TS_STD = "blake3:ad39339e526ec3c4421ca7a9b534f442e20015c7d5f7b9b4a572f084784fcc3f", MODEL = "src/Model.lex.tex";
const MEDIA = ["application/vnd.lexlean.command-result+json", "application/vnd.lexlean.production-projection+json"];
const enc = new TextEncoder(), dec = new TextDecoder(), names = Object.keys(RUNTIME);
let kept = null, record = null, labels = {}, id = 0;

function project() {
  const request = { spec: "lexlean/production-request/2", roots: record.roots.slice().sort().map((r) => ({ package: { name: `page_${r}`, version: "0.1.0" }, root: `Demo.Model.${r}`, targets: [{ id: "ts-std", digest: TS_STD }] })) };
  const ask = () => kept.ask({ spec: "lexlean/serve-request/1", files: labels, media_types: MEDIA, params: { request }, id: String(id++), timing: true });
  let got = ask(), a = JSON.parse(got.line), ms = got.ms;
  if (a.mismatches?.length) { for (const r of a.mismatches) labels[r.path] = r.found; got = ask(); a = JSON.parse(got.line); ms += got.ms; }
  const texts = {}, problems = [], ids = {};
  const read = (body) => { for (const d of body.diagnostics ?? []) problems.push({ code: d.code, message: d.message, line: d.primary?.line_start ?? null, column: d.primary?.column_start ?? null }); };
  if (a.refused?.body) read(JSON.parse(a.refused.body));
  for (const f of a.facets ?? []) { if (f.refused || !f.body) continue; const b = JSON.parse(f.body); read(b); if (b.source_id) { ids.model = b.source_id; ids.meaning = b.semantic_id; } for (const x of b.files ?? []) { const m = /^packages\/ts-std\/page_(\w+)\/src\/index\.ts$/.exec(x.path); if (m) texts[m[1]] = x.text; } }
  if (problems.length || record.roots.some((r) => !texts[r])) return { ms, problems: problems.length ? problems : [{ code: "", message: "the model did not project", line: null, column: null }] };
  const body = record.roots.map((r) => { const p = parts(texts[r], RUNTIME_LENGTH); if (kappa(enc.encode(p.runtime)) !== RUNTIME_KAPPA) throw new Error("the runtime part is not the one held"); return `${JSON.stringify(r)}: (${names.join(", ")}) => {\n${eraseModelPart(p.model)}\nreturn run;\n}`; });
  const code = enc.encode(`// Projected by LexLean ${record.build} (ts-std, no certificate) from the model ${ids.model}; types removed. Do not edit: read by address.\nexport const names = ${JSON.stringify(names)};\nexport const roots = {\n${body.join(",\n")}\n};\n`);
  return { ms, code, ids };
}

// LexLean, from the first of the places given that answers: the page's own <meta name="hologram-lexlean">, then the file
// beside the page, then the home page's copy one folder up. Same origin only (the page's policy allows no other).
async function lexlean(places) {
  let last = "no place to read LexLean from";
  for (const url of places) { try { const answer = await fetch(url); if (answer.ok) return await WebAssembly.compileStreaming(answer); last = `${url}: ${answer.status}`; } catch (error) { last = `${url}: ${error?.message ?? error}`; } }
  throw new Error(`LexLean was not found (${last})`);
}

self.onmessage = async ({ data }) => {
  try {
    if (data.open) {
      const t0 = performance.now(); record = data.open.record;
      const files = new Map();
      // The model's files come from the shelf's one pack of sources where it has them (each checked against its address); a file it lacks, such as an edited model kept on this device, is read by its own address.
      const pack = data.open.pack ? piece(data.open.pack, data.open.base).then(unpackSources).catch(() => new Map()) : Promise.resolve(new Map());
      const [module] = await Promise.all([lexlean([data.open.wasm].flat()), ...Object.entries(record.sources).map(async ([path, address]) => { const held = (await pack).get(address); files.set(`/${path}`, held && kappa(held) === address ? held.slice() : await piece(address, data.open.base)); })]);
      kept = await keptServe(module, files);
      for (const [path, bytes] of files) if (path.endsWith(".lex.tex")) labels[path.slice(1)] = kappa(bytes);
      self.postMessage({ ready: { ms: performance.now() - t0, text: dec.decode(files.get(`/${MODEL}`)) } });
    } else if (data.save) {
      const t0 = performance.now(), bytes = enc.encode(data.save.text);
      kept.setFile(`/${MODEL}`, bytes); labels[MODEL] = kappa(bytes);
      const out = project();
      if (out.problems) { self.postMessage({ refused: { seq: data.save.seq, ms: performance.now() - t0, serveMs: out.ms, problems: out.problems } }); return; }
      const codeAddress = kappa(out.code), next = { ...record, model: out.ids.model, meaning: out.ids.meaning, code: codeAddress, bytes: out.code.length, sources: { ...record.sources, [MODEL]: labels[MODEL] } };
      const recordBytes = enc.encode(canonical(next));
      self.postMessage({ made: { seq: data.save.seq, ms: performance.now() - t0, serveMs: out.ms, code: out.code, codeAddress, record: next, recordBytes, recordAddress: kappa(recordBytes), modelBytes: bytes, modelAddress: labels[MODEL] } });
    }
  } catch (error) { self.postMessage({ failed: String(error?.message ?? error) }); }
};
