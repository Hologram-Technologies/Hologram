// The live file system (vfs.mjs): Node's semantics, symbolic and hard links, watch, mount and export in
// WebContainers' tree format, and a snapshot that restores the same tree.
import assert from "node:assert/strict";
import test from "node:test";
import { createVfs, glob, normalize, SYMLOOP_MAX } from "../vfs.mjs";

const fresh = () => { let t = 1000; return createVfs({ now: () => (t += 1) }); };
const code = (run) => { try { run(); } catch (error) { return error.code; } return "none"; };

test("paths: POSIX normalisation, never above the root", () => {
  assert.equal(normalize("/a/./b/../c//d/"), "/a/c/d");
  assert.equal(normalize("../../x", "/a"), "/x");
  assert.equal(normalize("/.."), "/");
  assert.equal(code(() => normalize("/a\0b")), "EINVAL");
});

test("files and folders, with Node's errors", () => {
  const { fs } = fresh();
  fs.mkdir("/src/lib", { recursive: true });
  fs.writeFile("/src/lib/a.js", "export const a = 1;\n");
  assert.equal(fs.readFile("/src/lib/a.js", "utf8"), "export const a = 1;\n");
  assert.deepEqual(fs.readdir("/src"), ["lib"]);
  assert.deepEqual(fs.readdir("/src/lib", { withFileTypes: true }).map((d) => [d.name, d.isFile(), d.isDirectory()]), [["a.js", true, false]]);
  assert.equal(code(() => fs.readFile("/nope")), "ENOENT");
  assert.equal(code(() => fs.mkdir("/src")), "EEXIST");
  assert.equal(code(() => fs.readFile("/src")), "EISDIR");
  assert.equal(code(() => fs.readdir("/src/lib/a.js")), "ENOTDIR");
  assert.equal(code(() => fs.writeFile("/src/lib/a.js/x", "")), "ENOTDIR");
  assert.equal(code(() => fs.rmdir("/src")), "ENOTEMPTY");
  assert.equal(code(() => fs.rm("/src")), "ERR_FS_EISDIR");
  const error = (() => { try { fs.readFile("/nope"); } catch (e) { return e; } })();
  assert.deepEqual([error.errno, error.syscall, error.path], [-2, "open", "/nope"]);
  fs.rm("/src", { recursive: true });
  assert.equal(fs.exists("/src"), false);
  fs.rm("/src", { force: true });
});

test("writes: replace, append, exclusive, truncate, binary", () => {
  const { fs } = fresh();
  fs.writeFile("/f", "abc");
  fs.appendFile("/f", "def");
  assert.equal(fs.readFile("/f", "utf8"), "abcdef");
  assert.equal(code(() => fs.writeFile("/f", "x", { flag: "wx" })), "EEXIST");
  fs.truncate("/f", 2);
  assert.equal(fs.readFile("/f", "utf8"), "ab");
  fs.writeFile("/b", new Uint8Array([0, 255, 7]));
  assert.deepEqual([...fs.readFile("/b")], [0, 255, 7]);
  const read = fs.readFile("/b"); read[0] = 9;
  assert.deepEqual([...fs.readFile("/b")], [0, 255, 7], "a read is a copy");
});

test("symbolic links: followed in the middle and at the end, relative to their folder, loops refused", () => {
  const { fs } = fresh();
  fs.mkdir("/pkg/dist", { recursive: true });
  fs.writeFile("/pkg/dist/index.js", "x");
  fs.mkdir("/node_modules");
  fs.symlink("../pkg", "/node_modules/pkg");
  assert.equal(fs.readFile("/node_modules/pkg/dist/index.js", "utf8"), "x");
  assert.equal(fs.realpath("/node_modules/pkg/dist/index.js"), "/pkg/dist/index.js");
  assert.equal(fs.readlink("/node_modules/pkg"), "../pkg");
  assert.ok(fs.lstat("/node_modules/pkg").isSymbolicLink());
  assert.ok(fs.stat("/node_modules/pkg").isDirectory());
  assert.equal(code(() => fs.readlink("/pkg")), "EINVAL");
  fs.symlink("/a", "/b"); fs.symlink("/b", "/a");
  assert.equal(code(() => fs.readFile("/a")), "ELOOP");
  const chain = fresh().fs;
  chain.writeFile("/t0", "end");
  for (let i = 1; i <= SYMLOOP_MAX; i += 1) chain.symlink(`/t${i - 1}`, `/t${i}`);
  assert.equal(chain.readFile(`/t${SYMLOOP_MAX}`, "utf8"), "end", "exactly SYMLOOP_MAX links are followed");
  chain.symlink(`/t${SYMLOOP_MAX}`, "/over");
  assert.equal(code(() => chain.readFile("/over")), "ELOOP");
  fs.unlink("/node_modules/pkg");
  assert.equal(fs.exists("/pkg/dist/index.js"), true, "removing a link leaves its target");
});

test("hard links share one inode; rename moves, refuses a folder into itself", () => {
  const { fs } = fresh();
  fs.writeFile("/a", "one");
  fs.link("/a", "/b");
  fs.writeFile("/b", "two");
  assert.equal(fs.readFile("/a", "utf8"), "two");
  assert.equal(fs.stat("/a").nlink, 2);
  assert.equal(fs.stat("/a").ino, fs.stat("/b").ino);
  fs.unlink("/a");
  assert.equal(fs.stat("/b").nlink, 1);
  fs.mkdir("/d/e", { recursive: true });
  assert.equal(code(() => fs.rename("/d", "/d/e/f")), "EINVAL");
  fs.rename("/b", "/d/e/b");
  assert.equal(fs.readFile("/d/e/b", "utf8"), "two");
  assert.equal(code(() => fs.link("/d", "/x")), "EPERM");
});

test("modes and times", () => {
  const { fs } = fresh();
  fs.writeFile("/x", "1", { mode: 0o755 });
  assert.equal(fs.stat("/x").mode & 0o777, 0o755);
  fs.chmod("/x", 0o600);
  assert.equal(fs.stat("/x").mode & 0o777, 0o600);
  const before = fs.stat("/x").mtimeMs;
  fs.writeFile("/x", "2");
  assert.ok(fs.stat("/x").mtimeMs > before);
  fs.utimes("/x", 10, 20);
  assert.equal(fs.stat("/x").mtimeMs, 20000);
});

test("watch: rename and change, relative names, recursive only when asked, close stops it", async () => {
  const { fs } = fresh();
  fs.mkdir("/w/sub", { recursive: true });
  const flat = [], deep = [];
  const a = fs.watch("/w", (event, name) => flat.push(`${event} ${name}`));
  const b = fs.watch("/w", { recursive: true }, (event, name) => deep.push(`${event} ${name}`));
  fs.writeFile("/w/f", "1");
  fs.writeFile("/w/f", "2");
  fs.writeFile("/w/sub/g", "3");
  await Promise.resolve();
  assert.deepEqual(flat, ["rename f", "change f"]);
  assert.deepEqual(deep, ["rename f", "change f", "rename sub/g"]);
  a.close(); b.close();
  fs.writeFile("/w/f", "4");
  await Promise.resolve();
  assert.equal(flat.length, 2);
});

test("mount and export in WebContainers' tree format, symlinks included, with includes and excludes", () => {
  const { fs, mount, tree } = fresh();
  mount({ "package.json": { file: { contents: "{}" } }, src: { directory: { "main.js": { file: { contents: new Uint8Array([104, 105]) } } } }, link: { file: { symlink: "src/main.js" } } });
  assert.equal(fs.readFile("/link", "utf8"), "hi");
  fs.mkdir("/node_modules/x", { recursive: true });
  fs.writeFile("/node_modules/x/i.js", "");
  const out = tree("/", { excludes: ["node_modules/**"] });
  assert.deepEqual(Object.keys(out), ["link", "package.json", "src"]);
  assert.deepEqual(out.link, { file: { symlink: "src/main.js" } });
  assert.equal(new TextDecoder().decode(out["package.json"].file.contents), "{}");
  assert.equal(code(() => mount({}, "/missing")), "ENOENT");
  assert.ok(glob("node_modules/**", "node_modules/x/i.js"));
  assert.ok(!glob("*.js", "src/main.js"));
});

test("a snapshot restores the same tree, hard links and links kept", () => {
  const a = fresh();
  a.fs.mkdir("/p/q", { recursive: true });
  a.fs.writeFile("/p/q/f", "data");
  a.fs.link("/p/q/f", "/p/h");
  a.fs.symlink("q/f", "/p/s");
  const shot = JSON.parse(JSON.stringify(a.snapshot(), (k, v) => (v instanceof Uint8Array ? [...v] : v)));
  const b = fresh();
  b.restore(shot);
  assert.equal(b.fs.readFile("/p/s", "utf8"), "data");
  b.fs.writeFile("/p/h", "new");
  assert.equal(b.fs.readFile("/p/q/f", "utf8"), "new");
  assert.equal(b.fs.stat("/p/h").nlink, 2);
  assert.equal(code(() => b.restore({ version: 2 })), "EINVAL");
});
