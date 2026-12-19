// Audit and publish, the third party's side (docs/CURSOR-PARITY.md 3.11): a holo shared by its link alone
// (space.html#app=<its label>&holo=<where its bytes are>) is opened in a fresh browser that has nothing else, its bytes
// held to the label the link names, and re-proved there by Lean's kernel from the package's own pins: verified and
// proved, as where it was built. The same holo with one byte of its proof record altered, shared under its own label,
// is not verified. Each is audited there too (prism-audit.mjs): the shared one clean, the altered one with findings.
// With a kubo on this machine (`ipfs` on PATH), the holo is first published from a page to an IPFS node of the test's
// own (prism-ipfs.mjs, D10) and shared from that node's gateway by its CID. Chromium, Firefox and WebKit.
import assert from "node:assert/strict";
import { execFileSync, execSync, spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createServer as netServer } from "node:net";
import { tmpdir } from "node:os";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "./browser-test.mjs";
import { labelOf } from "../store.mjs";

const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = await import(pathToFileURL(moduleAt).href);
const root = fileURLToPath(new URL("../", import.meta.url));
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".wasm": "application/wasm" };
// The holo as built (the template app, 0.11.13), and the same with one byte of its proof record (the attestations
// section, as prism-code inspect places it) changed.
const holo = new Uint8Array(await readFile(join(root, "starter/app.holo")));
const altered = holo.slice();
// prism-code's own inspect, from the vendored reader (the same module the published package has), so no npx is run.
const { inspect } = await import("../vendor/prism-code/src/index.mjs");
const proofRecord = (await inspect(holo)).sections.find((s) => s.role === "attestations");
altered[proofRecord.offset + Math.floor(proofRecord.length / 2)] ^= 1;
const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, "http://localhost").pathname;
    if (pathname === "/shared/app.holo") return response.end(holo);
    if (pathname === "/shared/altered.holo") return response.end(altered);
    if (pathname === "/fresh.html") { response.setHeader("content-type", "text/html"); return response.end("<!doctype html><meta charset=\"utf-8\"><title>a fresh browser</title>"); }
    const path = resolve(root, "." + pathname);
    assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
    response.setHeader("content-type", types[extname(path)] ?? "application/octet-stream");
    response.end(await readFile(path));
  } catch { response.writeHead(404).end(); }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const url = `http://127.0.0.1:${server.address().port}/`;
test.after(() => server.close());
// An IPFS node of this test's own, offline, its API open to this page's origin only.
const kubo = (() => { try { return execFileSync("ipfs", ["version"], { encoding: "utf8" }).trim(); } catch { return null; } })();
const freePort = () => new Promise((done) => { const s = netServer().listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => done(port)); }); });
let ipfs = null;
if (kubo) {
  const repo = mkdtempSync(join(tmpdir(), "holospace-ipfs-"));
  const env = { ...process.env, IPFS_PATH: repo };
  const [api, gateway, swarm] = [await freePort(), await freePort(), await freePort()];
  const run = (...args) => execFileSync("ipfs", args, { env, encoding: "utf8" });
  run("init", "--profile", "test");
  run("config", "Addresses.API", `/ip4/127.0.0.1/tcp/${api}`);
  run("config", "Addresses.Gateway", `/ip4/127.0.0.1/tcp/${gateway}`);
  run("config", "--json", "Addresses.Swarm", JSON.stringify([`/ip4/127.0.0.1/tcp/${swarm}`]));
  run("config", "--json", "API.HTTPHeaders.Access-Control-Allow-Origin", JSON.stringify([url.slice(0, -1)]));
  run("config", "--json", "API.HTTPHeaders.Access-Control-Allow-Methods", JSON.stringify(["POST"]));
  const daemon = spawn("ipfs", ["daemon", "--offline"], { env, stdio: ["ignore", "pipe", "pipe"] });
  await new Promise((ready, failed) => { let out = ""; daemon.stdout.on("data", (d) => { out += d; if (out.includes("Daemon is ready")) ready(); }); daemon.on("exit", (code) => failed(new Error(`ipfs daemon exited ${code}`))); });
  ipfs = { api: `http://127.0.0.1:${api}`, gateway: `http://127.0.0.1:${gateway}` };
  test.after(async () => { daemon.kill(); await new Promise((done) => daemon.once("exit", done)); rmSync(repo, { recursive: true, force: true, maxRetries: 5 }); });
}
const links = { shared: `${url}space.html#app=${labelOf(holo)}&holo=${encodeURIComponent(`${url}shared/app.holo`)}`, altered: `${url}space.html#app=${labelOf(altered)}&holo=${encodeURIComponent(`${url}shared/altered.holo`)}` };

for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: a shared holo is re-proved from its link alone; an altered proof record is not verified`, { timeout: 600_000 }, async () => {
    const browser = await playwright[name].launch();
    try {
      let shared = links.shared, from = "this test's server";
      if (ipfs) {
        // Published from a page, as `share` does with an IPFS publisher: the holo the page holds, added to the node.
        const context = await browser.newContext();
        const page = await context.newPage();
        await page.goto(`${url}fresh.html`);
        const put = await page.evaluate(async ({ api }) => {
          const { ipfsPublisher } = await import("./prism-ipfs.mjs");
          const bytes = new Uint8Array(await (await fetch("./shared/app.holo")).arrayBuffer());
          return ipfsPublisher({ api }).put(bytes);
        }, ipfs);
        await context.close();
        assert.equal(put.label, labelOf(holo));
        shared = `${url}space.html#app=${put.label}&holo=${encodeURIComponent(`${ipfs.gateway}/ipfs/${put.cid}/${put.label.slice(7)}`)}`;
        from = put.store;
      }
      const judge = async (link) => {
        const context = await browser.newContext(); // nothing kept from any other page
        const page = await context.newPage();
        await page.goto(`${url}fresh.html`);
        const out = await page.evaluate(async (link) => {
          const fragment = new URLSearchParams(new URL(link).hash.slice(1));
          const { openHolospace, memoryBacking, labelOf } = await import("./holospace.mjs");
          const { auditHolo } = await import("./prism-audit.mjs");
          const h = await openHolospace({ backing: memoryBacking(), locks: null, reprove: "pinned", requireProof: true });
          const bytes = new Uint8Array(await (await fetch(fragment.get("holo"))).arrayBuffer());
          if (labelOf(bytes) !== fragment.get("app")) return { verdict: "not the label the link names" };
          const t = performance.now();
          const opened = await h.open(bytes);
          const ms = performance.now() - t;
          const { audit } = await auditHolo(bytes, { open: (b, o) => h.open(b, o) });
          return { verdict: opened.verdict, proved: opened.proved ?? null, theorems: opened.reproved?.theorems?.length ?? null, ms, audit: { clean: audit.clean, codes: audit.findings.map((f) => f.code), proved: audit.proved } };
        }, link);
        await context.close();
        return out;
      };
      const opened = await judge(shared);
      assert.deepEqual([opened.verdict, opened.proved, opened.audit.clean, opened.audit.proved], ["verified", true, true, true], JSON.stringify(opened));
      const tampered = await judge(links.altered);
      assert.notEqual(tampered.verdict, "verified", `an altered proof record is never verified: ${JSON.stringify(tampered)}`);
      assert.ok(!tampered.audit.clean && tampered.audit.codes.includes("verdict"), JSON.stringify(tampered.audit));
      console.log(`# ${name}: shared from ${from}, re-proved from the link in ${opened.ms.toFixed(0)} ms (${opened.theorems} theorems), audit clean; the altered holo: ${tampered.verdict}, audit ${tampered.audit.codes.join(", ")}`);
    } finally { await browser.close(); }
  });
}
