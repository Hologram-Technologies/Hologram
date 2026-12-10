// mirror-host.mjs: a real browser engine on the person's own machine, whose pages Hologram shows as they are drawn.
// node mirror-host.mjs [port] [shell dir]. It serves the shell (so the mirror view and the stream share one origin) and:
//   GET  /mirror/stream?url=…&w=…&h=…  a stream (server-sent events) of frames: { root, nodes, url, title, at }
//   POST /mirror/act                    { kind: "open" | "click" | "point" | "fill" | "key" | "scroll" | "back" | "forward", … }
// Picture regions (canvas, video, frames from other sites) come on the same stream as "tiles" events (mirror-tiles.mjs).
// The engine loads each page as the person's own browser would: its scripts run there, with its own profile (sign-ins
// the person makes stay), under its ordinary name. Nothing here hides what it is, solves a challenge or gets past a
// gate: a site that refuses it is shown refusing. The page as drawn is read by mirror-capture.js, cut to what may be
// drawn (mirror-draw.mjs, from MirrorDraw.lex.tex), and every piece is a record named by the BLAKE3 label of its bytes,
// whose children are named by theirs. A frame carries the root's name and only the pieces this viewer lacks.
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { execSync } from "node:child_process";
import { extname, join, resolve, sep } from "node:path";
import { homedir } from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";
import { cidOfBlock } from "./kappa-blocks.mjs";
import { blockOfPiece } from "./mirror-keep.mjs";
import { attrKind, drawNode, keepAttr, nodeKind } from "./mirror-draw.mjs";
import { mirrorTiles } from "./mirror-tiles.mjs";
import { mayHold } from "./mirror-keep.mjs";
import { deflateRawSync } from "node:zlib";
import { writeFileSync, readFileSync as readSync } from "node:fs";
import { requestKind, stopRequest } from "./mirror-block.mjs";
import { BANNER, buttonKind, matchLinks, outlineOf, pressConsent, publicOK, refusedHere } from "./mirror-q.mjs";
import { stat as fileStat } from "node:fs/promises";
import { Worker } from "node:worker_threads";

const port = Number(process.argv[2] ?? 8781);
const root = resolve(process.argv[3] ?? fileURLToPath(new URL(".", import.meta.url)));
const profile = process.env.HOLOGRAM_MIRROR_PROFILE ?? join(homedir(), ".hologram", "mirror-profile");
// Ad stopping (mirror-block.mjs, after the model MirrorBlock.lex.tex): on unless switched off; sites the person
// allowed are kept beside the profile. The count of stopped requests is shown in the Browser.
const blockFile = join(profile, "..", "mirror-block.json");
const block = (() => { try { const j = JSON.parse(readSync(blockFile, "utf8")); return { on: j.on !== false, allowed: new Set(j.allowed ?? []), consent: j.consent !== false }; } catch { return { on: true, allowed: new Set(), consent: true }; } })();
const saveBlock = () => { try { writeFileSync(blockFile, JSON.stringify({ on: block.on, allowed: [...block.allowed], consent: block.consent !== false })); } catch {} };
const hostOf = (u) => { try { return new URL(u).hostname; } catch { return ""; } };
// Every request of the engine, frames from other sites included, is asked of the model's rule against the page shown.
let pageHost = "";
const stops = (u) => {
  const host = hostOf(u.href ?? u);
  return stopRequest(requestKind(host, pageHost), block.on ? 1 : 0, block.allowed.has(pageHost) ? 1 : 0) === 1;
};
async function blockFor(url) { pageHost = hostOf(url); }
const playwright = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs")).href);
const capture = await readFile(new URL("./mirror-capture.js", import.meta.url), "utf8");
const enc = new TextEncoder();
const TYPES = { ".html": "text/html", ".mjs": "text/javascript", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm", ".svg": "image/svg+xml", ".png": "image/png", ".holo": "application/octet-stream" };
const EVERY_MS = 40; // how often the engine is asked whether the page changed
const stat = { frames: 0, pieces: 0, bytes: 0, captureMs: 0, nameMs: 0 };

// ---- naming (UOR Containers, afflom/containers at b859324443a6e43c3d3f19560a063127d60d33aa, as reference only): a
// record is one canonical DAG-CBOR block whose children are CID links, named by the block's CIDv1 (BLAKE3-256,
// dag-cbor). The wire still carries a record as JSON, children by name; the name is the block's. The same record always
// has the same name, and is named once.
const named = new Map(); // json -> label
const pieces = new Map(); // label -> json
function name(record) {
  const json = JSON.stringify(record);
  let label = named.get(json);
  if (!label) { label = cidOfBlock(blockOfPiece(record)); named.set(json, label); pieces.set(label, { json, kids: record[0] === "d" ? (record[1] ? [record[1]] : []) : record[0] === "e" ? [...record[3], ...(record[4] ? record[4][1] : [])] : [] }); }
  return label;
}

// The engine's records by node number, and each node's drawn name, kept between frames. A changed node loses its
// name and so do the nodes above it; everything else keeps the name it had, so a frame is named in time proportional
// to what changed. A node the rule table leaves out has no name (null).
const recs = new Map(); // id -> engine record
const up = new Map(); // id -> parent id
const drawn = new Map(); // id -> label | null
let pageUrl = "about:blank";
let adopted = [];
function forget(id) { for (let i = id; i !== undefined && drawn.has(i); i = up.get(i)) drawn.delete(i); }
function take(got) {
  if (got.full) { recs.clear(); up.clear(); drawn.clear(); }
  pageUrl = got.url;
  if (got.adopted) adopted = got.adopted;
  for (const [key, rec] of Object.entries(got.changed)) {
    const id = Number(key);
    forget(id);
    recs.set(id, rec);
    if (rec[0] === "e") { for (const k of rec[3]) up.set(k, id); if (rec[4]) for (const k of rec[4][1]) up.set(k, id); }
  }
}
// The drawn children of a node: its children that the rules keep, in order (a placeholder counts; a dropped node not).
const drawnKids = (ids) => ids.filter((k) => labelFor(k) !== null);
function labelFor(id) {
  if (drawn.has(id)) return drawn.get(id);
  const rec = recs.get(id);
  let label = null;
  if (!rec) label = null;
  else if (rec[0] === "t") label = name(["t", rec[1]]);
  else {
    const [, tag, attrs, kids, shadow, css] = rec;
    const verdict = drawNode(nodeKind(tag, attrs));
    if (verdict === 2) {
      const src = attrs.find(([k]) => k === "src")?.[1] ?? "";
      const size = attrs.filter(([k]) => k === "width" || k === "height" || k === "style" || k === "class");
      label = name(["e", "div", [["data-holo-frame", src], ...size], []]);
    } else if (verdict === 0) {
      const kept = attrs.filter(([k, v]) => keepAttr(attrKind(k, v)) === 0);
      const children = tag === "style" ? [name(["t", css ?? ""])] : drawnKids(kids).map(labelFor);
      // The page's own address as the base for what its inline styles name, last in the head so no path moves.
      if (tag === "head") children.push(name(["e", "base", [["href", pageUrl]], []]));
      const out = ["e", tag, kept, children];
      if (shadow) out.push(["s", drawnKids(shadow[1]).map(labelFor), shadow[2]]);
      label = name(out);
    }
  }
  drawn.set(id, label);
  return label;
}
// A drawn path (child indexes, "s" for a shadow root) to the engine's node number.
function idAt(path, rootId) {
  let id = rootId;
  const steps = path === "" ? [] : path.split(".");
  for (let i = 0; i < steps.length && id !== undefined; i += 1) {
    const rec = recs.get(id);
    if (!rec || rec[0] !== "e") return null;
    if (steps[i] === "s") { if (!rec[4]) return null; id = drawnKids(rec[4][1])[Number(steps[i + 1])]; i += 1; }
    else id = drawnKids(rec[3])[Number(steps[i])];
  }
  return id ?? null;
}

// ---- the engine
await mkdir(profile, { recursive: true });
// The engine is started to match the person's screen. Its pixel density is twice the CSS pixel (HOLOGRAM_MIRROR_SCALE
// to change it), so a still picture can be read as sharp as a high-density screen shows it. A screen measured at more
// than FAST_HZ times a second starts it without its 60 frames a second limit, with the page's animation frames paced to
// that screen's rate (mirror-pace.js); any other screen keeps the limit, which measured best for heavy pages.
const scale = Math.max(1, Math.min(3, Number(process.env.HOLOGRAM_MIRROR_SCALE ?? 2)));
const FAST_HZ = 75;
const pace = await readFile(new URL("./mirror-pace.js", import.meta.url), "utf8");
let context = null, page = null, engineHz = 0, closing = false, reviving = false;

// ---- consent banners (mirror-q.mjs, after the model MirrorConsent.lex.tex): once a page has loaded, each frame's
// consent banner, if any, is looked at; only a button whose words decline (reject, necessary only) is pressed, never
// accept. What was pressed is shown in the Browser bar. Switched with block.consent (on unless the person says off).
async function consentPass() {
  if (block.consent === false) return;
  for (const frame of page.frames()) {
    const found = await frame.evaluate((bannerSource) => {
      const banner = new RegExp(bannerSource, "i");
      const seen = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none"; };
      const inBanner = (el) => { for (let n = el; n && n !== document.documentElement; n = n.parentElement) { const names = `${n.id} ${typeof n.className === "string" ? n.className : ""} ${n.getAttribute?.("aria-label") ?? ""} ${n.getAttribute?.("data-testid") ?? ""}`; if (banner.test(names)) return true; if ((n.getAttribute?.("role") === "dialog" || n.getAttribute?.("aria-modal") === "true") && /cookie|consent|privacy/i.test(n.innerText?.slice(0, 2000) ?? "")) return true; } return /consent|cmp|privacy/i.test(location.hostname + location.pathname) && document.body?.innerText.length < 20000; };
      const out = [];
      document.querySelectorAll("button, [role=button], a[role=button], input[type=button], input[type=submit]").forEach((el, i) => { if (out.length < 40 && seen(el)) { const text = (el.innerText || el.value || el.getAttribute("aria-label") || "").trim(); if (text && text.length <= 60) out.push({ i, text, banner: inBanner(el) }); } });
      return out;
    }, BANNER.source).catch(() => []);
    for (const b of found) {
      if (pressConsent(buttonKind(b.text), 1, b.banner ? 1 : 0) !== 1) continue;
      const el = await frame.evaluateHandle((i) => document.querySelectorAll("button, [role=button], a[role=button], input[type=button], input[type=submit]")[i], b.i).catch(() => null);
      const ok = await el?.asElement()?.click({ timeout: 2000 }).then(() => true).catch(() => false);
      if (ok) { stat.consent = { pressed: b.text, host: hostOf(frame.url()) || hostOf(page.url()) }; return; }
    }
  }
}

// ---- downloads: held until the person says save or discard; never saved on their own.
let held = null; // { download, name, host, bytes }
const DOWNLOADS = join(homedir(), "Downloads");
async function takeDownload(download) {
  held?.download.cancel().catch(() => {});
  held = { download, name: download.suggestedFilename().replace(/[\\/:*?"<>|]/g, "_").slice(0, 120) || "download", host: hostOf(download.url()), bytes: null };
  const mine = held;
  download.path().then(async (p) => { if (p && held === mine) { mine.bytes = (await fileStat(p)).size; for (const v of viewers) send(v); } }).catch(() => {});
  for (const v of viewers) send(v);
}
async function settleDownload(save) {
  const h = held; held = null;
  if (!h) return { none: true };
  if (!save) { await h.download.delete().catch(() => {}); return { discarded: h.name }; }
  await mkdir(DOWNLOADS, { recursive: true });
  let to = join(DOWNLOADS, h.name);
  for (let n = 1; await fileStat(to).then(() => true, () => false); n += 1) to = join(DOWNLOADS, h.name.replace(/(\.[^.]*)?$/, ` (${n})$1`));
  await h.download.saveAs(to);
  stat.saved = to;
  return { saved: to };
}

// ---- public read: a page read with no sign-in of the person's. Its own engine, apart from the mirror's profile; a
// fresh context for every read, starting with no cookies and no storage, closed after it; downloads, service workers
// and popups refused. Addresses on this machine or the local network are refused, the page's own requests included
// (by the name or address written in the request; a public name that resolves to a local address is not caught).
// What may use it is decided elsewhere (SI's public-read rule); this only reads.
let publicEngine = null, publicBusy = 0;
async function readPublic(address) {
  if (!publicOK(address)) return { error: "public.address", message: "only a public web address is read this way" };
  if (publicBusy >= 4) return { error: "public.busy", message: "four public reads are running; try again" };
  publicBusy += 1;
  const t0 = Date.now();
  let ctx = null;
  try {
    publicEngine ??= playwright.chromium.launch({ headless: true });
    const engine = await publicEngine;
    ctx = await engine.newContext({ storageState: { cookies: [], origins: [] }, acceptDownloads: false, serviceWorkers: "block", viewport: { width: 1280, height: 900 } });
    await ctx.route("**/*", (route) => (publicOK(route.request().url()) || route.request().url().startsWith("data:") ? route.continue() : route.abort()));
    const p = await ctx.newPage();
    p.on("popup", (other) => other.close().catch(() => {}));
    const answer = await p.goto(address, { waitUntil: "domcontentloaded", timeout: 15000 }).catch((error) => ({ error }));
    if (answer?.error) return { error: "public.unreached", message: plainly(answer.error), url: address, ms: Date.now() - t0 };
    await p.waitForLoadState("load", { timeout: 4000 }).catch(() => {});
    const title = await p.title().catch(() => "");
    const out = await outlineOn(p);
    const walled = (answer?.status?.() ?? 200) >= 400 || refusedHere(title, out.parts?.[0]?.text ?? "") ? "refused" : false;
    return { ...out, walled, cookies: 0, ms: Date.now() - t0 };
  } catch (error) {
    return { error: "public.failed", message: plainly(error), url: address, ms: Date.now() - t0 };
  } finally {
    publicBusy -= 1;
    await ctx?.close().catch(() => {});
  }
}

// ---- a page as parts, with a brief of first sentences (mirror-q.mjs outlineOf), for Q's "part N" and "brief".
async function outlineNow() { return outlineOn(page); }
async function outlineOn(page) {
  const blocks = await page.evaluate(() => {
    const root = document.querySelector("main, article, [role=main]") ?? document.body;
    const out = [];
    const skip = (el) => el.closest("nav, footer, aside, script, style, noscript, [aria-hidden=true], [role=navigation], [hidden]") || !el.getClientRects().length;
    root.querySelectorAll("h1, h2, h3, h4, h5, h6, p, li, blockquote, pre, td").forEach((el) => {
      if (skip(el)) return;
      const text = el.innerText?.trim();
      if (!text) return;
      const m = /^H([1-6])$/.exec(el.tagName);
      if (!m && el.querySelector("p, li, h1, h2, h3, h4, h5, h6")) return; // a block holding blocks is read through them
      out.push({ heading: m ? Number(m[1]) : 0, text: text.slice(0, 20000) });
    });
    // A page whose text sits in plain boxes, not paragraphs, is read as its visible lines.
    if (out.reduce((n, b) => n + b.text.length, 0) < 400) {
      // Menus, headers and footers are left out: their lines are known and taken away from the page's.
      const linesOf = (el) => (el?.innerText ?? "").split(/\n+/).map((s) => s.trim()).filter((s) => s.length > 1);
      const chrome = new Set([...document.querySelectorAll("nav, header, footer, aside, [role=navigation], [role=banner], [role=contentinfo], [role=menu], [aria-hidden=true]")].flatMap(linesOf));
      const lines = linesOf(document.querySelector("main, article, [role=main]") ?? document.body).filter((s) => !chrome.has(s));
      return lines.map((text) => ({ heading: 0, text: text.slice(0, 20000) }));
    }
    return out;
  }).catch(() => []);
  return { url: page.url(), title: await page.title().catch(() => ""), ...outlineOf(blocks) };
}
const engineOf = (hz) => (hz > FAST_HZ ? Math.min(240, Math.round(hz)) : 60);
let starting = Promise.resolve();
function startEngine(hz) { const run = startEngineNow(hz); starting = run.catch(() => {}); return run; }
async function startEngineNow(hz) {
  const want = engineOf(hz);
  if (context && want === engineHz) return false;
  const at = page?.url();
  const size = page?.viewportSize() ?? { width: 1280, height: 800 };
  if (context) { closing = true; await context.close().catch(() => {}); closing = false; }
  engineHz = want;
  context = await playwright.chromium.launchPersistentContext(profile, { headless: true, viewport: size, deviceScaleFactor: scale,
    // The device's own GPU draws the engine's pages (WebGL, video), as it does in the person's browser.
    args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=default", "--enable-gpu-rasterization", "--enable-zero-copy",
      ...(want > 60 ? ["--disable-gpu-vsync", "--disable-frame-rate-limit"] : [])] });
  if (want > 60) await context.addInitScript(`globalThis.__HOLO_HZ = ${want};\n${pace}`);
  await context.addInitScript(capture);
  page = context.pages()[0] ?? (await context.newPage());
  await context.route(stops, (route) => { stat.stopped = (stat.stopped ?? 0) + 1; return route.abort("blockedbyclient").catch(() => {}); });
  page.on("framenavigated", (f) => { if (f === page.mainFrame()) { stat.stopped = 0; stat.consent = null; blockFor(f.url()); } });
  page.on("load", () => { setTimeout(() => consentPass().then(() => look(true)).catch(() => {}), 800); setTimeout(() => consentPass().catch(() => {}), 3000); });
  page.on("download", (d) => takeDownload(d).catch(() => {}));
  page.on("response", (res) => { if (res.request().isNavigationRequest() && res.frame() === page.mainFrame()) stat.status = res.status(); });
  // A page that crashes (a heavy page running the engine out of memory) or closes on its own is opened again at the same
  // address, in a new engine, so the person sees the page come back rather than a frozen one.
  const mine = page;
  const revive = (why) => { if (closing || page !== mine || reviving) return; reviving = true; stat.revived = (stat.revived ?? 0) + 1; stat.lookError = why;
    const hz = engineHz; engineHz = -1; startEngine(hz).then(() => { tiles.reset(); setTimeout(() => look(true), 300); }).catch(() => {}).finally(() => { reviving = false; }); };
  page.on("crash", () => revive("the page crashed; opened again"));
  page.on("close", () => revive("the page closed; opened again"));
  await blockFor(page.url());
  // Text the parser adds to a node it already made is not reported as a change: once the document is parsed and once
  // it has loaded, the whole page is read again (unchanged parts keep their names, so the frame carries only what differs).
  for (const ev of ["domcontentloaded", "load"]) page.on(ev, () => setTimeout(() => look(true), 0));
  cdp = null; casting = false; listening = false; screenFrame = null;
  recs.clear(); up.clear(); drawn.clear();
  if (at && /^https?:/.test(at)) await page.goto(at, { waitUntil: "commit", timeout: 30000 }).catch(() => {});
  return true;
}
let current = { root: null, rootId: null, url: "about:blank", title: "", at: 0 };
const viewers = new Set();
const tilesWaiting = new Map(); // viewer id -> its binary tile stream
const haves = new Map(); // viewer id -> { pieces, tiles }: summaries of the names its device holds

let cdp = null;
let density = 1; // the viewer's own pixels per CSS pixel: picture regions are read at that sharpness, up to 3
// The engine's screen as it changes (CDP screencast, lossless PNG). Frames are decoded by worker threads beside the
// tile loop; a frame that arrives while every worker is busy waits as the one next frame, and an older waiting one is
// dropped, so the loop always takes the newest picture.
const decoders = Array.from({ length: 3 }, () => ({ worker: new Worker(new URL("./mirror-decode.mjs", import.meta.url)), busy: false }));
let waiting = null;
// A fourth worker decodes the sharp still reads, so a large picture never holds up the tile loop.
const sharpWorker = new Worker(new URL("./mirror-decode.mjs", import.meta.url));
const sharpWaiting = new Map();
let sharpId = 0;
sharpWorker.on("message", (m) => { const p = sharpWaiting.get(m.id); sharpWaiting.delete(m.id); if (!p) return; if (m.error) p.no(new Error(m.error)); else p.ok({ width: m.width, height: m.height, pixels: m.pixels }); });
function sharpPixels(png) { const id = (sharpId += 1); return new Promise((ok, no) => { sharpWaiting.set(id, { ok, no }); sharpWorker.postMessage({ id, png }); }); }
function decode(png, seq) {
  const d = decoders.find((x) => !x.busy);
  if (!d) { waiting = { png, seq }; return; }
  d.busy = true;
  d.worker.once("message", (out) => {
    d.busy = false;
    if (!out.error && out.id > (screenFrame?.seq ?? 0)) screenFrame = { seq: out.id, width: out.width, height: out.height, pixels: new Uint8Array(out.pixels.buffer ?? out.pixels) };
    if (waiting) { const w = waiting; waiting = null; decode(w.png, w.seq); }
  });
  d.worker.postMessage({ id: seq, png });
}
let screenFrame = null, screenSeq = 0, screenTaken = 0, casting = false;
let listening = false;
async function startCast() {
  if (casting) return;
  casting = true;
  cdp ??= await context.newCDPSession(page);
  if (!listening) cdp.on("Page.screencastFrame", (f) => { cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {}); screenSeq += 1; decode(f.data, screenSeq); });
  listening = true;
  const size = page.viewportSize() ?? { width: 1280, height: 800 };
  await cdp.send("Page.startScreencast", { format: "png", everyNthFrame: 1, maxWidth: size.width, maxHeight: size.height }).catch(() => { casting = false; });
}
await startEngine(Number(process.env.HOLOGRAM_MIRROR_HZ) || 60);
// Tile records travel as bytes on their own stream (/mirror/tiles): no base64 text, which would add a third. A record
// whose changed tiles squeeze by more than a fifth with deflate (fastest level) goes squeezed, marked z; the view
// unsqueezes it and checks every tile against its name as before. Each message: u32 length, JSON, u32 length, record.
const SQUEEZE = process.env.HOLOGRAM_MIRROR_SQUEEZE !== "0";
function tellTiles(viewer, m, record = null) {
  let body = record ? Buffer.from(record.buffer, record.byteOffset, record.byteLength) : null;
  if (body && SQUEEZE && body.length > 4096) {
    const t0 = performance.now();
    const z = deflateRawSync(body, { level: 1 });
    stat.squeezeMs = performance.now() - t0;
    if (z.length < body.length * 0.8) { stat.squeezed = (stat.squeezed ?? 0) + body.length - z.length; body = z; m = { ...m, z: 1 }; }
  }
  if (!viewer.tileRes) { viewer.res.write(`event: tiles\ndata: ${JSON.stringify(body ? { ...m, record: body.toString("base64") } : m)}\n\n`); return; }
  const json = Buffer.from(JSON.stringify(m));
  const head = Buffer.alloc(8 + json.length);
  head.writeUInt32LE(json.length, 0);
  json.copy(head, 4);
  head.writeUInt32LE(body?.length ?? 0, 4 + json.length);
  viewer.tileRes.write(body ? Buffer.concat([head, body]) : head);
}
const tiles = mirrorTiles({
  cast: async () => {
    await startCast();
    if (!screenFrame || screenTaken === screenFrame.seq) return null;
    screenTaken = screenFrame.seq;
    const size = page.viewportSize() ?? { width: screenFrame.width, height: screenFrame.height };
    const scale = screenFrame.width / size.width;
    // A frame not of the page's present size (the cast began before a resize, or the engine shrank it): the cast starts
    // again at the present size, and the frame is not used.
    if (scale < 0.95 || Math.abs(screenFrame.height / size.height - scale) > 0.02) {
      stat.castRestarts = (stat.castRestarts ?? 0) + 1;
      screenFrame = null; casting = false;
      await cdp?.send("Page.stopScreencast").catch(() => {});
      return null;
    }
    return { ...screenFrame, scale };
  },
  regionsOf: () => page.evaluate(() => (window.__holoRegions ? window.__holoRegions() : [])),
  // Straight from the engine's compositor, encoded for speed; a PNG is lossless, so every pixel is the one drawn.
  density: () => density,
  shoot: async (clip, at = density) => { cdp ??= await context.newCDPSession(page); const { data } = await cdp.send("Page.captureScreenshot", { format: "png", clip: { ...clip, scale: at }, optimizeForSpeed: true, fromSurface: true, captureBeyondViewport: false }); return sharpPixels(data); },
  tell: tellTiles,
});
(async function tileLoop() {
  for (;;) {
    const t0 = performance.now();
    try { await tiles.step(viewers); } catch {}
    await new Promise((r) => setTimeout(r, Math.max(2, 8 - (performance.now() - t0))));
  }
})();

async function look(force = false) {
  const t0 = performance.now();
  let got;
  // A read that has not answered in 2 s is given up (the page may be busy or gone), so the next one can start.
  stat.lookAt = Date.now();
  try { got = await Promise.race([page.evaluate((f) => (window.__holoCapture ? window.__holoCapture(f) : null), force), new Promise((_, no) => setTimeout(() => no(new Error("read took over 2 s")), 2000))]); } catch (error) { stat.lookError = String(error?.message ?? error).slice(0, 120); return; }
  stat.lookError = null;
  if (!got?.changed) return;
  const t1 = performance.now();
  take(got);
  const top = labelFor(got.root);
  const r = name(["d", top, adopted]);
  const t2 = performance.now();
  stat.captureMs = t1 - t0; stat.nameMs = t2 - t1; stat.changed = Object.keys(got.changed).length;
  stat.same = r === current.root;
  if (r === current.root && got.url === current.url) return;
  current = { root: r, rootId: got.root, url: got.url, title: got.title, at: Date.now() };
  for (const v of viewers) send(v);
}

// Only the pieces under the root this viewer does not hold yet.
function send(viewer) {
  const nodes = {};
  const stack = [current.root];
  while (stack.length) {
    const label = stack.pop();
    if (viewer.held.has(label)) continue;
    // Held on the viewer's device from before (its summary says so): not sent; a piece it turns out to lack, it asks for.
    if (mayHold(viewer.have?.pieces, label)) { viewer.held.add(label); stat.reused = (stat.reused ?? 0) + 1; continue; }
    viewer.held.add(label);
    const piece = pieces.get(label);
    nodes[label] = piece.json;
    stack.push(...piece.kids);
  }
  const host = hostOf(current.url);
  // A page the engine could not reach lands on the engine's own error page; the person's address is kept, and the
  // Browser says the site did not answer.
  const unreached = current.url.startsWith("chrome-error:");
  const frame = JSON.stringify({ root: current.root, nodes, url: unreached ? (wanted ?? current.url) : current.url, title: current.title, at: current.at, ads: { on: block.on, allowedHere: block.allowed.has(host), stopped: stat.stopped ?? 0 }, walled: unreached ? "unreached" : refusedHere({ status: stat.status, title: current.title }) ? "refused" : false, consent: stat.consent ?? null, download: held ? { name: held.name, host: held.host, bytes: held.bytes } : null, saved: stat.saved ?? null, captureMs: +stat.captureMs.toFixed(1), nameMs: +stat.nameMs.toFixed(1), changed: stat.changed });
  stat.frames += 1; stat.pieces += Object.keys(nodes).length; stat.bytes += frame.length;
  viewer.res.write(`data: ${frame}\n\n`);
}

let looking = false;
setInterval(async () => { if (looking || !viewers.size) return; looking = true; try { await look(); } finally { looking = false; } }, EVERY_MS);

const https = (u) => { try { const x = new URL(u); return x.protocol === "https:" || x.protocol === "http:" ? x.href : null; } catch { return null; } };
// A failed opening, said plainly: the network's own code, without the engine's call log.
const plainly = (error) => { const m = String(error?.message ?? error); const code = /net::(ERR_[A-Z0-9_]+)/.exec(m)?.[1]; return Object.assign(new Error(code ? `the site did not answer (${code})` : m.split("\n")[0]), { status: error?.status }); };
// An opening cut short because the engine was restarting (a new screen rate, or a crashed page coming back) is made
// again once the engine is up.
async function open(url) {
  try { return await openOnce(url); }
  catch (error) {
    if (!/has been closed|Target closed/.test(String(error?.message))) throw plainly(error);
    await starting;
    try { return await openOnce(url); } catch (again) { throw plainly(again); }
  }
}
async function openOnce(url) {
  const to = https(url);
  if (!to) throw Object.assign(new Error("only a web address opens"), { status: 400 });
  // The newest address asked for wins. An opening cut short (ERR_ABORTED: another opening began, or the page went
  // elsewhere on its own) is tried once more if it is still the newest asked for.
  const mine = (opening += 1);
  wanted = to;
  stat.stopped = 0;
  await blockFor(to);
  try { await page.goto(to, { waitUntil: "commit", timeout: 30000 }); }
  catch (error) {
    if (mine !== opening) return;
    if (!/ERR_ABORTED|interrupted by another navigation/.test(String(error?.message))) throw error;
    stat.retried = (stat.retried ?? 0) + 1;
    if (page.url().startsWith(to)) return;
    await page.goto(to, { waitUntil: "commit", timeout: 30000 });
  }
}
let opening = 0;
let wanted = null; // the address last asked for
let screenDecided = false;
async function element(drawnPath) {
  const id = idAt(drawnPath, current.rootId);
  if (id === null) return null;
  const handle = await page.evaluateHandle((i) => (window.__holoNode ? window.__holoNode(i) : null), id);
  return handle.asElement();
}
async function act(a) {
  switch (a.kind) {
    case "open": return open(a.url);
    case "back": return page.goBack({ waitUntil: "commit" }).catch(() => null);
    case "forward": return page.goForward({ waitUntil: "commit" }).catch(() => null);
    case "scroll": return page.evaluate(([x, y]) => scrollTo(x, y), [Number(a.x) || 0, Number(a.y) || 0]);
    case "key": return page.keyboard.press(String(a.key));
    case "size": casting = true; screenFrame = null; await cdp?.send("Page.stopScreencast").catch(() => {}); await page.setViewportSize({ width: Math.max(320, Math.min(3840, a.w | 0)), height: Math.max(240, Math.min(2160, a.h | 0)) }); casting = false;
      // A page draws its new size a moment later (a scene resizes on its own resize event): pictures are read afresh then.
      setTimeout(() => { tiles.reset(); for (const v of viewers) { v.tileNames?.clear(); if (v.have) v.have.tiles = null; } }, 400);
      return null;
    case "click": { const el = await element(a.path); if (!el) return null; return el.click({ timeout: 3000 }).catch(() => el.evaluate((e) => e.click())); }
    case "screen": {
      // Restarting the engine closes the page it shows, so it is done once: the first screen measured decides, and a later
      // view (a hidden window measures fewer refreshes) changes nothing.
      stat.screenHz = Number(a.hz) || 0;
      if (screenDecided) return null;
      screenDecided = true;
      const moved = await startEngine(stat.screenHz); stat.engineHz = engineHz; if (moved) { tiles.reset(); setTimeout(() => look(true), 300); } return null; }
    case "point": return page.mouse.click(Number(a.x) || 0, Number(a.y) || 0);
    case "follow": {
      // The link or button the person's words name (mirror-q.mjs matchLinks): one is pressed; several or none are said.
      const items = await page.evaluate(() => [...document.querySelectorAll("a[href], button, [role=button], [role=link], input[type=submit], input[type=button], summary")].map((el, i) => { const r = el.getBoundingClientRect(); return { i, text: (el.innerText || el.value || el.getAttribute("aria-label") || el.title || "").trim().slice(0, 200), href: el.href || null, kind: el.localName === "a" || el.getAttribute("role") === "link" ? "link" : "button", shown: r.width > 0 && r.height > 0, inView: r.bottom > 0 && r.top < innerHeight }; }).filter((x) => x.shown && x.text)).catch(() => []);
      const m = matchLinks(String(a.words ?? ""), items);
      if (m.pick === undefined) return m;
      const it = items[m.pick];
      // What would be pressed, said before pressing when asked (dry): a link only opens a page (network); a button can
      // send or change something (control), so a judge may want to ask first.
      if (a.dry) return { would: it.text, href: it.href, kind: it.kind, ...(m.others ? { others: m.others } : {}) };
      const el = await page.evaluateHandle((i) => document.querySelectorAll("a[href], button, [role=button], [role=link], input[type=submit], input[type=button], summary")[i], it.i);
      // A press that opens the next page at once ends the old page's context: that is the press working.
      const gone = (error) => /context was destroyed|navigat|Target closed|has been closed/i.test(String(error?.message));
      await el.asElement()?.click({ timeout: 3000 }).catch((error) => (gone(error) ? null : el.evaluate((e) => e.click()))).catch((error) => { if (!gone(error)) throw error; });
      return { followed: it.text, href: it.href, kind: it.kind, ...(m.others ? { others: m.others } : {}) };
    }
    case "consent": { block.consent = a.on !== false; saveBlock(); if (block.consent) await consentPass(); return { on: block.consent }; }
    case "download": return settleDownload(a.save === true);
    case "block": {
      // The person's word on ad stopping: on or off everywhere, or ads shown on this site.
      const host = hostOf(page.url());
      if (typeof a.on === "boolean") block.on = a.on;
      if (typeof a.allowHere === "boolean" && host) { if (a.allowHere) block.allowed.add(host); else block.allowed.delete(host); }
      saveBlock();
      await blockFor(page.url());
      await page.reload({ waitUntil: "commit" }).catch(() => null);
      return null;
    }
    case "input": {
      // The person's pointer, wheel and keys, in the order given, as the engine's own input.
      const buttons = ["left", "middle", "right"];
      for (const e of Array.isArray(a.list) ? a.list.slice(0, 200) : []) {
        const x = Number(e.x) || 0, y = Number(e.y) || 0;
        if (e.type === "move") await page.mouse.move(x, y);
        else if (e.type === "down") await page.mouse.down({ button: buttons[e.button] ?? "left" });
        else if (e.type === "up") await page.mouse.up({ button: buttons[e.button] ?? "left" });
        else if (e.type === "wheel") { await page.mouse.move(x, y); await page.mouse.wheel(Number(e.dx) || 0, Number(e.dy) || 0); }
        else if ((e.type === "keydown" || e.type === "keyup") && typeof e.key === "string" && e.key.length < 24) await page.keyboard[e.type === "keydown" ? "down" : "up"](e.key).catch(() => {});
      }
      return null;
    }
    case "tiles-reset": { tiles.reset(); for (const v of viewers) { v.tileNames?.clear(); if (v.have) v.have.tiles = null; } return null; }
    case "fill": { const el = await element(a.path); if (!el) return null; return el.fill(String(a.value ?? ""), { timeout: 3000 }).catch(() => null); }
    default: throw Object.assign(new Error("not an act"), { status: 400 });
  }
}

// ---- the server
const server = createServer(async (req, res) => {
  const u = new URL(req.url, `http://127.0.0.1:${port}`);
  try {
    if (u.pathname === "/mirror/stream") {
      res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store", connection: "keep-alive" });
      const viewer = { res, held: new Set(), vid: u.searchParams.get("vid") ?? "", since: Date.now() };
      viewer.have = haves.get(viewer.vid) ?? null;
      viewer.tileRes = tilesWaiting.get(viewer.vid) ?? null;
      viewers.add(viewer);
      tiles.reset();
      req.on("close", () => viewers.delete(viewer));
      const w = Number(u.searchParams.get("w")), h = Number(u.searchParams.get("h"));
      if (w && h) await act({ kind: "size", w, h });
      density = Math.max(1, Math.min(3, Number(u.searchParams.get("dpr")) || 1));
      const want = u.searchParams.get("url");
      if (want && https(want) && want !== current.url) await open(want).catch((e) => res.write(`event: refused\ndata: ${JSON.stringify(String(e.message))}\n\n`));
      else if (current.root) send(viewer);
      await look(true);
      return;
    }
    if (u.pathname === "/mirror/tiles") {
      res.writeHead(200, { "content-type": "application/octet-stream", "cache-control": "no-store", "x-content-type-options": "nosniff" });
      const vid = u.searchParams.get("vid") ?? "";
      const hook = () => { for (const v of viewers) if (v.vid === vid) v.tileRes = res; };
      hook();
      tilesWaiting.set(vid, res);
      req.on("close", () => { tilesWaiting.delete(vid); for (const v of viewers) if (v.tileRes === res) v.tileRes = null; });
      return;
    }
    if (u.pathname === "/mirror/act" && req.method === "POST") {
      let body = "";
      for await (const c of req) body += c;
      const asked = JSON.parse(body || "{}");
      const said = await act(asked);
      setTimeout(() => look(), 0);
      if (["follow", "consent", "download"].includes(asked.kind) && said) res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(said));
      else res.writeHead(204).end();
      return;
    }
    if (u.pathname === "/mirror/have" && req.method === "POST") {
      let body = "";
      for await (const c of req) body += c;
      const m = JSON.parse(body || "{}");
      const have = haves.get(m.vid) ?? {};
      for (const which of ["pieces", "tiles"]) if (m[which]) have[which] = { bits: m[which].bits, bytes: Buffer.from(m[which].bytes, "base64") };
      haves.set(String(m.vid), have);
      for (const v of viewers) if (v.vid === m.vid) v.have = have;
      res.writeHead(204).end();
      return;
    }
    if (u.pathname === "/mirror/pieces" && req.method === "POST") {
      let body = "";
      for await (const c of req) body += c;
      const out = {};
      for (const label of (JSON.parse(body || "{}").labels ?? []).slice(0, 20000)) { const p = pieces.get(label); if (p) out[label] = p.json; }
      res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(out));
      return;
    }
    if (u.pathname === "/mirror/public") {
      const got = await readPublic(u.searchParams.get("url") ?? "");
      res.writeHead(got.error ? 400 : 200, { "content-type": "application/json", "cache-control": "no-store" }).end(JSON.stringify(got));
      return;
    }
    if (u.pathname === "/mirror/outline") {
      res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" }).end(JSON.stringify(await outlineNow()));
      return;
    }
    if (u.pathname === "/mirror/stat") { res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ ...stat, engineHz, named: pieces.size, url: current.url, tiles: tiles.stat })); return; }
    const path = resolve(join(root, decodeURIComponent(u.pathname === "/" ? "/index.html" : u.pathname)));
    if (path !== root && !path.startsWith(root + sep)) { res.writeHead(403).end(); return; }
    const bytes = await readFile(path);
    res.writeHead(200, { "content-type": TYPES[extname(path)] ?? "application/octet-stream", "cache-control": "no-cache" }).end(bytes);
  } catch (error) {
    if (!res.headersSent) res.writeHead(error?.status ?? (error?.code === "ENOENT" ? 404 : 500)).end(String(error?.message ?? error));
  }
});
server.listen(port, "127.0.0.1", () => console.log(`mirror host on http://127.0.0.1:${port}/ (engine profile ${profile})`));
