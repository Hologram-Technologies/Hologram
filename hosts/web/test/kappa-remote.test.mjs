// The kappa-registry client (kappa-remote.mjs) against a real kappa-registry: every route docs/WEBCONTAINERS-PARITY.md
// names, on a server started here with an empty store. KAPPA_SERVER names the kappa-server binary (built from
// UOR-Foundation/kappa-registry); without it the tests that need a server are skipped and say so, and the ones that
// need none (what a client must refuse) still run.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { kappaRemote, pullObject, pushObject } from "../kappa-remote.mjs";
import { persistTree, readTree } from "../persist.mjs";
import { labelOf, memoryBacking, openStore } from "../store.mjs";
import { createVfs } from "../vfs.mjs";
import { kernels } from "./helpers.mjs";

const tree = (line) => kernels.tree.decide(line);

const enc = new TextEncoder();
const fresh = () => openStore(memoryBacking(), kernels);
const binary = process.env.KAPPA_SERVER ?? null;
const skip = binary ? false : "KAPPA_SERVER is not set (the path of a kappa-server binary)";

let base = null;
let server = null;
let root = null;
if (binary) {
  const port = await new Promise((done) => { const probe = createServer().listen(0, "127.0.0.1", () => { const { port: p } = probe.address(); probe.close(() => done(p)); }); });
  root = mkdtempSync(join(tmpdir(), "kappa-conformance-"));
  base = `http://127.0.0.1:${port}`;
  server = spawn(binary, [], { env: { ...process.env, KAPPA_LISTEN_ADDR: `127.0.0.1:${port}`, KAPPA_STORE_ROOT: root }, stdio: ["ignore", "ignore", "pipe"] });
  let log = "";
  server.stderr.on("data", (chunk) => { log += chunk; });
  const started = Date.now();
  for (;;) {
    try { if ((await fetch(`${base}/v2/`)).status < 500) break; } catch { /* not yet */ }
    if (server.exitCode !== null || Date.now() - started > 30000) throw new Error(`kappa-server did not start: ${log.slice(-2000)}`);
    await new Promise((done) => setTimeout(done, 100));
  }
  test.after(() => { server.kill(); rmSync(root, { recursive: true, force: true }); });
}

// A tree kept by persist.mjs: an object of the store's own kind, with folders, a hard link and a repeated file.
async function keptTree(store) {
  const vfs = createVfs();
  const keep = persistTree(vfs, store, "pushed", { tree });
  await keep.open();
  vfs.fs.mkdir("/model/foundation/home/project/src", { recursive: true });
  vfs.fs.writeFile("/model/foundation/home/project/package.json", '{"name":"to-kappa"}');
  vfs.fs.writeFile("/model/foundation/home/project/src/a.js", "export default 1;\n");
  vfs.fs.writeFile("/model/foundation/home/project/src/b.js", "export default 1;\n");
  vfs.fs.writeFile("/model/foundation/home/project/big.bin", Uint8Array.from({ length: 300000 }, (_, i) => (i * 13) % 251));
  vfs.fs.link("/model/foundation/home/project/package.json", "/model/foundation/home/project/same.json");
  const label = await keep.close();
  return { vfs, label };
}

test("a blob goes up under its BLAKE3 label and comes back by it; the registry names it by SHA-256 too", { skip }, async () => {
  const remote = kappaRemote(base, "holospace/conformance");
  const bytes = enc.encode("hello from holospace");
  const label = labelOf(bytes);
  assert.equal(await remote.hasBlob(label), false);
  assert.deepEqual(await remote.putBlob(bytes), { label, pushed: true });
  assert.deepEqual(await remote.putBlob(bytes), { label, pushed: false }, "a second push sends nothing");
  assert.equal(await remote.hasBlob(label), true);
  assert.deepEqual(await remote.getBlob(label), bytes);
  const { createHash } = await import("node:crypto");
  const alias = await fetch(`${base}/v2/holospace/conformance/blobs/sha256:${createHash("sha256").update(bytes).digest("hex")}`);
  assert.equal(alias.status, 200, "the registry's own sha256: alias");
  assert.deepEqual(new Uint8Array(await alias.arrayBuffer()), bytes);
  assert.equal(await remote.getBlob(labelOf(enc.encode("never pushed"))), null);
});

test("a kept tree goes up as one tagged object and comes down whole into an empty store", { skip }, async () => {
  const local = fresh();
  const { vfs, label } = await keptTree(local);
  const remote = kappaRemote(base, "holospace/trees");
  const first = await pushObject(local, remote, label, "v1");
  assert.equal(first.manifest, label);
  assert.equal(first.pushed, first.blobs, "every blob was new to the registry");
  assert.equal((await pushObject(local, remote, label, "v1")).pushed, 0, "a second push sends no blob");
  assert.deepEqual(await remote.tags(), ["v1"]);
  const byTag = await remote.getManifest("v1");
  assert.equal(byTag.label, label, "the tag names the manifest by its BLAKE3 label");

  const elsewhere = fresh();
  assert.equal(await pullObject(remote, elsewhere, "v1", { tag: ["livetree/pulled", "current"] }), label);
  const back = createVfs();
  back.restore(await readTree(elsewhere, label, { tree }));
  assert.deepEqual(back.snapshot(), vfs.snapshot());
  assert.equal(back.fs.stat("/model/foundation/home/project/same.json").nlink, 2);
  assert.equal(await persistTree(createVfs(), elsewhere, "pulled", { tree }).open(), label, "the pulled tree opens as a kept one");
});

test("what is pushed and pinned survives the registry's sweep", { skip }, async () => {
  const local = fresh();
  const { label } = await keptTree(local);
  const remote = kappaRemote(base, "holospace/swept");
  await pushObject(local, remote, label, "kept");
  await remote.sweep();
  const after = fresh();
  assert.equal(await pullObject(remote, after, label), label);
});

test("the client refuses what a registry must not be trusted for, with no registry needed", async () => {
  const bytes = enc.encode("the real bytes");
  const label = labelOf(bytes);
  // A registry, or anything between, that serves other bytes than the label names.
  const lying = kappaRemote("http://registry.invalid", "x", { fetch: async () => new Response(enc.encode("other bytes"), { status: 200 }) });
  await assert.rejects(lying.getBlob(label), { code: "kappa.mismatch" });
  await assert.rejects(lying.getManifest(label), { code: "kappa.mismatch" });
  // A manifest whose layers are not BLAKE3 labels cannot be checked here, so it is not pulled.
  const sha = enc.encode(JSON.stringify({ schemaVersion: 2, mediaType: "application/vnd.oci.image.manifest.v1+json", config: { digest: `blake3:${"0".repeat(64)}` }, layers: [{ digest: `sha256:${"0".repeat(64)}`, size: 1 }] }));
  const sha256Layers = kappaRemote("http://registry.invalid", "x", { fetch: async () => new Response(sha, { status: 200 }) });
  await assert.rejects(pullObject(sha256Layers, fresh(), "latest"), { code: "kappa.manifest" });
  // A refusal by the registry is a refusal here, with its code.
  const refusing = kappaRemote("http://registry.invalid", "x", { fetch: async () => Response.json({ errors: [{ code: "DENIED" }] }, { status: 403 }) });
  await assert.rejects(refusing.putBlob(bytes), (error) => error.code === "kappa.remote" && error.status === 403 && error.detail === "DENIED");
  for (const bad of ["_hidden", "", "a/b"]) await assert.rejects(refusing.putManifest(sha, bad), { code: "kappa.tag" });
  for (const bad of ["UPPER", "../x", ""]) assert.throws(() => kappaRemote("http://registry.invalid", bad), { code: "kappa.namespace" });
  await assert.rejects(refusing.getBlob("sha256:abc"), { code: "store.label" });
});
