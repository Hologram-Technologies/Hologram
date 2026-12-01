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
import { addDirectory, ipfsApi, ipfsPublisher, storeFiles } from "../prism-ipfs.mjs";
import { labelOf } from "../store.mjs";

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
    const put = await ipfsPublisher({ api: origin }).put(holo);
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
