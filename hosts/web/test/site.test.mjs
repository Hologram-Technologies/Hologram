// What the site publishes (.github/workflows/pages.yml copies the shell's files site-files.txt names) holds every module its pages
// and public modules reach: each relative import, static or dynamic, followed from the entries below, must be a file
// the workflow copies or one inside a folder it copies. A module left off the list loads in every test here and
// fails only on the published site.
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { dirname, join, normalize, relative } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { siteFiles } from "./site-files.mjs";

const shell = fileURLToPath(new URL("../", import.meta.url));
const workflow = readFileSync(join(shell, "..", "..", ".github", "workflows", "pages.yml"), "utf8");
// What site-files.txt lists, and every `cp -r <names> _site/...` of the assemble step: what they name is published.
const copied = new Set([...siteFiles(), ...[...workflow.matchAll(/cp -r ([^\n]*?) _site\/\S*/g)].flatMap((m) => m[1].split(/\s+/))]);
// ide-voice.mjs is an entry of its own: the home (agents.mjs) loads it at the first press, by an address its bundle
// does not carry, so no import names it there.
const ENTRIES = ["index.html", "console.html", "space.html", "project.html", "api.mjs", "sdk.mjs", "project.mjs", "ide-voice.mjs"];

function importsOf(file) {
  const text = readFileSync(join(shell, file), "utf8");
  const found = new Set();
  for (const m of text.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*(?:\/\*[^*]*\*\/\s*)?|<script[^>]*\bsrc=)["'](\.{1,2}\/[^"']+)["']/g)) found.add(m[1]);
  return [...found].map((spec) => relative(shell, normalize(join(shell, dirname(file), spec))).replace(/\\/g, "/"));
}
const published = (path) => copied.has(path) || [...copied].some((name) => path.startsWith(`${name.replace(/\/$/, "")}/`));

test("every module the published pages and public modules reach is published", () => {
  const seen = new Set();
  const missing = [];
  const walk = (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    // A file that is not there is not loaded (a name inside a string); a bundle carries its own imports.
    if (!existsSync(join(shell, file))) return;
    if (!published(file)) missing.push(file);
    if (!/\.(m?js|html)$/.test(file) || file.endsWith(".bundle.mjs")) return;
    for (const next of importsOf(file)) walk(next);
  };
  for (const entry of ENTRIES) walk(entry);
  assert.deepEqual(missing.sort(), [], `left off site-files.txt: ${missing.join(", ")}`);
  assert.ok(seen.has("node-host.mjs") && seen.has("jsh.mjs") && seen.has("network.mjs"), "the walk reaches the Node runtime's modules");
  // The voice (ide-voice.mjs) is reached from space.html, and its pinned files are fetched by the piece tables in
  // models/, which no import names: without the folder the weights word never answers run on the published site.
  assert.ok(seen.has("ide-voice.mjs") && seen.has("voice-models.mjs"), "the walk reaches the voice's modules");
  assert.ok(published("models/x.json"), "models/ (the piece tables of every pinned model) is published");
  // The voice's worker is started by its address, which no import names either; and what it imports must be there too.
  assert.ok(published("voice-tts-worker.mjs"), "the voice's worker is published");
  for (const path of importsOf("voice-tts-worker.mjs")) assert.ok(published(path), `${path}, which the voice's worker imports, is published`);
});

// The worker that runs a project's own programs (node-host.mjs) is not published: no page of the site can start one.
// It stays in the checkout, where tests and a local server still use it.
test("the site publishes no worker that runs a project's own programs", () => {
  const worker = "node-worker.bundle.mjs";
  assert.equal(published(worker), false, `${worker} is copied into the site`);
  assert.equal(readFileSync(join(shell, "precache.mjs"), "utf8").includes(`"${worker}"`), false, `precache.mjs keeps ${worker}`);
});
