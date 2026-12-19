// usage: node build-lane.mjs [--fixture] [owner/repo[@ref] ...]
// The build lane, in Node first: a web app that needs `npm install` and a build before a browser can run it.
// Its files are read over git, the rules are applied to its facts, and the plan's steps up to "keep" are carried out
// in the Hologram shell's own container (@holospace/api, read-only from the shell checkout; its installer puts
// esbuild and Rollup in as their WebAssembly builds). No machine, no server. The folder the build wrote is then read
// out, every file named by address, and kept as a second manifest: the built app. It is shown by the same app origin
// that shows a static app (stress.html reads stress/built.json).
// The whole plan is the model's (kind 11, lane 4 in rules.lex.txt): hold, install, build, keep, then a page. This
// runner carries out the steps up to "keep"; the page step is the app origin's.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { facts, gitId } from "./import.mjs";
import { openRules } from "./decide.mjs";
import { KINDS, LANES } from "./model.mjs";
import { hostGate } from "./plan.mjs";
import { readRepositoryGit } from "./git-read.mjs";
import { kappa } from "./lib/blake3.mjs";

const SHELL = process.env.HOLOGRAM_SHELL ?? new URL("../../../hosts/web/", import.meta.url).href;
const here = (p) => new URL(p, import.meta.url), argv = process.argv.slice(2), enc = new TextEncoder(), LIMIT = Number(process.env.STEP_MS ?? 240000);
const load = (code) => import(`data:text/javascript;base64,${Buffer.from(code).toString("base64")}`);
const { WebContainer } = await import(`${SHELL}api.mjs`), { kernels } = await import(`${SHELL}test/helpers.mjs`);
const pinned = JSON.parse(readFileSync(here("./example/rules-once.json"), "utf8")), decide = await openRules(new Uint8Array(readFileSync(here("./rules.projected.mjs"))), pinned.code, load);
const gate = hostGate(); mkdirSync(here("./stress/kappa/"), { recursive: true });

async function fixture() {
  const texts = { "package.json": JSON.stringify({ name: "vite-hello", version: "1.0.0", type: "module", scripts: { dev: "vite", build: "vite build" }, devDependencies: { vite: "7.3.8" } }, null, 2) + "\n",
    "index.html": `<!doctype html><html><head><meta charset="utf-8"><title>Built in the tab</title></head><body><div id="app">not yet</div><script type="module" src="/src/main.ts"></script></body></html>\n`,
    "src/main.ts": `import { greeting } from "./greeting";\nimport "./style.css";\nconst count: number = 41 + 1;\ndocument.querySelector("#app")!.textContent = greeting + " " + count;\n`,
    "src/greeting.ts": `export const greeting: string = "Hello from a built Hologram app";\n`, "src/style.css": `#app { font: 24px system-ui; padding: 2rem; }\n` };
  const files = []; for (const [path, text] of Object.entries(texts)) { const bytes = enc.encode(text); files.push({ path, mode: "100644", bytes, git: await gitId("blob", bytes), kappa: kappa(bytes), size: bytes.length }); }
  const manifestBytes = enc.encode(JSON.stringify({ profile: "hologram/tree/1", git: "fixture", files: files.map((x) => [x.path, x.kappa, x.size, x.mode]) }));
  return { owner: "fixture", repo: "vite-hello", commit: "0".repeat(40), tree: "0".repeat(40), files, manifestBytes, manifestKappa: kappa(manifestBytes), fixture: true };
}
const within = (promise, ms, what) => { let timer; return Promise.race([promise, new Promise((_, no) => { timer = setTimeout(() => no(new Error(`${what} gave no end in ${Math.round(ms / 1000)} s`)), ms); })]).finally(() => clearTimeout(timer)); };

async function build(got) {
  const t0 = performance.now(), f = facts(got.files, got.repo), read = decide(f, { ...got, manifest: got.manifestKappa, entry: f.entry ?? "index.html", memory: 2048, disk: 1536 });
  const row = { address: `${got.owner}/${got.repo}`, commit: got.commit, source: got.manifestKappa, sourceFiles: got.files.length, kind: KINDS[read.app.kind], lane: LANES[read.app.lane], hosts: read.hosts, plan: read.plan.map((s) => `${s.step} ${s.fields.join(" ")}`), steps: [] };
  if (read.app.lane !== 4 || !read.sound) { row.skipped = `the rules call this "${row.kind}"`; return row; }
  const container = await WebContainer.boot({ kernels, warm: false, install: { fetch: gate.fetch } }), before = { requests: gate.seen.requests, bytes: gate.seen.bytes }; let log = "";
  try {
    const tree = {}; for (const file of got.files) { let at = tree; const parts = file.path.split("/"); for (const dir of parts.slice(0, -1)) at = (at[dir] ??= { directory: {} }).directory; at[parts.at(-1)] = { file: { contents: file.bytes } }; }
    await container.mount(tree);
    for (const s of read.plan) {   // the plan, up to "keep"
      if (s.step === "keep") break; if (s.step !== "run") continue;
      const [net, command] = s.fields; if (command === "true") continue;
      gate.allow(read.hosts.slice(0, net)); const t = performance.now(), [name, ...args] = command.split(" "), child = await container.spawn(name, args);
      child.output.pipeTo(new WritableStream({ write(d) { log += d; } })).catch(() => {});
      const code = await within(child.exit, LIMIT, `"${command}"`).catch((error) => { try { child.kill(); } catch {} throw error; }); gate.allow([]);
      row.steps.push({ step: command, ms: Math.round(performance.now() - t), code }); if (code !== 0) throw new Error(`"${command}" ended with ${code}`);
    }
    // The folder the build wrote: the first of these that holds a page.
    let out = null; for (const dir of ["dist", "build", "out", "www", "public", "docs", "_site"]) { try { await container.fs.readFile(`${dir}/index.html`); if (!got.files.some((x) => x.path === `${dir}/index.html`) || dir === "dist" || dir === "build") { out = dir; break; } } catch { /* not this one */ } }
    if (!out) throw new Error("the build wrote no page in dist, build, out, www, public, docs or _site");
    const files = []; const walk = async (dir) => { for (const e of await container.fs.readdir(dir, { withFileTypes: true })) { const p = `${dir}/${e.name}`; if (e.isDirectory()) await walk(p); else { const bytes = new Uint8Array(await container.fs.readFile(p)); files.push({ path: p.slice(out.length + 1), bytes, kappa: kappa(bytes), size: bytes.length }); } } }; await walk(out);
    const manifestBytes = enc.encode(JSON.stringify({ profile: "hologram/tree/1", built: { from: got.manifestKappa, rules: pinned.code, folder: out }, files: files.map((x) => [x.path, x.kappa, x.size, "100644"]) })), manifest = kappa(manifestBytes);
    for (const [k, b] of [...files.map((x) => [x.kappa, x.bytes]), [manifest, manifestBytes]]) { const p = here(`./stress/kappa/${k.slice(7)}`); if (!existsSync(p)) writeFileSync(p, b); }
    Object.assign(row, { built: true, folder: out, manifest, entry: "index.html", files: files.length, bytes: files.reduce((a, x) => a + x.size, 0), pieces: [...new Set(files.map((x) => x.kappa))], outside: { requests: gate.seen.requests - before.requests, bytes: gate.seen.bytes - before.bytes, hosts: [...gate.seen.hosts] }, totalMs: Math.round(performance.now() - t0) });
  } catch (error) { row.failed = String(error?.message ?? error).slice(0, 200); row.log = log.replace(/\x1b\[[0-9;]*m/g, "").slice(-3000); row.totalMs = Math.round(performance.now() - t0); }
  try { container.teardown(); } catch { /* already */ }
  return row;
}

const rows = [], list = argv.filter((a) => !a.startsWith("--"));
if (argv.includes("--fixture") || !list.length) rows.push(await build(await fixture()));
for (const address of list) {
  try { const t = performance.now(), got = await readRepositoryGit(address); const row = await build(got); row.readMs = Math.round(performance.now() - t) - (row.totalMs ?? 0); rows.push(row); }
  catch (error) { rows.push({ address, failed: `read: ${String(error?.message ?? error).slice(0, 160)}` }); }
  const r = rows.at(-1); console.log(r.built ? `built ${r.address}: ${r.files} files, ${r.bytes} bytes in ${r.totalMs} ms (${r.steps.map((s) => `${s.step} ${s.ms}`).join(", ")}); ${r.outside.requests} requests` : r.skipped ? `skip  ${r.address}: ${r.skipped}` : `fail  ${r.address}: ${r.failed}`);
}
const kept = existsSync(here("./stress/built.json")) ? JSON.parse(readFileSync(here("./stress/built.json"), "utf8")).apps : [], names = new Set(rows.map((r) => r.address));
writeFileSync(here("./stress/built.json"), JSON.stringify({ made: new Date().toISOString(), apps: [...kept.filter((r) => !names.has(r.address)), ...rows].map((r) => ({ ...r, hosts: [] })) }, null, 1));
if (rows.length === 1) console.log(JSON.stringify({ ...rows[0], pieces: undefined }, null, 1));
process.exit(0);
