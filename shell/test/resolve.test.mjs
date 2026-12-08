// Module resolution (resolve.mjs) over the runtime kernel's resolve word (HK-20), held to Node itself: one fixture
// tree is written to disk and resolved by this Node (require.resolve, and import.meta.resolve with a parent), and the
// same tree is put in a live tree (vfs.mjs) and resolved by resolve.mjs. Every answer, a path or an error code, must
// be Node's. Then the kernel's refusals, which Node does not make: a URL, a built-in the runtime lacks, a path out.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, mkdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import test from "node:test";
import { pathToFileURL, fileURLToPath } from "node:url";
import { BUILTINS, moduleResolver } from "../resolve.mjs";
import { createVfs } from "../vfs.mjs";
import { kernels } from "./helpers.mjs";

const pj = (o) => JSON.stringify(o);
const TREE = {
  "package.json": pj({ name: "app", imports: { "#util": "./src/util.js", "#dep": "dep-a", "#pat/*": "./src/pat/*.js" } }),
  "index.js": "", "data.json": "{}", "src/util.js": "", "src/pat/x.js": "", "lib/index.js": "",
  "lib2/package.json": pj({ main: "./main" }), "lib2/main.js": "",
  "esm/package.json": pj({ type: "module" }), "esm/a.js": "", "esm/b.mjs": "",
  "node_modules/dep-a/package.json": pj({ name: "dep-a", main: "lib/a.js" }), "node_modules/dep-a/lib/a.js": "", "node_modules/dep-a/extra.js": "",
  "src/node_modules/dep-a/package.json": pj({ name: "dep-a", main: "nested.js" }), "src/node_modules/dep-a/nested.js": "",
  "node_modules/dep-b/package.json": pj({ name: "dep-b", exports: { ".": { import: "./esm.mjs", require: "./cjs.js" }, "./feature": "./f.js", "./sub/*": "./sub/*.js", "./hidden": null, "./arr": ["./arr.js"], "./cond": { node: { import: "./n.mjs", default: "./n.js" }, default: "./d.js" } } }),
  "node_modules/dep-b/esm.mjs": "", "node_modules/dep-b/cjs.js": "", "node_modules/dep-b/f.js": "", "node_modules/dep-b/sub/one.js": "", "node_modules/dep-b/arr.js": "", "node_modules/dep-b/private.js": "", "node_modules/dep-b/n.mjs": "", "node_modules/dep-b/n.js": "", "node_modules/dep-b/d.js": "",
  "node_modules/dep-c/package.json": pj({ name: "dep-c", exports: "./only.js" }), "node_modules/dep-c/only.js": "", "node_modules/dep-c/other.js": "",
  "node_modules/@sc/pkg/package.json": pj({ name: "@sc/pkg", main: "i.js" }), "node_modules/@sc/pkg/i.js": "",
  "node_modules/dep-d/package.json": pj({ name: "dep-d", type: "module", main: "m.js" }), "node_modules/dep-d/m.js": "",
  "node_modules/dep-e/index.js": "",
  "packages/self/package.json": pj({ name: "selfy", exports: { ".": "./s.js", "./x": "./x.js" } }), "packages/self/s.js": "", "packages/self/x.js": "",
};
const FROM = { root: "index.js", util: "src/util.js", self: "packages/self/s.js", esm: "esm/a.js" };
const CASES = [
  ...["./src/util", "./src/util.js", "./lib", "./lib2", "./data", "./data.json", "dep-a", "dep-a/extra", "dep-a/extra.js", "dep-b", "dep-b/feature", "dep-b/sub/one", "dep-b/hidden", "dep-b/private.js", "dep-b/arr", "dep-b/cond", "dep-c", "dep-c/other.js", "@sc/pkg", "dep-d", "dep-e", "#util", "#dep", "#pat/x", "#nope", "fs", "node:fs", "fs/promises", "node:nope", "node:test", "test", "missing-pkg", "./missing"]
    .flatMap((spec) => [["root", spec, "require"], ["root", spec, "import"]]),
  ["util", "dep-a", "require"], ["util", "dep-a", "import"], ["self", "selfy/x", "require"], ["self", "selfy", "import"], ["esm", "./b.mjs", "import"], ["esm", "../src/util.js", "import"],
];

const disk = mkdtempSync(join(tmpdir(), "holospace-resolve-"));
for (const [path, text] of Object.entries(TREE)) { mkdirSync(dirname(join(disk, path)), { recursive: true }); writeFileSync(join(disk, path), text); }
test.after(() => rmSync(disk, { recursive: true, force: true }));

// Node's answers, from a child Node so that import.meta.resolve can take a parent.
const script = `
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { join } from "node:path";
const [root, cases] = [process.argv[1], JSON.parse(process.argv[2])];
const out = [];
for (const [from, spec, mode] of cases) {
  const parent = join(root, from);
  try {
    out.push(mode === "require" ? { path: createRequire(parent).resolve(spec) } : { url: import.meta.resolve(spec, pathToFileURL(parent).href) });
  } catch (error) { out.push({ code: error.code }); }
}
console.log(JSON.stringify(out));`;
const node = JSON.parse(execFileSync(process.execPath, ["--experimental-import-meta-resolve", "--input-type=module", "-e", script, disk, JSON.stringify(CASES.map(([f, s, m]) => [FROM[f], s, m]))], { encoding: "utf8" }));

// Node's answer in workspace terms. import.meta.resolve does not load, so Node's loader rule is applied to its
// answer as the loader applies it (finalizeResolution): a directory is ERR_UNSUPPORTED_DIR_IMPORT, a file that is
// not there ERR_MODULE_NOT_FOUND, and an unknown node: name ERR_UNKNOWN_BUILTIN_MODULE.
const asWorkspace = (answer, mode) => {
  if (answer.code) return { code: answer.code };
  const value = answer.path ?? answer.url;
  if (value.startsWith("node:")) return BUILTINS.includes(value.slice(5)) || ["sea", "sqlite", "test", "test/reporters"].includes(value.slice(5)) ? { builtin: value } : { code: "ERR_UNKNOWN_BUILTIN_MODULE" };
  if (!/^([A-Za-z]:|\/|file:)/.test(value)) return { builtin: `node:${value}` };
  const path = answer.path ?? fileURLToPath(value);
  if (mode === "import") {
    if (!existsSync(path)) return { code: "ERR_MODULE_NOT_FOUND" };
    if (statSync(path).isDirectory()) return { code: "ERR_UNSUPPORTED_DIR_IMPORT" };
  }
  return { path: `/w/${relative(disk, path).replaceAll("\\", "/")}` };
};

test(`resolve.mjs answers as Node ${process.versions.node} does, in ${CASES.length} cases of require and import`, async () => {
  const vfs = createVfs();
  vfs.fs.mkdir("/w");
  for (const [path, text] of Object.entries(TREE)) { vfs.fs.mkdir(`/w/${dirname(path)}`, { recursive: true }); vfs.fs.writeFile(`/w/${path}`, text); }
  const resolver = moduleResolver({ vfs, root: "/w", decide: (line) => kernels.resolve.decide(line), format: (line) => kernels.format.decide(line) });
  const wrong = [];
  for (let i = 0; i < CASES.length; i += 1) {
    const [from, spec, mode] = CASES[i];
    const want = asWorkspace(node[i], mode);
    let got;
    try {
      const r = await resolver.resolve(spec, { from: `/w/${FROM[from]}`, mode });
      got = r.kind === "builtin" ? { builtin: r.name } : { path: r.path };
    } catch (error) { got = { code: error.code }; }
    if (JSON.stringify(got) !== JSON.stringify(want)) wrong.push(`${mode} "${spec}" from ${FROM[from]}: ${JSON.stringify(got)}, Node ${JSON.stringify(want)}`);
  }
  assert.deepEqual(wrong, []);
});

test("the kernel refuses what Node would take: a URL, a built-in the runtime lacks, a link out of the workspace", async () => {
  const vfs = createVfs();
  vfs.fs.mkdir("/w/node_modules", { recursive: true });
  vfs.fs.mkdir("/outside", { recursive: true });
  vfs.fs.writeFile("/outside/secret.js", "");
  vfs.fs.symlink("/outside", "/w/node_modules/escape");
  vfs.fs.writeFile("/w/index.js", "");
  const resolver = moduleResolver({ vfs, root: "/w", decide: (line) => kernels.resolve.decide(line), format: (line) => kernels.format.decide(line), provided: ["fs", "path"] });
  await assert.rejects(resolver.resolve("https://example.org/x.js", { from: "/w/index.js", mode: "import" }), { code: "ERR_UNSUPPORTED_ESM_URL_SCHEME", line: "url yes yes none", answer: "refuse" });
  await assert.rejects(resolver.resolve("data:text/javascript,1", { from: "/w/index.js", mode: "import" }), { code: "ERR_UNSUPPORTED_ESM_URL_SCHEME" });
  await assert.rejects(resolver.resolve("node:http", { from: "/w/index.js" }), { code: "resolve.refused", line: "builtin no yes none" });
  assert.deepEqual(await resolver.resolve("node:fs", { from: "/w/index.js" }), { kind: "builtin", name: "node:fs" });
  await assert.rejects(resolver.resolve("escape/secret.js", { from: "/w/index.js" }), { code: "resolve.refused", line: "bare yes no none" });
  await assert.rejects(resolver.resolve("../outside/secret.js", { from: "/w/index.js" }), { code: "resolve.refused", line: "relative yes no none" });
  await assert.rejects(resolver.resolve("/outside/secret.js", { from: "/w/index.js" }), { code: "resolve.refused", line: "absolute yes no none" });
  assert.throws(() => moduleResolver({ vfs }), { code: "resolve.decide" });
});
