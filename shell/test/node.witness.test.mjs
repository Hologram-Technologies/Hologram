// Packages from the npm registry, run by the in-tab Node runtime and by Node itself: npm installs them in a folder of
// its own and Node runs the program there; install.mjs installs the same package.json into a live tree and the
// runtime runs the same program; stdout and the exit code must be Node's. It needs the network and npm, so it runs
// only with INSTALL_WITNESS=1.
import assert from "node:assert/strict";
import { execFileSync, execSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { install } from "../install.mjs";
import { spawnNode } from "../node-host.mjs";
import { decisionTable } from "../resolve.mjs";
import { semverResolver } from "../semver.mjs";
import { createVfs } from "../vfs.mjs";
import { kernels } from "./helpers.mjs";

const skip = process.env.INSTALL_WITNESS === "1" ? false : "INSTALL_WITNESS is not 1 (it needs the network and npm)";
const PACKAGE = { name: "witness", version: "1.0.0", dependencies: { semver: "^7.6.0", ms: "^2.1.3", chalk: "^4.1.2", debug: "^4.3.0", "lodash.get": "^4.4.2", uuid: "^9.0.0" } };
const PROGRAM = `
const semver = require("semver"), ms = require("ms"), chalk = require("chalk"), debug = require("debug")("witness");
const get = require("lodash.get"), { validate } = require("uuid");
console.log(semver.satisfies("1.2.3", "^1.0.0"), semver.inc("1.2.3", "minor"), semver.maxSatisfying(["1.0.0", "1.5.0", "2.0.0"], "^1"), semver.valid("v2.0.0-rc.1"));
console.log(ms("2 days"), ms(60000), ms(90061000, { long: true }));
console.log(chalk.red("plain when piped"), chalk.level, typeof debug, debug.enabled);
console.log(get({ a: { b: [1, { c: 3 }] } }, "a.b[1].c"), validate("6ec0bd7f-11c0-43da-975e-2a8ad9ebae0b"), validate("nope"));
`;

test("packages from the registry run in the tab as they run in Node", { skip }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "node-packages-"));
  try {
    writeFileSync(join(dir, "package.json"), JSON.stringify(PACKAGE));
    writeFileSync(join(dir, "main.js"), PROGRAM);
    execSync("npm install --ignore-scripts --no-audit --no-fund", { cwd: dir, stdio: "ignore" });
    const node = execFileSync(process.execPath, ["main.js"], { cwd: dir, encoding: "utf8", env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot } });

    const vfs = createVfs();
    vfs.fs.mkdir("/w", { recursive: true });
    vfs.fs.writeFile("/w/package.json", JSON.stringify(PACKAGE));
    vfs.fs.writeFile("/w/main.js", PROGRAM);
    const report = await install({ fs: vfs.fs, cwd: "/w", semver: semverResolver((l) => kernels.semver.decide(l)), decide: (l) => kernels.install.decide(l), tree: (l) => kernels.tree.decide(l) });
    let out = "";
    const run = await spawnNode({ vfs, argv: ["main.js"], cwd: "/w", root: "/w", table: await decisionTable((l) => kernels.resolve.decide(l), (l) => kernels.format.decide(l)), onOutput: (fd, text) => { if (fd === 1) out += text; } });
    const code = await run.exit;
    assert.equal(code, 0, out);
    assert.equal(out, node.replace(/\r\n/g, "\n"));
    assert.ok(report.packages >= 6);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
