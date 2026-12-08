// What an image must carry to be a node (machine/alpine-node/needs.json), held to the build that is measured, and
// holo-kube's one rule: a file is kept only when its SHA-256 is the one the image was baked with. No machine runs
// here. Each test names the defect that would make it fail.
import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const here = fileURLToPath(new URL("../machine/alpine-node/", import.meta.url));
const read = (name) => readFileSync(join(here, name), "utf8");
const needs = JSON.parse(read("needs.json"));

test("the needs list is the measured build's: its packages, boot modules, sysctls, services and files", () => {
  // Defect: the desktop's bake following a list the measured node image does not follow.
  const build = read("build.sh");
  const apk = build.slice(build.indexOf("apk add"), build.indexOf("for s in devfs"));
  for (const name of needs.packages) assert.match(apk, new RegExp(`(^|\\s)${name}(\\s|$)`), `${name} is installed by build.sh`);
  assert.deepEqual(read("modules").split(/\s+/).filter(Boolean), needs.modulesAtBoot);
  for (const [key, value] of Object.entries(needs.sysctls)) assert.ok(build.includes(`${key}=${value}`), `${key} is set by build.sh`);
  for (const [level, services] of Object.entries(needs.openrc)) if (Array.isArray(services)) assert.ok(build.includes(`for s in ${services.join(" ")}; do rc-update add $s ${level}`), `${level} services`);
  assert.ok(build.includes(`rc_cgroup_mode="${needs.openrc.cgroupMode}"`));
  for (const file of needs.files) { assert.ok(existsSync(join(here, file.from)), `${file.from} is in this folder`); assert.ok(build.includes(`$here/${file.from}`), `${file.from} is installed by build.sh`); }
  for (const name of needs.modulesOnDemand) assert.ok(!(name in needs.modulesNotNeeded));
  for (const name of needs.fetchedWhenAsked.names) assert.match(read("SHA256SUMS"), new RegExp(`^[0-9a-f]{64}  ${name.replaceAll(".", "\\.")}$`, "m"), `${name} has its SHA-256 in SHA256SUMS`);
  assert.ok(read("holo-kube").includes(needs.fetchedWhenAsked.from), "holo-kube fetches from the release the list names");
});

const sh = spawnSync("sh", ["-c", "command -v wget && command -v sha256sum"], { encoding: "utf8" });
const can = process.platform !== "win32" && sh.status === 0;
test("holo-kube keeps a file only with the baked SHA-256, fetches once, makes the token once, and hands over to holo-node", { skip: can ? false : "needs a POSIX sh with wget and sha256sum" }, async () => {
  // Defects: a file with other bytes kept; a second start fetching again; a token readable by others or made anew;
  // a comment in the baked list read as a hash (found on a real machine, where the right k3s was refused).
  const files = { k3s: Buffer.from("#!/bin/sh\necho k3s\n"), "k3s-airgap-images-amd64.tar.zst": Buffer.from("images") };
  let served = 0, wrong = false;
  const server = createServer((request, response) => { served++; const body = files[request.url.slice(1)]; if (!body) return response.writeHead(404).end(); response.end(wrong ? Buffer.from("other bytes") : body); });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  try {
    const root = mkdtempSync(join(tmpdir(), "holo-kube-"));
    mkdirSync(join(root, "usr/local/share/holo-node"), { recursive: true });
    writeFileSync(join(root, "usr/local/share/holo-node/SHA256SUMS"), "# k3s for amd64: a comment whose second word is a file's name, as the baked list has\n" + Object.entries(files).map(([name, body]) => `${createHash("sha256").update(body).digest("hex")}  ${name}\n`).join(""));
    const said = join(root, "handed-over");
    const node = join(root, "node.sh");
    writeFileSync(node, `#!/bin/sh\necho "$@" > "${said}"\n`); chmodSync(node, 0o755);
    const env = { ...process.env, HOLO_ROOT: root, HOLO_NODE: node, HOLO_K3S_FROM: `http://127.0.0.1:${server.address().port}/` };
    // Not spawnSync: the server the script fetches from is in this process, and must answer while the script runs.
    const run = (...args) => new Promise((done) => { const child = spawn("sh", [join(here, "holo-kube"), ...args], { env }); let stderr = ""; child.stderr.on("data", (d) => { stderr += d; }); child.on("close", (status) => done({ status, stderr })); });

    wrong = true;
    const refused = await run("start");
    assert.equal(refused.status, 5, refused.stderr);
    assert.match(refused.stderr, /not the [0-9a-f]{64} this image was baked with; nothing was kept/);
    assert.ok(!existsSync(join(root, "usr/local/bin/k3s")) && !existsSync(join(root, "usr/local/bin/k3s.part")), "nothing of the wrong bytes is left");
    assert.ok(!existsSync(said), "and holo-node was not reached");

    wrong = false; served = 0;
    const started = await run("start");
    assert.equal(started.status, 0, started.stderr);
    assert.equal(served, 2);
    assert.equal(execFileSync(join(root, "usr/local/bin/kubectl"), { encoding: "utf8" }), "k3s\n", "kubectl is k3s");
    const token = readFileSync(join(root, "etc/holo-node/token"), "utf8");
    assert.match(token, /^[0-9a-f]{48}$/);
    assert.equal(statSync(join(root, "etc/holo-node/token")).mode & 0o077, 0, "the token is its owner's only");
    assert.equal(readFileSync(said, "utf8"), `1 server ${token}\n`);

    assert.equal((await run("start")).status, 0);
    assert.equal(served, 2, "what is already here with the right SHA-256 is not fetched again");
    assert.equal(readFileSync(join(root, "etc/holo-node/token"), "utf8"), token, "and the token is the same");
    assert.equal((await run("bogus")).status, 2);
  } finally { server.close(); }
});
