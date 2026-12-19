// The live tree kept in the store (persist.mjs): what comes back is what was there, a save after one edit hashes one
// file, two tabs never lose each other's work silently, and nothing read back is trusted.
import assert from "node:assert/strict";
import test from "node:test";
import { blobPath, memoryBacking, openStore } from "../store.mjs";
import { createVfs } from "../vfs.mjs";
import { LIVETREE_CONFIG_TYPE, LIVETREE_TYPE, persistTree, readTree } from "../persist.mjs";
import { kernels } from "./helpers.mjs";

const tree = (line) => kernels.tree.decide(line);

const enc = new TextEncoder();
const dec = new TextDecoder();
const fresh = () => { const map = new Map(); return { map, store: openStore(memoryBacking(map), kernels) }; };
// A snapshot with inode numbers left out: what a restored tree must equal.
const shape = (vfs) => vfs.snapshot();

function sample(vfs) {
  const { fs } = vfs;
  fs.mkdir("/model/foundation/home/project/src", { recursive: true });
  fs.mkdir("/model/foundation/home/project/empty", { recursive: true });
  fs.writeFile("/model/foundation/home/project/package.json", '{"name":"kept"}');
  fs.writeFile("/model/foundation/home/project/src/index.js", "console.log(1)\n");
  fs.writeFile("/model/foundation/home/project/src/copy.js", "console.log(1)\n");
  fs.writeFile("/model/foundation/home/project/bin.dat", new Uint8Array([0, 255, 1, 254]));
  fs.symlink("src/index.js", "/model/foundation/home/project/main.js");
  fs.link("/model/foundation/home/project/package.json", "/model/foundation/home/project/hard.json");
  fs.chmod("/model/foundation/home/project/src/index.js", 0o755);
}

test("a kept tree comes back whole: files, folders, an empty folder, links, hard links, modes and times", async () => {
  const { store } = fresh();
  const a = createVfs();
  const keepA = persistTree(a, store, "demo", { tree });
  assert.equal(await keepA.open(), null, "nothing kept yet");
  sample(a);
  const label = await keepA.flush();
  assert.match(label, /^blake3:[0-9a-f]{64}$/);
  assert.equal(await store.getTag("livetree/demo", "current"), label);

  const b = createVfs();
  const keepB = persistTree(b, store, "demo", { tree });
  assert.equal(await keepB.open(), label);
  assert.deepEqual(shape(b), shape(a));
  assert.equal(b.fs.readFile("/model/foundation/home/project/main.js", "utf8"), "console.log(1)\n");
  assert.equal(b.fs.stat("/model/foundation/home/project/hard.json").nlink, 2);
  assert.equal(b.fs.stat("/model/foundation/home/project/src/index.js").mode & 0o777, 0o755);
  // A hard link is still one inode: a write through one name is read through the other.
  b.fs.writeFile("/model/foundation/home/project/hard.json", "{}");
  assert.equal(b.fs.readFile("/model/foundation/home/project/package.json", "utf8"), "{}");
  await keepA.close(); await keepB.close();
});

test("the tree is the kappa-registry's layout: one blob per distinct content, the tree as an OCI manifest's config", async () => {
  const { store, map } = fresh();
  const vfs = createVfs();
  const keep = persistTree(vfs, store, "layout", { tree });
  await keep.open();
  sample(vfs);
  const label = await keep.flush();
  const manifest = JSON.parse(dec.decode(await store.getBlob(label)));
  assert.equal(manifest.artifactType, LIVETREE_TYPE);
  assert.equal(manifest.config.mediaType, LIVETREE_CONFIG_TYPE);
  // index.js and copy.js hold the same bytes: one layer, one blob.
  assert.equal(manifest.layers.length, 3);
  for (const layer of manifest.layers) assert.ok(map.has(blobPath(layer.digest)));
  assert.ok([...map.keys()].every((path) => path.startsWith("blobs/blake3/") || path === "tags/livetree/layout/current"));
  await keep.close();
});

test("a save after one edit hashes that one file; many changes close together are one save", async () => {
  const { store } = fresh();
  const vfs = createVfs();
  const saves = [];
  const keep = persistTree(vfs, store, "edits", { tree, delay: 20, onSaved: (save) => saves.push(save) });
  await keep.open();
  for (let i = 0; i < 50; i += 1) vfs.fs.writeFile(`/f${i}.txt`, `file ${i}`);
  await keep.flush();
  assert.equal(saves.length, 1, "fifty writes, one save");
  assert.equal(saves[0].hashed, 50);
  vfs.fs.writeFile("/f7.txt", "changed");
  await keep.flush();
  assert.equal(saves.length, 2);
  assert.equal(saves[1].hashed, 1, "only the edited file was hashed again");
  // A save happens by itself once the changes stop, without a flush.
  vfs.fs.writeFile("/late.txt", "late");
  await new Promise((done) => setTimeout(done, 80));
  assert.equal(saves.length, 3);
  // After a reload, the restored files are known and are not hashed again either.
  const again = createVfs();
  const reopened = [];
  const keep2 = persistTree(again, store, "edits", { tree, delay: 5, onSaved: (save) => reopened.push(save) });
  await keep.close();
  await keep2.open();
  again.fs.writeFile("/f8.txt", "changed too");
  await keep2.flush();
  assert.equal(reopened[0].hashed, 1);
  await keep2.close();
});

test("a removal, a rename and a truncate are kept too", async () => {
  const { store } = fresh();
  const vfs = createVfs();
  const keep = persistTree(vfs, store, "moves", { tree });
  await keep.open();
  sample(vfs);
  await keep.flush();
  vfs.fs.rm("/model/foundation/home/project/empty", { recursive: true });
  vfs.fs.rename("/model/foundation/home/project/bin.dat", "/model/foundation/home/project/src/bin.dat");
  vfs.fs.truncate("/model/foundation/home/project/src/copy.js", 3);
  await keep.flush();
  const back = createVfs();
  await persistTree(back, store, "moves", { tree }).open();
  assert.deepEqual(shape(back), shape(vfs));
  assert.equal(back.fs.exists("/model/foundation/home/project/empty"), false);
  assert.equal(back.fs.readFile("/model/foundation/home/project/src/copy.js", "utf8"), "con");
  await keep.close();
});

test("two tabs on one tree: the second to save is refused (store.conflict), never silently lost", async () => {
  const { store } = fresh();
  const a = createVfs(), b = createVfs();
  const errors = [];
  const keepA = persistTree(a, store, "shared", { tree });
  const keepB = persistTree(b, store, "shared", { tree, onError: (error) => errors.push(error.code) });
  await keepA.open(); await keepB.open();
  a.fs.writeFile("/a.txt", "from a");
  const savedA = await keepA.flush();
  b.fs.writeFile("/b.txt", "from b");
  await assert.rejects(keepB.flush(), { code: "store.conflict" });
  assert.deepEqual(errors, ["store.conflict"]);
  assert.equal(await store.getTag("livetree/shared", "current"), savedA, "a's save stands");
  await keepA.close();
});

test("nothing read back is trusted: changed bytes and a tree that is not one are refused, and the tree is left as it was", async () => {
  const { store, map } = fresh();
  const vfs = createVfs();
  const keep = persistTree(vfs, store, "trust", { tree });
  await keep.open();
  vfs.fs.writeFile("/secret.txt", "the real content");
  const label = await keep.flush();
  await keep.close();
  const manifest = JSON.parse(dec.decode(await store.getBlob(label)));
  // Someone edits the browser's storage.
  map.set(blobPath(manifest.layers[0].digest), enc.encode("the fake content"));
  const victim = createVfs();
  victim.fs.writeFile("/mine.txt", "untouched");
  await assert.rejects(persistTree(victim, store, "trust", { tree }).open(), { code: "store.corrupt" });
  assert.equal(victim.fs.readFile("/mine.txt", "utf8"), "untouched", "a refused tree restores nothing");

  // A tree whose folder contains itself is not a file system.
  const loop = enc.encode(JSON.stringify({ version: 1, inodes: [{ type: "dir", mode: 0o755, children: [["a", 1]] }, { type: "dir", mode: 0o755, children: [["b", 1]] }] }));
  const config = await store.putBlob(loop);
  const bad = await store.putBlob(enc.encode(JSON.stringify({ schemaVersion: 2, mediaType: "application/vnd.oci.image.manifest.v1+json", artifactType: LIVETREE_TYPE, config: { mediaType: LIVETREE_CONFIG_TYPE, digest: config.label, size: loop.length }, layers: [] })));
  await assert.rejects(readTree(store, bad.label, { tree }), { code: "persist.tree" });
  // A file the manifest does not list is refused, so a manifest's layers are the whole of what a tree reaches.
  const blob = await store.putBlob(enc.encode("x"));
  const unlisted = enc.encode(JSON.stringify({ version: 1, inodes: [{ type: "dir", mode: 0o755, children: [["x", 1]] }, { type: "file", mode: 0o644, label: blob.label, size: 1 }] }));
  const config2 = await store.putBlob(unlisted);
  const bad2 = await store.putBlob(enc.encode(JSON.stringify({ schemaVersion: 2, mediaType: "application/vnd.oci.image.manifest.v1+json", artifactType: LIVETREE_TYPE, config: { mediaType: LIVETREE_CONFIG_TYPE, digest: config2.label, size: unlisted.length }, layers: [] })));
  await assert.rejects(readTree(store, bad2.label, { tree }), { code: "persist.tree" });
  for (const name of ["", "Upper", "../x", "a/b"]) assert.throws(() => persistTree(createVfs(), store, name), { code: "persist.name" });
});

test("@holospace/api: a container booted with persist finds its files again after a teardown and a new boot", async () => {
  const { WebContainer } = await import("../api.mjs");
  const { store } = fresh();
  const first = await WebContainer.boot({ persist: { name: "app", store }, kernels, warm: false });
  await first.mount({ "index.js": { file: { contents: "kept" } }, src: { directory: { "a.txt": { file: { contents: "a" } } } } });
  await first.fs.writeFile("notes.md", "written after mount");
  const label = await first.holospace.persist.flush();
  assert.equal(first.holospace.persist.label(), label);
  first.teardown();
  const second = await WebContainer.boot({ persist: { name: "app", store }, kernels, warm: false });
  assert.equal(await second.fs.readFile("index.js", "utf8"), "kept");
  assert.equal(await second.fs.readFile("src/a.txt", "utf8"), "a");
  assert.equal(await second.fs.readFile("notes.md", "utf8"), "written after mount");
  second.teardown();
  const plain = await WebContainer.boot({ kernels, warm: false });
  await assert.rejects(plain.holospace.persist.flush(), { code: "api.persist" });
  assert.deepEqual(await plain.fs.readdir("."), [], "without persist, nothing is restored");
  plain.teardown();
});

test("a change made just before close() is kept", async () => {
  const { store } = fresh();
  const vfs = createVfs();
  const keep = persistTree(vfs, store, "closing", { tree });
  await keep.open();
  vfs.fs.writeFile("/last.txt", "written then closed at once");
  const label = await keep.close();
  assert.notEqual(label, null);
  const back = createVfs();
  await persistTree(back, store, "closing", { tree }).open();
  assert.equal(back.fs.readFile("/last.txt", "utf8"), "written then closed at once");
});
