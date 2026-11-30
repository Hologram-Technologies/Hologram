// The installer held to npm itself, over the real registry: for each project, npm writes its lockfile (and, for the
// first, its node_modules, scripts off) in a folder of its own, the installer does the same into a live tree, and every
// package's location, version and integrity, and every file's bytes, must be npm's. It needs the network and npm, so it
// runs only with INSTALL_WITNESS=1. Run 2026-11-30 with npm 11.11.1: 101 and 256 packages, 1,065 files, no difference.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { lstatSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { install, resolveTree } from "../install.mjs";
import { semverResolver } from "../semver.mjs";
import { memoryBacking, openStore } from "../store.mjs";
import { createVfs } from "../vfs.mjs";
import { kernels } from "./helpers.mjs";

const skip = process.env.INSTALL_WITNESS === "1" ? false : "INSTALL_WITNESS is not 1 (it needs the network and npm)";
const semver = semverResolver((line) => kernels.semver.decide(line));
const platform = { os: process.platform, cpu: process.arch };
const PROJECTS = [
  { name: "server", dependencies: { express: "^4.21.0", debug: "^4.3.0", chalk: "^4.1.2", semver: "^7.6.0", "@babel/code-frame": "^7.24.0", commander: "^9.0.0", yargs: "^17.7.0", ms: "^2.0.0" }, devDependencies: { typescript: "^5.4.0" }, files: true },
  { name: "frontend", dependencies: { react: "^18.3.1", "react-dom": "^18.3.1" }, devDependencies: { vite: "^5.4.0", "@vitejs/plugin-react": "^4.3.0", eslint: "^8.57.0", webpack: "^5.90.0", typescript: "^5.4.0" } },
];

for (const { files, ...manifest } of PROJECTS) {
  test(`${manifest.name}: the same tree as npm${files ? ", and the same files" : ""}`, { skip }, async () => {
    const dir = mkdtempSync(join(tmpdir(), "install-witness-"));
    try {
      writeFileSync(join(dir, "package.json"), JSON.stringify({ version: "1.0.0", ...manifest }));
      execSync(`npm install ${files ? "" : "--package-lock-only "}--ignore-scripts --no-audit --no-fund`, { cwd: dir, stdio: "ignore" });
      const npm = JSON.parse(readFileSync(join(dir, "package-lock.json"), "utf8")).packages;
      const { packages } = await resolveTree(JSON.parse(readFileSync(join(dir, "package.json"), "utf8")), { semver, platform, decide: (line) => kernels.install.decide(line) });
      const pick = (all) => Object.fromEntries(Object.entries(all).filter(([k]) => k !== "").map(([k, v]) => [k, [v.version, v.integrity]]));
      assert.deepEqual(pick(packages), pick(npm));
      if (!files) return;
      const disk = new Map();
      const walk = (d, rel) => { for (const name of readdirSync(d)) { const full = join(d, name), r = `${rel}/${name}`; const st = lstatSync(full); if (st.isDirectory()) walk(full, r); else if (st.isFile() && !r.startsWith("node_modules/.bin/") && r !== "node_modules/.package-lock.json") disk.set(r, readFileSync(full)); } };
      walk(join(dir, "node_modules"), "node_modules");
      const vfs = createVfs();
      vfs.fs.mkdir("/p", { recursive: true });
      vfs.fs.writeFile("/p/package.json", readFileSync(join(dir, "package.json")));
      await install({ fs: vfs.fs, cwd: "/p", semver, decide: (line) => kernels.install.decide(line), tree: (line) => kernels.tree.decide(line), store: openStore(memoryBacking(), kernels), platform });
      const ours = new Map();
      const w = (d) => { for (const name of vfs.fs.readdir(d)) { const full = `${d}/${name}`; const st = vfs.fs.lstat(full); if (st.isDirectory()) w(full); else if (st.isFile() && !full.startsWith("/p/node_modules/.bin/")) ours.set(full.slice(3), vfs.fs.readFile(full)); } };
      w("/p/node_modules");
      assert.deepEqual([...ours.keys()].sort(), [...disk.keys()].sort());
      for (const [path, bytes] of disk) assert.ok(Buffer.from(ours.get(path)).equals(bytes), path);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
}
