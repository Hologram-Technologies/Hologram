// A site as one κ object opened from any mirror (kappa-site.mjs). Mirrors here are Maps behind a fake fetch: one
// honest, one that changes a byte, one down, one a release behind, one that names a promotion nobody signed.
import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { ready } from "../hash.mjs";
import { promote, CHANNEL_REPOSITORY } from "../kappa-channel.mjs";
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
  const app = new Uint8Array(readFileSync(new URL("../kappa-rules/kappa-storage.holo", import.meta.url))), rules = packRules(app);
  assert.match(dec.decode(m.get("index.html")), new RegExp(`"rules":"${rules.version}"`), "the loader names the rules app by its κ");
  for (const cid of rules.blocks.keys()) assert.ok(m.has(".kappa/blocks/" + cid), "every block of the rules app is on the mirror");
  assert.deepEqual(await readRules(rules.version, async (cid) => m.get(".kappa/blocks/" + cid)), app);
  assert.equal(m.has("kappa-rules/kappa-storage.holo"), false, "and not as a plain file beside the loader");
  const home = dec.decode(m.get("index.html"));
  assert.match(home, /<head><script type="module">/); assert.match(home, /hello/, "the page's own text, for readers without JavaScript");
  assert.equal(m.has("hub.css"), false, "assets stay blocks only");
  assert.match(dec.decode(m.get("404.html")), /Opening holohub/);
  assert.equal([...m.keys()].filter((k) => k.startsWith(".kappa/blocks/")).length, new Set([...r0.blocks.keys(), ...rules.blocks.keys()]).size, "the release's blocks and the rules app's, nothing else");
});

// KN-44: the kept checkpoint is used only when its bytes are its name; otherwise it counts as absent, and the device
// opens no version older than the last one it took whole. Each case plants one change in the device's own keep.
const A = "https://a.example/";
async function seenV2() {
  const r0 = await release(0), root = r0.cid, r1 = await release(1, r0, root), r2 = await release(2, r1, root);
  const upTo = (r, ...rs) => ({ [A]: mirrorFiles({ channel: root, tip: r.cid, blocks: new Map(rs.flatMap((x) => [...x.blocks])) }) });
  const keep = new Map(), held = new Map();
  const s = await openSite({ channel: root, mirrors: [A], keep, held, fetcher: fetcherFor(upTo(r2, r0, r1, r2)) });
  assert.equal(s.seq, 2);
  const tag = `tag:${CHANNEL_REPOSITORY}:${root}`, blob = `blob:${keep.get(tag)}`;
  return { r0, r1, r2, root, keep, held, upTo, tag, blob };
}
test("KN-44: a checkpoint whose bytes are not its name counts as absent; the newest version is found again and the checkpoint is good after", async () => {
  const { r0, r1, r2, root, keep, held, upTo, blob } = await seenV2();
  keep.set(blob, enc.encode("other bytes"));
  const s = await openSite({ channel: root, mirrors: [A], keep, held, fetcher: fetcherFor(upTo(r2, r0, r1, r2)) });
  assert.equal(s.seq, 2); assert.ok(["keep", "take"].includes(s.taken));
  const again = await openSite({ channel: root, keep, held, fetcher: fetcherFor({}) });
  assert.equal(again.taken, "keep", "with no mirror at all the checkpoint is used again: it is good");
});

test("KN-44: with the checkpoint changed and only an older version offered, the older one is refused as not newer and the last whole one opens", async () => {
  const { r0, r1, root, keep, held, upTo, blob } = await seenV2();
  keep.set(blob, enc.encode("other bytes"));
  const s = await openSite({ channel: root, mirrors: [A], keep, held, fetcher: fetcherFor(upTo(r1, r0, r1)) });
  assert.equal(s.seq, 2); assert.equal(s.taken, "held");
  assert.equal(dec.decode((await s.file("index.html")).bytes), "<h1>holohub v2</h1>");
  assert.ok(s.refused.some((r) => r.why === "release.not-newer"), "the older version is refused by name");
});

test("KN-44: with the checkpoint changed and every mirror down, the last whole version opens", async () => {
  const { root, keep, held, blob } = await seenV2();
  keep.set(blob, enc.encode("other bytes"));
  const s = await openSite({ channel: root, mirrors: [A], keep, held, fetcher: fetcherFor({ [A]: "down" }) });
  assert.equal(s.seq, 2); assert.equal(s.taken, "held");
});

test("KN-44: with nothing changed the site opens as before, and the history is not walked again", async () => {
  const { r0, r1, r2, root, keep, held, upTo } = await seenV2();
  const asked = [], fetcher = fetcherFor(upTo(r2, r0, r1, r2));
  const s = await openSite({ channel: root, mirrors: [A], keep, held, fetcher: (url, o) => { asked.push(url); return fetcher(url, o); } });
  assert.equal(s.seq, 2); assert.equal(s.taken, "keep");
  assert.ok(!asked.some((u) => u.includes(r0.cid) || u.includes(r1.cid)), "no earlier promotion is asked for");
});

test("KN-44: a checkpoint whose bytes are gone counts as absent, and the newest version opens", async () => {
  const { r0, r1, r2, root, keep, held, upTo, blob } = await seenV2();
  keep.delete(blob);
  const s = await openSite({ channel: root, mirrors: [A], keep, held, fetcher: fetcherFor(upTo(r2, r0, r1, r2)) });
  assert.equal(s.seq, 2);
});

test("KN-44: a record of the last whole version that is not a record counts as none, as on a new device", async () => {
  const { r0, r1, r2, root, keep, held, upTo } = await seenV2();
  keep.set(`whole:${root}`, "not a record");
  const s = await openSite({ channel: root, mirrors: [A], keep, held, fetcher: fetcherFor(upTo(r2, r0, r1, r2)) });
  assert.equal(s.seq, 2); assert.equal(s.taken, "take");
});
