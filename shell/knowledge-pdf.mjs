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
    const task = pdfjs.getDocument({ data: data.slice(), isEvalSupported: false, disableFontFace: true, useSystemFonts: false, useWorkerFetch: false, stopAtErrors: false, verbosity: 0 });
    const doc = await task.promise;
    try {
      // Body size: the most common line height across the document, so headings are what stands above it.
      const pages = [];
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
      });
    } finally { await task.destroy(); }
  };
}
