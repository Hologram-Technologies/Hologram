// PDF for the knowledge base (docs/RAG-ANYTHING.md; D26): pdf.js, pinned file by file by BLAKE3 piece table, run from
// its own verified bytes in the worker that parses, with eval off and nothing fetched by it (no fonts, no CMaps from a
// network: text is read from the content stream). Every page gives items with its page number: headings by font size,
// paragraphs by line gaps. pdfjs-dist 6.5.438, Apache-2.0 (npm integrity sha512-vg8Pw1x+AFKy…, held when pinned);
// the legacy build, which runs in every engine the shell supports and in Node.
import { openPieces } from "./agent-pieces.mjs";

const NPM = ["https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/legacy/build/", "https://unpkg.com/pdfjs-dist@6.5.438/legacy/build/"];
const PINS = {"module":{"label":"blake3:261b9061f608d3b14cb01d7b7f2b15e0f5f35140f4f96534abc9f71cb41730ea","table":{"schema":"holospace/piece-table/1","name":"pdfjs-dist@6.5.438/legacy/build/pdf.min.mjs","size":537769,"piece":1048576,"pieces":["blake3:d379e40ba7b6f12bc48620f65416d3fb0c871d3fa465256cca4fa036ba0fd8f4"]}},"worker":{"label":"blake3:5242692faedcc2485402eae35b5ca709af555d0ab6e69bddd103ef5e3e666723","table":{"schema":"holospace/piece-table/1","name":"pdfjs-dist@6.5.438/legacy/build/pdf.worker.min.mjs","size":1327591,"piece":1048576,"pieces":["blake3:bbb20efb18b1681fea8e432154a3004e5733da23cc9bac74b952e9cb2498d34d","blake3:538d65a992290861131598ea9d6f53443ddc0b7e7c0ea0a84e0d0a161683a472"]}}};

export const PDF_READER = Object.freeze({
  name: "pdf.js", version: "6.5.438", licence: "Apache-2.0",
  files: {
    module: { ...PINS.module, sources: NPM.map((b) => `${b}pdf.min.mjs`) },
    worker: { ...PINS.worker, sources: NPM.map((b) => `${b}pdf.worker.min.mjs`) },
  },
});
export const PDF_PARSER = PINS.module.label; // the parser's κ, part of every content list a PDF gives
export const FIGURE_MIN = 32; // an image smaller than this on either side (a rule, a bullet, an icon) is not a figure

const crcTable = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (b) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
/** RGBA pixels as a PNG (8-bit RGBA, no filter), compressed by the engine's own CompressionStream ("deflate" is zlib). */
export async function pngOf(width, height, rgba) {
  const raw = new Uint8Array(height * (width * 4 + 1));
  for (let y = 0; y < height; y += 1) { raw[y * (width * 4 + 1)] = 0; raw.set(rgba.subarray(y * width * 4, (y + 1) * width * 4), y * (width * 4 + 1) + 1); }
  const idat = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer());
  const chunk = (type, data) => { const out = new Uint8Array(12 + data.length), v = new DataView(out.buffer); v.setUint32(0, data.length); out.set(new TextEncoder().encode(type), 4); out.set(data, 8); v.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length))); return out; };
  const ihdr = new Uint8Array(13), hv = new DataView(ihdr.buffer); hv.setUint32(0, width); hv.setUint32(4, height); ihdr.set([8, 6, 0, 0, 0], 8);
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", idat), chunk("IEND", new Uint8Array())];
  const png = new Uint8Array(parts.reduce((n, x) => n + x.length, 0)); let at = 0; for (const x of parts) { png.set(x, at); at += x.length; }
  return png;
}
/** pdf.js's decoded image (kind 1: 1-bit grey, 2: RGB, 3: RGBA) as RGBA pixels, or null. */
function rgbaOf(img) {
  const { width: w, height: h, data, kind } = img ?? {};
  if (!w || !h || !data) return null;
  const out = new Uint8Array(w * h * 4);
  if (kind === 3) out.set(data.subarray(0, w * h * 4));
  else if (kind === 2) for (let i = 0; i < w * h; i += 1) { out[i * 4] = data[i * 3]; out[i * 4 + 1] = data[i * 3 + 1]; out[i * 4 + 2] = data[i * 3 + 2]; out[i * 4 + 3] = 255; }
  else if (kind === 1) { const row = (w + 7) >> 3; for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const v = data[y * row + (x >> 3)] & (128 >> (x & 7)) ? 255 : 0; const o = (y * w + x) * 4; out[o] = out[o + 1] = out[o + 2] = v; out[o + 3] = 255; } }
  else return null;
  return out;
}

async function importBytes(bytes) {
  const browser = typeof document !== "undefined" || typeof WorkerGlobalScope !== "undefined";
  if (browser && typeof URL?.createObjectURL === "function") {
    const url = URL.createObjectURL(new Blob([bytes], { type: "text/javascript" }));
    try { return await import(url); } finally { URL.revokeObjectURL(url); }
  }
  let s = ""; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return import(`data:text/javascript;base64,${btoa(s)}`);
}

/**
 * The PDF reader: its files admitted piece by piece by their labels (from the store, or fetched from any source, none
 * trusted), then imported from those bytes. Gives `read(bytes, builder)` for knowledge-parse.mjs's `parse({ pdf })`.
 * A file that does not hold its pin throws (agent-pieces.mjs), and nothing runs.
 */
export async function openPdfReader({ store, fetch = globalThis.fetch, files = null }) {
  const bytes = {};
  for (const [k, f] of Object.entries(PDF_READER.files)) bytes[k] = files?.[k] ?? await openPieces({ label: f.label, table: f.table, sources: f.sources, fetch, store }).bytes();
  if (files) { const { pieceTable } = await import("./agent-pieces.mjs"); for (const [k, f] of Object.entries(PDF_READER.files)) if (pieceTable(bytes[k], { name: f.table.name }).label !== f.label) throw Object.assign(new Error(`${k} is not the pinned pdf.js`), { code: "parse.pin" }); }
  globalThis.pdfjsWorker ??= await importBytes(bytes.worker); // pdf.js runs its worker's code in this thread
  const pdfjs = await importBytes(bytes.module);
  return async function read(data, b) {
    const task = pdfjs.getDocument({ data: data.slice(), isOffscreenCanvasSupported: false, isEvalSupported: false, disableFontFace: true, useSystemFonts: false, useWorkerFetch: false, stopAtErrors: false, verbosity: 0 });
    const doc = await task.promise;
    try {
      // Body size: the most common line height across the document, so headings are what stands above it.
      const pages = [];
      const figures = {};
      b.pagesTotal = doc.numPages;
      for (let p = 1; p <= doc.numPages; p += 1) {
        const page = await doc.getPage(p);
        const content = await page.getTextContent();
        const lines = [];
        let cur = null;
        for (const it of content.items) {
          if (typeof it.str !== "string") continue;
          const y = Math.round(it.transform[5]), size = Math.round(Math.hypot(it.transform[2], it.transform[3]) || it.height || 0);
          if (!cur || Math.abs(cur.y - y) > Math.max(2, size * 0.4)) { cur = { y, size, text: "" }; lines.push(cur); }
          cur.text += (cur.text && !cur.text.endsWith(" ") && it.str && !it.str.startsWith(" ") && it.transform[4] > (cur.x ?? 0) + 1 ? " " : "") + it.str;
          cur.x = it.transform[4] + (it.width ?? 0);
          cur.size = Math.max(cur.size, size);
          if (it.hasEOL) cur = null;
        }
        pages.push(lines.filter((l) => l.text.trim()));
        // Figures: each image the page paints, decoded by pdf.js, kept as a PNG named by its BLAKE3 label, with the
        // page's line that names a figure (Figure, Fig., Table) as its caption when there is one.
        const ops = await page.getOperatorList();
        const caption = lines.map((l) => l.text.trim()).find((t) => /^(fig(ure)?\.?|table)\s*\d/i.test(t)) ?? "";
        const seen = new Set();
        for (let i = 0; i < ops.fnArray.length; i += 1) {
          if (ops.fnArray[i] !== pdfjs.OPS.paintImageXObject) continue;
          const name = ops.argsArray[i][0];
          if (seen.has(name)) continue;
          seen.add(name);
          const img = await new Promise((done) => { const from = String(name).startsWith("g_") ? page.commonObjs : page.objs; try { from.get(name, done); } catch { done(null); } setTimeout(() => done(null), 5000); });
          if (!img || img.width < FIGURE_MIN || img.height < FIGURE_MIN) continue;
          const rgba = rgbaOf(img);
          if (!rgba) continue;
          (figures[p] ??= []).push({ bytes: await pngOf(img.width, img.height, rgba), caption });
        }
        page.cleanup();
      }
      const sizes = new Map();
      for (const l of pages.flat()) sizes.set(l.size, (sizes.get(l.size) ?? 0) + l.text.length);
      const body = [...sizes].sort((a, c) => c[1] - a[1])[0]?.[0] ?? 0;
      pages.forEach((lines, i) => {
        const page = i + 1;
        let para = [], last = null;
        const flush = () => { if (para.length) b.add("text", para.join(" ").replace(/(\w)- (\w)/g, "$1$2"), { page }); para = []; };
        for (const l of lines) {
          if (body && l.size >= body * 1.25 && l.text.length < 200) { flush(); b.heading(l.text, l.size >= body * 1.6 ? 1 : 2, { page }); last = null; continue; }
          if (last && Math.abs(last.y - l.y) > l.size * 1.8) flush();
          para.push(l.text.trim()); last = l;
        }
        flush();
        for (const f of figures[page] ?? []) b.figure(f.bytes, "figure.png", f.caption, { page });
      });
    } finally { await task.destroy(); }
  };
}
