// holohub-e2e.mjs <outDir>: a real model through holohub.io's endpoints (the ones Hugging Face's clients call), cut
// into UOR Containers blocks named by κ (BLAKE3), with the weight bytes written out for LexLean's generated decoders
// and for the iroh probe. Nothing here computes a weight; it fetches, hashes and compares.
//
//   A. a tiny F32 model, whole: model info, resolve, SHA-256 against the hub's X-Linked-Etag, block chain, round trip.
//   B. one BF16 tensor of a large model by HTTP Range: the header, then only that tensor's bytes.
import { mkdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { toBlocks, fromBlocks, PAYLOAD } from "../../../hosts/web/kappa-blocks.mjs";
import { labelOfCid } from "../../../hosts/web/kappa-cid.mjs";
import { blake3, toHex } from "../../../hosts/web/hash.mjs";

const HUB = process.env.HOLOHUB ?? "https://holohub.io";
const out = process.argv[2] ?? "holohub-e2e-out";
mkdirSync(join(out, "blocks"), { recursive: true });
const headers = { "user-agent": "holo-e2e/1" };
const need = (ok, what) => { if (!ok) { console.error(`FAILED: ${what}`); process.exit(1); } };
const report = {};

/** The hub's own answer for a file (a redirect naming the source, the commit, the size and the hash), not followed. */
async function resolve(model, file) {
  const res = await fetch(`${HUB}/${model}/resolve/main/${file}`, { redirect: "manual", headers });
  need(res.status === 302 || res.status === 200, `${model}/${file}: the hub answered ${res.status}`);
  const h = (name) => res.headers.get(name);
  return { location: h("location"), source: h("x-hub-source"), commit: h("x-repo-commit"), etag: (h("x-linked-etag") ?? h("etag") ?? "").replace(/^W\/|"/g, ""), size: Number(h("x-linked-size") ?? 0) };
}
const range = async (url, from, to) => {
  const res = await fetch(url, { headers: { ...headers, range: `bytes=${from}-${to - 1}` } });
  need(res.status === 206, `range ${from}-${to}: status ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
};
const safetensorsHeader = (bytes) => {
  const n = Number(new DataView(bytes.buffer, bytes.byteOffset, 8).getBigUint64(0, true));
  return { n, tensors: JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + n))) };
};

// A. The tiny model, whole.
{
  const model = "hf-internal-testing/tiny-random-gpt2";
  const info = await (await fetch(`${HUB}/api/models/${model}`, { headers })).json();
  need(info.sha && info.siblings?.some((s) => s.rfilename === "model.safetensors"), "model info has a commit and a safetensors file");
  const r = await resolve(model, "model.safetensors");
  need(r.commit === info.sha, "the resolve answer names the commit the model info names");
  const t0 = performance.now();
  const bytes = new Uint8Array(await (await fetch(r.location, { headers })).arrayBuffer());
  const fetchMs = performance.now() - t0;
  need(bytes.length === r.size, `size ${bytes.length} is the hub's X-Linked-Size ${r.size}`);
  const sha = createHash("sha256").update(bytes).digest("hex");
  need(sha === r.etag, `SHA-256 ${sha} is the hub's X-Linked-Etag ${r.etag}`);
  const t1 = performance.now();
  const { root, blocks } = toBlocks(bytes);
  const blockMs = performance.now() - t1;
  const back = await fromBlocks(root, (cid) => blocks.get(cid) ?? null);
  need(back.length === bytes.length && back.every((b, i) => b === bytes[i]), "the block chain reads back to the same bytes, every block checked against its κ");
  for (const [cid, block] of blocks) writeFileSync(join(out, "blocks", labelOfCid(cid).label.slice(7) + ".bin"), block);
  const { n, tensors } = safetensorsHeader(bytes);
  const f32 = Object.entries(tensors).filter(([k, t]) => k !== "__metadata__" && t.dtype === "F32");
  const data = Buffer.concat(f32.map(([, t]) => bytes.subarray(8 + n + t.data_offsets[0], 8 + n + t.data_offsets[1])));
  writeFileSync(join(out, "f32.bin"), data);
  report.tiny = { model, commit: info.sha, source: r.source, bytes: bytes.length, sha256: sha, root, blocks: blocks.size, kappaOfFile: `blake3:${toHex(blake3(bytes))}`, f32Tensors: f32.length, f32Values: data.length / 4, fetchMs: Math.round(fetchMs), blockMs: Math.round(blockMs) };
}

// B. One BF16 tensor of a large model, by Range: the header, then only that tensor.
{
  const model = "Qwen/Qwen3-0.6B", want = "model.norm.weight";
  const r = await resolve(model, "model.safetensors");
  need(r.size > 0 && r.location, "the hub names the file's size and where its bytes are");
  const head8 = await range(r.location, 0, 8);
  const n = Number(new DataView(head8.buffer).getBigUint64(0, true));
  const header = await range(r.location, 0, 8 + n);
  const { tensors } = safetensorsHeader(header);
  const t = tensors[want];
  need(t && t.dtype === "BF16", `${want} is a BF16 tensor`);
  const [a, b] = t.data_offsets.map((o) => 8 + n + o);
  const data = await range(r.location, a, b);
  need(data.length === b - a && data.length === 2 * t.shape.reduce((x, y) => x * y, 1), "the tensor's bytes are its shape times two");
  writeFileSync(join(out, "bf16.bin"), data);
  // Which containers blocks of the whole file this tensor lies in (payloads are counted from the end).
  const blocksInFile = Math.ceil(r.size / PAYLOAD), firstBlock = blocksInFile - Math.ceil((r.size - a) / PAYLOAD), lastBlock = blocksInFile - 1 - Math.floor((r.size - b) / PAYLOAD);
  report.ranged = { model, commit: r.commit, source: r.source, fileBytes: r.size, fetchedBytes: 8 + n + data.length, headerBytes: n, tensor: want, shape: t.shape, tensorBytes: data.length, kappaOfTensorBytes: `blake3:${toHex(blake3(data))}`, blocksInFile, tensorInBlocks: [firstBlock, lastBlock],
    blockKappaChecked: false, why: "a block's κ covers its link to the next block, so a middle block cannot be named without the rest of the chain or a block list published for this revision; the hub lists none for it today" };
}
console.log(JSON.stringify(report, null, 2));
