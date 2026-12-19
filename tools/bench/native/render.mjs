// Step 1a (docs/prompts/TAURI-GPUI-PROMPT.md): what the DOM surface renderer (hosts/web/surface-render.mjs) costs per
// change, in Chromium, Firefox and WebKit, so that a surface moves to a GPU renderer (step 3c) only where the DOM
// misses the frame budget (8.3 ms at 120 Hz).
//
// For each surface size, a page draws the surface once, then 50 times changes one element's text and draws again,
// timing renderSurface and the layout that follows (a forced read of the stage's height), each run on its own.
// Sizes: Hologram's largest surface (AiSettingsSurface, 120 elements), and lists of 1,000 and 10,000 rows (the dense
// surfaces of the brief's section 6.6). Medians and p95s in milliseconds, as JSON on stdout.
//
// Step 3c adds two sizes: the 10,000-row list with each change made to a row in view (the renderer draws only the
// rows in view, so a change out of view costs nothing to draw), and a 10,000-line terminal scrolled a screen (600 px)
// at a time, timing the renderer's redraw of the lines in view and the layout that follows. Each size is drawn into a
// fresh container. SURFACE_RENDER names another renderer file to serve instead of hosts/web/surface-render.mjs, so the
// same bench measures the renderer before a change; a renderer with no redrawInView draws every line, and its
// terminal scroll is reported as not applicable.
//
//   node tools/bench/native/render.mjs > tools/bench/native/render.json
//   SURFACE_RENDER=/path/to/old/surface-render.mjs node tools/bench/native/render.mjs
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { execSync } from "node:child_process";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const shell = fileURLToPath(new URL("../../../hosts/web/", import.meta.url));
const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, "http://localhost").pathname;
    if (pathname === "/bench.html") { response.setHeader("content-type", "text/html"); return response.end('<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/shell.css"><div id="stage"></div>'); }
    if (pathname === "/surface-render.mjs" && process.env.SURFACE_RENDER) { response.setHeader("content-type", "text/javascript"); return response.end(await readFile(process.env.SURFACE_RENDER)); }
    const path = resolve(shell, "." + pathname);
    if (!path.startsWith(shell.endsWith(sep) ? shell : shell + sep)) return response.writeHead(403).end();
    response.setHeader("content-type", { ".mjs": "text/javascript", ".css": "text/css" }[extname(path)] ?? "application/octet-stream");
    response.end(await readFile(path));
  } catch { response.writeHead(404).end(); }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const url = `http://127.0.0.1:${server.address().port}/bench.html`;

// Runs in the page: the sizes, each drawn once and then changed and drawn 50 times.
async function measure() {
  const { renderSurface, redrawInView } = await import("/surface-render.mjs");
  const frame = () => new Promise((done) => requestAnimationFrame(() => done()));
  const { SURFACES } = await import("/ui-surfaces.mjs");
  const list = (n) => [{ id: "page", parent: "", slot: "page", text: "", variant: "", action: "" }, { id: "rows", parent: "page", slot: "list", text: "", variant: "", action: "" },
    ...Array.from({ length: n }, (_, i) => ({ id: `row-${i}`, parent: "rows", slot: "list-item", text: `Row ${i}`, variant: "", action: "" }))];
  const sizes = { "AiSettingsSurface (120 elements)": [...SURFACES.AiSettingsSurface], "list of 1,000 rows": list(1000), "list of 10,000 rows": list(10000), "list of 10,000 rows, the change in view": list(10000) };
  const stats = (xs) => { const s = [...xs].sort((a, b) => a - b); return { median: +s[Math.floor(s.length / 2)].toFixed(2), p95: +s[Math.min(s.length - 1, Math.ceil(s.length * 0.95) - 1)].toFixed(2) }; };
  const out = {};
  for (const [name, base] of Object.entries(sizes)) {
    console.log(`drawing ${name}`);
    const stage = document.createElement("div");
    document.getElementById("stage").replaceChildren(stage);
    let t = performance.now();
    renderSurface(stage, base);
    void stage.offsetHeight;
    const first = performance.now() - t;
    const times = [];
    await frame(); await frame(); // the renderer's own redraw once the list is laid out, outside the timing
    const inView = name.endsWith("in view");
    const changeable = base.filter((e) => ["list-item", "button", "heading", "text", "label", "card-title"].includes(e.slot))
      .filter((e) => !inView || stage.querySelector(`[data-surface-id="${e.id}"]`)?.getBoundingClientRect().top < innerHeight);
    for (let i = 0; i < 50; i += 1) {
      const target = changeable[(i * 7919) % changeable.length].id;
      const next = base.map((e) => (e.id === target ? { ...e, text: `${e.text} ${i}` } : e));
      t = performance.now();
      const did = renderSurface(stage, next);
      void stage.offsetHeight;
      times.push(performance.now() - t);
      if (did.created !== 0 || did.removed !== 0) throw new Error(`${name}: a one-text change made or removed nodes: ${JSON.stringify(did)}`);
    }
    out[name] = { elements: base.length, drawn: stage.querySelectorAll("[data-surface-id]").length, first: +first.toFixed(2), change: stats(times) };
  }
  // A terminal of 10,000 lines in a 600 px pane, scrolled down a screen at a time, 50 times.
  const term = document.createElement("div");
  term.style.cssText = "height: 600px; overflow-y: auto";
  document.getElementById("stage").replaceChildren(term);
  const lines = list(10000).map((e) => (e.slot === "list-item" ? { ...e, text: `${e.id.slice(4).padStart(5, "0")}  $ the line of output that a terminal shows` } : e));
  renderSurface(term, lines);
  await frame(); await frame();
  if (typeof redrawInView !== "function") out["terminal of 10,000 lines, scrolled a screen at a time"] = { elements: lines.length, scroll: "not applicable: this renderer draws every line, and a scroll draws nothing" };
  else {
    const times = [];
    for (let i = 0; i < 50; i += 1) {
      term.scrollTop += 600;
      const t = performance.now();
      redrawInView(term);
      void term.offsetHeight;
      times.push(performance.now() - t);
      await frame();
    }
    out["terminal of 10,000 lines, scrolled a screen at a time"] = { elements: lines.length, drawn: term.querySelectorAll("[data-surface-id]").length, scrolledTo: term.scrollTop, scroll: stats(times) };
  }
  return out;
}

const playwright = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs")).href);
const result = { schema: "holospace/bench-render/1", date: new Date().toISOString(), runs: 50, engines: {} };
for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  const browser = await playwright[name].launch();
  const page = await browser.newPage();
  page.on("console", (m) => process.stderr.write(`${name}: ${m.text()}\n`));
  await page.goto(url);
  result.engines[`${name} ${browser.version()}`] = await page.evaluate(measure);
  await browser.close();
}
server.close();
process.stdout.write(JSON.stringify(result, null, 1) + "\n");
