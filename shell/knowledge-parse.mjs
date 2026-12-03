// Parsers for the knowledge base (docs/RAG-ANYTHING.md; D26): a document's bytes in, its content list out, in the tab,
// with no dependency. A content list is RAG-Anything's seam (typed items with page or line) made of objects:
//
//   { kind: "heading" | "text" | "table" | "code" | "equation" | "figure", text, section: [headings], page?, line?,
//     figure?: κ of the image's bytes, type?: the image's media type }
//
// Text, Markdown, code, CSV and TSV, JSON, HTML and EPUB, DOCX, PPTX, XLSX and OpenDocument are read here. Office and
// EPUB files are zip archives, read with the browser's own DecompressionStream ("deflate-raw"), never more than
// INFLATE_MOST bytes in all, so a zip bomb stops at the cap. PDF is read by pinned pdf.js (knowledge-pdf.mjs). What is
// not one of these is not guessed at: formatOf answers "unknown" and the ingest word skips it (HK-64).
import { labelOf } from "./store.mjs";

const dec = new TextDecoder();
export const INFLATE_MOST = 64 * 1024 * 1024;
const ENTRIES_MOST = 20000;

/** The format of a document by its name and first bytes: a parser's name, or "unknown". */
export function formatOf(path, bytes) {
  const ext = (/\.([A-Za-z0-9]+)$/.exec(path)?.[1] ?? "").toLowerCase();
  const zip = bytes.length > 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
  const pdf = bytes.length > 4 && dec.decode(bytes.subarray(0, 5)) === "%PDF-";
  if (pdf) return "pdf";
  if (zip) return { docx: "docx", pptx: "pptx", xlsx: "xlsx", odt: "odf", odp: "odf", ods: "odf", epub: "epub" }[ext] ?? "unknown";
  if (["md", "markdown", "mdx"].includes(ext)) return "markdown";
  if (["html", "htm", "xhtml"].includes(ext)) return "html";
  if (["csv", "tsv"].includes(ext)) return ext;
  if (["srt", "vtt"].includes(ext)) return "subtitles";
  if (["txt", "text", "rst", "adoc", "org", "tex", "log"].includes(ext)) return "text";
  if (/^(m?[jt]sx?|cjs|py|rs|go|lean|java|c|h|cc|cpp|hpp|cs|rb|php|swift|kt|scala|sh|ps1|sql|toml|yaml|yml|json|css|scss|vue|svelte|zig|hs|ml|ex|exs|clj|r|jl|lua|dart)$/.test(ext)) return "code";
  // Text by content: valid UTF-8 with no NUL in its first 64 KiB.
  const head = bytes.subarray(0, 65536);
  if (head.includes(0)) return "unknown";
  try { new TextDecoder("utf-8", { fatal: true }).decode(head); return "text"; } catch { return "unknown"; }
}

// ---- small readers -------------------------------------------------------------------------------------------------

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
export const unescape = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => {
  if (e[0] === "#") { const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ""; }
  return ENTITIES[e.toLowerCase()] ?? m;
});
/** Tags and text of XML or HTML, in order: [{ tag, close, self, attrs } | { text }]. Not a validating parser. */
export function* tokens(xml) {
  const re = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<[!?][^>]*>|<(\/?)([A-Za-z][\w:.-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>|([^<]+)/g;
  for (const m of xml.matchAll(re)) {
    if (m[1] !== undefined) yield { text: m[1] };
    else if (m[3]) yield { tag: m[3].toLowerCase(), close: m[2] === "/", self: m[5] === "/", attrs: m[4] };
    else if (m[6] !== undefined) yield { text: unescape(m[6]) };
  }
}
export const attr = (attrs, name) => { const m = new RegExp(`(?:^|\\s)${name.replace(/[.:]/g, "\\$&")}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, "i").exec(attrs ?? ""); return m ? unescape(m[2] ?? m[3] ?? m[4]) : null; };
const squash = (s) => s.replace(/[ \t\f\v ]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n").trim();

/** A zip archive's entries: { names, has(name), bytes(name), text(name) }. Inflates by DecompressionStream, capped. */
export async function openZip(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i -= 1) if (view.getUint32(i, true) === 0x06054b50) { end = i; break; }
  if (end < 0) throw Object.assign(new Error("not a zip archive"), { code: "parse.zip" });
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  if (count > ENTRIES_MOST) throw Object.assign(new Error("too many entries"), { code: "parse.zip" });
  const entries = new Map();
  for (let n = 0; n < count; n += 1) {
    if (at + 46 > bytes.length || view.getUint32(at, true) !== 0x02014b50) throw Object.assign(new Error("a bad central directory"), { code: "parse.zip" });
    const method = view.getUint16(at + 10, true), size = view.getUint32(at + 20, true), usize = view.getUint32(at + 24, true);
    const nameLen = view.getUint16(at + 28, true), extra = view.getUint16(at + 30, true), comment = view.getUint16(at + 32, true);
    const local = view.getUint32(at + 42, true);
    const name = dec.decode(bytes.subarray(at + 46, at + 46 + nameLen));
    entries.set(name, { method, size, usize, local });
    at += 46 + nameLen + extra + comment;
  }
  let inflated = 0;
  async function read(name) {
    const e = entries.get(name);
    if (!e) return null;
    if (e.local + 30 > bytes.length || view.getUint32(e.local, true) !== 0x04034b50) throw Object.assign(new Error("a bad local header"), { code: "parse.zip" });
    const start = e.local + 30 + view.getUint16(e.local + 26, true) + view.getUint16(e.local + 28, true);
    const raw = bytes.subarray(start, start + e.size);
    if (e.method === 0) { inflated += raw.length; if (inflated > INFLATE_MOST) throw Object.assign(new Error("over the inflate cap"), { code: "parse.size" }); return raw; }
    if (e.method !== 8) throw Object.assign(new Error(`zip method ${e.method}`), { code: "parse.zip" });
    const reader = new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
    const parts = []; let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      got += value.length; inflated += value.length;
      if (inflated > INFLATE_MOST) { await reader.cancel(); throw Object.assign(new Error("over the inflate cap"), { code: "parse.size" }); }
      parts.push(value);
    }
    const out = new Uint8Array(got); let o = 0;
    for (const p of parts) { out.set(p, o); o += p.length; }
    return out;
  }
  return { names: [...entries.keys()], has: (n) => entries.has(n), bytes: read, text: async (n) => { const b = await read(n); return b === null ? null : dec.decode(b); } };
}

const MEDIA = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", svg: "image/svg+xml", bmp: "image/bmp", tif: "image/tiff", tiff: "image/tiff", emf: "image/emf", wmf: "image/wmf" };
const mediaOf = (path) => MEDIA[(/\.([A-Za-z0-9]+)$/.exec(path)?.[1] ?? "").toLowerCase()] ?? "application/octet-stream";
const join = (base, target) => {
  if (target.startsWith("/")) return target.slice(1);
  const parts = base.split("/").slice(0, -1);
  for (const p of target.split("/")) { if (p === "..") parts.pop(); else if (p !== ".") parts.push(p); }
  return parts.join("/");
};
async function relsOf(zip, part) {
  const at = join(part, `_rels/${part.split("/").pop()}.rels`);
  const xml = await zip.text(at);
  const out = new Map();
  if (xml) for (const t of tokens(xml)) if (t.tag === "relationship" && !t.close) out.set(attr(t.attrs, "Id"), join(part, attr(t.attrs, "Target") ?? ""));
  return out;
}

/** A content list builder: sections from headings, figures given their bytes' κ (and the bytes, to keep). */
function builder() {
  const items = [], section = [], figures = new Map();
  return {
    items, figures,
    heading(text, level = 1, where = {}) { text = squash(text); if (!text) return; section.splice(Math.max(0, level - 1)); section[level - 1] = text; section.length = level; items.push({ kind: "heading", text, section: section.slice(0, level - 1), ...where }); },
    add(kind, text, where = {}) { text = kind === "code" ? text.replace(/\s+$/, "") : squash(text); if (text) items.push({ kind, text, section: section.filter(Boolean), ...where }); },
    figure(bytes, path, alt = "", where = {}) {
      const figure = bytes ? labelOf(bytes) : null;
      if (bytes) figures.set(figure, { bytes, type: mediaOf(path) });
      items.push({ kind: "figure", text: squash(alt), section: section.filter(Boolean), ...(figure ? { figure, type: mediaOf(path) } : { src: path }), ...where });
    },
    caption(text) { text = squash(text); const last = [...items].reverse().find((i) => i.kind === "figure"); if (last && text) last.text = last.text ? `${last.text}\n${text}` : text; else this.add("text", text); },
  };
}

// ---- formats -------------------------------------------------------------------------------------------------------

function textItems(text) {
  const b = builder();
  let line = 1;
  for (const block of text.split(/\n\s*\n/)) { b.add("text", block, { line }); line += block.split("\n").length + 1; }
  return b;
}

function markdownItems(text) {
  const b = builder();
  const lines = text.split(/\r?\n/);
  let para = [], start = 1;
  const flush = () => { if (para.length) b.add("text", para.join("\n"), { line: start }); para = []; };
  for (let i = 0; i < lines.length; i += 1) {
    const l = lines[i];
    const h = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(l);
    if (h) { flush(); b.heading(h[2], h[1].length, { line: i + 1 }); continue; }
    if (/^\s*(```|~~~)/.test(l)) {
      flush(); const fence = l.trim().slice(0, 3), from = i + 1, body = [];
      for (i += 1; i < lines.length && !lines[i].trim().startsWith(fence); i += 1) body.push(lines[i]);
      b.add(/^\s*(```|~~~)\s*(math|latex|tex)\b/.test(l) ? "equation" : "code", body.join("\n"), { line: from }); continue;
    }
    if (/^\s*\$\$/.test(l)) {
      flush(); const from = i + 1, body = [l.replace(/^\s*\$\$/, "")];
      if (!/\$\$\s*$/.test(l.replace(/^\s*\$\$/, ""))) for (i += 1; i < lines.length; i += 1) { body.push(lines[i]); if (/\$\$\s*$/.test(lines[i])) break; }
      b.add("equation", body.join("\n").replace(/\$\$\s*$/, ""), { line: from }); continue;
    }
    if (/^\s*\|.*\|\s*$/.test(l)) {
      flush(); const from = i + 1, rows = [];
      for (; i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i]); i += 1) if (!/^\s*\|[\s:|-]+\|\s*$/.test(lines[i])) rows.push(lines[i].trim().slice(1, -1).split("|").map((c) => c.trim()).join(" | "));
      i -= 1; b.add("table", rows.join("\n"), { line: from }); continue;
    }
    const img = /^\s*!\[([^\]]*)\]\(([^)\s]+)[^)]*\)\s*$/.exec(l);
    if (img) { flush(); b.figure(null, img[2], img[1], { line: i + 1 }); continue; }
    if (!l.trim()) { flush(); continue; }
    if (!para.length) start = i + 1;
    para.push(l);
  }
  flush();
  return b;
}

function codeItems(text) {
  const b = builder();
  const all = text.split("\n");
  let start = 0;
  while (start < all.length) {
    let end = Math.min(start + 40, all.length);
    for (let j = end - 1; j > start + 20; j -= 1) if (all[j].trim() === "") { end = j + 1; break; }
    b.add("code", all.slice(start, end).join("\n"), { line: start + 1 });
    start = end;
  }
  return b;
}

function delimitedItems(text, sep) {
  const b = builder();
  tableItems(b, text.split(/\r?\n/).filter((r) => r.trim()).map((r) => splitRow(r, sep)), {});
  return b;
}
/**
 * A table's items (ANIMA's lesson, kept deterministic): its schema (each column's name and kind), its numbers' range
 * and mean, then its rows in batches of 40 with the header repeated, so a question about a column, a value or a row
 * each finds a chunk.
 */
/**
 * Subtitles and transcripts (SRT, WebVTT): RAG-Anything reads audio and video through a model; their text, where a
 * recording comes with it, is read here. Cues are gathered into windows of about a minute, each item carrying the
 * second it starts at, so a citation points to a moment of the recording.
 */
function subtitleItems(text) {
  const b = builder();
  const seconds = (t) => { const m = /(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})/.exec(t); return m ? Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4]) / 1000 : null; };
  const clock = (s) => `${String(Math.floor(s / 3600)).padStart(2, "0")}:${String(Math.floor(s / 60) % 60).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  let window = null;
  const flush = () => { if (window?.lines.length) b.add("text", `[${clock(window.start)}] ${window.lines.join(" ")}`, { time: Math.floor(window.start) }); window = null; };
  for (const block of text.replace(/\r/g, "").split(/\n\s*\n/)) {
    const lines = block.split("\n").filter((l) => l.trim() && !/^WEBVTT\b/.test(l) && !/^NOTE\b/.test(l) && !/^\d+$/.test(l.trim()));
    const timing = lines.findIndex((l) => l.includes("-->"));
    if (timing < 0) continue;
    const start = seconds(lines[timing].split("-->")[0]);
    if (start === null) continue;
    const words = lines.slice(timing + 1).join(" ").replace(/<[^>]+>/g, "").trim();
    if (!words) continue;
    if (!window || start - window.start >= 60) { flush(); window = { start, lines: [] }; }
    window.lines.push(words);
  }
  flush();
  return b;
}

function tableItems(b, rows, where) {
  if (!rows.length) return;
  const [header, ...body] = rows;
  const kinds = header.map((_, j) => {
    const vals = body.map((r) => r[j] ?? "").filter((v) => v !== "");
    if (!vals.length) return "empty";
    if (vals.every((v) => /^-?\d+(\.\d+)?([eE][-+]?\d+)?$/.test(v.replace(/,/g, "")))) return "number";
    if (vals.every((v) => !Number.isNaN(Date.parse(v)) && /\d{4}|\d{1,2}[/-]\d{1,2}/.test(v))) return "date";
    return "text";
  });
  b.add("table", `Table of ${body.length} rows. Columns: ${header.map((h, j) => `${h || `column ${j + 1}`} (${kinds[j]})`).join(", ")}`, { ...where, line: 1 });
  const stats = header.map((h, j) => {
    if (kinds[j] !== "number") { const distinct = new Set(body.map((r) => r[j]).filter(Boolean)); return kinds[j] === "text" ? `${h}: ${distinct.size} distinct, e.g. ${[...distinct].slice(0, 5).join(", ")}` : null; }
    const ns = body.map((r) => Number(String(r[j]).replace(/,/g, ""))).filter(Number.isFinite);
    const sum = ns.reduce((a, c) => a + c, 0);
    return `${h}: min ${Math.min(...ns)}, max ${Math.max(...ns)}, mean ${+(sum / ns.length).toPrecision(6)}`;
  }).filter(Boolean);
  if (stats.length) b.add("table", `Column statistics. ${stats.join("; ")}`, { ...where, line: 1 });
  const line = (r) => r.join(" | ");
  for (let i = 0; i < body.length; i += 40) b.add("table", [line(header), ...body.slice(i, i + 40).map(line)].join("\n"), { ...where, line: i + 2 });
}
function splitRow(row, sep) {
  const out = []; let cur = "", q = false;
  for (let i = 0; i < row.length; i += 1) {
    const c = row[i];
    if (q) { if (c === '"' && row[i + 1] === '"') { cur += '"'; i += 1; } else if (c === '"') q = false; else cur += c; }
    else if (c === '"') q = true; else if (c === sep) { out.push(cur.trim()); cur = ""; } else cur += c;
  }
  out.push(cur.trim());
  return out;
}

const BLOCK = new Set(["p", "div", "section", "article", "main", "header", "footer", "aside", "nav", "li", "ul", "ol", "dl", "dd", "dt", "blockquote", "address", "figure", "details", "summary", "br", "hr", "form", "fieldset"]);
const SKIP = new Set(["script", "style", "noscript", "template", "svg", "head", "iframe", "object", "button", "select", "option", "textarea"]);
/** HTML (or XHTML) to items; `figureOf(src)` may give an image's bytes (an EPUB's, a workspace's), else it is named only. */
async function htmlItems(html, { b = builder(), page, figureOf = null } = {}) {
  let text = "", skip = 0, heading = 0, pre = 0, math = 0, caption = 0, table = null, row = null, cell = null;
  const where = page ? { page } : {};
  const flush = () => { if (text.trim()) b.add(pre ? "code" : "text", text, where); text = ""; };
  for (const t of tokens(html)) {
    if (t.text !== undefined) { if (skip) continue; if (cell !== null) cell += t.text; else text += pre ? t.text : t.text.replace(/\s+/g, " "); continue; }
    const tag = t.tag;
    if (SKIP.has(tag) && !t.self) { skip += t.close ? -1 : 1; skip = Math.max(0, skip); continue; }
    if (skip) continue;
    if (/^h[1-6]$/.test(tag)) { if (!t.close) { flush(); heading = Number(tag[1]); } else { b.heading(text, heading, where); text = ""; heading = 0; } continue; }
    if (tag === "pre") { flush(); pre = t.close ? 0 : 1; if (t.close) pre = 0; continue; }
    if (tag === "math") { if (!t.close) { flush(); math = 1; } else { b.add("equation", text, where); text = ""; math = 0; } continue; }
    if (tag === "table") { if (!t.close) { flush(); table = []; } else if (table) { b.add("table", table.join("\n"), where); table = null; } continue; }
    if (tag === "tr" && table) { if (!t.close) row = []; else if (row) { table.push(row.join(" | ")); row = null; } continue; }
    if ((tag === "td" || tag === "th") && row) { if (!t.close) cell = ""; else { row.push(cell.replace(/\s+/g, " ").trim()); cell = null; } continue; }
    if (tag === "img" && !t.close) {
      flush();
      const src = attr(t.attrs, "src") ?? "", alt = attr(t.attrs, "alt") ?? attr(t.attrs, "title") ?? "";
      const bytes = figureOf && !/^(https?:|data:)/i.test(src) ? await figureOf(src) : null;
      b.figure(bytes, src, alt, where); continue;
    }
    if (tag === "figcaption") { if (!t.close) { flush(); caption = 1; } else { b.caption(text); text = ""; caption = 0; } continue; }
    if (BLOCK.has(tag) && !heading && !math && !caption) { if (tag === "br") text += pre ? "\n" : " "; else flush(); }
  }
  flush();
  return b;
}

/** Text inside the given text tags only (w:t, a:t, m:t), with the rest of the tokens kept, so the readers see both. */
function* within(xml, textTags) {
  let inside = 0;
  for (const t of tokens(xml)) {
    if (t.tag && textTags.has(t.tag) && !t.self) { inside += t.close ? -1 : 1; inside = Math.max(0, inside); yield t; continue; }
    if (t.text !== undefined) { if (inside) yield { text: t.text, inText: true }; continue; }
    yield t;
  }
}

async function docx(zip) {
  const b = builder();
  const xml = await zip.text("word/document.xml");
  if (xml === null) throw Object.assign(new Error("no word/document.xml"), { code: "parse.docx" });
  const rels = await relsOf(zip, "word/document.xml");
  let para = null, style = "", depth = 0, table = null, row = null, cell = null, math = 0, eq = "";
  const blips = [];
  for (const t of within(xml, new Set(["w:t", "m:t"]))) {
    if (t.text !== undefined) { if (math) eq += t.text; else if (para !== null) para += t.text; continue; }
    if (t.tag === "w:tbl") { if (!t.close) { depth += 1; if (depth === 1) table = []; } else { depth -= 1; if (depth === 0 && table) { b.add("table", table.join("\n")); table = null; } } }
    else if (t.tag === "w:tr" && depth === 1) { if (!t.close) row = []; else if (row) { table.push(row.join(" | ")); row = null; } }
    else if (t.tag === "w:tc" && depth === 1) { if (!t.close) cell = []; else if (cell) { row?.push(cell.join(" ").trim()); cell = null; } }
    else if (t.tag === "w:p" && !t.self) {
      if (!t.close) { para = ""; style = ""; blips.length = 0; continue; }
      if (para === null) continue;
      const text = para; para = null;
      if (cell) { cell.push(text); continue; }
      for (const id of blips) { const target = rels.get(id); b.figure(target ? await zip.bytes(target) : null, target ?? id, ""); }
      const h = /^(?:heading|titre|überschrift)\s*(\d)$/i.exec(style) ?? (/^title$/i.test(style) ? [0, "1"] : null);
      if (h) b.heading(text, Number(h[1])); else if (/caption/i.test(style)) b.caption(text); else b.add("text", text);
    }
    else if (t.tag === "w:pstyle") style = (attr(t.attrs, "w:val") ?? "").replace(/(\D)(\d)$/, "$1 $2");
    else if (t.tag === "w:tab" && para !== null) para += "\t";
    else if ((t.tag === "w:br" || t.tag === "w:cr") && para !== null) para += "\n";
    else if (t.tag === "a:blip") { const id = attr(t.attrs, "r:embed"); if (id) blips.push(id); }
    else if (t.tag === "m:omath" && !t.self) { if (!t.close) { math += 1; if (math === 1) eq = ""; } else { math -= 1; if (math === 0) b.add("equation", eq); } }
  }
  return b;
}

async function pptx(zip) {
  const b = builder();
  const slides = zip.names.filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((x, y) => Number(/(\d+)\.xml$/.exec(x)[1]) - Number(/(\d+)\.xml$/.exec(y)[1]));
  for (const [i, path] of slides.entries()) {
    const page = i + 1;
    const rels = await relsOf(zip, path);
    let title = false, para = null, shapeParas = [];
    for (const t of within(await zip.text(path), new Set(["a:t"]))) {
      if (t.text !== undefined) { if (para !== null) para += t.text; continue; }
      if (t.tag === "p:sp" && !t.self) { if (!t.close) { title = false; shapeParas = []; } else { const text = shapeParas.join("\n"); if (title) b.heading(text, 1, { page }); else b.add("text", text, { page }); } }
      else if (t.tag === "p:ph") { if (/title/i.test(attr(t.attrs, "type") ?? "")) title = true; }
      else if (t.tag === "a:p" && !t.self) { if (!t.close) para = ""; else if (para !== null) { shapeParas.push(para); para = null; } }
      else if (t.tag === "a:blip") { const target = rels.get(attr(t.attrs, "r:embed")); b.figure(target ? await zip.bytes(target) : null, target ?? "", "", { page }); }
      else if (t.tag === "a:tbl" && t.close) { /* table cells arrive as paragraphs of the frame's shape */ }
    }
  }
  return b;
}

async function xlsx(zip) {
  const b = builder();
  const shared = [];
  const ss = await zip.text("xl/sharedStrings.xml");
  if (ss) { let cur = null; for (const t of within(ss, new Set(["t"]))) { if (t.tag === "si") { if (!t.close) cur = ""; else { shared.push(cur ?? ""); cur = null; } } else if (t.text !== undefined && cur !== null) cur += t.text; } }
  const wb = await zip.text("xl/workbook.xml") ?? "";
  const rels = await relsOf(zip, "xl/workbook.xml");
  const sheets = [...tokens(wb)].filter((t) => t.tag === "sheet" && !t.close).map((t) => [attr(t.attrs, "name"), rels.get(attr(t.attrs, "r:id"))]);
  for (const [page, [name, path]] of sheets.entries()) {
    const xml = path ? await zip.text(path) : null;
    if (!xml) continue;
    const rows = [];
    let row = null, type = "", value = null;
    for (const t of within(xml, new Set(["v", "t"]))) {
      if (t.text !== undefined) { if (value !== null) value += t.text; continue; }
      if (t.tag === "row" && !t.self) { if (!t.close) row = []; else { if (row?.some((c) => c !== "")) rows.push(row); row = null; } }
      else if (t.tag === "c") { if (t.self) row?.push(""); else if (!t.close) { type = attr(t.attrs, "t") ?? ""; value = ""; } else { row?.push(type === "s" ? shared[Number(value)] ?? "" : type === "b" ? (value === "1" ? "TRUE" : "FALSE") : value ?? ""); value = null; } }
    }
    b.heading(name ?? `Sheet ${page + 1}`, 1, { page: page + 1 });
    tableItems(b, rows, { page: page + 1 });
  }
  return b;
}

async function odf(zip) {
  const b = builder();
  const xml = await zip.text("content.xml");
  if (xml === null) throw Object.assign(new Error("no content.xml"), { code: "parse.odf" });
  let para = null, level = 0, depth = 0, table = null, row = null, cell = null, page = 0;
  for (const t of tokens(xml)) {
    if (t.text !== undefined) { if (para !== null) para += t.text; continue; }
    if (t.tag === "draw:page" && !t.close) page += 1;
    const where = page ? { page } : {};
    if (t.tag === "table:table") { if (!t.close) { depth += 1; if (depth === 1) table = []; } else { depth -= 1; if (depth === 0 && table) { b.add("table", table.join("\n"), where); table = null; } } }
    else if (t.tag === "table:table-row" && depth === 1) { if (!t.close) row = []; else if (row) { if (row.some(Boolean)) table.push(row.join(" | ")); row = null; } }
    else if (t.tag === "table:table-cell" && depth === 1 && !t.self) { if (!t.close) cell = []; else if (cell) { row?.push(cell.join(" ").trim()); cell = null; } }
    else if ((t.tag === "text:p" || t.tag === "text:h") && !t.self) {
      if (!t.close) { para = ""; level = t.tag === "text:h" ? Number(attr(t.attrs, "text:outline-level") ?? 1) : 0; continue; }
      if (para === null) continue;
      const text = para; para = null;
      if (cell) cell.push(text); else if (level) b.heading(text, level, where); else b.add("text", text, where);
    }
    else if ((t.tag === "text:tab") && para !== null) para += "\t";
    else if ((t.tag === "text:line-break") && para !== null) para += "\n";
    else if (t.tag === "text:s" && para !== null) para += " ";
    else if (t.tag === "draw:image" && !t.close) { const href = attr(t.attrs, "xlink:href") ?? ""; b.figure(zip.has(href) ? await zip.bytes(href) : null, href, "", where); }
  }
  return b;
}

async function epub(zip) {
  const b = builder();
  const container = await zip.text("META-INF/container.xml") ?? "";
  const opfPath = [...tokens(container)].find((t) => t.tag === "rootfile")?.attrs;
  const opf = attr(opfPath, "full-path");
  const opfXml = opf ? await zip.text(opf) : null;
  if (!opfXml) throw Object.assign(new Error("no package document"), { code: "parse.epub" });
  const manifest = new Map(), spine = [];
  for (const t of tokens(opfXml)) {
    if (t.tag === "item" && !t.close) manifest.set(attr(t.attrs, "id"), join(opf, attr(t.attrs, "href") ?? ""));
    if (t.tag === "itemref" && !t.close) spine.push(attr(t.attrs, "idref"));
  }
  for (const [i, id] of spine.entries()) {
    const path = manifest.get(id);
    const html = path ? await zip.text(decodeURIComponent(path)) : null;
    if (html) await htmlItems(html, { b, page: i + 1, figureOf: (src) => zip.bytes(join(path, decodeURIComponent(src))) });
  }
  return b;
}

/**
 * A document's content list: { format, items, figures: Map(κ → { bytes, type }) }. `figureOf(src)` (optional) gives
 * the bytes of an image a Markdown or HTML file names by a relative path (a workspace file), so its figure has a κ.
 */
export async function parse(path, bytes, { figureOf = null, pdf = null } = {}) {
  const format = formatOf(path, bytes);
  let b;
  if (format === "markdown") b = markdownItems(dec.decode(bytes));
  else if (format === "text") b = textItems(dec.decode(bytes));
  else if (format === "code") b = codeItems(dec.decode(bytes));
  else if (format === "subtitles") b = subtitleItems(dec.decode(bytes));
  else if (format === "csv" || format === "tsv") b = delimitedItems(dec.decode(bytes), format === "csv" ? "," : "\t");
  else if (format === "html") b = await htmlItems(dec.decode(bytes), { figureOf });
  else if (format === "pdf") { if (!pdf) throw Object.assign(new Error("no PDF reader is open"), { code: "parse.pdf" }); b = builder(); await pdf(bytes, b); }
  else if (format === "unknown") throw Object.assign(new Error(`${path} is not a format read here`), { code: "parse.unknown" });
  else { const zip = await openZip(bytes); b = await ({ docx, pptx, xlsx, odf, epub })[format](zip); }
  if (format === "markdown" && figureOf) for (const item of b.items) if (item.kind === "figure" && item.src && !/^(https?:|data:)/i.test(item.src)) {
    const fb = await figureOf(item.src);
    if (fb) { item.figure = labelOf(fb); item.type = mediaOf(item.src); b.figures.set(item.figure, { bytes: fb, type: item.type }); delete item.src; }
  }
  const pages = b.items.reduce((m, i) => Math.max(m, i.page ?? 0), 0);
  return { format, items: b.items, figures: b.figures, coverage: { bytes: bytes.length, items: b.items.length, ...(pages ? { pages } : {}), ...(b.pagesTotal ? { pagesTotal: b.pagesTotal } : {}) } };
}

export { builder as contentBuilder };
