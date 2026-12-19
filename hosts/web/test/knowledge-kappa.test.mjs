// A knowledge base and a real kappa-registry (UOR-Foundation/kappa-registry): pushed as one OCI object of BLAKE3
// labels, decided by the publish and egress words; pulled into another tab, every blob verified by its label, every
// chunk's address computed again, the graph the same, the pulled chunks marked as another party's. KAPPA_SERVER names
// the kappa-server binary; without it the registry tests are skipped and say so, and the refusals still run.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { kappaRemote } from "../kappa-remote.mjs";
import { memoryBacking, openStore } from "../store.mjs";
import { openKnowledge } from "../knowledge.mjs";
import * as fx from "./knowledge-fixtures.mjs";
import { kernels } from "./helpers.mjs";

const enc = new TextEncoder();
const binary = process.env.KAPPA_SERVER ?? null;
const skip = binary ? false : "KAPPA_SERVER is not set (the path of a kappa-server binary)";
let base = null, server = null, root = null;
if (binary) {
  const port = await new Promise((done) => { const probe = createServer().listen(0, "127.0.0.1", () => { const { port: p } = probe.address(); probe.close(() => done(p)); }); });
  root = mkdtempSync(join(tmpdir(), "kappa-knowledge-"));
  base = `http://127.0.0.1:${port}`;
  server = spawn(binary, [], { env: { ...process.env, KAPPA_LISTEN_ADDR: `127.0.0.1:${port}`, KAPPA_STORE_ROOT: root }, stdio: ["ignore", "ignore", "pipe"] });
  let log = ""; server.stderr.on("data", (c) => { log += c; });
  const started = Date.now();
  for (;;) {
    try { if ((await fetch(`${base}/v2/`)).status < 500) break; } catch { /* not yet */ }
    if (server.exitCode !== null || Date.now() - started > 30000) throw new Error(`kappa-server did not start: ${log.slice(-2000)}`);
    await new Promise((d) => setTimeout(d, 100));
  }
  test.after(() => { server.kill(); rmSync(root, { recursive: true, force: true }); });
}

async function filled(privacy = "open") {
  const kb = openKnowledge({ kernels, store: openStore(memoryBacking(new Map()), kernels), privacy });
  await kb.add({ path: "orion.md", bytes: enc.encode("# Orion\nThe Orion service keeps its sessions in Redwood.\n") });
  await kb.add({ path: "redwood.docx", bytes: await fx.docx() });
  await kb.add({ path: "backups.pptx", bytes: await fx.pptx() });
  return kb;
}

test("the publish word: nothing goes without the person's yes, to an ungranted registry, or from a local or private holospace", async () => {
  const remote = kappaRemote("https://registry.example", "team/kb", { fetch: async () => assert.fail("nothing may be sent") });
  assert.equal((await (await filled()).push(remote, { host: "granted" })).answer, "ask");
  assert.equal((await (await filled()).push(remote, { host: "ungranted", consent: true })).answer, "refuse");
  assert.equal((await (await filled("local")).push(remote, { host: "granted", consent: true })).answer, "refuse");
  assert.equal((await (await filled("private")).push(remote, { host: "granted", consent: true })).answer, "refuse");
});

test("pushed to a real kappa-registry and pulled into another tab: the same graph, every address checked, marked as another's", { skip }, async () => {
  const kb = await filled();
  const remote = kappaRemote(base, "holospace/knowledge");
  const pushed = await kb.push(remote, { consent: true, tag: "team" });
  assert.equal(pushed.answer, "push");
  assert.ok(pushed.blobs >= 4, JSON.stringify(pushed));
  // The registry holds the manifest under its BLAKE3 label, with the tag.
  const got = await remote.getManifest("team");
  assert.equal(got.label, pushed.manifest);

  const other = openKnowledge({ kernels, store: openStore(memoryBacking(new Map()), kernels) });
  const pulled = await other.pull(remote, pushed.manifest);
  assert.equal(pulled.documents, 3);
  assert.equal(pulled.graph, kb.label, "the same documents give the same graph address, pulled or made here");
  const hits = await other.search("Where does Orion keep its sessions?", { k: 3 });
  assert.ok(hits.length && hits.every((h) => h.marked === "untrusted"), "what was pulled is another party's");

  // Pushing again sends no blob the registry holds: every blob is found by its label.
  const again = await kb.push(remote, { consent: true, tag: "team" });
  assert.equal(again.pushed, 0);
});

test("a registry that serves altered bytes is refused by label, and nothing of it enters", { skip }, async () => {
  const kb = await filled();
  const remote = kappaRemote(base, "holospace/forged");
  const { manifest } = await kb.push(remote, { consent: true, tag: "x" });
  const forging = kappaRemote(base, "holospace/forged", { fetch: async (url, init) => {
    const r = await fetch(url, init);
    if (!/\/blobs\//.test(String(url)) || init?.method === "HEAD") return r;
    const b = new Uint8Array(await r.arrayBuffer()); b[b.length - 2] ^= 1;
    return new Response(b, { status: r.status, headers: r.headers });
  } });
  const other = openKnowledge({ kernels, store: openStore(memoryBacking(new Map()), kernels) });
  await assert.rejects(other.pull(forging, manifest), (e) => e.code === "kappa.mismatch");
  assert.equal(other.stats().chunks, 0);
});
