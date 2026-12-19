// Checks the carried parts. With no argument: every carried file has the SHA-256 that carried-files.json records, and
// no file is extra or missing. With checkouts: every carried file that has a source file is byte-equal to it, and each
// checkout is at the recorded commit.
//   node hosts/web/messenger/check-carried.mjs
//   node hosts/web/messenger/check-carried.mjs --engine <uor-comms checkout> --runtime <holo-messenger checkout> [--runtime-tarball <prism-code-0.11.14.tgz>]
//   node hosts/web/messenger/check-carried.mjs --write     (rewrites carried-files.json from what is here)
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFile, readdir, writeFile } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const arg = (name) => { const i = process.argv.indexOf(name); return i < 0 ? null : process.argv[i + 1]; };
const sha = (b) => createHash("sha256").update(b).digest("hex");
const walk = async (dir) => (await Promise.all((await readdir(dir, { withFileTypes: true })).map((e) => e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]))).flat();
const listed = async (part) => Object.fromEntries(await Promise.all((await walk(join(here, part))).sort().map(async (f) => [relative(here, f).split("\\").join("/"), sha(await readFile(f))])));
const kept = JSON.parse(await readFile(join(here, "carried.json"), "utf8"));
const PARTS = { engine: { commit: kept.engine.commit, under: "host" } };
const now = { engine: await listed("engine"), "worker-runtime": await listed("worker-runtime"), carried: await listed("carried") };

if (process.argv.includes("--write")) {
  await writeFile(join(here, "carried-files.json"), JSON.stringify({ engine: { repository: kept.engine.repository, commit: PARTS.engine.commit, files: now.engine }, "worker-runtime": { package: "prism-code", version: kept.runtime.version, npm: kept.runtime.npm, files: now["worker-runtime"] },
    carried: { repository: kept.source.repository, commit: kept.source.commit, clientLinesEdited: Number(arg("--edited") ?? 0), files: now.carried } }, null, 2) + "\n");
  console.log("written", Object.keys(now.engine).length, Object.keys(now["worker-runtime"]).length);
  process.exit(0);
}

const want = JSON.parse(await readFile(join(here, "carried-files.json"), "utf8"));
const faults = [];
for (const part of [...Object.keys(PARTS), "worker-runtime", "carried"]) {
  const a = want[part].files, b = now[part];
  for (const f of new Set([...Object.keys(a), ...Object.keys(b)])) if (a[f] !== b[f]) faults.push(`${f}: ${!a[f] ? "not recorded" : !b[f] ? "missing" : "differs from its record"}`);
}
// The engine's own manifest names a BLAKE3 for each of its files, the room kernel archive among them: checked with the carried hash.
const { blake3Hex } = await import(new URL("./worker-runtime/blake3.mjs", import.meta.url).href);
const top0 = join(here, "engine", kept.engine.version), manifest = JSON.parse(await readFile(join(top0, "manifest.json"), "utf8"));
if (manifest.version !== kept.engine.version || manifest.commit !== kept.engine.commit) faults.push("model/compute/engine/manifest.json: names another version or commit than carried.json");
for (const [name, hash] of Object.entries(manifest.files)) { let b = null; try { b = await readFile(join(top0, name)); } catch { /* reported below */ }
  if (!b || blake3Hex(new Uint8Array(b)) !== hash) faults.push(`model/compute/engine/${name}: ${b ? "differs from" : "is missing against"} the engine's manifest`); }
// Only loadArchive refuses an altered archive in this runtime; parseArchive and resolveArchive record the failure and go on.
// So neither may be named anywhere in the engine or in the page, assembled or carried: every archive must go through load or loadArchive.
for (const f of [...(await walk(top0)).filter((x) => /\.m?js$/.test(x) && !/[\/]vendor[\/]/.test(x)), join(here, "view", "messenger.js"), join(here, "carried", "client.html"), join(here, "assemble.mjs")]) {
  let text; try { text = await readFile(f, "utf8"); } catch { continue; }
  if (/(parseArchive|resolveArchive)/.test(text)) faults.push(`${relative(here, f).split("\\").join("/")}: names parseArchive or resolveArchive; an altered archive could be used`);
}
// The page asks the window frame for its Search with one fixed message and nothing else in it: no text from a message or
// a search ever goes with it. The assembled page must hold exactly this one "palette" post, as a literal.
{ let page = ""; try { page = await readFile(join(here, "view", "messenger.js"), "utf8"); } catch {}
  const fixed = '__toFrame({ hologramFrame: 1, type: "palette" })', any = page.match(/["']palette["']/g) || [];
  if (page && (page.split(fixed).length !== 2 || any.length !== 1)) faults.push("view/messenger.js: the palette post is not the one fixed message, or is sent from more than one place"); }
// One door: the page's scripts may name a way to turn a string into elements only inside the one marked block, which hands
// every string to the sanitiser. Outside it, the page's code uses its own pageMarkup and addPageMarkup, which go through it.
{ const sinks = /innerHTML|outerHTML|insertAdjacentHTML|createContextualFragment|DOMParser|HTMLUnsafe|srcdoc|document\.write/g;
  let page = "", theme = ""; try { page = await readFile(join(here, "view", "messenger.js"), "utf8"); theme = await readFile(join(here, "view", "messenger-theme.js"), "utf8"); } catch {}
  if (page) { const b = page.split("// ONE DOOR BEGIN"), e = page.split("// ONE DOOR END");
    if (b.length !== 2 || e.length !== 2 || page.indexOf("// ONE DOOR END") < page.indexOf("// ONE DOOR BEGIN")) faults.push("view/messenger.js: the one door is not marked exactly once");
    else { const out = (b[0] + e[1]).match(sinks) || [], th = theme.match(sinks) || [];
      if (out.length) faults.push("view/messenger.js: names a way to turn a string into elements outside the one door: " + [...new Set(out)].join(", "));
      if (th.length) faults.push("view/messenger-theme.js: names a way to turn a string into elements: " + [...new Set(th)].join(", ")); } } }
// Talking to the window frame, both paths, run on the prefix the page actually carries (up to the one door).
{ let page = ""; try { page = await readFile(join(here, "view", "messenger.js"), "utf8"); } catch {}
  const head = page.slice(0, Math.max(0, page.indexOf("// ONE DOOR BEGIN")));
  if (page && !head.includes("function __fromFrame")) faults.push("view/messenger.js: the frame rule is not in the page's prefix");
  else if (page) { const { runInNewContext } = await import("node:vm");
    const run = (protocol, origin, ancestor) => { const parent = { sent: [], postMessage(m, t) { this.sent.push(t); } }, other = { postMessage() {} };
      const ctx = { location: { protocol, ancestorOrigins: ancestor ? [ancestor] : [] }, self: { origin }, parent, window: {} };
      runInNewContext(head.slice(0, head.indexOf("function __toFrame")) + head.slice(head.indexOf("function __toFrame")).split("\n")[0], ctx);
      return { ok: (src, o) => ctx.__fromFrame({ source: src === "parent" ? parent : other, origin: o }), send: () => { ctx.__toFrame({ hologramFrame: 1, type: "palette" }); return parent.sent; } }; };
    const t = [];
    const real = run("http:", "http://hologram.page.x.localhost", "http://hologram.localhost");
    t.push(["real origins: parent at a listed origin is heard", real.ok("parent", "http://hologram.localhost") === true]);
    t.push(["real origins: another window at a listed origin is refused", real.ok("other", "http://hologram.localhost") === false]);
    t.push(["real origins: parent at an unlisted origin is refused", real.ok("parent", "http://evil.localhost") === false]);
    t.push(["real origins: a \"null\" origin is refused", real.ok("parent", "null") === false]);
    t.push(["real origins: posts name exact origins only", real.send().every((o) => o !== "*")]);
    const nul = run("hologram:", "null", "null");
    t.push(["null origins: parent is heard though its origin reads null", nul.ok("parent", "null") === true]);
    t.push(["null origins: another window is refused", nul.ok("other", "null") === false]);
    t.push(["null origins: a post goes to the parent only, with \"*\"", JSON.stringify(nul.send()) === '["*"]']);
    const dev = run("http:", "null", "null");
    t.push(["outside the app's scheme a \"null\" origin is refused", dev.ok("parent", "null") === false]);
    for (const [name, pass] of t) if (!pass) faults.push("frame rule: " + name); } }
// The carried sanitiser is the file carried.json pins, and the assembled page loads that same file before its own script.
{ const pin = kept.sanitiser && kept.sanitiser.sha256; let b = null, v = null; try { b = await readFile(join(here, "dompurify", "purify.min.js")); } catch {} try { v = await readFile(join(here, "view", "purify.min.js")); } catch {}
  if (!pin || !b || sha(b) !== pin) faults.push("dompurify/purify.min.js: missing, or not the sanitiser release carried.json pins");
  if (v && sha(v) !== pin) faults.push("view/purify.min.js: not the pinned sanitiser");
  let html = ""; try { html = await readFile(join(here, "view", "index.html"), "utf8"); } catch {}
  if (html && !html.includes('<script src="purify.min.js"></script><script src="messenger.js"></script>')) faults.push("view/index.html: the sanitiser is not loaded right before the page's own script"); }
// The rules archive is the one carried.json pins (SHA-256 of the file; not a BLAKE3 label).
if (sha(await readFile(join(here, "app.holo"))) !== kept.rules.sha256) faults.push("app.holo: not the rules archive carried.json pins");
const checkouts = { engine: arg("--engine"), "worker-runtime": arg("--runtime") };
const compared = {};
for (const part of Object.keys(PARTS)) {
  const root = checkouts[part]; if (!root) continue;
  const head = execFileSync("git", ["-C", root, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  if (head !== PARTS[part].commit) faults.push(`${part}: the checkout is at ${head.slice(0, 7)}, the record says ${PARTS[part].commit.slice(0, 7)}`);
  const top = part === "engine" ? join(here, part, kept.engine.version) : join(here, part);
  let equal = 0; const none = [];
  for (const f of await walk(top)) {
    const rel = relative(top, f); let source;
    try { source = await readFile(join(root, PARTS[part].under, rel)); } catch { none.push(rel.split("\\").join("/")); continue; }
    if (Buffer.compare(source, await readFile(f)) === 0) equal += 1; else faults.push(`${part}/${rel}: differs from its source at ${PARTS[part].commit.slice(0, 7)}`);
  }
  compared[part] = { equal, withoutASourceFile: none };
}
// The runtime against the npm package it came from, unpacked (its package/ folder): same version, and every carried file
// but the receipt byte-equal to package/src/<same path>; the receipt names those files and their SHA-256.
if (want["worker-runtime"].version !== kept.runtime.version) faults.push("worker-runtime: the record's version is not carried.json's");
{ const r = JSON.parse(await readFile(join(here, "worker-runtime", "packaging.json"), "utf8"));
  if (r.version !== kept.runtime.version || r.npm !== kept.runtime.npm) faults.push("worker-runtime/packaging.json: another version than carried.json");
  for (const f of r.files) if (now["worker-runtime"]["worker-runtime/" + f.path] !== f.output_sha256) faults.push(`worker-runtime/${f.path}: not as its receipt says`);
  if (r.files.length !== Object.keys(now["worker-runtime"]).length - 1) faults.push("worker-runtime: a file the receipt does not name"); }
// Given the published tarball (--runtime-tarball prism-code-<version>.tgz, as the registry serves it): its SHA-512 must be
// the npm integrity carried.json pins, and every carried runtime file but the receipt byte-equal to package/src/<same path>
// inside it. Read here with no tool but zlib: a tar is 512-byte headers, each followed by its file rounded up to 512.
if (arg("--runtime-tarball")) { const tgz = await readFile(arg("--runtime-tarball"));
  const integrity = "sha512-" + createHash("sha512").update(tgz).digest("base64");
  if (integrity !== kept.runtime.npm) faults.push(`worker-runtime: the tarball's integrity is ${integrity.slice(0, 22)}..., carried.json pins ${kept.runtime.npm.slice(0, 22)}...`);
  else { const { gunzipSync } = await import("node:zlib"), tar = gunzipSync(tgz), files = new Map(), str = (a, b) => tar.subarray(a, b).toString("latin1").replace(/\0.*$/s, "");
    for (let o = 0; o + 512 <= tar.length;) { const name = str(o, o + 100); if (!name) break;
      const prefix = str(o + 345, o + 500), size = parseInt(str(o + 124, o + 136).trim() || "0", 8), type = str(o + 156, o + 157);
      if (type === "0" || type === "") files.set((prefix ? prefix + "/" : "") + name, tar.subarray(o + 512, o + 512 + size));
      o += 512 + Math.ceil(size / 512) * 512; }
    const p = JSON.parse(Buffer.from(files.get("package/package.json") || "{}").toString("utf8"));
    if (p.name !== "prism-code" || p.version !== kept.runtime.version) faults.push(`worker-runtime: the tarball is ${p.name} ${p.version}, the record says prism-code ${kept.runtime.version}`);
    let equal = 0; const none = [];
    for (const f of await walk(join(here, "worker-runtime"))) { const rel = relative(join(here, "worker-runtime"), f).split("\\").join("/");
      if (rel === "packaging.json") { none.push(rel); continue; }
      const source = files.get("package/src/" + rel); if (!source) { faults.push(`worker-runtime/${rel}: the tarball has no such file`); continue; }
      if (Buffer.compare(Buffer.from(source), await readFile(f)) === 0) equal += 1; else faults.push(`worker-runtime/${rel}: differs from the tarball`); }
    compared["worker-runtime"] = { equal, withoutASourceFile: none, integrity: "matches carried.json" }; } }
// The carried client page against its source: the same number of lines, and exactly the recorded number of lines differ.
// The emoji graphics against theirs: byte-equal.
if (checkouts["worker-runtime"]) { const root = checkouts["worker-runtime"];
  const a = (await readFile(join(root, "client", "index.html"), "utf8")).split("\n"), b = (await readFile(join(here, "carried", "client.html"), "utf8")).split("\n");
  const differ = a.length === b.length ? a.filter((l, i) => l !== b[i]).length : -1;
  if (differ !== want.carried.clientLinesEdited) faults.push(`carried/client.html: ${differ < 0 ? "another number of lines than" : differ + " lines differ from"} its source; the record says ${want.carried.clientLinesEdited}`);
  let equal = 0; for (const f of await walk(join(here, "carried", "emoji"))) { const rel = relative(join(here, "carried", "emoji"), f); let source = null;
    try { source = await readFile(join(root, "client", "emoji", rel)); } catch { /* reported next */ }
    if (source && Buffer.compare(source, await readFile(f)) === 0) equal += 1; else faults.push(`carried/emoji/${rel.split("\\").join("/")}: differs from its source or has none`); }
  compared.carried = { clientLinesDiffering: differ, emojiFilesEqual: equal }; }
// Search: the proved rule the page reads. The carried holo has the BLAKE3 carried.json pins, the runtime verifies it,
// and its answers to the 32 cases equal Messenger's keep as the model in search-rule/src/App.lex.tex defines it
// (transcribed here). The page holds no other copy of the rule: search-typed.js must not decide without the table.
{ const pin = kept.searchRule && kept.searchRule.blake3, h = new Uint8Array(await readFile(join(here, "search-rule", "search-rule.holo")));
  if (!pin || blake3Hex(h) !== pin) faults.push("search-rule/search-rule.holo: not the search rule carried.json pins");
  else { const { loadArchive } = await import(new URL("./worker-runtime/index.mjs", import.meta.url).href); const app = await loadArchive(h);
    if (!app.identities || !app.identities.verified) faults.push("search-rule/search-rule.holo: does not verify");
    const keep = (k) => { const b = [0, 1, 2, 3, 4].map((i) => (k >> i) & 1); return b[0] && b[1] && b[2] && b[3] && !b[4] ? "1" : "0"; };
    let bad = 0; for (let k = 0; k < 32; k++) if (new TextDecoder().decode(await app.dispatch(new Uint8Array(k + 1).fill(46))) !== keep(k)) bad += 1;
    if (bad) faults.push(`search-rule: the holo answers otherwise than the model's keep in ${bad} of 32 cases`); }
  const js = await readFile(join(here, "search-typed.js"), "utf8");
  if (!js.includes('const SQ_HOLO = "SEARCH_RULE_BLAKE3";') || /SQRULE|inTime && byWho/.test(js)) faults.push("search-typed.js: decides without the proved rule's table");
  let v = ""; try { v = await readFile(join(here, "view", "messenger.js"), "utf8"); } catch {}
  if (v && !v.includes('const SQ_HOLO = "' + pin + '";')) faults.push("view/messenger.js: the search rule's pin is not carried.json's"); }
console.log(JSON.stringify({ byTheEnginesManifest: Object.keys(manifest.files).length, recorded: { engine: Object.keys(want.engine.files).length, "worker-runtime": Object.keys(want["worker-runtime"].files).length, carried: Object.keys(want.carried.files).length }, compared, faults }, null, 2));
process.exit(faults.length ? 1 : 0);
