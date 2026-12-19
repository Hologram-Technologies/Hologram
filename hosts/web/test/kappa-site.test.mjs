// A site as one κ object opened from any mirror (kappa-site.mjs). Mirrors here are Maps behind a fake fetch: one
// honest, one that changes a byte, one down, one a release behind, one that names a promotion nobody signed.
import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { ready } from "../hash.mjs";
import { promote } from "../kappa-channel.mjs";
import { packSite, mirrorFiles, openSite, keysFor, MIRROR_FILE } from "../kappa-site.mjs";
await ready;

const enc = new TextEncoder(), dec = new TextDecoder();
const keys = await Promise.all([0, 1, 2].map(async () => { const k = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]); return { ...k, raw: new Uint8Array(await crypto.subtle.exportKey("raw", k.publicKey)) }; }));
const by = (...ix) => ix.map((i) => ({ index: i, privateKey: keys[i].privateKey }));
const site = (n) => new Map([["index.html", enc.encode(`<h1>holohub v${n}</h1>`)], ["models/index.html", enc.encode(`models v${n}`)], ["hub.css", enc.encode("body{}")], ["big.bin", new Uint8Array(900000).map((_, i) => (i * n) & 255)]]);
async function release(n, prev = null, root = null, signers = by(0, 1)) {
  const s = packSite(site(n));
  const p = await promote({ channel: "holohub", seq: prev ? prev.seq + 1 : 0, prev: prev?.cid ?? null, root, head: s.version, keys: keys.map((k) => k.raw), need: 2 }, signers);
  return { ...s, cid: p.cid, seq: prev ? prev.seq + 1 : 0, blocks: new Map([...s.blocks, [p.cid, p.bytes]]) };
}
const fetcherFor = (mirrors) => async (url) => {
  const m = Object.entries(mirrors).find(([base]) => url.startsWith(base));
  if (!m || m[1] === "down") throw new TypeError("fetch failed");
  const b = m[1].get(url.slice(m[0].length));
  return b ? new Response(b, { status: 200 }) : new Response(null, { status: 404 });
};

test("any mirror opens the same site; a lying, lagging or dead mirror costs nothing but time", async () => {
  const r0 = await release(0), root = r0.cid, r1 = await release(1, r0, root);
  const all = new Map([...r0.blocks, ...r1.blocks]);
  const honest = mirrorFiles({ channel: root, tip: r1.cid, blocks: all });
  const tampered = new Map(honest); for (const [k, v] of tampered) if (k.startsWith(".kappa/blocks/") && v.length > 1000) { const x = v.slice(); x[500] ^= 1; tampered.set(k, x); }
  const behind = mirrorFiles({ channel: root, tip: r0.cid, blocks: r0.blocks });
  const mirrors = { "https://a.example/": tampered, "https://b.example/": "down", "https://c.example/": behind, "https://d.example/": honest };
  const keep = new Map();
  const s = await openSite({ channel: root, mirrors: Object.keys(mirrors), keep, fetcher: fetcherFor(mirrors) });
  assert.equal(s.version, r1.version); assert.equal(s.seq, 1);
  assert.equal(dec.decode((await s.file("index.html")).bytes), "<h1>holohub v1</h1>");
  assert.deepEqual((await s.file("big.bin")).bytes, site(1).get("big.bin"), "large files come back whole from whichever mirror holds the right bytes");
  assert.ok(s.mirrors().find((m) => m.name === "https://a.example/").struck, "the mirror that changed a byte is struck");
  // Later the lagging mirror is asked first: the device keeps the newer version it already checked.
  const s2 = await openSite({ channel: root, mirrors: ["https://c.example/", "https://d.example/"], keep, fetcher: fetcherFor(mirrors) });
  assert.equal(s2.seq, 1, "a mirror that is behind cannot move this device back");
  await assert.rejects(openSite({ channel: root, mirrors: ["https://c.example/"], keep, fetcher: fetcherFor(mirrors) }), (e) => e.code === "release.list-not-promoted", "with only the lagging mirror, it says so rather than show the older site");
});

test("a promotion not signed by enough of the keys, or for another channel, never opens", async () => {
  const r0 = await release(0), root = r0.cid;
  const forged = await release(9, r0, root, by(2)); // one signer where two are needed
  const m = { "https://evil.example/": mirrorFiles({ channel: root, tip: forged.cid, blocks: new Map([...r0.blocks, ...forged.blocks]) }) };
  const s = await openSite({ channel: root, mirrors: Object.keys(m), fetcher: fetcherFor(m) });
  assert.equal(s.seq, 0, "the forged tip is refused; the channel's own first release opens");
  assert.equal(s.refused[0].why, "channel.signature");
  const other = await release(5);
  await assert.rejects(openSite({ channel: other.cid, mirrors: Object.keys(m), fetcher: fetcherFor(m) }), (e) => e.code === "release.promotion-missing");
});

test("paths map to files as a static host maps them", () => {
  assert.deepEqual(keysFor("/"), ["index.html"]);
  assert.deepEqual(keysFor("/models/"), ["models/index.html"]);
  assert.deepEqual(keysFor("/models"), ["models", "models/index.html", "models.html"]);
  assert.deepEqual(keysFor("/hub.css"), ["hub.css"]);
  assert.equal(MIRROR_FILE, ".kappa/mirror.json");
});

test("a mirror carries the loader, the blocks and, when asked, each page's own HTML with the loader added", async () => {
  const { mirrorBuild, workerScript } = await import("../kappa-site-build.mjs");
  const r0 = await release(0);
  const pages = new Map([["index.html", enc.encode("<!doctype html><html><head><title>t</title></head><body>hello</body></html>")], ["hub.css", enc.encode("x")]]);
  const m = await mirrorBuild({ channel: r0.cid, tip: r0.cid, blocks: r0.blocks, mirrors: ["https://a.example/"], pages });
  // The worker is one classic script at the root, the same bytes the shell's pinned bundler makes, with no import left.
  assert.deepEqual(m.get("kappa-site-sw.js"), await workerScript());
  assert.doesNotMatch(dec.decode(m.get("kappa-site-sw.js")), /^\s*(import|export)\s/m, "a classic script: no module statement");
  assert.equal([...m.keys()].filter((k) => k.startsWith(".kappa/loader/")).length, 0, "no module files beside it");
  // The rules app travels as a κ object among the blocks, named by the loader, and reads back byte for byte.
  const { packRules, readRules } = await import("../kappa-site.mjs");
  const app = new Uint8Array(readFileSync(new URL("../../../model/storage/content-store/kappa-storage.holo", import.meta.url))), rules = packRules(app);
  assert.match(dec.decode(m.get("index.html")), new RegExp(`"rules":"${rules.version}"`), "the loader names the rules app by its κ");
  for (const cid of rules.blocks.keys()) assert.ok(m.has(".kappa/blocks/" + cid), "every block of the rules app is on the mirror");
  assert.deepEqual(await readRules(rules.version, async (cid) => m.get(".kappa/blocks/" + cid)), app);
  assert.equal(m.has("kappa-rules/kappa-storage.holo"), false, "and not as a plain file beside the loader");
  const home = dec.decode(m.get("index.html"));
  assert.match(home, /<head><script type="module">/); assert.match(home, /hello/, "the page's own text, for readers without JavaScript");
  assert.equal(m.has("hub.css"), false, "assets stay blocks only");
  assert.match(dec.decode(m.get("404.html")), /Opening services/holohub/);
  assert.equal([...m.keys()].filter((k) => k.startsWith(".kappa/blocks/")).length, new Set([...r0.blocks.keys(), ...rules.blocks.keys()]).size, "the release's blocks and the rules app's, nothing else");
});
