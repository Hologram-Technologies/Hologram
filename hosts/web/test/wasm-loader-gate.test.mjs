// The hosts gate holds the one approved WebAssembly loader to its pin. A changed loader fails, and so does a second
// hand-written file. Each case is a small repository judged by the gate's own bytes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const gate = fileURLToPath(new URL("../../../tools/hub/hosts.py", import.meta.url));
const loader = fileURLToPath(new URL("../wasm-load.mjs", import.meta.url));
const prism = fileURLToPath(new URL("../vendor/prism-code", import.meta.url));
const python = process.platform === "win32" ? "python" : "python3";
const SELF = "tools/hub/hosts.py";
const A = "if (a) b();\nif (c) d();\n";

const repository = (files) => {
  const at = mkdtempSync(join(tmpdir(), "wasm-loader-gate-"));
  test.after(() => rmSync(at, { recursive: true, force: true }));
  const git = (...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "core.autocrlf=false", ...args], { cwd: at, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  const put = (path, text) => { mkdirSync(dirname(join(at, path)), { recursive: true }); writeFileSync(join(at, path), text); };
  const rows = () => {
    const own = readFileSync(gate, "utf8").split("\n").length - 1;
    put("model/network/hub/model/hosts.toml", `[[capability]]\nid = "c"\n\n[[host]]\nfile = "${SELF}"\nbranches = ${self}\nlines = ${own}\nneeds = ["c"]\n`);
  };
  const judge = () => {
    git("add", "-A");
    const { status, stdout, stderr } = spawnSync(python, ["-I", join(at, SELF), "--base", "HEAD"], { cwd: at, encoding: "utf8", env: { ...process.env, PYTHONUTF8: "1", PYTHONIOENCODING: "utf8", PRISM_CODE_DIR: prism } });
    assert.equal(stderr, "");
    return { ok: status === 0, out: stdout };
  };
  git("init", "-q");
  mkdirSync(join(at, "tools/hub"), { recursive: true });
  cpSync(gate, join(at, SELF));
  put("model/network/hub/model/hosts.toml", "");
  git("add", "-A");
  const listed = spawnSync(python, ["-I", join(at, SELF), "--write"], { cwd: at, encoding: "utf8", env: { ...process.env, PYTHONUTF8: "1", PRISM_CODE_DIR: prism } });
  const self = Number(listed.stdout.match(/(\d+) tools\/hub\/hosts\.py/)[1]);
  for (const [path, text] of Object.entries(files)) put(path, text);
  rows();
  git("add", "-A"); git("commit", "-q", "-m", "base");
  return { at, put, judge };
};

test("the approved loader is listed, and one changed byte fails until the pin is changed", () => {
  const pinned = readFileSync(loader);
  const held = repository({ "first/a.mjs": A, "hosts/web/wasm-load.mjs": pinned });
  const same = held.judge();
  assert.ok(same.ok, same.out);
  assert.match(same.out, /EXCEPTION wasm-loader hosts\/web\/wasm-load\.mjs: approved by the owner on 30 December 2026/);
  held.put("hosts/web/wasm-load.mjs", Buffer.concat([pinned, Buffer.from("\n")]));
  const edited = held.judge();
  assert.equal(edited.ok, false, edited.out);
  assert.match(edited.out, /EDITED\s+hosts\/web\/wasm-load\.mjs|NEW FILE\s+hosts\/web\/wasm-load\.mjs/);
});

test("a second hand-written file fails even while the loader stays pinned", () => {
  const pinned = readFileSync(loader);
  const held = repository({ "first/a.mjs": A, "hosts/web/wasm-load.mjs": pinned });
  held.put("other/n.mjs", "export const n = 1;\n");
  const extra = held.judge();
  assert.equal(extra.ok, false, extra.out);
  assert.match(extra.out, /NEW FILE/);
});

test("a renamed copy of the loader fails", () => {
  const pinned = readFileSync(loader);
  const held = repository({ "first/a.mjs": A, "hosts/web/wasm-load.mjs": pinned });
  held.put("hosts/web/wasm-load-copy.mjs", pinned);
  const renamed = held.judge();
  assert.equal(renamed.ok, false, renamed.out);
  assert.match(renamed.out, /NEW FILE/);
});

test("a second loader beside the pinned one fails", () => {
  const pinned = readFileSync(loader);
  const held = repository({ "first/a.mjs": A, "hosts/web/wasm-load.mjs": pinned });
  held.put("hosts/web/other-load.mjs", pinned);
  const second = held.judge();
  assert.equal(second.ok, false, second.out);
  assert.match(second.out, /NEW FILE/);
});
