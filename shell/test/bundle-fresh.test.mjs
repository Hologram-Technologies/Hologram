// A prebuilt bundle is run only when it was made from the sources beside it (bundle-fresh.mjs). The bundles are
// gitignored, so a checkout keeps one built hours ago; on 2026-12-10 one was served in place of the code as it stood,
// and a whole round of testing was spent on old code. Here a checkout is served over http on this machine with a
// fresh bundle, a stale one, one from before bundles named their inputs, and none, and each start file is read for
// the check it makes before it runs a bundle.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import test from "node:test";
import { HEADER, SCHEMA, bundleIsFresh, inputsOf, servedFromCheckout } from "../bundle-fresh.mjs";
import { kappa } from "../hash.mjs";

const enc = (text) => new TextEncoder().encode(text);
/** A bundle as bundle.mjs writes one: the κ of its inputs' text, that text as a JSON string, then its code. */
const textOf = (sources, bundler = "blake3:" + "b".repeat(64)) => `${SCHEMA}\nbundler esbuild@0.25.10 ${bundler}\nentry page.mjs\ndefine {}\n${Object.entries(sources).sort(([a], [b]) => (a < b ? -1 : 1)).map(([path, text]) => `${path}\t${kappa(enc(text))}\n`).join("")}`;
const bundleOf = (sources, code = "export const run = 1;\n", text = textOf(sources)) => `${HEADER}${kappa(enc(text))}\n// ${JSON.stringify(text)}\n${code}`;

/** A folder served over http on 127.0.0.1, as a checkout is; `files` is what it holds, changed as a test goes. */
async function checkout(files) {
  const server = createServer((request, response) => {
    const path = decodeURIComponent(new URL(request.url, "http://x").pathname.slice(1));
    if (!(path in files)) { response.writeHead(404).end(); return; }
    response.writeHead(200, { "content-type": "text/javascript" }).end(files[path]);
  });
  await new Promise((settle) => server.listen(0, "127.0.0.1", settle));
  return { base: `http://127.0.0.1:${server.address().port}/`, close: () => new Promise((settle) => server.close(settle)) };
}

test("a bundle made from the sources served beside it is fresh", async () => {
  const sources = { "page.mjs": 'import "./lib/a.mjs";\n', "lib/a.mjs": "export const a = 1;\n" };
  const files = { ...sources, "page.bundle.mjs": bundleOf(sources) };
  const site = await checkout(files);
  try {
    assert.deepEqual(await bundleIsFresh("./page.bundle.mjs", site.base), { fresh: true });
    // A source the server does not have is not judged: a built site carries none, and the bundle is all it can run.
    delete files["lib/a.mjs"];
    assert.deepEqual(await bundleIsFresh("./page.bundle.mjs", site.base), { fresh: true });
  } finally { await site.close(); }
});

test("a bundle whose sources were changed after it was built is not run", async () => {
  const sources = { "page.mjs": 'import "./lib/a.mjs";\n', "lib/a.mjs": "export const a = 1;\n" };
  const files = { ...sources, "page.bundle.mjs": bundleOf(sources) };
  const site = await checkout(files);
  try {
    files["lib/a.mjs"] = "export const a = 2;\n";
    const verdict = await bundleIsFresh("./page.bundle.mjs", site.base);
    assert.equal(verdict.fresh, false);
    assert.match(verdict.why, /1 of its sources changed since it was built \(lib\/a\.mjs\)/, "and it names what changed");
    // bundle.mjs, which made it, is one of its inputs: a bundle made by another bundle.mjs is not run either.
    files["lib/a.mjs"] = "export const a = 1;\n";
    files["bundle.mjs"] = "// another bundler\n";
    assert.match((await bundleIsFresh("./page.bundle.mjs", site.base)).why, /\(bundle\.mjs\)/);
  } finally { await site.close(); }
});

test("a bundle from before bundles named their inputs, or none at all, is not run", async () => {
  const files = { "page.mjs": "export {};\n", "page.bundle.mjs": "// an old bundle\nexport {};\n" };
  const site = await checkout(files);
  try {
    assert.deepEqual(await bundleIsFresh("./page.bundle.mjs", site.base), { fresh: false, why: "it names no inputs (built before bundles carried them)" });
    delete files["page.bundle.mjs"];
    assert.deepEqual(await bundleIsFresh("./page.bundle.mjs", site.base), { fresh: false, why: "it is not there (404)" });
    // A service worker's error answer offline, or a 5xx, is not the server saying it is not there: nothing is judged.
    const failing = async () => new Response("", { status: 503 });
    assert.equal((await bundleIsFresh("./page.bundle.mjs", site.base, { fetch: failing })).fresh, true);
  } finally { await site.close(); }
});

test("a bundle that cannot be fetched at all (offline) is not judged: it is run as before", async () => {
  const offline = async () => { throw new TypeError("Failed to fetch"); };
  assert.deepEqual(await bundleIsFresh("./page.bundle.mjs", "http://127.0.0.1:1/", { fetch: offline }), { fresh: true, why: "it could not be fetched, so it was not judged" });
});

test("a page the service worker controls is not judged, and asks it for nothing", async () => {
  const asked = [];
  const fetch = async (url) => { asked.push(String(url)); throw new TypeError("Failed to fetch"); };
  assert.deepEqual(await bundleIsFresh("./page.bundle.mjs", "http://127.0.0.1:1/", { fetch, controlled: true }), { fresh: true, why: "the service worker serves its kept release, so it was not judged" });
  assert.deepEqual(asked, [], "no bundle or source is fetched");
});

test("a bundle's inputs are taken only when they are the text its κ names", () => {
  const sources = { "page.mjs": "export {};\n" };
  const [first, second] = bundleOf(sources).split("\n");
  const inputs = inputsOf([first, second]);
  assert.deepEqual(inputs.sources, [["bundle.mjs", "blake3:" + "b".repeat(64)], ["page.mjs", kappa(enc(sources["page.mjs"]))]], "bundle.mjs, which made it, is judged with its sources");
  assert.equal(inputs.kappa, first.slice(HEADER.length));
  // Inputs edited by hand, or written for another bundle, no longer match the κ on the line above them.
  const edited = second.replace(/page\.mjs\\tblake3:[0-9a-f]{64}/, `page.mjs\\tblake3:${"0".repeat(64)}`);
  assert.notEqual(edited, second);
  assert.equal(inputsOf([first, edited]), "its inputs are not the ones its κ names");
  assert.equal(inputsOf([first + "\r", second + "\r"]).kappa, first.slice(HEADER.length), "lines ended by a carriage return read the same");
  assert.equal(inputsOf([`${HEADER}blake3:short`, second]), "its inputs lines are not ones this page reads");
  const other = "holospace/other/1\n";
  assert.equal(inputsOf([`${HEADER}${kappa(enc(other))}`, `// ${JSON.stringify(other)}`]), `its inputs are not ${SCHEMA}`);
  const bad = `${SCHEMA}\nbundler esbuild@0.25.10 blake3:${"b".repeat(64)}\nentry page.mjs\ndefine {}\npage.mjs blake3:x\n`;
  assert.match(inputsOf([`${HEADER}${kappa(enc(bad))}`, `// ${JSON.stringify(bad)}`]), /a line that is not/);
});

test("only a page served from this machine over plain http checks its bundle", () => {
  for (const url of ["http://localhost:8080/shell/agents.html", "http://127.0.0.1:5173/space.html", "http://[::1]:3000/agents.html"]) assert.equal(servedFromCheckout(url), true, url);
  // The published site, the app (tauri://localhost on macOS, http://tauri.localhost on Windows) and any other host do not.
  for (const url of ["https://gethologram.ai/agents.html", "tauri://localhost/agents.html", "http://tauri.localhost/agents.html", "https://localhost/agents.html", "http://example.test/agents.html"]) assert.equal(servedFromCheckout(url), false, url);
});

// Each start file that prefers a bundle tests where it is served inline, so a published site neither loads
// bundle-fresh.mjs nor fetches anything more, and asks bundle-fresh.mjs before it runs its bundle on this machine.
const STARTS = { "agents-start.mjs": ["agents.bundle.mjs", "agents.mjs"], "space-start.mjs": ["space.bundle.mjs", "space.mjs"], "worker-start.mjs": ["worker.bundle.mjs", "worker.mjs"] };
const CHECK = /^const checkout = (.+);$/m;

for (const [start, [bundle, modules]] of Object.entries(STARTS)) {
  test(`${start} runs ${bundle} on this machine only when it is fresh, and ${modules} otherwise`, async () => {
    const text = await readFile(new URL(`../${start}`, import.meta.url), "utf8");
    const inline = text.match(CHECK);
    assert.ok(inline, `${start} says inline whether it is served from a checkout`);
    // The inline test answers as servedFromCheckout does.
    const decide = new Function("location", `return ${inline[1]};`);
    for (const url of ["http://localhost:1/", "http://127.0.0.1:2/", "http://[::1]:3/", "https://gethologram.ai/", "tauri://localhost/", "http://tauri.localhost/", "https://localhost/"]) {
      assert.equal(decide(new URL(url)), servedFromCheckout(url), `${start} at ${url}`);
    }
    if (start === "worker-start.mjs") {
      assert.match(text, /if \(!checkout \|\| controlled \|\| \(await import\("\.\/bundle-fresh\.mjs"\)/, "a worker its page names controlled loads no checker");
      assert.match(await readFile(new URL("../shell.mjs", import.meta.url), "utf8"), /new Worker\(scriptURL\("\.\/worker-start\.mjs"\), \{ type: "module", name: navigator\.serviceWorker\?\.controller \? "controlled" : "" \}\)/, "and the shell page names it so when the service worker serves it");
    } else assert.match(text, /checkout && !navigator\.serviceWorker\?\.controller && !asPublished\(\) \? import\("\.\/bundle-fresh\.mjs"\)/, "a tab measuring the published site from a checkout, or one the service worker controls, loads no checker");
    assert.doesNotMatch(text, /^import .* from "\.\/bundle-fresh\.mjs"/m, "bundle-fresh.mjs is not imported where the check is not made");
    assert.match(text, new RegExp(`import\\("\\./bundle-fresh\\.mjs"\\)\\.then\\(\\(m\\) => m\\.freshOrModules\\("\\./${bundle.replace(/\./g, "\\.")}", import\\.meta\\.url\\)\\)\\.catch\\(\\(\\) => true\\)`), "it asks whether its bundle is fresh, and runs the bundle as before if the checker cannot be loaded");
    assert.match(text, new RegExp(`import\\("\\./${modules.replace(/\./g, "\\.")}"\\)`), "and has the modules to run in its place");
    assert.equal(text.match(new RegExp(`import\\("\\./${bundle.replace(/\./g, "\\.")}"\\)`, "g"))?.length, 1, "the bundle is imported in one place, behind the check");
  });
}

test("a stale bundle in a checkout is never run: the start file's choice, made against a served checkout", async () => {
  // agents-start.mjs's choice, as it makes it, with its imports recorded instead of run.
  const text = await readFile(new URL("../agents-start.mjs", import.meta.url), "utf8");
  const sources = { "agents.mjs": "export const home = 1;\n" };
  const files = { ...sources, "agents.bundle.mjs": bundleOf(sources) };
  const site = await checkout(files);
  try {
    const run = async () => {
      const imported = [];
      const body = text.replace(CHECK, "").replace(/import\("\.\/bundle-fresh\.mjs"\)/, "fresher").replace(/import\(("[^"]+")\)/g, (_, path) => `record(${path})`).replace(/import\.meta\.url/g, "base");
      const fresher = import("../bundle-fresh.mjs");
      const record = async (path) => { imported.push(path); };
      const info = console.info;
      console.info = () => {};
      try {
        await new Function("checkout", "fresher", "record", "base", `return (async () => { ${body.replace(/^fresh\.then/m, "return fresh.then")} })();`)(true, fresher, record, site.base);
      } finally { console.info = info; }
      return imported;
    };
    assert.deepEqual(await run(), ["./agents.bundle.mjs"], "fresh, the bundle is run");
    files["agents.mjs"] = "export const home = 2;\n";
    assert.deepEqual(await run(), ["./agents.mjs"], "stale, the modules are run");
  } finally { await site.close(); }
});
