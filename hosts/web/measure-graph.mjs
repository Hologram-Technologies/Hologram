// Measures the knowledge graph's proof of concept (docs/RAG-ANYTHING.md section 7): build cold and warm over this
// repository's docs and shell modules; the pinned bge-small-en-v1.5's throughput on chunks against entity and relation
// texts (one thread, Node, onnxruntime-web's WebAssembly); and a mix query's ranking at the graph's real size, with
// int8 vectors. Usage: node measure-graph.mjs [--no-model]. The model files are those test/.models holds (see
// test/agent-semantic.test.mjs); each is held to its pin before it runs.
import { readdir, readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { buildGraph, dot, entityText, relationText } from "./agent-graph.mjs";
import { chunksOf, quantize } from "./agent-embed.mjs";

const root = new URL("../../", import.meta.url);
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const time = async (f, n = 5) => { const t = []; let r; for (let i = 0; i < n; i += 1) { const a = performance.now(); r = await f(); t.push(performance.now() - a); } return [median(t), r]; };

async function corpus() {
  const out = [];
  for (const [dir, re] of [["docs/", /\.md$/], ["hosts/web/", /\.mjs$/]]) {
    for (const name of await readdir(new URL(dir, root))) if (re.test(name) && !name.includes(".bundle.")) {
      const text = await readFile(new URL(dir + name, root), "utf8");
      out.push(...chunksOf(dir + name, text));
    }
  }
  return out;
}

const chunks = await corpus();
const bytes = chunks.reduce((n, c) => n + c.text.length, 0);
const [cold, g] = await time(async () => buildGraph(chunks), 1);
const [warm] = await time(async () => buildGraph(chunks), 5);
const s = g.stats();
console.log(`corpus: ${chunks.length} chunks, ${(bytes / 1e6).toFixed(2)} MB`);
console.log(`graph: ${s.entities} entities, ${s.relations} relations; build cold ${cold.toFixed(0)} ms, warm (parts kept by κ) ${warm.toFixed(0)} ms`);
const oneMore = [...chunks, { path: "docs/new.md", line: 1, text: "The Orion service keeps its sessions in Redwood." }];
const [add] = await time(async () => buildGraph(oneMore), 5);
console.log(`one new chunk added, graph rebuilt from kept parts: ${add.toFixed(0)} ms`);

// Ranking at this size with int8 vectors (random here: ranking cost does not depend on the values).
const dim = 384, rnd = () => { const v = new Float32Array(dim); for (let i = 0; i < dim; i += 1) v[i] = Math.random() - 0.5; return quantize(v); };
const ev = new Map([...g.entities.keys()].map((k) => [k, rnd()]));
const rv = new Map([...g.relations.keys()].map((k) => [k, rnd()]));
const cv = new Map([...g.chunks.keys()].map((k) => [k, rnd()]));
const qv = new Float32Array(dim).map(() => Math.random() - 0.5);
const vectors = { entity: (k) => dot(ev.get(k), qv), relation: (k) => dot(rv.get(k), qv), chunk: (k) => dot(cv.get(k), qv) };
const [mix] = await time(async () => g.query("where is the index word decided", { mode: "mix", vectors }), 20);
const twice = [...g.relations.values()].filter((r) => r.weight > 1).length, shared = [...g.entities.values()].filter((e) => e.chunks.size > 1).length;
console.log(`relations seen twice or more: ${twice}; entities in two chunks or more: ${shared}`);
const ends = { entity: vectors.entity, chunk: vectors.chunk };
const [mixEnds] = await time(async () => g.query("where is the index word decided", { mode: "mix", vectors: ends }), 20);
console.log(`query ranking, relations scored by their ends (none embedded): ${mixEnds.toFixed(1)} ms`);
const [local] = await time(async () => g.query("where is the index word decided", { mode: "local" }), 20);
console.log(`query ranking: mix with vectors ${mix.toFixed(1)} ms over ${s.entities + s.relations + s.chunks} vectors; local by name only ${local.toFixed(2)} ms`);

if (process.argv.includes("--no-model")) process.exit(0);
const dir = new URL("./test/.models/", import.meta.url);
if (!existsSync(new URL("model_quantized.onnx", dir))) { console.log("no model in test/.models: run test/agent-semantic.test.mjs once"); process.exit(0); }
const { EMBEDDER } = await import("./agent-models.mjs");
const { pieceTable } = await import("./agent-pieces.mjs");
const { openEmbedder, ortEngine } = await import("./agent-embed.mjs");
const NAMES = { model: "model_quantized.onnx", vocab: "vocab.txt", bundle: "ort.wasm.bundle.min.mjs", wasm: "ort-wasm-simd-threaded.wasm" };
const files = {};
for (const [k, f] of Object.entries(EMBEDDER.files)) {
  files[k] = new Uint8Array(await readFile(new URL(NAMES[k], dir)));
  if (pieceTable(files[k], { name: f.table.name }).label !== f.label) throw new Error(`${NAMES[k]} is not the pinned file`);
}
let src = ""; for (let i = 0; i < files.bundle.length; i += 32768) src += String.fromCharCode(...files.bundle.subarray(i, i + 32768));
const ort = await import(`data:text/javascript;base64,${btoa(src)}`);
ort.env.wasm.wasmBinary = files.wasm.buffer.slice(files.wasm.byteOffset, files.wasm.byteOffset + files.wasm.byteLength);
const run = await ortEngine(ort, files.model, { threads: 1 });
const embedder = openEmbedder({ run, vocabText: new TextDecoder().decode(files.vocab), model: EMBEDDER.files.model.label });

async function rate(texts, batch) {
  await embedder.embed(texts.slice(0, 2).map((t) => `warm ${t}`));
  const a = performance.now();
  for (let i = 0; i < texts.length; i += batch) await embedder.embed(texts.slice(i, i + batch));
  return texts.length / ((performance.now() - a) / 1000);
}
const sample = (xs, n) => xs.filter((_, i) => i % Math.max(1, Math.floor(xs.length / n)) === 0).slice(0, n);
const chunkRate = await rate(sample(chunks, 64).map((c) => c.text), 16);
const entityRate = await rate(sample([...g.entities.values()], 512).map(entityText), 64);
const relationRate = await rate(sample([...g.relations.values()], 512).map((r) => relationText(r, g.entities)), 64);
console.log(`bge-small int8, one thread: chunks ${chunkRate.toFixed(1)}/s, entity texts ${entityRate.toFixed(0)}/s, relation texts ${relationRate.toFixed(0)}/s`);
console.log(`whole corpus embedded at these rates: chunks ${(s.chunks / chunkRate).toFixed(0)} s, entities ${(s.entities / entityRate).toFixed(0)} s (those in two chunks or more ${(shared / entityRate).toFixed(0)} s), relations ${(s.relations / relationRate).toFixed(0)} s (not embedded by default)`);
const [qe] = await time(async () => embedder.embed([`question ${Math.random()}`], { query: true }), 10);
console.log(`one question embedded: ${qe.toFixed(1)} ms`);
