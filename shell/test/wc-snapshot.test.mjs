// mount() takes the bytes @webcontainer/snapshot 0.1.0 writes. fixtures/webcontainer-snapshot/tree.bin was written by
// that package itself (with @msgpack/msgpack 3.1.3) from the tree `expected` below describes, so this is the format as
// published, not as read; hostile bytes are refused whole.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { WebContainer } from "../api.mjs";
import { isWebContainerSnapshot, readWebContainerSnapshot } from "../wc-snapshot.mjs";
import { kernels } from "./helpers.mjs";

const bytes = new Uint8Array(await readFile(new URL("../fixtures/webcontainer-snapshot/tree.bin", import.meta.url)));
const enc = new TextEncoder();
const blob = (() => { const b = new Uint8Array(70000); for (let i = 0; i < b.length; i += 1) b[i] = (i * 7) % 251; return b; })();
const expected = {
  "package.json": enc.encode('{"name":"snap","version":"1.0.0"}'),
  "name with space.txt": enc.encode("x"),
  "src/index.js": enc.encode('console.log("hi ünïcode")\n'),
  "src/blob.bin": blob,
  "src/mid.bin": new Uint8Array(300).fill(7),
  "src/deep/er/zero.txt": new Uint8Array(0),
  "many/a-name-that-is-longer-than-thirty-one-bytes.txt": enc.encode("y"),
  ...Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`many/f${i + 1}.txt`, enc.encode(`file ${i + 1}`)])),
};
const flatten = (tree, at = "", out = {}) => { for (const [name, e] of Object.entries(tree)) { const p = at ? `${at}/${name}` : name; if (e.directory) { out[`${p}/`] = null; flatten(e.directory, p, out); } else out[p] = e.file.contents; } return out; };

test("the package's own bytes read as the tree it was made from: every file, empty ones and empty folders too", () => {
  assert.ok(isWebContainerSnapshot(bytes));
  const flat = flatten(readWebContainerSnapshot(bytes));
  for (const [path, contents] of Object.entries(expected)) assert.deepEqual(flat[path], contents, path);
  assert.equal(flat["empty/"], null, "an empty folder is kept");
  assert.equal(Object.keys(flat).filter((p) => !p.endsWith("/")).length, Object.keys(expected).length, "nothing more");
});

test("WebContainer.mount takes the snapshot as WebContainers' docs show it: an ArrayBuffer from fetch", async () => {
  const container = await WebContainer.boot({ kernels, warm: false });
  try {
    await container.mount(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
    assert.equal(await container.fs.readFile("src/index.js", "utf-8"), 'console.log("hi ünïcode")\n');
    assert.deepEqual(await container.fs.readFile("src/blob.bin"), blob);
    assert.deepEqual(await container.fs.readdir("empty"), []);
    // And under a mount point, as a Uint8Array.
    await container.fs.mkdir("vendor");
    await container.mount(bytes, { mountPoint: "vendor" });
    assert.equal(await container.fs.readFile("vendor/many/f20.txt", "utf-8"), "file 20");
    // The API's own binary export still mounts.
    const own = await container.export("src", { format: "binary" });
    await container.fs.mkdir("again");
    await container.mount(own, { mountPoint: "again" });
    assert.deepEqual(await container.fs.readFile("again/blob.bin"), blob);
  } finally { container.teardown(); }
});

test("hostile bytes are refused whole (api.snapshot), never half-read", () => {
  // Every prefix of the real snapshot ends early.
  for (const n of [3, 10, 100, 1000, bytes.length - 1]) assert.throws(() => readWebContainerSnapshot(bytes.subarray(0, n)), { code: "api.snapshot" }, `prefix ${n}`);
  assert.throws(() => readWebContainerSnapshot(new Uint8Array([...bytes, 0])), { code: "api.snapshot" }, "a trailing byte");
  // { d: { "..": { f: { c: <bin 1> } } } }
  const named = (name) => new Uint8Array([0x81, 0xa1, 0x64, 0x81, 0xa0 | name.length, ...enc.encode(name), 0x81, 0xa1, 0x66, 0x81, 0xa1, 0x63, 0xc4, 1, 0x41]);
  assert.equal(flatten(readWebContainerSnapshot(named("ok")))["ok"][0], 0x41, "the hand-made form reads");
  // A name a file system does not hold is read as written, and refused at mount by the runtime kernel (HK-21).
  assert.ok(Object.hasOwn(readWebContainerSnapshot(named("..")), ".."));
  // "__proto__" is a file, not the tree's prototype.
  const proto = readWebContainerSnapshot(named("__proto__"));
  assert.ok(Object.hasOwn(proto, "__proto__") && Object.getPrototypeOf(proto) === Object.prototype);
  // A bin32 claiming 4 GiB in a few bytes.
  assert.throws(() => readWebContainerSnapshot(new Uint8Array([0x81, 0xa1, 0x64, 0x81, 0xa1, 0x78, 0x81, 0xa1, 0x66, 0x81, 0xa1, 0x63, 0xc6, 0xff, 0xff, 0xff, 0xff])), { code: "api.snapshot" });
  // Folders nested past any real tree.
  const deep = [0x81, 0xa1, 0x64]; for (let i = 0; i < 400; i += 1) deep.push(0x81, 0xa1, 0x78, 0x81, 0xa1, 0x64); deep.push(0x80);
  assert.throws(() => readWebContainerSnapshot(new Uint8Array(deep)), { code: "api.snapshot" });
  // A name twice, a file that is not bytes, a string that is not UTF-8, an extension type.
  assert.throws(() => readWebContainerSnapshot(new Uint8Array([0x81, 0xa1, 0x64, 0x82, 0xa1, 0x78, 0x81, 0xa1, 0x64, 0x80, 0xa1, 0x78, 0x81, 0xa1, 0x64, 0x80])), { code: "api.snapshot" });
  assert.throws(() => readWebContainerSnapshot(new Uint8Array([0x81, 0xa1, 0x64, 0x81, 0xa1, 0x78, 0x81, 0xa1, 0x66, 0x81, 0xa1, 0x63, 0x05])), { code: "api.snapshot" });
  assert.throws(() => readWebContainerSnapshot(new Uint8Array([0x81, 0xa1, 0x64, 0x81, 0xa1, 0xff, 0x81, 0xa1, 0x64, 0x80])), { code: "api.snapshot" });
  assert.throws(() => readWebContainerSnapshot(new Uint8Array([0x81, 0xa1, 0x64, 0x81, 0xa1, 0x78, 0xd4, 0x01, 0x00])), { code: "api.snapshot" });
});

test("a snapshot naming what a file system does not hold is refused at mount by the runtime kernel, and nothing is written", async () => {
  const named = (name) => new Uint8Array([0x81, 0xa1, 0x64, 0x82, 0xa2, 0x6f, 0x6b, 0x81, 0xa1, 0x66, 0x81, 0xa1, 0x63, 0xc4, 1, 0x41, 0xa0 | enc.encode(name).length, ...enc.encode(name), 0x81, 0xa1, 0x66, 0x81, 0xa1, 0x63, 0xc4, 1, 0x41]);
  const container = await WebContainer.boot({ kernels, warm: false });
  try {
    for (const bad of ["..", ".", "a/b", `a${String.fromCharCode(0)}b`, ""]) {
      await assert.rejects(container.mount(named(bad)), (error) => error.code === "tree.refused" && error.answer === "badname", JSON.stringify(bad));
      assert.deepEqual(await container.fs.readdir("."), [], "nothing of a refused tree is written, not even its good entry");
    }
    await container.mount(named("fine"));
    assert.deepEqual(await container.fs.readdir("."), ["fine", "ok"]);
  } finally { container.teardown(); }
});
