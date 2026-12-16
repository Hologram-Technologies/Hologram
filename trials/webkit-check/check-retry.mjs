// Times `prism-code check` on the interface model in one kind of page, and prints every job and every LexLean run inside it:
// time, memory, exit code, error text. A trial, not a test.
//   node check-retry.mjs record <shell folder> [mixed]
//     adds the recorder to toolchain-job.mjs, and a console line to the self-edit test, in this working copy only
//   node check-retry.mjs <case> <shell folder> <check tool's files> <rounds> <name=ui folder=limit in seconds>...
//   node check-retry.mjs watch     prints the memory lines alone, until it is ended
//     clean | slow-code (WebKit's two wasm compilers off) | small-code (little room for compiled code) | wasm-idle | whole | chat | chat-used | held-N (N small memories kept open in the page)
import { createServer } from "node:http"; import { readFile, readdir, writeFile } from "node:fs/promises"; import { join, relative, extname, dirname } from "node:path"; import { pathToFileURL } from "node:url"; import { readFileSync, readdirSync } from "node:fs";
const [kind, shell, kept, count, ...named] = process.argv.slice(2);

const RECORDER = `
// With MIXED, each compile of LexLean is, at random, the pinned module or a copy whose memory starts at 256 MiB.
const MIXED = false, LARGER = false, startOf = new WeakMap(), compiledBefore = WebAssembly.compile;
const largerStart = (bytes, pages) => {
  const read = (p) => { let r = 0, s = 0, b; do { b = bytes[p++]; r += (b & 127) * 2 ** s; s += 7; } while (b & 128); return [r, p]; };
  const leb = (n, size = 0) => { const o = []; do { o.push(n % 128); n = Math.floor(n / 128); } while (n || o.length < size); return o.map((b, i) => (i < o.length - 1 ? b | 128 : b)); };
  const sections = {};
  for (let p = 8; p < bytes.length;) { const [length, body] = read(p + 1); sections[bytes[p]] ??= [body, length]; p = body + length; }
  if (!sections[5] || !sections[10]) return null;
  const [memoryAt, memoryLength] = sections[5], [codeAt, codeLength] = sections[10], [from] = read(memoryAt + 2), memory = [1, 0, ...leb(pages)];
  if (from !== 1377 || memory.length !== memoryLength) return null;
  const copy = bytes.slice(), end = [0x41, ...leb(from * 65536, 5)], next = leb(pages * 65536, 5); let changed = 0;
  copy.set(memory, memoryAt);
  for (let i = bytes.indexOf(0x41, codeAt); i >= 0 && i < codeAt + codeLength; i = bytes.indexOf(0x41, i + 1)) if (end.every((b, k) => bytes[i + k] === b)) { copy.set(next, i + 1); changed += 1; }
  return changed === 5 ? copy : null;
};
WebAssembly.compile = async (given, ...rest) => {
  const bytes = new Uint8Array(given.buffer ?? given, given.byteOffset ?? 0, given.byteLength), copy = LARGER || (MIXED && Math.random() < 0.5) ? largerStart(bytes, 4096) : null;
  const module = await compiledBefore.call(WebAssembly, copy ?? given, ...rest); startOf.set(module, copy ? "larger start" : "as pinned"); return module;
};
// The page compiles LexLean from a Response, so that way in goes through the same choice.
WebAssembly.compileStreaming = async (given, ...rest) => WebAssembly.compile(new Uint8Array(await (await given).arrayBuffer()), ...rest);
// What one more page costs a bare memory of LexLean's first size (no maximum, like its own) in this worker now: 30 steps, ms.
const growNow = () => { try { const m = new WebAssembly.Memory({ initial: 1377 }), took = []; for (let i = 0; i < 30; i += 1) { const t = performance.now(); m.grow(1); new Uint8Array(m.buffer)[0] = 1; took.push(performance.now() - t); } return { growMeanMs: Math.round(took.reduce((a, b) => a + b, 0) / 30 * 100) / 100, growMostMs: Math.round(Math.max(...took) * 100) / 100 }; } catch (e) { return { grow: String(e).slice(0, 80) }; } };
const madeBefore = WebAssembly.instantiate, memories = new Set();
const holdWeakly = (memory) => { if (memory instanceof WebAssembly.Memory && ![...memories].some((m) => m.deref() === memory)) memories.add(new WeakRef(memory)); };
const heldNow = () => { const open = [...memories].map((m) => m.deref()).filter(Boolean); return { memories: open.length, memoriesMb: Math.round(open.reduce((sum, m) => sum + m.buffer.byteLength, 0) / 1048576) }; };
WebAssembly.instantiate = async (code, imports, ...rest) => {
  const io = imports?.wasi_snapshot_preview1; let inst = null, said = "";
  const given = io?.fd_write ? { ...imports, wasi_snapshot_preview1: { ...io, fd_write: (fd, at, n, out) => {
    if (fd === 2 && inst && said.length < 600) { const view = new DataView(inst.exports.memory.buffer); for (let i = 0; i < n; i += 1) said += new TextDecoder().decode(new Uint8Array(inst.exports.memory.buffer, view.getUint32(at + 8 * i, true), view.getUint32(at + 8 * i + 4, true))); }
    return io.fd_write(fd, at, n, out);
  } } } : imports;
  const t = performance.now(), made = await madeBefore.call(WebAssembly, code, given, ...rest), ready = Math.round(performance.now() - t);
  inst = made.instance ?? made;
  if (inst.exports) for (const one of Object.values(inst.exports)) holdWeakly(one);
  if (made.instance || !io || !inst.exports?._start) return made;
  const _start = () => {
    const startPages = inst.exports.memory.buffer.byteLength / 65536, before = MIXED ? growNow() : null, b = performance.now(); let end = "returned";
    try { return inst.exports._start(); } catch (e) { end = e instanceof WebAssembly.RuntimeError ? "TRAP " + String(e.message).slice(0, 200) : "exit " + (e?.code ?? String(e)); throw e; }
    finally { const ms = Math.round(performance.now() - b); console.log("RUN " + JSON.stringify({ ready, ms, start: startOf.get(code) ?? "unknown", startPages, endPages: inst.exports.memory.buffer.byteLength / 65536, bareBefore: before, bareAfter: growNow(), mb: Math.round(inst.exports.memory.buffer.byteLength / 1048576), end, ...heldNow(), stderr: said.slice(0, 600) })); }
  };
  return { exports: { ...inst.exports, _start } };
};
const nameJob = async (job) => {
  const model = [...(job.project?.files ?? [])].map(([path, bytes]) => [/(?:^|[/])(src[/].+[.]lex[.]tex|lexlean[.]toml|lexlean[.]lock)$/.exec(path)?.[1], bytes]).filter(([path]) => path).sort(([a], [b]) => (a < b ? -1 : 1));
  const modelSum = new Uint8Array(await crypto.subtle.digest("SHA-256", await new Blob(model.flatMap(([path, bytes]) => [path + " ", bytes])).arrayBuffer()));
  const files = [...(job.project?.files ?? [])], size = (b) => b?.byteLength ?? b?.length ?? 0;
  const sum = new Uint8Array(await crypto.subtle.digest("SHA-256", await new Blob(files.flatMap(([path, bytes]) => [path + " " + size(bytes) + " ", bytes])).arrayBuffer()));
  console.log("JOB " + JSON.stringify({ command: job.command, args: job.args ?? null, modelFiles: model.length, modelDigest: [...modelSum.slice(0, 6)].map((b) => b.toString(16).padStart(2, "0")).join(""), files: files.length, digest: [...sum.slice(0, 6)].map((b) => b.toString(16).padStart(2, "0")).join(""), ...heldNow() }));
};
`;
// The machine's free memory and each WebKit page process's own, from Linux; every 5 seconds, and beside each line above.
const machine = () => {
  try {
    const mb = (text, name) => Math.round(Number(new RegExp(`^${name}:\\s+(\\d+)`, "m").exec(text)?.[1] ?? 0) / 1024);
    const pages = readdirSync("/proc").filter((id) => /^\d+$/.test(id)).flatMap((id) => { try { const status = readFileSync(`/proc/${id}/status`, "utf8"); return /^Name:\s+W\w*WebProc/m.test(status) ? [{ pid: Number(id), mb: mb(status, "VmRSS"), mostMb: mb(status, "VmHWM"), swapMb: mb(status, "VmSwap") }] : []; } catch { return []; } });
    return JSON.stringify({ freeMb: mb(readFileSync("/proc/meminfo", "utf8"), "MemAvailable"), pages });
  } catch (e) { return `not read: ${String(e).slice(0, 80)}`; }
};
if (kind === "watch") { setInterval(() => console.log(`MEMORY ${new Date().toISOString().slice(11, 19)} ${machine()}`), 5000); await new Promise(() => {}); }
const SIGNATURE = "export async function runJob(job, { mount, load = null, say = () => {}, warm = null }) {\n";
// Counts the WebAssembly memories a page's own code holds open (its main thread; workers count their own).
const COUNTER = `(() => {
      const held = new Set(), add = (m) => { if (m instanceof WebAssembly.Memory && ![...held].some((w) => w.deref() === m)) held.add(new WeakRef(m)); return m; };
      const all = (made) => { for (const one of Object.values((made.instance ?? made).exports ?? {})) add(one); return made; };
      const Memory = WebAssembly.Memory, plain = WebAssembly.instantiate, stream = WebAssembly.instantiateStreaming;
      WebAssembly.Memory = new Proxy(Memory, { construct: (T, given, N) => add(Reflect.construct(T, given, N === WebAssembly.Memory ? T : N)) });
      WebAssembly.instantiate = async (...given) => all(await plain.apply(WebAssembly, given)); if (stream) WebAssembly.instantiateStreaming = async (...given) => all(await stream.apply(WebAssembly, given));
      globalThis.__memories = () => { const open = [...held].map((w) => w.deref()).filter(Boolean); return { pageMemories: open.length, pageMemoriesMb: Math.round(open.reduce((n, m) => n + m.buffer.byteLength, 0) / 1048576) }; };
})();`;
const once = (text, part, whole) => { if (text.split(part).length !== 2) throw new Error("a file is not the one this was written for"); return text.replace(part, () => whole); };
const recorded = (text, mixed = false, larger = false) => once(text, SIGNATURE, `${SIGNATURE}  await nameJob(job);\n`) + (mixed ? once(RECORDER, "const MIXED = false", "const MIXED = true") : larger ? once(RECORDER, "LARGER = false", "LARGER = true") : RECORDER);

if (kind === "record") {
  const job = join(shell, "toolchain-job.mjs"), test = join(shell, "test/self-edit.browser.test.mjs");
  await writeFile(job, recorded(await readFile(job, "utf8"), kept === "mixed", kept === "larger"));
  const line = "  const page = await context.newPage();\n  const errors = [];\n  page.on(\"pageerror\", noting(errors));\n";
  await writeFile(test, once(await readFile(test, "utf8"), line, `${line}  await page.addInitScript(${JSON.stringify(COUNTER)});\n  page.on("console", async (m) => { if (!/^(JOB|RUN) /.test(m.text())) return; const at = new Date().toISOString().slice(11, 19), held = await Promise.all(page.frames().map((f) => f.evaluate(() => globalThis.__memories?.() ?? null).catch(() => null))); console.log("# " + at + " " + m.text() + " | PAGE " + JSON.stringify(held.filter((h) => h?.pageMemories))); });\n`));
  console.log("recorder added"); process.exit(0);
}

const rounds = Number(count), models = named.map((one) => one.split("=")), root = dirname(shell);
const CODE = { "slow-code": { JSC_useBBQJIT: "0", JSC_useOMGJIT: "0" }, "small-code": { JSC_jitMemoryReservationSize: String(16 * 1048576) } }[kind] ?? {};
const pw = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const walk = async (d, b = d) => (await Promise.all((await readdir(d, { withFileTypes: true })).map(async (e) => e.isDirectory() ? walk(join(d, e.name), b) : [[relative(b, join(d, e.name)).split("\\").join("/"), (await readFile(join(d, e.name))).toString("base64")]]))).flat();
const types = { ".html": "text/html", ".mjs": "text/javascript", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm", ".svg": "image/svg+xml" };
const server = createServer(async (q, r) => { const p = decodeURIComponent(new URL(q.url, "http://x").pathname); if (p === "/blank.html") { r.setHeader("content-type", "text/html"); return r.end("<!doctype html><title>t</title>"); } try { const body = await readFile(join(shell, p)); r.setHeader("content-type", types[extname(p)] ?? "application/octet-stream"); r.end(p === "/toolchain-job.mjs" ? recorded(body.toString("utf8"), kind.startsWith("held-")) : body); } catch { r.writeHead(404).end(); } });
recorded(await readFile(join(shell, "toolchain-job.mjs"), "utf8"));
await new Promise((d) => server.listen(0, "127.0.0.1", d)); const url = `http://127.0.0.1:${server.address().port}/`;
const serveTool = (c) => c.route(/uor-foundation\.github\.io/, async (route) => { const hex = /([0-9a-f]{64})$/.exec(route.request().url())?.[1]; try { await route.fulfill({ status: 200, body: await readFile(join(kept, hex)), headers: { "access-control-allow-origin": "*" } }); } catch { console.log("not held", hex); await route.abort(); } });
const openChat = async (page) => { await page.goto(`${url}agents.html`); await page.waitForFunction(() => globalThis.holospaceHome?.h && globalThis.holospaceHome?.ready, null, { timeout: 120_000 }); };
const now = () => new Date().toISOString().slice(11, 19);
setInterval(() => console.log("MEMORY", now(), machine()), 5000);

for (const [set, folder, seconds] of models) {
  const own = await walk(folder);
  const rest = kind !== "whole" ? [] : (await Promise.all(Object.keys(JSON.parse(await readFile(join(shell, "self/index.json"), "utf8")).files).filter((p) => !p.startsWith("ui/")).map(async (p) => { try { return [p, (await readFile(join(root, p))).toString("base64")]; } catch { return null; } }))).filter(Boolean);
  const b = await pw.webkit.launch({ env: { ...process.env, ...CODE } });
  console.log(`== ${kind} ${set}: webkit ${b.version()}, ${own.length} model files, ${rest.length} others ${JSON.stringify(CODE)}`);
  try {
    let wasm = [];
    if (kind === "wasm-idle") { const c = await b.newContext(), p = await c.newPage(); const seen = new Set(); await serveTool(c); c.on("response", (r) => { if (/\.wasm(\?|$)/.test(r.url()) || (r.headers()["content-type"] ?? "").includes("wasm")) seen.add(new URL(r.url()).pathname); }); await openChat(p); await p.waitForTimeout(5000); wasm = [...seen]; await c.close(); console.log("the chat page loaded:", JSON.stringify(wasm)); }
    const c = await b.newContext(), page = await c.newPage(); await serveTool(c);
    page.on("console", (m) => { if (/^(ROUND|RUN|JOB|NOTE) /.test(m.text())) console.log(now(), kind, set, m.text(), "| MEMORY", machine()); }); page.on("pageerror", (e) => console.log("page error", String(e).slice(0, 200)));
    await page.addInitScript(COUNTER); await page.addInitScript(() => {
      const Made = globalThis.Worker; globalThis.__workers = []; globalThis.Worker = class extends Made { constructor(at, ...more) { super(at, ...more); globalThis.__workers.push([String(at), this]); } }; });
    if (kind.startsWith("chat")) await openChat(page); else await page.goto(`${url}blank.html`);
    page.setDefaultTimeout(0);
    if (kind === "chat-used") { await page.click("#start-pick"); await page.click("#pick .opt >> text=Hologram itself"); await page.waitForFunction(() => globalThis.holospaceHome.open?.id, null, { timeout: 120_000 }); await page.waitForTimeout(5000); }
    await page.evaluate(async ({ kind, wasm }) => {
      const short = (at) => at.split("/").pop().slice(0, 60);
      console.log("NOTE workers open " + JSON.stringify(globalThis.__workers.map(([at]) => short(at))));
      if (kind.startsWith("held-")) { globalThis.__kept = Array.from({ length: Number(kind.slice(5)) }, () => new WebAssembly.Memory({ initial: 1 })); console.log("NOTE memories kept open " + globalThis.__kept.length); }
      globalThis.__held = await Promise.all(wasm.map(async (at) => WebAssembly.compile(await (await fetch(at)).arrayBuffer()).catch((e) => String(e)))); if (wasm.length) console.log("NOTE wasm held " + globalThis.__held.filter((m) => m instanceof WebAssembly.Module).length);
    }, { kind, wasm });
    const run = page.evaluate(async ({ own, rest, rounds }) => {
      const h = globalThis.holospaceHome?.h ?? await (await import("./holospace.mjs")).openHolospace({ base: new URL("./", location.href) });
      const t = h.toolchain(), bytes = (s) => Uint8Array.from(atob(s), (x) => x.charCodeAt(0)), SCREEN = "app/src/AiSettingsSurface.lex.tex"; let p = null;
      for (let i = 0; i < rounds; i += 1) {
        const screen = new TextEncoder().encode(new TextDecoder().decode(bytes(own.find(([path]) => path === SCREEN)[1])).replace('text := "Agents"', `text := "Agents ${i}"`));
        if (p === null) p = await h.project({ files: { "prism.project": new TextEncoder().encode(`# Written by prism-code init.\nid = "${"5e".repeat(32)}"\n`), ...Object.fromEntries(rest.filter(([path]) => path !== "prism.project").map(([path, s]) => [path, bytes(s)])), ...Object.fromEntries(own.map(([path, s]) => ["ui/" + path, path === SCREEN ? screen : bytes(s)])) } });
        else await p.workspace.writeFile("ui/" + SCREEN, screen);
        const said = [], at = performance.now(), r = await p.shell({ toolchain: t }).run("prism-code check ui --json", { out: (x) => said.push(new TextDecoder().decode(x)), err: () => {} }), ms = Math.round(performance.now() - at);
        await new Promise((d) => setTimeout(d, 1500));
        let rep = {}; try { rep = JSON.parse(said.join("")); } catch { rep = { diagnostics: [{ message: said.join("").slice(0, 200) }] }; }
        console.log("ROUND " + JSON.stringify({ ms, round: i + 1, ...globalThis.__memories(), code: r.code, proved: rep.summary?.theoremsVerified, of: rep.summary?.theoremsDeclared, why: rep.diagnostics?.[0]?.message?.slice(0, 160), timings: performance.getEntriesByName("holospace:job-timings").at(-1)?.detail }));
      }
      return true;
    }, { own, rest, rounds });
    const ended = await Promise.race([run, new Promise((d) => setTimeout(d, Number(seconds) * 1000, false))]);
    console.log(now(), kind, set, ended ? "all rounds ended" : `cut off after ${seconds} s`);
  } catch (e) { console.log(kind, set, "failed", String(e).slice(0, 500)); } finally { await Promise.race([b.close(), new Promise((d) => setTimeout(d, 10_000))]); }
}
server.close(); process.exit(0);
