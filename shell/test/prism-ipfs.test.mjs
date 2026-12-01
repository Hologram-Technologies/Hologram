// Publish on IPFS from a page (docs/CURSOR-PARITY.md 3.11, D10): the request prism-ipfs.mjs makes of the person's IPFS
// node is the one prism-code's push-ipfs.mjs makes, field for field; with a kubo on this machine (`ipfs` on PATH), a
// node of its own is started offline in a folder of its own, the holo published through it, the directory's CID equal
// to the one prism-code's own push gives, and the holo read back under it by its label.
import assert from "node:assert/strict";
import { execFileSync, execSync, spawn } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { addDirectory, egressFetch, ipfsApi, ipfsPublisher, publisherOf, storeFiles } from "../prism-ipfs.mjs";
import { labelOf, memoryBacking } from "../store.mjs";
import { checkSettings, readSettings, SETTINGS_SCHEMA, writeSettings } from "../agent-grants.mjs";
import { openHolospace } from "../holospace.mjs";
import { kernels } from "./helpers.mjs";

const holo = new Uint8Array(readFileSync(new URL("../starter/app.holo", import.meta.url)));
// prism-code 0.11.13 as npx keeps it (the version the toolchain pins).
function prismCode() {
  const cache = join(process.env.LOCALAPPDATA ?? join(homedir(), ".npm"), process.env.LOCALAPPDATA ? "npm-cache/_npx" : "_npx");
  for (const dir of existsSync(cache) ? readdirSync(cache) : []) {
    const at = join(cache, dir, "node_modules/prism-code");
    try { if (JSON.parse(readFileSync(join(at, "package.json"), "utf8")).version === "0.11.13") return at; } catch {}
  }
  return null;
}
const upstream = prismCode();
const formOf = async (init) => Promise.all([...init.body.entries()].map(async ([name, file]) => [name, file.name, file.type, [...new Uint8Array(await file.arrayBuffer())].join()]));
const capture = (into) => async (url, init) => { into.push({ url, form: await formOf(init) }); return new Response(`{"Name":"","Hash":"b${"a".repeat(58)}"}\n`); };

test("the add request is prism-code's, field for field", { skip: upstream ? false : "prism-code 0.11.13 is not in npx's cache" }, async () => {
  const theirs = await import(pathToFileURL(join(upstream, "src/push-ipfs.mjs")).href);
  const proofs = { bytes: new TextEncoder().encode("proofs"), key: `blake3:${"1".repeat(64)}` };
  const mine = [], ours = [];
  await addDirectory(storeFiles(holo, proofs), { api: "http://127.0.0.1:5001", fetch: capture(mine) });
  await theirs.addDirectory(theirs.storeFiles(holo, proofs), { api: "http://127.0.0.1:5001", fetch: capture(ours) });
  assert.deepEqual(mine, ours);
  assert.equal(mine[0].form.length, 4, "the directory derived/, the holo, the proofs, and derived/<key>");
});

test("only a loopback http or an https origin is a node's API", () => {
  assert.equal(ipfsApi("http://127.0.0.1:5001"), "http://127.0.0.1:5001");
  assert.equal(ipfsApi("https://node.example"), "https://node.example");
  for (const bad of ["http://node.example:5001", "file:///x", "https://node.example/api", "nope"]) assert.throws(() => ipfsApi(bad), { code: "publish.api" });
});

test("a node that gives other bytes back is not where the holo is", async () => {
  const fetch = async (url) => url.includes("/add?") ? new Response(`{"Name":"","Hash":"b${"a".repeat(58)}"}\n`) : new Response(new Uint8Array([1, 2, 3]));
  await assert.rejects(ipfsPublisher({ fetch }).put(holo), { code: "publish.unconfirmed" });
});

const SETTINGS = { schema: SETTINGS_SCHEMA, models: [], privacy: "private", allowed: "read", budget: { perDay: 0 }, mcp: [] };

test("the IPFS node is a setting: an API origin, loopback http or https, nothing else", () => {
  assert.ok(checkSettings({ ...SETTINGS, publish: { ipfs: "http://127.0.0.1:5001" } }));
  assert.ok(checkSettings({ ...SETTINGS, publish: { ipfs: "https://ipfs.example" } }));
  for (const publish of [{ ipfs: "http://ipfs.example:5001" }, { ipfs: "https://ipfs.example/api/v0" }, { ipfs: "http://127.0.0.1:5001/" }, { github: "me/repo" }, "ipfs"]) assert.throws(() => checkSettings({ ...SETTINGS, publish }), { code: "agent.settings" }, JSON.stringify(publish));
});

test("each request to the node is the egress word's: loopback and the named node go; any other host is refused unsent", async () => {
  const sent = [];
  const f = egressFetch(kernels, async (url) => { sent.push(url); return new Response("ok"); }, new Set(["ipfs.example"]));
  await f("http://127.0.0.1:5001/api/v0/add");
  await f("https://ipfs.example/api/v0/add");
  await assert.rejects(f("https://elsewhere.example/api/v0/add"), { code: "publish.egress" });
  await assert.rejects(f("http://ipfs.example/api/v0/add"), { code: "publish.egress" }, "a remote node only over HTTPS");
  assert.deepEqual(sent, ["http://127.0.0.1:5001/api/v0/add", "https://ipfs.example/api/v0/add"]);
});

/** A shell's share with the publisher the settings name, as space.mjs wires it; `fetch` stands for the network. */
async function shareWith(settings, fetch) {
  const h = await openHolospace({ base: new URL("../", import.meta.url), fetchBytes: async (url) => new Uint8Array(readFileSync(new URL(url))), backing: memoryBacking(new Map()), locks: null });
  const space = `blake3:${"5".repeat(64)}`;
  if (settings) await writeSettings(h.store, space, settings);
  const p = await h.project({ files: { "prism.project": new TextEncoder().encode(`# Written by prism-code init.
id = "${"5e".repeat(32)}"
`) } });
  await p.workspace.writeFile("app.holo", holo);
  const shell = p.shell({ publish: publisherOf({ kernels, settings: () => readSettings(h.store, space), fetch }), download: async () => true });
  const out = [], err = [];
  const result = await shell.run("share app.holo --json", { out: (b) => out.push(new TextDecoder().decode(b)), err: (b) => err.push(new TextDecoder().decode(b)) });
  return { status: result.status, out: out.join(""), err: err.join("") };
}

test("share asks the settings when it runs: with no node named the holo is handed over, with one it is published there", async () => {
  const cid = `b${"a".repeat(58)}`;
  const net = async (url) => url.includes("/add?") ? new Response(`{"Name":"","Hash":"${cid}"}
`) : new Response(holo);
  const none = await shareWith(null, net);
  assert.equal(none.status, 0, none.err);
  assert.deepEqual([JSON.parse(none.out).published, JSON.parse(none.out).downloaded], [false, true]);
  const named = await shareWith({ ...SETTINGS, publish: { ipfs: "http://127.0.0.1:5001" } }, net);
  assert.equal(named.status, 0, named.err);
  assert.equal(JSON.parse(named.out).holo, `holo://${labelOf(holo)}?from=ipfs:${cid}`);
  const unreachable = await shareWith({ ...SETTINGS, publish: { ipfs: "http://127.0.0.1:5001" } }, async () => { throw new Error("connection refused"); });
  assert.equal(unreachable.status, 2);
  assert.match(unreachable.err, /not published: .*could not be reached/);
});

const kubo = (() => { try { return execFileSync("ipfs", ["version"], { encoding: "utf8" }).trim(); } catch { return null; } })();
const freePort = () => new Promise((done) => { const s = createServer().listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => done(port)); }); });

test("a real IPFS node: the page's push and prism-code's give one CID, and the holo reads back by its label", { skip: kubo ? false : "no ipfs (kubo) on PATH", timeout: 120_000 }, async () => {
  const repo = mkdtempSync(join(tmpdir(), "holospace-ipfs-"));
  const env = { ...process.env, IPFS_PATH: repo };
  const [api, gateway, swarm] = [await freePort(), await freePort(), await freePort()];
  const ipfs = (...args) => execFileSync("ipfs", args, { env, encoding: "utf8" });
  ipfs("init", "--profile", "test");
  ipfs("config", "Addresses.API", `/ip4/127.0.0.1/tcp/${api}`);
  ipfs("config", "Addresses.Gateway", `/ip4/127.0.0.1/tcp/${gateway}`);
  ipfs("config", "--json", "Addresses.Swarm", JSON.stringify([`/ip4/127.0.0.1/tcp/${swarm}`]));
  const daemon = spawn("ipfs", ["daemon", "--offline"], { env, stdio: ["ignore", "pipe", "pipe"] });
  try {
    await new Promise((ready, failed) => { let out = ""; daemon.stdout.on("data", (d) => { out += d; if (out.includes("Daemon is ready")) ready(); }); daemon.on("exit", (code) => failed(new Error(`ipfs daemon exited ${code}`))); });
    const origin = `http://127.0.0.1:${api}`;
    const put = await (await publisherOf({ kernels, settings: async () => ({ publish: { ipfs: origin } }) })()).put(holo);
    assert.equal(put.label, labelOf(holo));
    assert.match(put.store, /^ipfs:b[a-z2-7]{58,}$/);
    if (upstream) {
      const theirs = await import(pathToFileURL(join(upstream, "src/push-ipfs.mjs")).href);
      const pushed = await theirs.pushToIpfs(holo, { api: origin, confirm: false });
      assert.equal(pushed.cid, put.cid, "prism-code's push names the same directory");
    }
    const read = new Uint8Array(await (await fetch(`http://127.0.0.1:${gateway}/ipfs/${put.cid}/${put.label.slice(7)}`)).arrayBuffer());
    assert.equal(labelOf(read), put.label, "the node's gateway gives the holo by its label");
    console.log(`# ${kubo}: ${put.label} published as ${put.store}`);
  } finally {
    daemon.kill();
    await new Promise((done) => daemon.once("exit", done));
    rmSync(repo, { recursive: true, force: true, maxRetries: 5 });
  }
});
