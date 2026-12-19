// The release gate (tools/release-gate.mjs): the site is published only when the newest promotion moves the
// checkpoint the site serves. Keys are made here with WebCrypto; nothing is stored.
//   node --test tools/release-gate.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promote } from "../hosts/web/kappa-channel.mjs";
import { decide, manifestOf, commitOf } from "./release-gate.mjs";

const subtle = globalThis.crypto.subtle;
const A = "a".repeat(40), B = "b".repeat(40), C = "c".repeat(40);

async function signers(n) {
  const pairs = await Promise.all(Array.from({ length: n }, () => subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"])));
  const keys = await Promise.all(pairs.map(async (p) => new Uint8Array(await subtle.exportKey("raw", p.publicKey))));
  return { keys, priv: pairs.map((p) => p.privateKey) };
}

/** A channel of releases of `commits`, each signed by the first `k` of 3 keys, 2 needed. */
async function channel(commits, k = 2) {
  const { keys, priv } = await signers(3);
  const blocks = new Map();
  const chain = [];
  for (const [seq, commit] of commits.entries()) {
    const m = manifestOf(commit); blocks.set(m.cid, m.bytes);
    const prev = chain[seq - 1] ?? null;
    const by = Array.from({ length: seq === 0 ? 2 : k }, (_, i) => ({ index: i, privateKey: priv[i] }));
    const p = await promote({ channel: "gethologram", seq, prev: prev?.cid ?? null, root: chain[0]?.cid ?? null, head: m.cid, keys, need: 2 }, by);
    blocks.set(p.cid, p.bytes); chain.push(p);
  }
  return { blocks, chain, keys, priv, pin: { root: chain[0].cid } };
}

const same = () => [];
const onlyReleases = () => ["deploy/releases/x"];

test("a manifest names one commit, and its bytes are its CID", () => {
  const m = manifestOf(A);
  assert.equal(commitOf(m.cid, m.bytes), A);
  assert.throws(() => commitOf(m.cid, manifestOf(B).bytes), { code: "release.manifest" });
});

test("no pinned channel: nothing is published", async () => {
  const r = await decide({ pin: null, blocks: new Map(), live: null, building: A, changed: same });
  assert.equal(r.deploy, false);
});

test("the first release publishes; the same release again does not", async () => {
  const { blocks, chain, pin } = await channel([A]);
  assert.equal((await decide({ pin, blocks, live: null, building: A, changed: onlyReleases })).deploy, true);
  const again = await decide({ pin, blocks, live: chain[0].bytes, building: A, changed: onlyReleases });
  assert.equal(again.deploy, false);
  assert.match(again.why, /already current/);
});

test("a newer release publishes; an older one served by the site does not move back", async () => {
  const { blocks, chain, pin } = await channel([A, B, C]);
  assert.equal((await decide({ pin, blocks, live: chain[1].bytes, building: C, changed: same })).deploy, true);
  // The site already serves seq 2, and only seq 0 and 1 are committed: the newest committed is older.
  const older = new Map([...blocks].filter(([cid]) => cid !== chain[2].cid));
  const r = await decide({ pin, blocks: older, live: chain[2].bytes, building: B, changed: same });
  assert.equal(r.deploy, false);
  assert.match(r.why, /older than the checkpoint/);
});

test("a release signed by one key where two are needed is refused", async () => {
  const { blocks, chain, pin } = await channel([A, B], 1);
  await assert.rejects(decide({ pin, blocks, live: chain[0].bytes, building: B, changed: same }), { code: "channel.signature" });
});

test("a build that differs from the released commit outside deploy/releases is not published", async () => {
  const { blocks, pin } = await channel([A]);
  const r = await decide({ pin, blocks, live: null, building: B, changed: () => ["hosts/web/home.mjs", "deploy/releases/x"] });
  assert.equal(r.deploy, false);
  assert.match(r.why, /outside deploy\/releases: hosts\/web\/home\.mjs/);
});

test("a promotion on another channel is not this site's release", async () => {
  const mine = await channel([A]);
  const theirs = await channel([B]);
  const r = await decide({ pin: mine.pin, blocks: theirs.blocks, live: null, building: B, changed: same });
  assert.equal(r.deploy, false);
  assert.match(r.why, /no promotion on the pinned channel/);
});

test("two promotions at the newest seq are a conflict", async () => {
  const { blocks, chain, keys, priv, pin } = await channel([A, B]);
  const m = manifestOf(C); blocks.set(m.cid, m.bytes);
  const fork = await promote({ channel: "gethologram", seq: 1, prev: chain[0].cid, root: chain[0].cid, head: m.cid, keys, need: 2 }, [{ index: 0, privateKey: priv[0] }, { index: 1, privateKey: priv[1] }]);
  blocks.set(fork.cid, fork.bytes);
  await assert.rejects(decide({ pin, blocks, live: chain[0].bytes, building: C, changed: same }), { code: "channel.conflict" });
});

test("the command, on a real repository: every path that changed since the released commit counts", async () => {
  const root = fileURLToPath(new URL("../", import.meta.url)), dir = mkdtempSync(join(tmpdir(), "release-gate-"));
  const git = (...a) => execFileSync("git", ["-c", "user.name=test", "-c", "user.email=test@example.invalid", "-c", "core.autocrlf=false", ...a], { cwd: dir, encoding: "utf8" }).trim();
  const commit = () => { git("add", "-A"); git("commit", "-q", "-m", "x"); return git("rev-parse", "HEAD"); };
  const gate = () => execFileSync(process.execPath, ["tools/release-gate.mjs", "--live", join(dir, "absent")], { cwd: dir, encoding: "utf8" });
  const put = (cid, bytes) => writeFileSync(join(dir, "deploy/releases", cid), bytes);
  try {
    git("init", "-q");
    cpSync(join(root, "tools/release-gate.mjs"), join(dir, "tools/release-gate.mjs"));
    // What the gate loads, and no more of hosts/web/.
    for (const path of ["hash", "hash.mjs", "kappa-rules", "kappa-blocks.mjs", "kappa-channel.mjs", "kappa-cid.mjs", "kappa-decide.mjs", "vendor/prism-code"]) cpSync(join(root, "hosts", "web", path), join(dir, "hosts", "web", path), { recursive: true });
    mkdirSync(join(dir, "deploy/releases"), { recursive: true });
    writeFileSync(join(dir, "page.html"), "a page of the site\n".repeat(40));
    const { keys, priv } = await signers(3), by = [0, 1].map((index) => ({ index, privateKey: priv[index] }));
    const sign = async (of, prev) => {
      const m = manifestOf(of), p = await promote({ channel: "gethologram", seq: prev ? 1 : 0, prev: prev?.cid ?? null, root: prev?.cid ?? null, head: m.cid, keys, need: 2 }, by);
      put(m.cid, m.bytes); put(p.cid, p.bytes); return p;
    };
    const first = await sign(commit(), null);
    writeFileSync(join(dir, "deploy/release-channel.json"), JSON.stringify({ root: first.cid }));
    await sign(commit(), first); commit();
    assert.match(gate(), /^deploy=true$/m);
    git("mv", "page.html", "deploy/releases/page.html"); commit();
    assert.match(gate(), /^deploy=false\nwhy=this commit differs from the released .* page\.html$/m);
  } finally { rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); }
});
