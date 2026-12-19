// @holospace/api (api.mjs) against WebContainers' documented behaviour: one instance at a time, paths relative to
// the workdir, mount and export (json, binary round trip, zip), events, and spawn of a WASI program from the
// command table, which writes into the same live tree the API reads. Node is not here yet: it is a command not found.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { WebContainer, auth, configureAPIKey } from "../api.mjs";
import { kernels } from "./helpers.mjs";
import { fetchJco } from "../wasi/fetch-jco.mjs";

// spawn transpiles a component with jco, fetched by its pin first (test files run in parallel, each may be first).
await fetchJco();

const probe = new Uint8Array(await readFile(new URL("../fixtures/wasi/probe.wasm", import.meta.url)));
const text = async (stream) => { let out = ""; await stream.pipeTo(new WritableStream({ write(c) { out += c; } })); return out; };

test("boot: one instance at a time; teardown frees it; key and auth are accepted and need nothing", async () => {
  configureAPIKey("unused");
  assert.equal(auth.init({ clientId: "x", scope: "" }).status, "authorized");
  const a = await WebContainer.boot({ workdirName: "app" });
  await assert.rejects(WebContainer.boot(), { code: "api.boot" });
  assert.throws(() => configureAPIKey("late"), { code: "api.key" });
  assert.equal(a.workdir, "/model/foundation/home/app");
  assert.equal(a.path, "/bin:/usr/bin:/usr/local/bin");
  a.teardown();
  await assert.rejects(a.fs.readdir("."), { code: "api.torn" });
  for (const workdirName of ["a/b", "..", "."]) await assert.rejects(WebContainer.boot({ workdirName }), { code: "api.boot" });
  const b = await WebContainer.boot();
  assert.equal(b.workdir, "/model/foundation/home/project");
  b.teardown();
});

test("fs and mount: relative to the workdir, Node's errors, symlinks in the tree", async () => {
  const c = await WebContainer.boot({ kernels });
  try {
    await c.mount({ "package.json": { file: { contents: '{"name":"x"}' } }, src: { directory: { "a.js": { file: { contents: "1" } } } }, link: { file: { symlink: "src/a.js" } } });
    assert.equal(await c.fs.readFile("package.json", "utf8"), '{"name":"x"}');
    // Scoped to the workdir, as @webcontainer/api 1.6.4's FileSystemAPI states: "/" is the workdir, and ".." stops there.
    assert.equal(await c.fs.readFile("/link", "utf8"), "1");
    assert.equal(await c.fs.readFile("../../../package.json", "utf8"), '{"name":"x"}');
    await assert.rejects(c.fs.readFile("/model/foundation/home/project/link"), { code: "ENOENT" });
    assert.deepEqual(await c.fs.readdir("."), ["link", "package.json", "src"]);
    assert.deepEqual((await c.fs.readdir("src", { withFileTypes: true })).map((d) => [d.name, d.isFile()]), [["a.js", true]]);
    assert.deepEqual(await c.fs.readdir("src", "buffer"), [new TextEncoder().encode("a.js")]);
    await assert.rejects(c.fs.readFile("missing"), { code: "ENOENT" });
    await assert.rejects(c.fs.mkdir("src"), { code: "EEXIST" });
    await c.fs.mkdir("a/b/c", { recursive: true });
    await c.fs.rename("src/a.js", "a/b/c/a.js");
    await c.fs.rm("a", { recursive: true });
    await assert.rejects(c.mount({}, { mountPoint: "nowhere" }), { code: "ENOENT" });
    await c.fs.mkdir("sub");
    await c.mount({ x: { file: { contents: "y" } } }, { mountPoint: "sub" });
    assert.equal(await c.fs.readFile("sub/x", "utf8"), "y");
    const seen = [];
    const watcher = c.fs.watch(".", { recursive: true }, (event, name) => seen.push(`${event} ${name}`));
    await c.fs.writeFile("sub/x", "z");
    await Promise.resolve();
    watcher.close();
    assert.deepEqual(seen, ["change sub/x"]);
  } finally { c.teardown(); }
});

test("export: json, a binary that mount takes back, and a zip", async () => {
  const c = await WebContainer.boot({ kernels });
  try {
    await c.mount({ a: { file: { contents: "A" } }, d: { directory: { b: { file: { contents: new Uint8Array([0, 1, 2]) } } } }, node_modules: { directory: { m: { file: { contents: "" } } } } });
    const json = await c.export(".", { excludes: ["node_modules/**"] });
    assert.deepEqual(Object.keys(json), ["a", "d"]);
    const binary = await c.export(".", { format: "binary" });
    await c.fs.rm("d", { recursive: true });
    await c.mount(binary);
    assert.deepEqual([...(await c.fs.readFile("d/b"))], [0, 1, 2]);
    const zip = await c.export("d", { format: "zip" });
    assert.deepEqual([...zip.subarray(0, 4)], [0x50, 0x4b, 0x03, 0x04]);
    assert.equal(new DataView(zip.buffer, zip.byteOffset + zip.length - 22).getUint16(10, true), 1, "one entry: d/b");
    await assert.rejects(c.export(".", { format: "tar" }), { code: "api.export" });
  } finally { c.teardown(); }
});

test("on: the events WebContainers names, each with an unsubscribe; others refused", async () => {
  const c = await WebContainer.boot({ kernels });
  try {
    for (const event of ["port", "server-ready", "error", "preview-message", "xdg-open", "code"]) assert.equal(typeof c.on(event, () => {}), "function");
    assert.throws(() => c.on("nope", () => {}), { code: "api.event" });
  } finally { c.teardown(); }
});

test("spawn: a WASI program from the command table runs by the kernels, in the workdir, over the live tree", async () => {
  const c = await WebContainer.boot({ kernels });
  try {
    c.holospace.commands.add("probe", probe);
    const args = await c.spawn("probe", ["args", "one"], { env: { MODE: "test" } });
    const [out, code] = await Promise.all([text(args.output), args.exit]);
    assert.equal(code, 0, out);
    assert.match(out, /arg one/);
    await c.fs.writeFile("in.txt", "from the api");
    const cat = await c.spawn("probe", ["cat", "in.txt"]);
    assert.match(await text(cat.output), /from the api/);
    assert.equal(await cat.exit, 0);
    const missing = await c.spawn("bun", ["-v"]);
    assert.equal(await text(missing.output), "jsh: command not found: bun\r\n");
    assert.equal(await missing.exit, 127);
    const quiet = await c.spawn("probe", ["args", "x"], { output: false });
    assert.equal(await quiet.exit, 0);
  } finally { c.teardown(); }
});

test("mount takes a tree in only as the runtime kernel admits it (HK-21): a link out of the tree is refused whole", async () => {
  const c = await WebContainer.boot({ kernels });
  try {
    await assert.rejects(c.mount({ "a.js": { file: { contents: "1" } }, out: { file: { symlink: "../../../etc/passwd" } } }), (error) => error.code === "tree.refused" && error.answer === "escapes");
    assert.deepEqual(await c.fs.readdir("."), [], "nothing of the refused tree was written");
    await c.mount({ src: { directory: { "a.js": { file: { contents: "1" } } } }, link: { file: { symlink: "src/a.js" } }, up: { file: { symlink: "../project/src" } } });
    assert.equal(await c.fs.readFile("link", "utf8"), "1", "a link that stays inside is taken");
  } finally { c.teardown(); }
});
