// GitHub import (github.mjs, @holospace/api's holospace.importGitHub). Against a GitHub made here, every case is
// exact and needs no network: the commit a ref names, the tree at it, each file held to its git blob id, a folder of
// a repository, executable files and links, submodules skipped, the store as a cache, and what must be refused
// refused before anything is written. With GITHUB_WITNESS=1, a real repository is imported from GitHub itself and
// held to `git clone` of the same commit, file for file.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { WebContainer } from "../api.mjs";
import { gitBlobId, parseSource, readRepository } from "../github.mjs";
import { memoryBacking, openStore } from "../store.mjs";
import { kernels } from "./helpers.mjs";

const enc = new TextEncoder();
const COMMIT = "0123456789abcdef0123456789abcdef01234567";

/** A GitHub of one repository, owner/app, branch main: { fetch, asked }. `tamper(path, bytes)` changes what raw serves. */
async function github(files, { tamper = (_p, b) => b, extra = [] } = {}) {
  const tree = [];
  const dirs = new Set();
  for (const [path, spec] of Object.entries(files)) {
    const { content, mode = "100644" } = typeof spec === "string" ? { content: spec } : spec;
    const bytes = enc.encode(content);
    tree.push({ path, mode, type: "blob", sha: await gitBlobId(bytes), size: bytes.length, bytes });
    const parts = path.split("/");
    for (let i = 1; i < parts.length; i += 1) dirs.add(parts.slice(0, i).join("/"));
  }
  for (const dir of dirs) tree.push({ path: dir, mode: "040000", type: "tree", sha: "f".repeat(40) });
  tree.push(...extra);
  const asked = [];
  const fetch = async (url, init) => {
    asked.push(url);
    const u = new URL(url);
    if (u.host === "api.test") {
      if (u.pathname === "/repos/owner/app") return Response.json({ default_branch: "main" });
      if (u.pathname === "/repos/owner/app/commits/main") return new Response(init.headers.accept === "application/vnd.github.sha" ? COMMIT : "{}");
      if (u.pathname === `/repos/owner/app/git/trees/${COMMIT}`) return Response.json({ sha: "t", tree: tree.map(({ bytes, ...e }) => e), truncated: false });
      return new Response("{}", { status: 404 });
    }
    const prefix = `/owner/app/${COMMIT}/`;
    if (u.host === "raw.test" && u.pathname.startsWith(prefix)) {
      const path = decodeURIComponent(u.pathname.slice(prefix.length));
      const entry = tree.find((e) => e.path === path && e.bytes);
      return entry ? new Response(tamper(path, entry.bytes)) : new Response("404", { status: 404 });
    }
    return new Response("", { status: 404 });
  };
  return { fetch, asked, api: "https://api.test", raw: "https://raw.test" };
}

const FILES = {
  "package.json": `{ "name": "app", "scripts": { "start": "node bin/run.js" } }`,
  "bin/run.js": { content: "#!/usr/bin/env node\nconsole.log('ran from github');\n", mode: "100755" },
  "src/a.js": "export const a = 1;\n",
  "src/link.js": { content: "a.js", mode: "120000" },
  "docs/readme.md": "# app\n",
};

test("a source as GitHub writes it", () => {
  assert.deepEqual(parseSource("owner/app"), { owner: "owner", repo: "app", ref: null, path: "" });
  assert.deepEqual(parseSource("https://github.com/owner/app.git#v1.2"), { owner: "owner", repo: "app", ref: "v1.2", path: "" });
  assert.deepEqual(parseSource("github.com/owner/app/tree/main/packages/ui"), { owner: "owner", repo: "app", ref: "main", path: "packages/ui" });
  assert.deepEqual(parseSource("git@github.com:owner/app.git"), { owner: "owner", repo: "app", ref: null, path: "" });
  for (const bad of ["owner", "owner/../x", "https://github.com/owner/app/issues/3", "own er/app"]) assert.throws(() => parseSource(bad), { code: "github.source" }, bad);
});

test("a file's git id, as git computes it", async () => {
  assert.equal(await gitBlobId(enc.encode("")), "e69de29bb2d1d6434b8b29ae775ad8c2e48c5391");
  assert.equal(await gitBlobId(enc.encode("hello\n")), "ce013625030ba8dba906f756967f9e9ca394464a");
});

test("@holospace/api: a repository imported at one commit, each file held to its git id, then run", async () => {
  const gh = await github(FILES, { extra: [{ path: "vendor/lib", mode: "160000", type: "commit", sha: "c".repeat(40) }] });
  const store = openStore(memoryBacking(new Map()), kernels);
  const c = await WebContainer.boot({ kernels, warm: false, github: gh, persist: { name: "gh", store } });
  try {
    const report = await c.holospace.importGitHub("https://github.com/owner/app");
    assert.deepEqual([report.ref, report.commit, report.files, report.fetched, report.fromStore], ["main", COMMIT, 5, 5, 0]);
    assert.deepEqual(report.skipped, [{ path: "vendor/lib", reason: "a submodule: not followed" }]);
    assert.equal(await c.fs.readFile("src/a.js", "utf-8"), "export const a = 1;\n");
    assert.equal(c.holospace.vfs.fs.readlink(`${c.workdir}/src/link.js`), "a.js", "a link is a link");
    assert.equal(c.holospace.vfs.fs.stat(`${c.workdir}/bin/run.js`).mode & 0o111, 0o111, "an executable file stays one");
    assert.equal(gh.asked.filter((u) => u.startsWith("https://api.test")).length, 3, "three API calls: the repository, its commit, its tree");
    // What was imported runs.
    const p = await c.spawn("npm", ["start"]);
    let out = ""; await p.output.pipeTo(new WritableStream({ write(d) { out += d; } }));
    assert.equal(await p.exit, 0, out);
    assert.match(out, /ran from github/);
    // Again, into a folder, from a ref and a folder of it: every file from the store, nothing fetched from raw.
    gh.asked.length = 0;
    const again = await c.holospace.importGitHub("owner/app", { ref: "main", path: "src", into: "copy" });
    assert.deepEqual([again.files, again.fetched, again.fromStore], [2, 0, 2]);
    assert.deepEqual((await c.fs.readdir("copy")).sort(), ["a.js", "link.js"]);
    assert.ok(!gh.asked.some((u) => u.startsWith("https://raw.test")));
    assert.equal(gh.asked.length, 2, "with a ref named: its commit and its tree");
  } finally { c.teardown(); }
});

test("nothing is taken on GitHub's word: a file that is not its git id, a path the tree word refuses, a folder that is not there", async () => {
  const c = await WebContainer.boot({ kernels, warm: false, github: await github(FILES, { tamper: (path, bytes) => (path === "src/a.js" ? enc.encode("export const a = 2;\n") : bytes) }) });
  try {
    await assert.rejects(c.holospace.importGitHub("owner/app"), { code: "github.integrity" });
    assert.deepEqual(await c.fs.readdir("."), [], "nothing written");
  } finally { c.teardown(); }
  const escaping = await WebContainer.boot({ kernels, warm: false, github: await github({ ...FILES, "src/out.js": { content: "../../../../etc/passwd", mode: "120000" } }) });
  try {
    await assert.rejects(escaping.holospace.importGitHub("owner/app"), { code: "tree.refused" }, "a link out of the tree is HK-21's to refuse");
    assert.deepEqual(await escaping.fs.readdir("."), []);
    await assert.rejects(escaping.holospace.importGitHub("owner/app", { path: "nope" }), { code: "github.notfound" });
    await assert.rejects(escaping.holospace.importGitHub("owner/app", { path: "../x" }), { code: "github.source" });
    await assert.rejects(escaping.holospace.importGitHub("other/app"), { code: "github.notfound" });
  } finally { escaping.teardown(); }
});

test("from GitHub itself, held to git clone of the same commit (GITHUB_WITNESS=1)", { skip: !process.env.GITHUB_WITNESS && "set GITHUB_WITNESS=1 to reach GitHub" }, async () => {
  const source = process.env.GITHUB_WITNESS_REPO ?? "octocat/Spoon-Knife";
  const read = await readRepository(source);
  const dir = mkdtempSync(join(tmpdir(), "github-witness-"));
  try {
    execFileSync("git", ["-c", "core.autocrlf=false", "clone", "--quiet", `https://github.com/${source}.git`, dir]);
    execFileSync("git", ["-C", dir, "checkout", "--quiet", read.commit]);
    const theirs = [];
    const walk = (at) => { for (const name of readdirSync(join(dir, at))) { if (!at && name === ".git") continue; const path = at ? `${at}/${name}` : name; if (statSync(join(dir, path)).isDirectory()) walk(path); else theirs.push(path); } };
    walk("");
    assert.deepEqual(read.files.map(([p]) => p).sort(), theirs.sort());
    for (const [path, bytes] of read.files) assert.deepEqual(Buffer.from(bytes), readFileSync(join(dir, path)), path);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("github: when GitHub's limit is used up and no token is given, the repository is read from jsDelivr, its files from GitHub", async () => {
  const body = new TextEncoder().encode("<h1>hi</h1>");
  const hash = Buffer.from(await crypto.subtle.digest("SHA-256", body)).toString("base64");
  const asked = [];
  const fetch = async (url) => {
    asked.push(url);
    if (url.startsWith("https://api.github.com/")) return new Response("{}", { status: 403, headers: { "x-ratelimit-remaining": "0" } });
    if (url === "https://data.jsdelivr.com/v1/packages/gh/o/r@HEAD?structure=flat") return Response.json({ files: [{ name: "/index.html", hash, size: body.length }, { name: "/bad.txt", hash, size: 1 }] });
    if (url === "https://raw.githubusercontent.com/o/r/HEAD/index.html") return new Response(body);
    return new Response("gone", { status: 404 });
  };
  const read = await readRepository("o/r", { fetch });
  assert.deepEqual(read.skipped.map((s) => s.path), ["bad.txt"]);
  assert.equal(read.via, "jsdelivr");
  assert.deepEqual(read.files.map(([path, bytes]) => [path, new TextDecoder().decode(bytes)]), [["index.html", "<h1>hi</h1>"]]);
  await assert.rejects(readRepository("o/r", { fetch, token: "t" }), { code: "github.limited" });
  await assert.rejects(readRepository("o/r", { fetch, mirror: null }), { code: "github.limited" });
});
