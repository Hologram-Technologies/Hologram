// A repository's files at one commit, read by a page or by Node with nothing in between, and held to git's own names.
// Same route as the Hologram app's hosts/web/github.mjs (read, not copied): api.github.com names the commit and lists its
// tree (both answer any origin), raw.githubusercontent.com serves each file at that commit (answers any origin).
// git's own transport and codeload.github.com cannot be read from a page (headers checked 2026-12-08, RESULTS.md).
//
// What is checked here, before anything is used:
//   1. every file's bytes hash to the git blob id the tree names (SHA-1 of "blob <size>\0" + bytes);
//   2. every folder's tree object, rebuilt from its entries, hashes to the tree id its parent names, up to the root
//      tree id. So the root tree id alone fixes every byte, the way git means it.
// Not checked: that the commit id names that root tree. That binding is GitHub's answer over TLS (the commit object
// cannot be rebuilt exactly from the API's fields: it drops the time zone).
// Then every file is named again by BLAKE3 (its κ address) and the list of them is one piece, the manifest.
import { kappa } from "./lib/blake3.mjs";

export const API = "https://api.github.com", RAW = "https://raw.githubusercontent.com";
export const LIMITS = Object.freeze({ files: 5000, bytes: 64 * 1024 * 1024 });
const enc = new TextEncoder(), NAME = /^[A-Za-z0-9_.-]{1,100}$/, HEX40 = /^[0-9a-f]{40}$/;
const refuse = (code, message) => { throw Object.assign(new Error(message), { code }); };
const hex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
const unhex = (text) => Uint8Array.from(text.match(/../g), (h) => parseInt(h, 16));
const join = (parts) => { const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out; };
const sha1 = async (bytes) => hex(new Uint8Array(await crypto.subtle.digest("SHA-1", bytes)));
export const gitId = (type, body) => sha1(join([enc.encode(`${type} ${body.length}\0`), body]));

/** "owner/repo", "owner/repo@ref", "owner/repo#ref", or a github.com address (with /tree/<ref>). */
export function parseAddress(source) {
  let text = String(source).trim(), ref = null;
  const mark = Math.max(text.lastIndexOf("#"), text.lastIndexOf("@"));
  if (mark > 0 && !text.startsWith("git@")) { ref = text.slice(mark + 1) || null; text = text.slice(0, mark); }
  text = text.replace(/^(?:https?:\/\/)?(?:www\.)?github\.com\//i, "");
  const [owner, rawRepo, kind, at] = text.split("/").filter(Boolean);
  const repo = (rawRepo ?? "").replace(/\.git$/, "");
  if (!NAME.test(owner ?? "") || !NAME.test(repo) || owner.startsWith(".") || repo.startsWith(".")) refuse("address", `${source} names no repository (owner/repo)`);
  if (kind === "tree" && at) ref ??= decodeURIComponent(at);
  return { owner, repo, ref };
}

// git orders a tree's entries by name bytes, a folder's name taken with "/" after it.
const order = (a, b) => { const x = enc.encode(a.type === "tree" ? `${a.name}/` : a.name), y = enc.encode(b.type === "tree" ? `${b.name}/` : b.name); for (let i = 0; i < Math.min(x.length, y.length); i++) if (x[i] !== y[i]) return x[i] - y[i]; return x.length - y.length; };

/**
 * Reads and checks. Gives { owner, repo, ref, commit, tree, files: [{ path, mode, bytes, git, kappa, size }],
 * skipped, manifest (record), manifestBytes, manifestKappa, calls, ms: { resolve, tree, fetch, git, kappa } }.
 * `spoil(path, bytes)` is for tests: it may change a file's bytes after the fetch.
 */
export async function readRepository(address, { fetch: f = globalThis.fetch.bind(globalThis), concurrency = 12, spoil = null, limits = LIMITS } = {}) {
  const where = parseAddress(address), ms = {}, repoUrl = `${API}/repos/${where.owner}/${where.repo}`;
  let calls = 0;
  const get = async (url, accept) => {
    calls++;
    const answer = await f(url, { headers: { accept }, credentials: "omit", referrerPolicy: "no-referrer" });
    if (answer.status === 404) refuse("notfound", `${where.owner}/${where.repo}: GitHub answered 404 (no such public repository or ref)`);
    if (answer.status === 403 || answer.status === 429) refuse("limited", `GitHub answered ${answer.status}: the hourly limit for this network address (60 without a sign-in) is used up`);
    if (!answer.ok) refuse("http", `GitHub answered ${answer.status}`);
    return answer;
  };
  let t = performance.now();
  // One answer names the commit and its root tree. "HEAD" is the default branch, so no call is spent asking its name.
  const named = await (await get(`${repoUrl}/commits/${encodeURIComponent(where.ref ?? "HEAD")}`, "application/vnd.github+json")).json();
  const commit = named.sha, namedTree = named.commit?.tree?.sha;
  if (!HEX40.test(commit ?? "") || !HEX40.test(namedTree ?? "")) refuse("http", "GitHub named no commit");
  ms.resolve = performance.now() - t; t = performance.now();
  const listing = await (await get(`${repoUrl}/git/trees/${commit}?recursive=1`, "application/vnd.github+json")).json();
  if (listing.truncated) refuse("large", "the repository has more entries than GitHub lists in one answer; a folder-by-folder walk is not built here");
  ms.tree = performance.now() - t; t = performance.now();
  const blobs = listing.tree.filter((e) => e.type === "blob");
  if (blobs.length > limits.files) refuse("large", `${blobs.length} files is over the limit of ${limits.files}`);
  if (blobs.reduce((a, e) => a + (e.size ?? 0), 0) > limits.bytes) refuse("large", "the files are over the size limit");
  // Files, several at a time, each at the commit.
  const files = new Array(blobs.length); let next = 0, fetched = 0;
  const worker = async () => { for (;;) { const i = next++; if (i >= blobs.length) return; const e = blobs[i];
    const url = `${RAW}/${where.owner}/${where.repo}/${commit}/${e.path.split("/").map(encodeURIComponent).join("/")}`;
    const answer = await f(url, { credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store" });
    if (!answer.ok) refuse("http", `${e.path}: the file host answered ${answer.status}`);
    let bytes = new Uint8Array(await answer.arrayBuffer()); if (spoil) bytes = spoil(e.path, bytes) ?? bytes;
    fetched += bytes.length; files[i] = { path: e.path, mode: e.mode, bytes, named: e.sha }; } };
  await Promise.all(Array.from({ length: Math.min(concurrency, blobs.length) }, worker));
  ms.fetch = performance.now() - t; t = performance.now();
  // 1. each file against its git blob id.
  for (const file of files) { file.git = await gitId("blob", file.bytes); if (file.git !== file.named) refuse("integrity", `${file.path}: the bytes do not have the git id the tree names; nothing was kept`); }
  // 2. each folder's tree object, rebuilt, up to the root.
  const folders = new Map([["", []]]);
  for (const e of listing.tree) { const cut = e.path.lastIndexOf("/"), parent = cut < 0 ? "" : e.path.slice(0, cut); if (!folders.has(parent)) folders.set(parent, []); folders.get(parent).push({ name: e.path.slice(cut + 1), path: e.path, mode: e.mode, type: e.type, sha: e.sha }); if (e.type === "tree" && !folders.has(e.path)) folders.set(e.path, []); }
  const treeId = async (path) => {
    const parts = [];
    for (const e of folders.get(path).sort(order)) {
      const id = e.type === "tree" ? await treeId(e.path) : e.sha;
      if (e.type === "tree" && id !== e.sha) refuse("integrity", `${e.path}/: the folder's entries do not have the tree id its parent names`);
      parts.push(enc.encode(`${e.mode.replace(/^0+/, "")} ${e.name}\0`), unhex(id));
    }
    return gitId("tree", join(parts));
  };
  const root = await treeId("");
  if (root !== namedTree) refuse("integrity", "the entries do not have the root tree id the commit names");
  ms.git = performance.now() - t; t = performance.now();
  // The κ address of each file, and the manifest: one piece that lists them. Its own address stands for the tree.
  for (const file of files) { file.kappa = kappa(file.bytes); file.size = file.bytes.length; }
  const skipped = listing.tree.filter((e) => e.type === "commit").map((e) => ({ path: e.path, reason: "a submodule, not followed" }));
  const manifest = { profile: "hologram/tree/1", git: root, files: files.map((x) => [x.path, x.kappa, x.size, x.mode]) };
  const manifestBytes = enc.encode(JSON.stringify(manifest)), manifestKappa = kappa(manifestBytes);
  ms.kappa = performance.now() - t;
  return { ...where, commit, tree: root, files, skipped, manifest, manifestBytes, manifestKappa, calls, fetchedBytes: fetched, ms };
}

/** Facts about the tree that the model's `kind` rule decides from. Reading them is fixed code; deciding is the model's. */
const BUNDLERS = new Set(["vite", "react-scripts", "@vue/cli-service", "webpack", "webpack-cli", "parcel", "parcel-bundler", "rollup", "esbuild", "@angular/cli", "snowpack", "preact-cli", "@craco/craco", "react-app-rewired", "@rsbuild/core", "gulp"]);
// Hosts the app's own source names as its data service: an https address in quotes whose host starts with "api." or
// whose path starts with /api, /v<digit>, /graphql or /rest. Read from the app's own script files only, at most four,
// in order of name. Reading is fixed code; whether a kind may reach them is the model's.
const DATA = /["'`]https:\/\/([a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?)(\/[^"'`\s$]*)?["'`$]/gi;
export function dataHosts(files) {
  const out = new Set(), dec = new TextDecoder();
  for (const x of files) {
    if (!/\.(m?js|jsx|tsx?|vue|svelte)$/i.test(x.path) || /\.min\.js$/i.test(x.path) || x.bytes.length > 400000) continue;
    if (x.path.split("/").slice(0, -1).some((part) => SKIP.has(part) || part === "dist" || part === "build")) continue;
    for (const hit of dec.decode(x.bytes).matchAll(DATA)) { const host = hit[1].toLowerCase(), path = hit[2] ?? ""; if (!host.includes(".") || /^[0-9.]+$/.test(host)) continue; if (host.startsWith("api.") || /^\/(api|v\d+|graphql|rest)([\/?]|$)/i.test(path)) out.add(host); }
  }
  return [...out].sort().slice(0, 4);
}
// A create-react-app build script: `react-scripts build`, alone or after `cross-env NAME=value ...`. Gives the variables it
// sets (possibly none), or null for any other script. Names are upper-case letters, digits and _; values have no space or quote.
export function craScript(script) {
  const words = String(script ?? "").trim().split(/[ 	]+/); if (words.slice(-2).join(" ") !== "react-scripts build") return null;
  const head = words.slice(0, -2); if (!head.length) return [];
  if (head[0] !== "cross-env" || head.length > 9) return null;
  const sets = head.slice(1); return sets.every((w) => /^[A-Z][A-Z0-9_]*=[A-Za-z0-9_./:-]*$/.test(w)) ? sets : null;
}
// The variables an app's own build script sets, for the builder to give the command the model names.
export function buildEnv(files) {
  const pack = files.find((x) => x.path === "package.json"); if (!pack) return [];
  try { return craScript(JSON.parse(new TextDecoder().decode(pack.bytes)).scripts?.build) ?? []; } catch { return []; }
}
export function facts(files, repo = "") {
  const at = new Map(files.map((x) => [x.path, x])), has = (p) => (at.has(p) ? 1 : 0), dec = new TextDecoder();
  let build = 0, serve = 0, server = 0, bundle = 0;
  if (at.has("package.json")) { try { const pack = JSON.parse(dec.decode(at.get("package.json").bytes)), scripts = pack.scripts ?? {}; build = scripts.build ? 1 : 0; serve = scripts.start || scripts.dev ? 1 : 0; const names = Object.keys({ ...pack.dependencies, ...pack.devDependencies }); server = names.some((name) => SERVERS.has(name)) ? 1 : 0; bundle = build && !server && names.some((name) => BUNDLERS.has(name)) ? 1 : 0;
    // 2: the build script is react-scripts' own and nothing else. Its launcher starts the real script as a child it waits for, which a tab cannot do, so the rules name the real script.
    if (bundle && names.includes("react-scripts") && craScript(scripts.build)) bundle = 2; } catch { /* not JSON: no scripts */ } }
  // The main language is one no rule runs: its own package file is at the root.
  const foreign = ["composer.json", "Gemfile", "pom.xml", "build.gradle", "build.gradle.kts", "pubspec.yaml", "mix.exs", "Package.swift"].some((p) => at.has(p)) || files.some((x) => !x.path.includes("/") && (x.path.endsWith(".csproj") || x.path.endsWith(".sln"))) ? 1 : 0;
  // A shell program: a file at the root, named for the repository or by custom, whose first bytes are "#!".
  const shellEntry = [repo, `${repo}.sh`, "run.sh", "main.sh", "start.sh"].find((p) => p && at.has(p) && at.get(p).bytes[0] === 35 && at.get(p).bytes[1] === 33) ?? null;
  const web = webEntry(files, at);
  return { reaches: dataHosts(files), sets: bundle === 2 ? buildEnv(files).flatMap((w) => [w.slice(0, w.indexOf("=")), w.slice(w.indexOf("=") + 1)]) : [], shell: shellEntry ? 1 : 0, shellEntry, entry: web.entry, entries: web.entries, server, foreign, compose: has("docker-compose.yml") | has("compose.yaml") | has("compose.yml") | has("docker-compose.yaml"), docker: has("Dockerfile"), package: has("package.json"), build, serve, bundle,
    cargo: has("Cargo.toml"), go: has("go.mod"), python: has("pyproject.toml") | has("requirements.txt") | has("setup.py"), make: has("Makefile") | has("CMakeLists.txt") | has("configure"), index: web.entry ? (web.entry === "index.html" ? 1 : 2) : 0 };
}

// Packages that make a program answer requests itself: an app that depends on one is not a page a tab can show alone.
const SERVERS = new Set(["express", "koa", "fastify", "hapi", "@hapi/hapi", "restify", "polka", "sails", "@nestjs/core", "next", "nuxt", "socket.io", "ws", "electron", "meteor-node-stubs", "apollo-server", "json-server"]);
// Where a web app's first page is. At the root it is index.html, as before. Otherwise it is looked for in folders,
// at most three deep, leaving out folders that hold tests, fixtures or other people's code. Folders that usually
// hold a finished page come first (dist, build, public ...), a source folder last. A page is taken only if every
// script and stylesheet it names by a local address is a file of the tree: a page that needs a build to get its
// scripts is not a page a tab can show. `entries` says how many such first pages the tree has in folders.
const SKIP = new Set(["node_modules", "bower_components", "test", "tests", "__tests__", "spec", "fixtures", "vendor", "third_party", ".github", "templates", "_project_starter_"]);
const FIRST = ["dist", "build", "public", "www", "site", "web", "demo", "demos", "example", "examples", "app", "docs", "src"];
const OUTSIDE = /^([a-z][a-z0-9+.-]*:|\/\/)/i;
function complete(html, path, at, root = false) {
  if (/%PUBLIC_URL%|<%[=-]?\s/.test(html)) return false;   // a template a build fills in
  let own = 0;
  for (const hit of html.matchAll(/<(script|link)\b[^>]*?\b(?:src|href)\s*=\s*["']([^"']+)["']/gi)) {
    const ref = hit[2].trim(), script = hit[1].toLowerCase() === "script"; if (!ref || OUTSIDE.test(ref) || (!script && !/\.css([?#]|$)/i.test(ref))) continue;
    if (script && /\.(jsx|tsx?|vue|svelte)([?#]|$)/i.test(ref)) return false;   // source a browser cannot run as it is
    let file; try { file = at.get(decodeURIComponent(new URL(ref, `http://x/${path}`).pathname.slice(1))); if (!root && !file) return false; } catch { return false; }
    // a script that imports a package by its bare name ("react") needs a build before a browser can run it
    if (script && file && file.bytes.length < 400000 && /(?:^|\n)\s*import\s[^\n;]*?["'](?![./]|https?:|data:|blob:)[^"'\n]+["']/.test(new TextDecoder().decode(file.bytes))) return false;
    own++;
  }
  return root || own > 0;   // a bare page in a folder, with no script or stylesheet of its own, is not taken for the app
}
function webEntry(files, at) {
  const dec = new TextDecoder();
  if (at.has("index.html") && complete(dec.decode(at.get("index.html").bytes), "index.html", at, true)) return { entry: "index.html", entries: 0 };   // at the root a bare page counts
  const rank = (p) => { const i = FIRST.indexOf(p.split("/")[0].toLowerCase()); return i < 0 ? FIRST.length - 1.5 : i; };
  const found = files.map((x) => x.path).filter((p) => /\/index\.html$/.test(p) && p.split("/").length <= 4 && !p.split("/").some((part) => SKIP.has(part.toLowerCase())))
    .sort((a, b) => rank(a) - rank(b) || a.split("/").length - b.split("/").length || (a < b ? -1 : 1));
  for (const path of found.slice(0, 40)) if (complete(dec.decode(at.get(path).bytes), path, at)) return { entry: path, entries: found.length };
  return { entry: null, entries: found.length };
}
