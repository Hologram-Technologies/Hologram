// A trial, never merged: how long the first build of the interface project takes in a browser that remembers nothing,
// on three versions of Hologram, and whether the editor still shows what is typed while it runs.
//
// THE TERMS, fixed before any run:
// 1. Typing: every typed mark appears, and none takes over 1 second, on the new version. A mark is timed up to 10 seconds, so
//    a slow one is recorded, not cut off. At least three tries a build; no mark at all is a miss. The other two versions' times
//    are reported beside it.
// 2. Time: the 60 seconds count from the request to the end, any wait in the queue included (waitedMs). The page's own
//    figure stands next to it (jobMs). Both hold more than the build: the page also checks the project after it and
//    writes its clients in each language, and it may first wait for the toolchain to warm up. That is what a first save
//    costs a person. otherBuilds counts builds of other folders that ended meanwhile, such as the open app's.
// 3. Warm-up: one uncounted build. If it fails as a build, that is recorded and the counted ones go on. The job stops
//    only when it is itself broken, so that nothing was measured: no build could be started, or a build succeeded and the
//    script could not read how many theorems were proved.
// 4. Memory: the most that all of the browser's processes held at once, read each second from /proc/<pid>/smaps_rollup
//    (PSS, so a shared page counts once) until the build ends, or "not measured". No pass line hangs on it; a refusal of memory or a crash is
//    a miss. "unread" counts processes that could not be read: where it is not 0, the figure is low.
// 5. Each build says how many theorems were proved, as the page's check answers straight after it (checkAfter). That
//    check is a new run: where the build failed, it neither explains nor excuses the failure. Fewer than the model
//    holds is a miss. earlierBuilds must be 0: this profile had not built the project before. A build that printed no
//    line is a miss.
// 6. Three versions take turns on the same runner: before (1f10c466, main before 678), slow (f4efa695, main now, with 678) and
//    new (the cheaper proofs). Each round starts with the next one. A new profile each, 180 seconds at most, no second
//    tries. The verdict is on the new version; before and slow are there to compare with. The editor is
//    Prism IDE itself, served from the test machine from the copy ide.json pins, all of it here before the first build.
// RECORDED, NOT COUNTED, added before any run: what a save costs after a small real change. In the last round, once
// that build's figures are taken, the heading "Agents" of the AI settings is renamed twice in the same browser, as
// test/self-edit.browser.test.mjs renames it. The first is saved and built as the editor does; savedMs runs from the
// write to the end. That build says nothing of its theorems, so the second is built in the terminal, which prints how many
// verdicts it remembered; the rest were judged again. An `EDIT {...}` line gives both. It passes and fails nothing.
//
// If a build of before misses too, in the same browser, that browser gives no verdict. A miss of slow changes no verdict.
//
// BEFORE_ROOT, SLOW_ROOT and HEAD_ROOT are three checkouts, each with its site built. BROWSER is one of chromium, firefox, webkit. The
// build is the one a save in the editor starts (space.mjs, window.holospace.prepare). Each prints a line, `BUILD {...}`.
import { execFileSync, execSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";

const BROWSER = process.env.BROWSER, ROUNDS = Number(process.env.ROUNDS ?? 5), COUNTED = process.env.COUNTED !== "no";
const CAP_MS = 180_000, TYPED_MS = 10_000, TYPED_PASS_MS = 1000, PASS_MS = 60_000, MODEL_DIR = "model/foundation/interface/";
const VERSIONS = [["before", process.env.BEFORE_ROOT], ["slow", process.env.SLOW_ROOT], ["new", process.env.HEAD_ROOT]].map(([name, repo]) => ({ name, repo: resolve(repo), root: join(resolve(repo), "hosts/web") }));
const load = (version, path) => import(pathToFileURL(join(version.root, path)).href);
const playwright = await import(pathToFileURL(join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs")).href);
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".wasm": "application/wasm", ".css": "text/css", ".svg": "image/svg+xml", ".ttf": "font/ttf" };
const within = (promise, ms, what) => { let timer; return Promise.race([promise, new Promise((_, no) => { timer = setTimeout(() => no(new Error(`${what}: no answer in ${ms} ms`)), ms); })]).finally(() => clearTimeout(timer)); };
const listen = async (host, answer) => {
  const server = createServer(async (request, response) => {
    try {
      const path = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
      const bytes = await answer(path);
      response.setHeader("content-type", TYPES[extname(path)] ?? "application/octet-stream");
      if (path.startsWith("/fixtures/")) response.setHeader("access-control-allow-origin", "*");
      response.end(bytes);
    } catch { response.writeHead(404).end(); }
  });
  await new Promise((done) => server.listen(0, host, done));
  return { url: `http://${host}:${server.address().port}/`, close: () => server.close() };
};

// The toolchain every version pins, fetched once and served to every page from disk.
const head = VERSIONS.at(-1), scratch = await mkdtemp(join(tmpdir(), "first-builds-"));
const { TOOLCHAIN, labelOf, memoryBacking, openHolospace } = await load(head, "holospace.mjs");
const { inProcessHost } = await load(head, "toolchain.mjs");
const { MIRROR, fillMirror, mirrored } = await load(head, "test/toolchain-mirror.mjs");
for (const version of VERSIONS) if (JSON.stringify((await load(version, "holospace.mjs")).TOOLCHAIN) !== JSON.stringify(TOOLCHAIN)) throw new Error("the versions pin different toolchains, so their times do not compare");
const h = await openHolospace({ base: pathToFileURL(head.root + sep), fetchBytes: async (url) => new Uint8Array(await readFile(new URL(url))), backing: memoryBacking(), locks: null });
await fillMirror(await h.toolchain({ fetchBytes: mirrored, kernelFetch: async (url) => new Response(await readFile(new URL(url))), host: inProcessHost({ dir: scratch }) }).opened());
const SOURCE = `${TOOLCHAIN.source}${TOOLCHAIN.store}`;

// Prism IDE, every file of it, before anything is timed.
const pins = await Promise.all(VERSIONS.map(async (v) => JSON.parse(await readFile(join(v.root, "ide.json"), "utf8"))));
if (pins.some((pin) => pin.label !== pins[1].label)) throw new Error("the versions pin different editors, so their times do not compare");
const kept = join(tmpdir(), "holospace-real-ide"), upstream = new URL(pins[1].store, pins[1].source).href;
await mkdir(kept, { recursive: true });
const ideFile = async (hex) => {
  const at = join(kept, hex);
  try { return await readFile(at); } catch { /* fetched below */ }
  let last;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    if (attempt) await new Promise((done) => setTimeout(done, 500 * 2 ** attempt));
    try {
      const answer = await fetch(upstream + hex);
      if (!answer.ok) { last = `answered ${answer.status}`; continue; }
      const bytes = new Uint8Array(await answer.arrayBuffer());
      if (labelOf(bytes) !== `blake3:${hex}`) { last = "gave other bytes"; continue; }
      await writeFile(at, bytes);
      return bytes;
    } catch (error) { last = String(error?.message ?? error); }
  }
  throw new Error(`the editor's file ${hex} ${last}`);
};
const ideHex = pins[1].label.slice("blake3:".length), ideFiles = JSON.parse(new TextDecoder().decode(await ideFile(ideHex))).files;
const wanted = [...new Set(Object.values(ideFiles).map((f) => f.kappa.slice("blake3:".length)))];
for (let i = 0; i < wanted.length; i += 8) await Promise.all(wanted.slice(i, i + 8).map(ideFile));
console.log(`# the editor: ${wanted.length} files here before the first build`);
// Another site, not only another origin, as in production: the browser gives the editor a process of its own.
const ide = await listen("127.0.0.2", (path) => ideFile(ideFiles[/^\/real\/b\/[0-9a-f]{64}\/(.+)$/.exec(path)[1]].kappa.slice("blake3:".length)));

for (const version of VERSIONS) {
  version.commit = execFileSync("git", ["rev-parse", "HEAD"], { cwd: version.repo, encoding: "utf8" }).trim();
  version.site = await listen("127.0.0.1", (path) => {
    const at = resolve(version.root, `.${path}`);
    if (!at.startsWith(version.root + sep)) throw new Error("outside the site");
    return readFile(at);
  });
  const paths = execFileSync("git", ["ls-files", "-z", MODEL_DIR], { cwd: version.repo, encoding: "utf8" }).split("\0").filter(Boolean);
  version.files = await Promise.all(paths.map(async (path) => [`interface/${path.slice(MODEL_DIR.length)}`, (await readFile(join(version.repo, path))).toString("base64")]));
  version.app = labelOf(new Uint8Array(await readFile(join(version.root, "fixtures/template.proof.holo"))));
  console.log(`# ${version.name}: ${version.commit}, ${version.files.length} files of the interface project`);
}

/** The memory (PSS, MB) of every process this one started, now, and how many could not be read. */
async function memoryNow() {
  const parent = new Map();
  for (const pid of (await readdir("/proc")).filter((name) => /^\d+$/.test(name))) {
    const stat = await readFile(`/proc/${pid}/stat`, "utf8").catch(() => null);
    if (stat) parent.set(pid, stat.slice(stat.lastIndexOf(")") + 2).split(" ")[1]);
  }
  const ours = (pid) => { for (let at = parent.get(pid); at && at !== "0"; at = parent.get(at)) if (at === String(process.pid)) return true; return false; };
  let kB = 0, unread = 0;
  for (const pid of parent.keys()) {
    if (!ours(pid)) continue;
    const pss = /^Pss:\s+(\d+)/m.exec(await readFile(`/proc/${pid}/smaps_rollup`, "utf8").catch(() => ""));
    if (pss) kB += Number(pss[1]); else unread += 1;
  }
  return { MB: Math.round(kB / 1024), unread };
}

const HEADING = "interface/app/src/AiSettingsSurface.lex.tex";
/** Two small edits after a first build, recorded and judged by nobody: what the save costs, and how many theorems it proves again. */
async function edits(page, version) {
  const row = { browser: BROWSER, version: version.name, commit: version.commit.slice(0, 8), savedMs: null, jobMs: null, code: null, otherBuilds: null, terminalMs: null, remembered: null, judgedAgain: null, said: "" };
  try {
    Object.assign(row, await within(page.evaluate(async (path) => {
      const { workspace } = window.holospace.terminal, text = new TextDecoder().decode(await workspace.readFile(path));
      const next = text.replace(/(id := "agents",[^}]*?text := ")[^"]*"/, (all, head) => head + 'Helpers"');
      if (next === text) throw new Error("the heading was not found");
      const asked = performance.now(), before = new Set(window.holospace.prepared), others = new Set();
      await workspace.writeFile(path, new TextEncoder().encode(next));
      window.holospace.prepare("interface").catch(() => {});
      for (;;) {
        for (const p of window.holospace.prepared) {
          if (before.has(p)) continue;
          if (p.dir === "interface") return { code: p.code, jobMs: p.ms, savedMs: Math.round(performance.now() - asked), otherBuilds: others.size };
          others.add(p);
        }
        await new Promise((done) => setTimeout(done, 20));
      }
    }, HEADING), CAP_MS, "the build after an edit"));
    const second = await within(page.evaluate(async (path) => {
      const t = window.holospace.terminal, text = new TextDecoder().decode(await t.workspace.readFile(path));
      const asked = performance.now();
      await t.workspace.writeFile(path, new TextEncoder().encode(text.replace('text := "Helpers"', 'text := "Assistants"')));
      await t.open();
      t.type("build\r");
      await t.idle();
      return { terminalMs: Math.round(performance.now() - asked), words: t.screen().join("") };
    }, HEADING), CAP_MS, "the terminal's build after an edit");
    row.terminalMs = second.terminalMs;
    // Only what this build printed: the screen still holds the check's lines before it.
    const at = second.words.search(/build:\s*LexLean(?!.*build:\s*LexLean)/s), last = at < 0 ? "" : second.words.slice(at);
    const count = [...last.matchAll(/(\d+)\s*of\s*(\d+)\s*theorems'\s*verdicts\s*remembered/g)].at(-1);
    if (count) { row.remembered = `${count[1]} of ${count[2]}`; row.judgedAgain = Number(count[2]) - Number(count[1]); }
    row.said = second.words.replace(/\s+/g, " ").trim().slice(-500);
  } catch (error) { row.said = String(error?.message ?? error).split("\n")[0].slice(0, 300); }
  return row;
}

/** One first build: what it took, how it ended, and how long each typed mark took to show meanwhile. */
async function build(version, round) {
  const row = { browser: BROWSER, version: version.name, commit: version.commit.slice(0, 8), round, counted: COUNTED, outcome: "not started", waitedMs: null, jobMs: null, earlierBuilds: null, otherBuilds: null, proved: null, checkAfter: null, peakMB: null, unread: 0, browserClosed: true, typed: [], notShown: 0, lost: [], said: [] };
  const say = (text) => { if (row.said.length < 6) row.said.push(String(text).slice(0, 300)); };
  // An empty profile in a folder of its own, as a first visit has; a private window would keep its storage in memory.
  const profile = await mkdtemp(join(tmpdir(), "first-builds-profile-"));
  let context = null, crashed = false, reading = true, edited = null;
  const memory = (async () => { while (reading) { const now = await memoryNow().catch(() => null); if (now && now.MB > (row.peakMB ?? 0)) { row.peakMB = now.MB; row.unread = now.unread; } await new Promise((done) => setTimeout(done, 1000)); } })();
  try {
    context = await playwright[BROWSER].launchPersistentContext(profile, { timeout: 60_000, viewport: { width: 1280, height: 860 }, ...(BROWSER === "chromium" ? { args: ["--site-per-process"] } : {}) });
    const page = context.pages()[0] ?? await within(context.newPage(), 30_000, "a new page");
    page.on("crash", () => { crashed = true; });
    page.on("pageerror", (error) => say(error?.message ?? error));
    await page.route(`${SOURCE}*`, async (route) => {
      const hex = /([0-9a-f]{64})$/.exec(route.request().url())?.[1];
      try { await route.fulfill({ status: 200, headers: { "access-control-allow-origin": "*", "content-type": "application/octet-stream" }, body: await readFile(new URL(`kappa/${hex}`, MIRROR)) }); }
      catch { await route.fulfill({ status: 404, body: "" }); }
    });
    await page.goto(`${version.site.url}space.html#app=${version.app}&holo=${encodeURIComponent(`${version.site.url}fixtures/template.proof.holo`)}&ide=${pins[1].label}&source=${ide.url}real/`);
    await page.waitForFunction(() => window.holospace?.ready === true || window.holospace?.error, null, { timeout: 90_000 });
    await within(page.evaluate(() => window.holospace.edit()), 60_000, "opening the editor");
    let frame = null;
    for (let i = 0; i < 300 && !frame; i += 1) { frame = page.frames().find((f) => f.url().includes("/edit/ide/")) ?? null; if (!frame) await page.waitForTimeout(100); }
    if (!frame) throw new Error("the editor's frame did not open");
    await frame.waitForFunction(() => window.prismModel?.ready === true, null, { timeout: 180_000 });
    const lines = frame.locator(".monaco-editor .view-lines").first();
    await lines.click({ timeout: 30_000 });
    await within(page.keyboard.press("Control+Home"), 30_000, "the keyboard");
    // The interface project beside the open app, written as files are, and not built before now.
    await within(page.evaluate(async (files) => {
      const { workspace } = window.holospace.terminal;
      for (const [path, body] of files) await workspace.writeFile(path, Uint8Array.from(atob(body), (c) => c.charCodeAt(0)));
    }, version.files), 30_000, "writing the interface project");

    row.earlierBuilds = await within(page.evaluate(() => window.holospace.prepared.filter((p) => p.dir === "interface").length), 30_000, "the page");
    row.outcome = "started";
    let ended = false;
    const startedAt = performance.now();
    // What the editor draws (text), what it holds (held: a key that arrived and was not drawn is only there), and who
    // has the keyboard, for a mark that was not shown. It stays a miss whatever this says.
    const editorNow = () => within(frame.evaluate(() => ({ text: (document.querySelector(".monaco-editor .view-lines")?.textContent ?? "").slice(0, 900), held: globalThis.monaco?.editor?.getModels?.().map((m) => m.getValue()).find((v) => /q\d+x\d+z/.test(v))?.slice(0, 900) ?? "not readable here", hasFocus: document.hasFocus(), active: `${document.activeElement?.tagName ?? "none"}.${String(document.activeElement?.className ?? "").slice(0, 60)}` })), 5000, "the editor").catch((error) => ({ text: null, held: "not readable here", hasFocus: null, active: error.message }));
    const work = within(page.evaluate(async () => {
      // Not awaited: the page goes on to any other build that waits, and answers only after that one too.
      const asked = performance.now(), before = new Set(window.holospace.prepared), others = new Set();
      window.holospace.prepare("interface").catch(() => {});
      for (;;) {
        for (const p of window.holospace.prepared) {
          if (before.has(p)) continue;
          if (p.dir === "interface") return { code: p.code, jobMs: p.ms, waitedMs: Math.round(performance.now() - asked), otherBuilds: others.size };
          others.add(p);
        }
        await new Promise((done) => setTimeout(done, 20));
      }
    }), CAP_MS, "the build").finally(() => { ended = true; });
    work.catch(() => {});
    // A new mark each second, typed by the keyboard, timed from the key press until the editor draws it.
    for (let n = 0; !ended && !crashed; n += 1) {
      const mark = `q${round}x${n}z`, typedAt = performance.now();
      try {
        await within(page.keyboard.type(mark), TYPED_MS, "the keyboard");
        await frame.waitForFunction((text) => document.querySelector(".monaco-editor .view-lines")?.textContent.includes(text), mark, { polling: 20, timeout: TYPED_MS });
        row.typed.push(Math.round(performance.now() - typedAt));
      } catch (error) {
        row.notShown += 1;
        say(error?.message ?? error);
        // Its number, when it was typed, and the editor then; whether it showed up later is read once the build ends.
        row.lost.push({ n, mark, typedAtMs: Math.round(typedAt - startedAt), ...(await editorNow()) });
      }
      await new Promise((done) => setTimeout(done, Math.max(0, 1000 - (performance.now() - typedAt))));
    }
    const answer = await work.finally(() => { reading = false; });
    if (row.lost.length) { const last = await editorNow(); for (const one of row.lost) { one.shownLater = last.text === null ? null : last.text.includes(one.mark); one.heldLater = last.held === "not readable here" ? null : last.held.includes(one.mark); } }
    row.jobMs = answer.jobMs;
    row.waitedMs = answer.waitedMs;
    row.otherBuilds = answer.otherBuilds;
    row.outcome = answer.code === 0 ? "built" : `ended with ${answer.code}`;
    {
      // The page's check, asked only for its words: how many theorems were proved, or why not. Its time is not kept.
      const words = await within(page.evaluate(async () => { const t = window.holospace.terminal; await t.open(); t.type("cd interface && check\r"); await t.idle(); return t.screen().join(""); }), CAP_MS, "the check").catch((error) => error.message);
      // The screen's rows are joined with nothing, since a long line wraps; a space may be lost where it did.
      const count = /(\d+)\s*of\s*(\d+)\s*theorems\s*proved/.exec(words);
      row.proved = count ? `${count[1]} of ${count[2]}` : null;
      row.checkAfter = words.replace(/\s+/g, " ").trim().slice(-400);
    }
    // Everything the terms judge is in the row by now; what follows changes none of it.
    if (COUNTED && round === ROUNDS && answer.code === 0) edited = await edits(page, version);
  } catch (error) {
    row.outcome = crashed ? "the page crashed" : `stopped after "${row.outcome}": ${String(error?.message ?? error).split("\n")[0].slice(0, 240)}`;
  } finally {
    reading = false;
    await memory;
    await within(Promise.resolve(context?.close()), 20_000, "closing the browser").catch(() => { row.browserClosed = false; });
    await rm(profile, { recursive: true, force: true }).catch(() => {});
  }
  row.peakMB ??= "not measured";
  row.typing = { tries: row.typed.length + row.notShown, longestMs: row.typed.length ? Math.max(...row.typed) : null, notShown: row.notShown };
  row.typing.passes = row.typing.tries >= 3 && row.notShown === 0 && row.typing.longestMs <= TYPED_PASS_MS;
  const [proved, all] = (row.proved ?? "0 of 1").split(" of ");
  row.passes = row.outcome === "built" && row.waitedMs <= PASS_MS && proved === all && row.earlierBuilds === 0 && row.typing.passes;
  console.log(`BUILD ${JSON.stringify(row)}`);
  if (COUNTED && round === ROUNDS) console.log(`EDIT ${JSON.stringify(edited ?? { browser: BROWSER, version: version.name, said: "not measured: the build before it did not end well" })}`);
  return row;
}

const rows = [];
for (let round = 1; round <= ROUNDS; round += 1) for (const version of !COUNTED ? [head] : VERSIONS.map((_, i) => VERSIONS[(i + round - 1) % VERSIONS.length])) rows.push(await build(version, round));
for (const { name } of COUNTED ? VERSIONS : [head]) {
  const own = rows.filter((r) => r.version === name), times = own.filter((r) => r.outcome === "built").map((r) => r.waitedMs).sort((a, b) => a - b);
  console.log(`# ${BROWSER} ${name}: ${own.filter((r) => r.passes).length} of ${own.length} pass, ${times.length} built; waited ms ${times.join(", ") || "none"}; longest wait for a typed mark ${Math.max(0, ...own.map((r) => r.typing.longestMs ?? 0))} ms; marks not shown ${own.reduce((sum, r) => sum + r.notShown, 0)}`);
}
for (const version of VERSIONS) version.site.close();
ide.close();
await rm(scratch, { recursive: true, force: true });
// The warm-up stops the job only when the script itself is broken (term 3). The counted ones are read by people, not judged here.
process.exit(!COUNTED && rows.some((r) => r.earlierBuilds === null || (r.outcome === "built" && r.proved === null)) ? 1 : 0);
