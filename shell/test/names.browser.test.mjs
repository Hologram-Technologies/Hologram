// names.html in Chromium, Firefox and WebKit: the eight steps a person tries by hand (docs/prompts/INTERNET-OS-PROMPT.md,
// section 9, Phase 1), in order, in one browser profile.
//
//   1. a package and version, opened by its link at the front door, is bound as fixed, with a κ and a binding;
//   2. the page reloaded and the name bound again: answered from the device, no request made for it;
//   3. the network taken away and the page reloaded: the name still opens;
//   4. the same package with a wrong digest after it: refused name.mismatch, nothing kept;
//   5. a bare URL: bound as movable, with the time and the warning; the same URL with its digest: fixed;
//   6. a URL to a host the page does not admit: refused name.host, and the host never asked;
//   7. Export: an in-toto Statement v1 with sha256 and blake3 subjects in a DSSE envelope;
//   8. a package installed in a project on this page's origin is already bound here.
//
// The three hosts the page admits are answered by the test (the service worker leaves requests to other origins
// alone, so Playwright's routes see them); the shell is served from this folder on loopback, and its service worker
// is the real one. Playwright is taken from the global install (PLAYWRIGHT_MODULE overrides where). Run
// `npm run precache` first, as for test/browser.test.mjs.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";
import test from "./browser-test.mjs";
import { reloadOffline, restore } from "./offline-reload.mjs";
import { noting } from "./page-errors.mjs";
import { ready as hashReady } from "../hash.mjs";
import { labelOf } from "../store.mjs";
import { editsName, searchNames } from "../sources.mjs";
import { structured } from "../names.mjs";

const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = await import(pathToFileURL(moduleAt).href);
const root = fileURLToPath(new URL("../", import.meta.url));
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".holo": "application/octet-stream", ".wasm": "application/wasm" };
await hashReady;

let down = false;
// Paths the test itself answers, for the framed test: a page standing in for the app's, and the app's list of hosts.
const served = new Map();
const server = createServer(async (request, response) => {
  if (down) return request.socket.destroy();
  try {
    const pathname = new URL(request.url, "http://localhost").pathname.replace(/\/$/, "/index.html");
    if (pathname === "/ide.json" || pathname === "/origin.json") { response.statusCode = 404; return response.end("none"); }
    if (served.has(pathname)) { const [type, body] = served.get(pathname); response.setHeader("content-type", type); return response.end(body); }
    const path = resolve(root, "." + pathname);
    assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
    const body = await readFile(path);
    response.setHeader("content-type", types[extname(path)] ?? "application/octet-stream");
    response.end(body);
  } catch { response.writeHead(404).end(); }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const url = `http://127.0.0.1:${server.address().port}/`;
test.after(() => server.close());

// ---- What the three hosts answer ----

const enc = new TextEncoder();
const sha = (algorithm, bytes) => createHash(algorithm).update(bytes).digest("hex");
const sri = (bytes) => `sha512-${createHash("sha512").update(bytes).digest("base64")}`;
function tar(entries) {
  const blocks = [];
  for (const [name, body] of entries) {
    const header = new Uint8Array(512);
    const put = (text, where, length) => header.set(enc.encode(text).subarray(0, length), where);
    put(name, 0, 100); put("0000644\0", 100, 8); put(`${body.length.toString(8).padStart(11, "0")}\0`, 124, 12); put("00000000000\0", 136, 12); put("        ", 148, 8); put("0", 156, 1); put("ustar\0", 257, 6); put("00", 263, 2);
    let sum = 0; for (const b of header) sum += b;
    put(`${sum.toString(8).padStart(6, "0")}\0 `, 148, 8);
    blocks.push(header, body, new Uint8Array((512 - (body.length % 512)) % 512));
  }
  blocks.push(new Uint8Array(1024));
  return Buffer.concat(blocks);
}
const packageOf = (name, version, source) => {
  const tarball = new Uint8Array(gzipSync(tar([["package/package.json", enc.encode(JSON.stringify({ name, version, main: "index.js" }))], ["package/index.js", enc.encode(source)]])));
  const at = `https://registry.npmjs.org/${name}/-/${name}-${version}.tgz`;
  const record = { name, version, dist: { tarball: at, integrity: sri(tarball) } };
  return { name, version, tarball, at, record, packument: { name, "dist-tags": { latest: version }, versions: { [version]: record } } };
};
const leftPad = packageOf("left-pad", "1.3.0", "module.exports = (s, n) => String(s).padStart(n);\n");
const isOdd = packageOf("is-odd", "3.0.1", "module.exports = (n) => n % 2 === 1;\n");
const file = enc.encode("export default 42;\n");
const CDN = "https://cdn.jsdelivr.net/npm/left-pad@1.3.0/index.js";
const HF = "https://huggingface.co/acme/model/resolve/main/config.json";
// One record, published by two hosts in other bytes: other member order, spacing, number spelling and Unicode form.
const DATA_HF = "https://huggingface.co/acme/model/resolve/main/facts.json";
const DATA_CDN = "https://cdn.jsdelivr.net/gh/acme/model@1.0.0/facts.json";
const dataHf = enc.encode('{"model_type":"gpt2","n_layer":12,"dropout":0.1,"name":"café"}');
const dataCdn = enc.encode('{\n  "name": "café",\n  "dropout": 1e-1,\n  "n_layer": 12.0,\n  "model_type": "gpt2"\n}\n');
// A page that says what it is (an article, as JSON-LD) and tries to run its own script, and a list of records.
const ARTICLE = "https://cdn.jsdelivr.net/gh/acme/site@1.0.0/post.html";
const article = enc.encode(`<!doctype html><html><head><script>window.publisherRan = true; document.title = "taken over";</script>
<script type="application/ld+json">{"@context":"https://schema.org","@type":"Article","headline":"Same data, other bytes","author":{"@type":"Person","name":"Ada"},"datePublished":"2026-12-07","articleBody":"First paragraph.\\n\\nSecond paragraph."}</script>
</head><body><h1>The publisher's layout</h1></body></html>`);
const RECORDS = "https://cdn.jsdelivr.net/gh/acme/site@1.0.0/rows.json";
const rows = enc.encode('[{"name":"alpha","n":1},{"name":"beta","n":2}]');
// A feed whose entry carries markup and a script, and an image.
const FEED = "https://cdn.jsdelivr.net/gh/acme/site@1.0.0/feed.xml";
const feed = enc.encode(`<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><title>The Blog</title>
<entry><title>First post</title><link rel="alternate" href="https://blog.example/one"/><updated>2026-12-01T10:00:00Z</updated><content type="html">&lt;p&gt;Hello &lt;b&gt;world&lt;/b&gt;&lt;/p&gt;&lt;img src="https://blog.example/p.png" onerror="window.publisherRan = true"&gt;&lt;script&gt;window.publisherRan = true&lt;/script&gt;</content></entry>
<entry><title>Second post</title><summary>Short.</summary></entry></feed>`);
const IMAGE = "https://cdn.jsdelivr.net/gh/acme/site@1.0.0/dot.png";
const image = Uint8Array.from(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64"));
// The picture the encyclopedia's answer names, served as a picture: the media wall keeps a brick only while its picture
// loads (views-dom.mjs brick drops one whose picture fails), so a 404 here left the wall empty whenever it came first.
const TIDE = "https://upload.wikimedia.org/tide.jpg";
// A word is asked of the open sources: two answer here, the others are not found and are left out.
const WORD = "tide pools";
const asks = Object.fromEntries(searchNames(WORD).map((entry) => [entry.source, entry.name]));
const wikiAnswer = enc.encode(JSON.stringify({ query: { pages: [{ index: 1, title: "Tide pool", extract: "A <b>pool</b> left by the tide.", thumbnail: { source: "https://upload.wikimedia.org/tide.jpg" } }, { index: 2, title: "Tide", extract: "The rise and fall of the sea." }] } }));
const newsAnswer = enc.encode(JSON.stringify({ hits: [{ title: "Tide pools at night", points: 7, num_comments: 3, created_at: "2026-12-06T00:00:00Z", url: "https://example.org/night" }, { title: "Second story", objectID: "42" }] }));
// A second of nothing as a WAV file (a 44-byte header and eight samples), and a note in plain text.
const SOUND = "https://cdn.jsdelivr.net/gh/acme/site@1.0.0/tone.wav";
const sound = Uint8Array.from(Buffer.concat([Buffer.from("RIFF"), Buffer.from([44, 0, 0, 0]), Buffer.from("WAVEfmt "), Buffer.from([16, 0, 0, 0, 1, 0, 1, 0, 0x40, 0x1f, 0, 0, 0x40, 0x1f, 0, 0, 1, 0, 8, 0]), Buffer.from("data"), Buffer.from([8, 0, 0, 0, 128, 128, 128, 128, 128, 128, 128, 128])]));
const NOTES = "https://cdn.jsdelivr.net/gh/acme/site@1.0.0/notes.txt";
const notes = enc.encode("Notes on tides.\nSecond line, with <b>no markup read</b>.");
const answers = new Map([[SOUND, sound], [NOTES, notes], [asks.wikipedia, wikiAnswer], [asks.hackernews, newsAnswer], [CDN, file], [HF, file], [DATA_HF, dataHf], [DATA_CDN, dataCdn], [ARTICLE, article], [RECORDS, rows], [FEED, feed], [IMAGE, image], [TIDE, image]]);
for (const p of [leftPad, isOdd]) {
  answers.set(`https://registry.npmjs.org/${p.name}`, enc.encode(JSON.stringify(p.packument)));
  answers.set(`https://registry.npmjs.org/${p.name}/${p.version}`, enc.encode(JSON.stringify(p.record)));
  answers.set(p.at, p.tarball);
}

async function browse(name, { atFetch = name === "webkit" } = {}) {
  const browser = await playwright[name].launch();
  const context = await browser.newContext();
  const web = { asked: [], off: false };
  // Every request to another origin: the three hosts answered from `answers`, anything else recorded and refused.
  await context.route((address) => address.protocol === "https:", async (route) => {
    const address = route.request().url();
    web.asked.push(address);
    if (web.off) return route.abort("internetdisconnected");
    const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    const body = answers.get(address);
    if (!body) return route.fulfill({ status: 404, headers: cors, body: "not found" });
    return route.fulfill({ status: 200, headers: { ...cors, "content-type": address === TIDE ? "image/png" : address.endsWith(".tgz") ? "application/octet-stream" : "application/json" }, body: Buffer.from(body) });
  });
  // Playwright's WebKit does not show a route the requests of a page its service worker controls (seen here: the
  // real cdn.jsdelivr.net answered step 5). There the page's fetch is given the same answers before the network is
  // reached, so in WebKit the eight steps do not pass through the page's connect-src; the policy test below does.
  if (atFetch) {
    await context.exposeBinding("__web", (_source, address) => {
      web.asked.push(address);
      if (web.off) return { off: true };
      const body = answers.get(address);
      return body ? { status: 200, body: Buffer.from(body).toString("base64") } : { status: 404, body: "" };
    });
    await context.addInitScript(() => {
      const real = window.fetch.bind(window);
      window.fetch = async (input, init) => {
        const address = String(input?.url ?? input);
        if (!address.startsWith("https://")) return real(input, init);
        const answer = await window.__web(address);
        if (answer.off) throw new TypeError("Load failed");
        const response = new Response(Uint8Array.from(atob(answer.body), (c) => c.charCodeAt(0)), { status: answer.status });
        Object.defineProperty(response, "url", { value: address });
        return response;
      };
      // A picture's request passes the route no more than a fetch does, so a picture from another origin is given
      // the same answers, as a blob (the page's img-src allows blob:); one not answered fails as it would there.
      const src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "src");
      const asked = new WeakMap();
      Object.defineProperty(HTMLImageElement.prototype, "src", {
        configurable: true,
        get() { return asked.get(this) ?? src.get.call(this); },
        set(value) {
          const address = String(value);
          if (!address.startsWith("https://")) return src.set.call(this, value);
          asked.set(this, address);
          window.__web(address).then((answer) => {
            if (answer.off || answer.status !== 200) return src.set.call(this, "https://invalid.invalid/");
            const bytes = Uint8Array.from(atob(answer.body), (c) => c.charCodeAt(0));
            src.set.call(this, URL.createObjectURL(new Blob([bytes], { type: "image/png" })));
          });
        },
      });
    });
  }
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", noting(errors));
  return { browser, context, page, errors, web };
}

const READY = () => window.names?.ready === true;
/** Types `text` into the one box and presses Bind; gives what the page then shows. */
async function bind(page, text) {
  await page.waitForFunction(READY, null, { timeout: 60_000 });
  await page.evaluate(() => { window.names.last = null; window.names.error = null; });
  await page.fill("#name", text);
  await page.click("#go");
  await page.waitForFunction(() => window.names.last !== null || window.names.error !== null, null, { timeout: 60_000 });
  return shown(page);
}
const shown = (page) => page.evaluate(() => {
  const result = document.getElementById("result");
  const refusal = document.getElementById("refusal");
  return {
    refused: refusal.hidden ? null : { code: refusal.dataset.code, text: refusal.textContent },
    result: result.hidden ? null : { ...result.dataset, heading: document.getElementById("kappa").textContent, facts: document.getElementById("facts").textContent, reason: document.getElementById("reason").textContent, warning: document.getElementById("warning").hidden ? null : document.getElementById("warning").textContent, exportable: !document.getElementById("export-row").hidden },
    status: document.getElementById("status").textContent,
    binding: window.names.last?.binding ?? null,
    offlineNote: !document.getElementById("offline").hidden,
  };
});
const labels = (page) => page.evaluate(async () => (await window.names.store.labels()).length);

for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: names.html, the nine steps: bind, bind again, offline, mismatch, a bare URL, a host not admitted, export, an installed package, and the same data in other bytes`, { timeout: 300_000 }, async () => {
    const { browser, page, errors, web } = await browse(name);
    try {
      const PACKAGE = "pkg:npm/left-pad@1.3.0";
      const kappa = labelOf(leftPad.tarball);

      // Step 1, through the front door: gethologram.ai/#<name> opens names.html and binds the name.
      await page.goto(`${url}#${PACKAGE}`);
      await page.waitForURL(/\/names\.html#pkg:npm\/left-pad@1\.3\.0$/, { timeout: 60_000 });
      await page.waitForFunction(() => window.names?.ready === true && (window.names.last !== null || window.names.error !== null), null, { timeout: 60_000 });
      const first = await shown(page);
      assert.equal(first.refused, null, JSON.stringify(first));
      assert.deepEqual([first.result.kappa, first.result.answer, first.result.from, first.result.requests], [kappa, "fixed", "network", "2"]);
      assert.equal(first.result.heading, kappa);
      assert.match(first.result.binding, /^blake3:[0-9a-f]{64}$/);
      assert.ok(first.result.facts.includes(sha("sha512", leftPad.tarball)), "the registry's integrity is shown");
      assert.ok(first.result.facts.includes(sha("sha256", leftPad.tarball)), "the SHA-256 is shown beside the label");
      assert.match(first.result.reason, /recomputed on this device/);
      assert.equal(first.result.warning, null);
      assert.deepEqual(first.binding.subject, { kappa, kind: "blob", size: leftPad.tarball.length, sha256: sha("sha256", leftPad.tarball) });
      assert.deepEqual(web.asked, ["https://registry.npmjs.org/left-pad/1.3.0", leftPad.at]);
      const binding = first.result.binding;

      // Step 2: reloaded, bound again: from this device, and no request for it.
      await page.evaluate(() => navigator.serviceWorker.ready);
      web.asked.length = 0;
      await page.reload();
      await page.waitForFunction(() => window.names?.ready === true && window.names.last !== null, null, { timeout: 60_000 });
      const again = await bind(page, PACKAGE);
      assert.deepEqual([again.result.kappa, again.result.binding, again.result.from, again.result.requests], [kappa, binding, "store", "0"]);
      assert.deepEqual(web.asked, [], "no request left the page for a name bound before");
      await page.waitForFunction(() => navigator.serviceWorker.controller !== null);

      // Step 3: the network gone (the three hosts and the shell's own server), and the page opened again.
      web.off = true;
      down = true;
      await reloadOffline(page, name, { server, up: () => { down = false; } });
      await page.waitForFunction(() => window.names?.ready === true && (window.names.last !== null || window.names.error !== null), null, { timeout: 60_000 });
      const offline = await shown(page);
      assert.equal(offline.refused, null, JSON.stringify(offline));
      assert.deepEqual([offline.result.kappa, offline.result.binding, offline.result.from, offline.result.requests], [kappa, binding, "store", "0"]);
      // The label itself opens too, with what is bound to it.
      const byLabel = await bind(page, kappa);
      assert.deepEqual([byLabel.result.kappa, byLabel.result.from, byLabel.result.requests], [kappa, "store", "0"]);
      assert.ok(await page.evaluate(() => document.getElementById("bindings").textContent.includes("pkg:npm/left-pad@1.3.0")));
      // A name never bound cannot be opened without the network, and the page says which refusal that is.
      const unreachable = await bind(page, CDN);
      assert.equal(unreachable.refused?.code, "name.fetch", JSON.stringify(unreachable));
      web.off = false;
      down = false;
      await restore(server);

      // Step 4: the same package, a wrong digest after it.
      const before = await labels(page);
      web.asked.length = 0;
      const wrong = await bind(page, `${PACKAGE}#sha256-${"0".repeat(64)}`);
      assert.equal(wrong.refused?.code, "name.mismatch", JSON.stringify(wrong));
      assert.match(wrong.refused.text, /Refused name\.mismatch/);
      assert.equal(wrong.result, null);
      assert.equal(await labels(page), before, "nothing was kept");
      assert.equal(await page.evaluate((text) => window.names.names.lookUp(text), `${PACKAGE}#sha256-${"0".repeat(64)}`), null, "no binding was made");

      // Step 5: a bare URL is movable, with the time and the warning; with its digest it is fixed.
      const bare = await bind(page, CDN);
      assert.equal(bare.refused, null, JSON.stringify(bare));
      assert.deepEqual([bare.result.kappa, bare.result.answer, bare.result.from], [labelOf(file), "movable", "network"]);
      assert.match(bare.result.warning, /can change/);
      assert.match(bare.binding.evidence.at, /^\d{4}-\d\d-\d\dT/);
      assert.ok(bare.result.facts.includes(bare.binding.evidence.at), "the time is shown");
      const pinned = await bind(page, `${HF}#sha256-${sha("sha256", file)}`);
      assert.deepEqual([pinned.result?.kappa, pinned.result?.answer, pinned.result?.warning], [labelOf(file), "fixed", null], JSON.stringify(pinned));
      const badPin = await bind(page, `${HF}#sha256-${"f".repeat(64)}`);
      assert.equal(badPin.refused?.code, "name.mismatch");

      // Step 6: a host the page does not admit is refused by name, and never asked.
      web.asked.length = 0;
      const stranger = await bind(page, "https://example.com/app.js");
      assert.equal(stranger.refused?.code, "name.host", JSON.stringify(stranger));
      assert.match(stranger.refused.text, /Refused name\.host/);
      assert.deepEqual(web.asked, [], "the host was not asked");
      // What is written as a name and is not one is refused; a bare word is not a name at all, and is asked as a word (below).
      const noName = await bind(page, "pkg:left-pad");
      assert.equal(noName.refused?.code, "name.form");

      // Step 7: Export gives the binding as an in-toto Statement v1 in a DSSE envelope, as a file.
      const bound = await bind(page, PACKAGE);
      assert.equal(bound.result.exportable, true);
      const [download] = await Promise.all([page.waitForEvent("download", { timeout: 30_000 }), page.click("#export")]);
      assert.match(download.suggestedFilename(), /^binding-[0-9a-f]{16}\.intoto\.jsonl\.json$/);
      const envelope = JSON.parse(await readFile(await download.path(), "utf8"));
      assert.deepEqual(Object.keys(envelope), ["payloadType", "payload", "signatures"]);
      assert.equal(envelope.payloadType, "application/vnd.in-toto+json");
      assert.deepEqual(envelope.signatures, []);
      const statement = JSON.parse(Buffer.from(envelope.payload, "base64").toString("utf8"));
      assert.equal(statement._type, "https://in-toto.io/Statement/v1");
      assert.deepEqual(statement.subject, [{ name: PACKAGE, digest: { sha256: sha("sha256", leftPad.tarball), blake3: kappa.slice(7) } }]);
      assert.equal(statement.predicate.binding, binding);
      assert.deepEqual(statement.predicate.record, bound.binding);

      // Step 8: a package installed in a project (the WebContainer API's own installer and package cache) is already bound.
      const installed = await page.evaluate(async () => {
        const { WebContainer } = await import("./api.mjs");
        const c = await WebContainer.boot();
        await c.mount({ "package.json": { file: { contents: JSON.stringify({ name: "app", version: "1.0.0", dependencies: { "is-odd": "3.0.1" } }) } } });
        const report = await c.holospace.install();
        const main = await c.fs.readFile("node_modules/is-odd/index.js", "utf-8");
        c.teardown();
        return { packages: report.packages, fetched: report.fetched, main };
      });
      assert.deepEqual([installed.packages, installed.fetched], [1, 1]);
      assert.match(installed.main, /n % 2/);
      web.asked.length = 0;
      const already = await bind(page, "pkg:npm/is-odd@3.0.1");
      assert.equal(already.refused, null, JSON.stringify(already));
      assert.deepEqual([already.result.kappa, already.result.answer, already.result.from, already.result.requests], [labelOf(isOdd.tarball), "fixed", "store", "0"]);
      assert.deepEqual(web.asked, [], "the installed package was bound already: nothing was asked");

      // Step 9: the same data in other bytes. Two hosts, two κ, one structural address; each is shown the other.
      // The ready word's answer is on the page, and so is the binding as linked data.
      const one = await bind(page, DATA_HF);
      assert.equal(one.refused, null, JSON.stringify(one));
      const two = await bind(page, DATA_CDN);
      assert.equal(two.refused, null, JSON.stringify(two));
      assert.deepEqual([one.result.kappa, two.result.kappa], [labelOf(dataHf), labelOf(dataCdn)]);
      assert.notEqual(one.result.kappa, two.result.kappa);
      const structure = sha("sha256", enc.encode('{"dropout":0.1,"model_type":"gpt2","n_layer":12,"name":"café"}'));
      assert.deepEqual(one.binding.subject.structure, { profile: "holospace/structure/1", sha256: structure, kappa: labelOf(enc.encode('{"dropout":0.1,"model_type":"gpt2","n_layer":12,"name":"café"}')) });
      assert.deepEqual(two.binding.subject.structure, one.binding.subject.structure);
      assert.ok(two.result.facts.includes(`sha256:${structure}`), "the structural address is shown");
      const more = await page.evaluate(() => ({
        same: [...document.querySelectorAll("#same li")].map((li) => [li.textContent, li.dataset.kappa]),
        sameTitle: !document.getElementById("same-title").hidden,
        ready: { ...document.getElementById("ready").dataset, text: document.getElementById("ready").textContent, hidden: document.getElementById("ready").hidden },
        word: window.names.last.ready,
      }));
      assert.equal(more.sameTitle, true);
      assert.equal(more.same.length, 1);
      assert.ok(more.same[0][0].includes(DATA_HF));
      assert.equal(more.same[0][1], labelOf(dataHf));
      assert.deepEqual(more.word, { answer: "ready", authentic: "recomputed", current: "fresh", authorized: "granted" });
      assert.deepEqual([more.ready.answer, more.ready.hidden], ["ready", false]);
      assert.match(more.ready.text, /^Ready to use: authentic .*current .*authorized/);
      await page.waitForFunction(() => document.getElementById("linked-text").textContent.length > 0, null, { timeout: 30_000 });
      const linked = JSON.parse(await page.evaluate(() => document.getElementById("linked-text").textContent));
      assert.equal(linked.type, "rdf:Statement");
      assert.equal(linked.kappa, two.result.binding);
      assert.equal(linked.object.id, DATA_CDN);
      assert.match(linked.subject.id, /^ni:\/\/\/sha-256;[A-Za-z0-9_-]{43}$/);
      assert.equal(linked.subject.structure.id, `ni:///sha-256;${Buffer.from(structure, "hex").toString("base64url")}?ct=application/json`);
      // Held to the address its owner published, by the same word; revoked, the ready word says so on the page.
      const held = await page.evaluate(([text, sha256]) => window.names.names.hold(text, { profile: "holospace/structure/1", sha256 }, { from: "owner" }), [DATA_CDN, structure]);
      assert.equal(held.answer, "match");
      await page.evaluate((text) => window.names.names.revoke(text), DATA_CDN);
      const revoked = await bind(page, DATA_CDN);
      assert.deepEqual([revoked.result.from, await page.evaluate(() => document.getElementById("ready").dataset.answer)], ["store", "unauthorized"]);
      // Phase 2: the page offers a name for the data itself. Pasted with the other host's URL it binds as fixed,
      // though that host serves other bytes; with a digest of other data it is refused, and nothing is kept.
      assert.ok(two.result.facts.includes(`${DATA_CDN}#data-sha256-${structure}`), "the data's name is shown");
      const mirror = await bind(page, `${DATA_HF}#data-sha256-${structure}`);
      assert.equal(mirror.refused, null, JSON.stringify(mirror));
      assert.deepEqual([mirror.result.kappa, mirror.result.answer, mirror.binding.object.kind], [labelOf(dataHf), "fixed", "data"]);
      const other = await bind(page, `${DATA_HF}#data-sha256-${"0".repeat(64)}`);
      assert.equal(other.refused?.code, "name.mismatch", JSON.stringify(other));
      // Views: an article is shown in the reader at once, as a designed page. What is shown is the record's own
      // title, author, date and text, placed as text: the page's script never ran here.
      const viewOf = () => page.evaluate(() => ({
        state: window.names.view, none: !document.getElementById("view-none").hidden,
        buttons: [...document.querySelectorAll("#views button")].map((b) => b.textContent),
        shown: document.getElementById("view").hidden ? null : { view: document.getElementById("view").dataset.view, text: document.getElementById("view").innerText, cells: [...document.querySelectorAll("#view th, #view td")].map((c) => c.textContent) },
        ran: window.publisherRan ?? null, pageTitle: document.title,
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      }));
      await page.evaluate(() => { for (const key of Object.keys(localStorage)) if (key.startsWith("hologram.names.")) localStorage.removeItem(key); });
      const post = await bind(page, ARTICLE);
      assert.equal(post.refused, null, JSON.stringify(post));
      let view = await viewOf();
      assert.deepEqual([view.state.fit, view.buttons, view.shown.view, view.none], [[{ view: "reader", type: "Article" }], ["Reader", "No view"], "reader", false]);
      for (const part of ["Same data, other bytes", "First paragraph.", "Second paragraph."]) assert.ok(view.shown.text.includes(part), part);
      assert.match(view.shown.text, /ADA|Ada/);
      assert.equal(view.shown.text.includes("publisher's layout"), false);
      assert.deepEqual([view.ran, view.pageTitle], [null, "Names · Hologram"]);
      assert.equal(typeof view.state.ms, "number");
      // A list of records is shown as a table; a feed as a feed, with its items' links and no markup of theirs.
      await bind(page, RECORDS);
      view = await viewOf();
      assert.deepEqual([view.state.fit, view.shown.cells], [[{ view: "table", type: "records" }], ["name", "n", "alpha", "1", "beta", "2"]]);
      await bind(page, FEED);
      view = await viewOf();
      assert.deepEqual([view.state.fit, view.shown.view], [[{ view: "feed", type: "feed" }], "feed"]);
      for (const part of ["The Blog", "First post", "Hello world", "Second post"]) assert.ok(view.shown.text.includes(part), part);
      assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll("#view a")].map((a) => [a.href, a.target, a.rel])), [["https://blog.example/one", "_blank", "noopener noreferrer"]]);
      assert.equal(await page.evaluate(() => document.querySelectorAll("#view script, #view [onerror], #view b").length), 0);
      assert.ok(view.overflow <= 0, `the page does not run past the edge (${view.overflow})`);
      // An image is a gallery of itself, shown from the bytes the store holds.
      await bind(page, IMAGE);
      view = await viewOf();
      assert.deepEqual(view.state.fit, [{ view: "gallery", type: "image" }]);
      assert.match(await page.evaluate(() => document.querySelector("#view img").src), /^blob:/);
      // Sound is played from the bytes the store holds, by the device's own player; text is shown as written.
      await bind(page, SOUND);
      view = await viewOf();
      assert.deepEqual([view.state.fit, view.shown.view], [[{ view: "player", type: "audio" }], "player"]);
      assert.deepEqual(await page.evaluate(() => { const audio = document.querySelector("#view audio"); return [audio.controls, audio.src.slice(0, 5)]; }), [true, "blob:"]);
      await bind(page, NOTES);
      view = await viewOf();
      assert.deepEqual([view.state.fit, view.shown.view], [[{ view: "text", type: "text" }], "text"]);
      assert.ok(view.shown.text.includes("Second line, with <b>no markup read</b>."), view.shown.text);
      assert.equal(await page.evaluate(() => document.querySelectorAll("#view b").length), 0);
      // "No view" is a choice, kept for the type: the article opened again shows none, from the store, with no request.
      await bind(page, ARTICLE);
      await page.click('#views button[data-view="none"]');
      const postAgain = await bind(page, ARTICLE);
      view = await viewOf();
      assert.deepEqual([postAgain.result.from, postAgain.result.requests, view.shown], ["store", "0", null]);
      await page.click('#views button[data-view="reader"]');
      // A page of one's own: the feed across the top, the article in the main column and the records down the side,
      // from three sources, saved as one record under its own κ and opened by that κ from what this device holds.
      await bind(page, FEED);
      await page.click("#page-add");
      await bind(page, ARTICLE);
      await page.click("#page-add");
      await bind(page, RECORDS);
      await page.click("#page-add");
      await page.selectOption(`#page-parts li[data-kappa="${labelOf(rows)}"] select`, "side");
      await page.fill("#page-title", "The Daily Mine");
      assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll("#page-parts li")].map((li) => [li.dataset.kappa, li.querySelector("select").value])), [[labelOf(feed), "lead"], [labelOf(article), "main"], [labelOf(rows), "side"]]);
      await page.click("#page-save");
      await page.waitForFunction(() => !document.getElementById("page-saved").hidden, null, { timeout: 30_000 });
      const mine = await page.evaluate(() => ({ kappa: document.getElementById("page-kappa").textContent, record: window.names.page.record }));
      assert.match(mine.kappa, /^blake3:[0-9a-f]{64}$/);
      assert.deepEqual([mine.record.title, mine.record.parts.map((part) => [part.kappa, part.view, part.place])], ["The Daily Mine", [[labelOf(feed), "feed", "lead"], [labelOf(article), "reader", "main"], [labelOf(rows), "table", "side"]]]);
      // Opened, it is a web page: it fills the tab at its own address, with its title, from what this device holds.
      const askedBefore = web.asked.length;
      const mineOpened = await bind(page, mine.kappa);
      assert.equal(mineOpened.refused, null, JSON.stringify(mineOpened));
      const frontOf = () => page.evaluate(() => ({
        mode: document.body.classList.contains("page-mode"), boxShown: document.querySelector("main").offsetParent !== null, hash: location.hash, title: document.title,
        text: document.getElementById("front").innerText, state: window.names.view, front: window.names.front, ran: window.publisherRan ?? null,
        blocks: [".p-main > .p-block", ".p-rail > .p-block"].map((selector) => document.querySelectorAll(selector).length),
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      }));
      let mineFront = await frontOf();
      assert.deepEqual([mineFront.mode, mineFront.boxShown, mineFront.hash, mineFront.title, mineFront.ran], [true, false, `#page=${mine.kappa}`, "The Daily Mine", null]);
      assert.deepEqual([mineFront.state.shown.view, mineFront.state.parts], ["page", [{ kappa: labelOf(feed), held: true, shown: true, place: "lead" }, { kappa: labelOf(article), held: true, shown: true, place: "main" }, { kappa: labelOf(rows), held: true, shown: true, place: "side" }]]);
      for (const part of ["The Daily Mine", "First post", "Second post", "Same data, other bytes", "First paragraph.", "alpha", "beta"]) assert.ok(mineFront.text.includes(part), part);
      assert.deepEqual(mineFront.blocks, [2, 1]);
      assert.ok(mineFront.overflow <= 0, `the page does not run past the edge (${mineFront.overflow})`);
      assert.equal(typeof mineFront.state.ms, "number");
      // Then each source that can change is asked again, once, behind the page already shown: the same bytes here, so
      // nothing is new, and the saved page's κ is the one it opened by.
      await page.waitForFunction(() => window.names.front?.refreshed === true, null, { timeout: 30_000 });
      mineFront = await frontOf();
      assert.deepEqual([mineFront.front.kappa, mineFront.front.movable, mineFront.front.reached, mineFront.front.changed], [mine.kappa, 3, 3, 0]);
      assert.deepEqual(web.asked.slice(askedBefore).sort(), [ARTICLE, FEED, RECORDS].sort(), "each source asked again once");
      assert.ok(mineFront.text.includes("The saved page is unchanged"), mineFront.text);
      // What stands behind each block is one click away.
      assert.equal(mineFront.text.includes(FEED), false);
      await page.click(".p-tools button:has-text('Checked')");
      mineFront = await frontOf();
      for (const part of [ARTICLE, RECORDS, FEED, labelOf(feed), "as saved"]) assert.ok(mineFront.text.includes(part), part);
      // Back leaves the page for the box; forward returns to it; Edit opens it in the composer.
      await page.goBack();
      await page.waitForFunction(() => !document.body.classList.contains("page-mode"), null, { timeout: 30_000 });
      assert.equal(await page.title(), "Names · Hologram");
      await page.evaluate(() => { window.names.front = null; });
      await page.goForward();
      await page.waitForFunction(() => document.body.classList.contains("page-mode") && window.names.front?.refreshed === true, null, { timeout: 30_000 });
      await page.click(".p-tools button:has-text('Edit')");
      mineFront = await frontOf();
      assert.deepEqual([mineFront.mode, mineFront.boxShown, mineFront.hash, await page.locator("#page-parts li").count()], [false, true, "", 3]);
      // Several names at once open as one page: each gets its first view and a place by what it is; a name with no
      // view is left out and said so.
      await page.evaluate(() => { window.names.front = null; });
      await page.fill("#name", `${RECORDS} ${FEED} ${DATA_HF}`);
      await page.click("#go");
      await page.waitForFunction(() => window.names.front?.refreshed === true, null, { timeout: 60_000 });
      mineFront = await frontOf();
      const composed = await page.evaluate(() => window.names.page);
      assert.deepEqual([mineFront.mode, mineFront.hash, composed.record.parts.map((part) => [part.kappa, part.view, part.place])], [true, `#page=${composed.kappa}`, [[labelOf(rows), "table", "main"], [labelOf(feed), "feed", "lead"]]]);
      assert.ok(mineFront.text.includes("Left out, with nothing to show or not reached: huggingface.co."), mineFront.text);
      assert.deepEqual(mineFront.blocks, [2, 0]);
      // A word, typed in the page's own box, is asked of the open sources and opens as one page of what they answer:
      // the encyclopedia leads, the news goes down the side, and each answer is kept under its κ. No request but those.
      const askedAt = web.asked.length;
      await page.evaluate(() => { window.names.front = null; });
      await page.fill(".p-ask input", WORD);
      await page.press(".p-ask input", "Enter");
      await page.waitForFunction(() => window.names.front?.refreshed === true, null, { timeout: 60_000 });
      mineFront = await frontOf();
      const worded = await page.evaluate(() => window.names.page);
      assert.deepEqual([mineFront.mode, mineFront.title, mineFront.hash, worded.record.title], [true, WORD, `#page=${worded.kappa}`, WORD]);
      assert.deepEqual(worded.record.parts.map((part) => [part.name, part.kappa, part.view, part.place]), [[asks.wikipedia, labelOf(wikiAnswer), "feed", "lead"], [asks.hackernews, labelOf(newsAnswer), "feed", "side"]]);
      for (const part of ["Tide pool", "A pool left by the tide.", "The rise and fall of the sea.", "Tide pools at night", "Second story", "2 of 21 sources answered", "images-api.nasa.gov"]) assert.ok(mineFront.text.includes(part), part);
      // Besides the sources, only the picture an answer names, from an admitted image host, when the browser loads it.
      assert.deepEqual(web.asked.slice(askedAt).filter((address) => address !== TIDE).sort(), [...Object.values(asks), editsName("https://en.wikipedia.org/wiki/Tide_pool")].sort(), "each source asked once, the first article's edits once, and nothing else");
      assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll("#front .p-block a")].map((a) => a.href)), ["https://en.wikipedia.org/wiki/Tide_pool", "https://en.wikipedia.org/wiki/Tide", "https://example.org/night", "https://news.ycombinator.com/item?id=42"]);
      assert.equal(await page.evaluate(() => document.querySelectorAll("#front b, #front script").length), 0);
      // The same page as one stream: every thing from every source, the newest first, then those that state no time.
      await page.click(".p-formats button:nth-child(2)");
      assert.deepEqual(await page.evaluate(() => [window.names.front.format, ...[...document.querySelectorAll("#front .p-drop .p-head")].map((head) => head.textContent)]), ["stream", "Tide pools at night", "Tide pool", "Tide", "Second story"]);
      // And as a wall of its media: here the one picture the answers name.
      await page.click(".p-formats button:nth-child(3)");
      // Counted once its picture has loaded or failed, when a failed one has already taken its brick away.
      await page.waitForFunction(() => [...document.querySelectorAll("#front .p-brick img")].every((img) => img.complete), null, { timeout: 10_000 });
      assert.deepEqual(await page.evaluate(() => [window.names.front.format, document.querySelectorAll("#front .p-brick").length, document.querySelectorAll("#front .p-drop").length]), ["media", 1, 0]);
      await page.click(".p-formats button:nth-child(1)");
      assert.equal(await page.evaluate(() => window.names.front.format), "front");
      await page.waitForFunction(() => window.names.front.things === 4, null, { timeout: 30_000 });
      const twin = await page.evaluate(() => window.names.front.linked);
      // Every thing listed is an object with the κ of its data: its schema.org record's structural address.
      const thing = twin.hasPart[0].itemListElement[1].item;
      const { identifier, ...attributes } = thing;
      assert.deepEqual(attributes, { "@type": "Article", name: "Tide", url: "https://en.wikipedia.org/wiki/Tide" });
      const expected = await structured(enc.encode(JSON.stringify({ url: "https://en.wikipedia.org/wiki/Tide", name: "Tide", "@type": "Article", "@context": "https://schema.org" })));
      assert.deepEqual(identifier, [`sha256:${expected.sha256}`, expected.kappa], "the same attributes in another order have the same address");
      assert.deepEqual([twin["@type"], twin.identifier, twin.hasPart.map((part) => [part["@type"], part.url, part.identifier, part.itemListElement.length])], ["CollectionPage", worded.kappa, [["ItemList", asks.wikipedia, labelOf(wikiAnswer), 2], ["ItemList", asks.hackernews, labelOf(newsAnswer), 2]]]);
      assert.ok(mineFront.overflow <= 0, `the page does not run past the edge (${mineFront.overflow})`);
      await page.click(".p-tools button:has-text('Edit')");
      await page.click("#page-clear");
      assert.equal(await page.evaluate(() => document.getElementById("page").hidden), true);
      // A record that says nothing of its type gets no view.
      await bind(page, DATA_HF);
      view = await viewOf();
      assert.deepEqual([view.state.fit, view.none, view.buttons], [[], true, []]);

      // A package is not JSON: no structural address, nothing claimed to be the same data.
      const plain = await bind(page, PACKAGE);
      assert.equal(await page.evaluate(() => document.getElementById("same-title").hidden), true);
      assert.equal("structure" in plain.binding.subject, false);

      assert.deepEqual(errors, []);
    } finally { down = false; await restore(server); await browser.close(); }
  });

  test(`${name}: names.html holds its policy: a host it does not admit cannot be reached even when asked directly`, async () => {
    const { browser, page, errors, web } = await browse(name, { atFetch: false });
    try {
      await page.goto(`${url}names.html`);
      await page.waitForFunction(READY, null, { timeout: 60_000 });
      const reached = await page.evaluate(() => fetch("https://example.com/app.js").then(() => true, () => false));
      assert.equal(reached, false, "the page's connect-src refuses it");
      assert.ok(!web.asked.includes("https://example.com/app.js"));
      assert.equal(await page.evaluate(() => fetch("https://cdn.jsdelivr.net/npm/left-pad@1.3.0/index.js").then((r) => r.ok, () => false)), true, "an admitted host is reached");
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });

  test(`${name}: names.html framed by a page of its own origin: a named host is read by the app and kept only under its κ; anything else is handed over to open as the site`, { timeout: 180_000 }, async () => {
    const STORY = new TextEncoder().encode("<!doctype html><html><head><title>A story</title><meta property=\"og:title\" content=\"A story\"><meta property=\"og:description\" content=\"Told once.\"></head><body><script>window.ran = true</script></body></html>");
    served.set("/web-hosts.json", ["application/json", JSON.stringify([{ host: "named.example", why: "the test's" }])]);
    // The stand-in for the app's page: it frames names.html as the Browser tab does, records what the frame posts,
    // and answers a read with the story's bytes under their κ, or under another's when told to lie.
    served.set("/framed-stand-in.html", ["text/html", `<!doctype html><meta charset="utf-8"><title>stand-in</title>
<iframe id="f" src="names.html" sandbox="allow-scripts allow-same-origin allow-forms allow-popups" style="width:100%;height:90vh"></iframe>
<script type="module">
import { labelOf } from "./store.mjs";
import { ready } from "./hash.mjs";
await ready;
const frame = document.getElementById("f");
window.got = []; window.lie = false;
// As in the app, whose page has the bridge to its tabs: only there is a site handed over.
window.hologramBrowser = {};
addEventListener("message", (event) => {
  const m = event.data;
  if (event.origin !== location.origin || event.source !== frame.contentWindow || typeof m?.type !== "string") return;
  window.got.push({ type: m.type, url: m.url });
  if (m.type !== "hologram.read") return;
  const bytes = new Uint8Array(${JSON.stringify([...STORY])});
  const kappa = window.lie ? labelOf(new Uint8Array([1])) : labelOf(bytes);
  event.source.postMessage({ type: "hologram.read.answer", ask: m.ask, bytes: bytes.buffer, media: "text/html", url: m.url, kappa }, location.origin);
});
window.up = true;
</script>`]);
    const { browser, page, errors, web } = await browse(name);
    try {
      await page.goto(`${url}framed-stand-in.html`);
      await page.waitForFunction(() => window.up === true, null, { timeout: 60_000 });
      const frame = page.frames().find((one) => one !== page.mainFrame());
      await frame.waitForFunction(READY, null, { timeout: 60_000 });
      assert.equal(await frame.evaluate(() => window.names.framed && window.names.shows), true);
      const enter = async (text, heard) => {
        await page.evaluate(() => { window.got = []; });
        await frame.evaluate(() => { window.names.last = null; window.names.error = null; });
        await frame.fill("#name", text);
        await frame.click("#go");
        await page.waitForFunction((type) => window.got.some((one) => one.type === type), heard, { timeout: 60_000 });
        return page.evaluate(() => window.got);
      };

      // A host the app's list names: asked of the app, never of the network by the page, kept under the κ of its bytes.
      const read = await enter("https://named.example/story", "hologram.read");
      assert.deepEqual(read, [{ type: "hologram.read", url: "https://named.example/story" }]);
      await frame.waitForFunction(() => window.names.last !== null, null, { timeout: 60_000 });
      assert.equal(await frame.evaluate(() => window.names.last.kappa), labelOf(STORY));
      assert.equal(await frame.evaluate(async (kappa) => (await window.names.store.getBlob(kappa)) !== null, labelOf(STORY)), true);
      assert.match(await frame.evaluate(() => document.getElementById("status").textContent), /Read by the app/);
      assert.equal(await frame.evaluate(() => window.ran === true), false, "the publisher's script does not run");

      // Bytes that are not the bytes their κ names are not kept: the address is opened as the site instead.
      await page.evaluate(() => { window.lie = true; });
      const lied = await enter("https://named.example/other", "hologram.open");
      assert.deepEqual(lied, [{ type: "hologram.read", url: "https://named.example/other" }, { type: "hologram.open", url: "https://named.example/other" }]);
      assert.equal(await frame.evaluate(async (kappa) => (await window.names.store.getBlob(kappa)) === null, labelOf(new Uint8Array([1]))), true);

      // A host on no list is never asked of the app: it is opened as the site.
      assert.deepEqual(await enter("https://unnamed.example/x", "hologram.open"), [{ type: "hologram.open", url: "https://unnamed.example/x" }]);
      // A domain typed alone is the site.
      assert.deepEqual(await enter("unnamed.example", "hologram.open"), [{ type: "hologram.open", url: "https://unnamed.example/" }]);

      // The same way in for a program (window.names.ask): what was shown, as data, and a refusal as a refusal.
      await page.evaluate(() => { window.lie = false; });
      assert.deepEqual(await frame.evaluate(() => window.names.ask("https://unnamed.example/y")), { ok: true, kind: "site", url: "https://unnamed.example/y" });
      const asked = await frame.evaluate(() => window.names.ask("https://named.example/story"));
      assert.deepEqual([asked.ok, asked.kind, asked.kappa], [true, "name", labelOf(STORY)]);
      assert.deepEqual(await frame.evaluate(() => window.names.ask("  ")), { ok: false, error: { code: "ask.nothing", message: "nothing was entered" } });
      const [first, second] = await frame.evaluate(() => Promise.all([window.names.ask("https://unnamed.example/a"), window.names.ask("https://unnamed.example/b")]));
      assert.deepEqual([first.ok, first.error?.code, second.kind, second.url], [false, "ask.overtaken", "site", "https://unnamed.example/b"]);

      assert.ok(!web.asked.some((address) => address.includes("named.example")), "the page reached neither host itself");
      assert.deepEqual(errors, []);
    } finally { served.clear(); await browser.close(); }
  });
}
