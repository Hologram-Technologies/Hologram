import { createServer } from "node:http"; import { readFile, readdir } from "node:fs/promises"; import { join, relative, extname } from "node:path"; import { pathToFileURL } from "node:url";
// Times `prism-code check` on the interface model, as the page runs it, several rounds in one page, and prints each LexLean
// run inside a check: its time, its memory and, when it stopped early, the engine's own message. A trial, not a test.
//   node check-retry.mjs <shell folder> <check tool's files> <engines> <rounds> <name=ui folder=limit in seconds>...
const [shell, kept, engines, count, ...named] = process.argv.slice(2), only = engines.split(","), rounds = Number(count), which = named.map((one) => one.split("="));
// The recorder is added to the one file as it is served; the file on disk stays as it is.
const PLAIN = "  const taken = await m.lexlean.lexleanSnapshot(job.admitted, modelFiles);\n  timings.lexleanSnapshot = Math.round(performance.now() - at);";
const RECORDED = `  const runs = [], made = WebAssembly.instantiate;
  WebAssembly.instantiate = async (...given) => {
    const t = performance.now(), inst = await made.apply(WebAssembly, given), ready = Math.round(performance.now() - t);
    if (!inst.exports?._start) return inst;
    const size = () => Math.round(inst.exports.memory.buffer.byteLength / 1048576);
    const _start = () => { const b = performance.now(); let why = "answered"; try { return inst.exports._start(); } catch (e) { if (e instanceof WebAssembly.RuntimeError) why = String(e.message).slice(0, 140); throw e; } finally { const one = { ready, ms: Math.round(performance.now() - b), mb: size(), why }; runs.push(one); console.log("RUN " + JSON.stringify(one)); } };
    return { exports: { ...inst.exports, _start } };
  };
  let taken;
  try { taken = await m.lexlean.lexleanSnapshot(job.admitted, modelFiles); } finally { WebAssembly.instantiate = made; }
  timings.lexleanSnapshot = Math.round(performance.now() - at); timings.retried = Number(taken.retried ?? -1); timings.runs = runs;`;
const recorded = (text) => { if (text.split(PLAIN).length !== 2) throw new Error("toolchain-job.mjs is not the file this was written for"); return text.replace(PLAIN, () => RECORDED); };
const pw = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const walk = async (d, b = d) => (await Promise.all((await readdir(d, { withFileTypes: true })).map(async (e) => e.isDirectory() ? walk(join(d, e.name), b) : [[relative(b, join(d, e.name)).split("\\").join("/"), (await readFile(join(d, e.name))).toString("base64")]]))).flat();
const types = { ".html": "text/html", ".mjs": "text/javascript", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm" };
const server = createServer(async (q, r) => { const p = decodeURIComponent(new URL(q.url, "http://x").pathname); if (p === "/blank.html") { r.setHeader("content-type", "text/html"); return r.end("<!doctype html><title>t</title>"); } try { r.setHeader("content-type", types[extname(p)] ?? "application/octet-stream"); const body = await readFile(join(shell, p)); r.end(p === "/toolchain-job.mjs" ? recorded(body.toString("utf8")) : body); } catch { r.writeHead(404).end(); } });
await new Promise((d) => server.listen(0, "127.0.0.1", d)); const url = `http://127.0.0.1:${server.address().port}/`;
recorded(await readFile(join(shell, "toolchain-job.mjs"), "utf8"));
for (const name of only) for (const [set, folder, seconds] of which) {
  const cap = Number(seconds) * 1000;
  const files = await walk(folder);
  const b = await pw[name].launch(); console.log(name, b.version(), set, `${files.length} files`); try {
    const c = await b.newContext(), page = await c.newPage(); page.on("console", (m) => { if (/^(ROUND|RUN) /.test(m.text())) console.log(new Date().toISOString().slice(11, 19), name, set, m.text()); }); page.on("pageerror", (e) => console.log("page error", String(e).slice(0, 200)));
    await c.route(/uor-foundation\.github\.io/, async (route) => { const hex = /([0-9a-f]{64})$/.exec(route.request().url())?.[1]; try { await route.fulfill({ status: 200, body: await readFile(join(kept, hex)), headers: { "access-control-allow-origin": "*" } }); } catch { console.log("not held", hex); await route.abort(); } });
    await page.goto(`${url}blank.html`); page.setDefaultTimeout(0);
    const run = page.evaluate(async ({ files, rounds }) => {
      const { openHolospace } = await import("./holospace.mjs"); const h = await openHolospace({ base: new URL("./", location.href) }); const t = h.toolchain(); const out = [];
      const bytes = (s) => Uint8Array.from(atob(s), (x) => x.charCodeAt(0)); globalThis.__out = out;
      for (let i = 0; i < rounds; i += 1) { const all = files.map(([p, s]) => { let d = bytes(s); if (p.endsWith("AiSettingsSurface.lex.tex")) d = new TextEncoder().encode(new TextDecoder().decode(d).replace('text := "Agents"', `text := "Agents ${i}"`)); return [p, d]; });
        if (i === 0) globalThis.__p = await h.project({ files: { "prism.project": new TextEncoder().encode(`# Written by prism-code init.\nid = "${"5e".repeat(32)}"\n`), ...Object.fromEntries(all.map(([p, d]) => ["ui/" + p, d])) } }); else if (i % 2) await globalThis.__p.workspace.writeFile("ui/probe-note.txt", new TextEncoder().encode(`round ${i}`)); else await globalThis.__p.workspace.writeFile("ui/app/src/AiSettingsSurface.lex.tex", all.find(([p]) => p.endsWith("AiSettingsSurface.lex.tex"))[1]);
        const said = []; const sh = globalThis.__p.shell({ toolchain: t }); const at = performance.now(); const r = await sh.run("prism-code check ui --json", { out: (x) => said.push(new TextDecoder().decode(x)), err: () => {} }); const ms = Math.round(performance.now() - at); await new Promise((d) => setTimeout(d, 2500));
        let rep = {}; try { rep = JSON.parse(said.join("")); } catch { rep = { summary: {}, diagnostics: [{ message: said.join("").slice(0, 200) }] }; }
        out.push({ ms, edit: i === 0 ? "first" : i % 2 ? "none" : "one heading", code: r.code, proved: rep.summary?.theoremsVerified, of: rep.summary?.theoremsDeclared, why: rep.diagnostics?.[0]?.message?.slice(0, 160), timings: performance.getEntriesByName("holospace:job-timings").at(-1)?.detail }); console.log("ROUND " + JSON.stringify(out.at(-1))); }
      return out; }, { files, rounds });
    const res = await Promise.race([run, new Promise((d) => setTimeout(d, cap, null))]); console.log(name, set, JSON.stringify(res ?? { cutOffAfter: cap, sofar: await Promise.race([page.evaluate(() => globalThis.__out), new Promise((d) => setTimeout(d, 4000, "page busy"))]) }));
  } catch (e) { console.log(name, set, "failed", String(e).slice(0, 400)); } finally { await b.close(); } }
server.close(); process.exit(0);
