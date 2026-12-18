// What a device takes (kappa-site.mjs, by the hub's rule Kappa.Release.opensAnswer): a release is opened only when a signed promotion names it and
// every file of it is held under its own κ. Anything else is refused by name, and the release already held keeps
// opening, also with no mirror at all. Each case here plants one fault. Mirrors are Maps behind a fake fetch.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ready } from "../hash.mjs";
import { promote } from "../kappa-channel.mjs";
import { packSite, mirrorFiles, openSite } from "../kappa-site.mjs";
await ready;

const enc = new TextEncoder(), dec = new TextDecoder();
const keys = await Promise.all([0, 1, 2].map(async () => { const k = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]); return { ...k, raw: new Uint8Array(await crypto.subtle.exportKey("raw", k.publicKey)) }; }));
const by = (...ix) => ix.map((i) => ({ index: i, privateKey: keys[i].privateKey }));
const site = (n) => new Map([["index.html", enc.encode(`<h1>v${n}</h1>`)], ["app.js", enc.encode(`run(${n})`)], ["big.bin", new Uint8Array(600000).map((_, i) => (i * (n + 3)) & 255)]]);
async function release(n, prev = null, root = null, signers = by(0, 1)) {
  const s = packSite(site(n));
  const p = await promote({ channel: "hologram", seq: prev ? prev.seq + 1 : 0, prev: prev?.cid ?? null, root, head: s.version, keys: keys.map((k) => k.raw), need: 2 }, signers);
  return { ...s, cid: p.cid, seq: prev ? prev.seq + 1 : 0, blocks: new Map([...s.blocks, [p.cid, p.bytes]]) };
}
const fetcherFor = (mirrors) => async (url) => {
  const m = Object.entries(mirrors).find(([base]) => url.startsWith(base));
  if (!m || m[1] === "down") throw new TypeError("fetch failed");
  const b = m[1].get(url.slice(m[0].length));
  return b ? new Response(b, { status: 200 }) : new Response(null, { status: 404 });
};
const A = "https://a.example/";
const page = async (s) => dec.decode((await s.file("index.html")).bytes);
/** A device that has opened release 0 whole from an honest mirror: { r0, root, keep, held }. */
async function visited() {
  const r0 = await release(0), root = r0.cid, keep = new Map(), held = new Map();
  const m = { [A]: mirrorFiles({ channel: root, tip: r0.cid, blocks: r0.blocks }) };
  const s = await openSite({ channel: root, mirrors: [A], keep, held, fetcher: fetcherFor(m) });
  assert.equal(s.seq, 0); assert.equal(s.taken, "take");
  return { r0, root, keep, held };
}

test("a whole release that a signed step names is taken, and asked again it is kept", async () => {
  const { r0, root, keep, held } = await visited();
  const r1 = await release(1, r0, root);
  const m = { [A]: mirrorFiles({ channel: root, tip: r1.cid, blocks: new Map([...r0.blocks, ...r1.blocks]) }) };
  const s = await openSite({ channel: root, mirrors: [A], keep, held, fetcher: fetcherFor(m) });
  assert.equal(s.seq, 1); assert.equal(s.taken, "take"); assert.equal(await page(s), "<h1>v1</h1>"); assert.deepEqual(s.refused, []);
  const again = await openSite({ channel: root, mirrors: [A], keep, held, fetcher: fetcherFor(m) });
  assert.equal(again.seq, 1); assert.equal(again.taken, "keep");
});

test("with no mirror at all, the release held opens whole", async () => {
  const { root, keep, held } = await visited();
  const s = await openSite({ channel: root, mirrors: [A], keep, held, fetcher: fetcherFor({ [A]: "down" }) });
  assert.equal(s.seq, 0); assert.equal(s.taken, "keep"); assert.equal(await page(s), "<h1>v0</h1>");
  assert.deepEqual((await s.file("big.bin")).bytes, site(0).get("big.bin"));
});

test("planted: a step signed by one key where two are needed is refused, and the held release keeps opening", async () => {
  const { r0, root, keep, held } = await visited();
  const forged = await release(9, r0, root, by(2));
  const m = { [A]: mirrorFiles({ channel: root, tip: forged.cid, blocks: new Map([...r0.blocks, ...forged.blocks]) }) };
  const s = await openSite({ channel: root, mirrors: [A], keep, held, fetcher: fetcherFor(m) });
  assert.equal(s.seq, 0); assert.equal(await page(s), "<h1>v0</h1>");
  assert.deepEqual(s.refused.map((r) => r.why), ["channel.signature"]);
});

test("planted: one changed byte in a file of a signed release refuses the release, and no file of it is ever served", async () => {
  const { r0, root, keep, held } = await visited();
  const r1 = await release(1, r0, root);
  const files = mirrorFiles({ channel: root, tip: r1.cid, blocks: new Map([...r0.blocks, ...r1.blocks]) });
  let changed = 0;
  for (const [k, v] of files) if (k.startsWith(".kappa/blocks/") && r1.blocks.has(k.slice(14)) && !r0.blocks.has(k.slice(14)) && v.length > 100000 && !changed) { const x = v.slice(); x[70000] ^= 1; files.set(k, x); changed += 1; }
  assert.equal(changed, 1);
  const s = await openSite({ channel: root, mirrors: [A], keep, held, fetcher: fetcherFor({ [A]: files }) });
  assert.equal(s.seq, 0, "the release held stays the one opened"); assert.equal(s.taken, "held");
  assert.equal(await page(s), "<h1>v0</h1>"); assert.equal(dec.decode((await s.file("app.js")).bytes), "run(0)", "a page never mixes two releases");
  assert.deepEqual(s.refused.map((r) => r.why), ["release.files"]);
  // An honest mirror later: the same signed release is now whole, and is taken.
  const honest = { "https://b.example/": mirrorFiles({ channel: root, tip: r1.cid, blocks: new Map([...r0.blocks, ...r1.blocks]) }) };
  const later = await openSite({ channel: root, mirrors: ["https://b.example/"], keep, held, fetcher: fetcherFor(honest) });
  assert.equal(later.seq, 1); assert.equal(later.taken, "take"); assert.equal(await page(later), "<h1>v1</h1>");
});

test("planted: a first visit that cannot hold every file opens nothing", async () => {
  const r0 = await release(0), root = r0.cid;
  const files = mirrorFiles({ channel: root, tip: r0.cid, blocks: r0.blocks });
  for (const [k, v] of files) if (k.startsWith(".kappa/blocks/") && v.length > 100000) { files.delete(k); break; }
  await assert.rejects(openSite({ channel: root, mirrors: [A], keep: new Map(), held: new Map(), fetcher: fetcherFor({ [A]: files }) }), (e) => e.code === "release.files");
});

test("planted: an older signed step does not move a device back", async () => {
  const { r0, root, keep, held } = await visited();
  const r1 = await release(1, r0, root);
  const newer = { [A]: mirrorFiles({ channel: root, tip: r1.cid, blocks: new Map([...r0.blocks, ...r1.blocks]) }) };
  await openSite({ channel: root, mirrors: [A], keep, held, fetcher: fetcherFor(newer) });
  const older = { [A]: mirrorFiles({ channel: root, tip: r0.cid, blocks: r0.blocks }) };
  const s = await openSite({ channel: root, mirrors: [A], keep, held, fetcher: fetcherFor(older) });
  assert.equal(s.seq, 1); assert.equal(s.taken, "keep"); assert.equal(await page(s), "<h1>v1</h1>");
});

test("planted: a second successor of the same step is refused as a conflict, and the first keeps opening", async () => {
  const { r0, root, keep, held } = await visited();
  const r1 = await release(1, r0, root), other = await release(2, r0, root);
  assert.equal(other.seq, 1); assert.notEqual(other.cid, r1.cid);
  const first = { [A]: mirrorFiles({ channel: root, tip: r1.cid, blocks: new Map([...r0.blocks, ...r1.blocks]) }) };
  await openSite({ channel: root, mirrors: [A], keep, held, fetcher: fetcherFor(first) });
  const second = { [A]: mirrorFiles({ channel: root, tip: other.cid, blocks: new Map([...r0.blocks, ...other.blocks]) }) };
  const s = await openSite({ channel: root, mirrors: [A], keep, held, fetcher: fetcherFor(second) });
  assert.equal(s.seq, 1); assert.equal(await page(s), "<h1>v1</h1>");
  assert.deepEqual(s.refused.map((r) => r.why), ["channel.conflict"]);
});

test("without a store of its own, the blocks are held for the call: the release is still taken whole", async () => {
  const r0 = await release(0), root = r0.cid;
  const m = { [A]: mirrorFiles({ channel: root, tip: r0.cid, blocks: r0.blocks }) };
  const s = await openSite({ channel: root, mirrors: [A], fetcher: fetcherFor(m) });
  assert.equal(s.seq, 0); assert.equal(s.taken, "take"); assert.equal(await page(s), "<h1>v0</h1>");
});

test("the rule's answer for every case of its three facts (the hub's opensAnswer, from the built rules app)", async () => {
  const { take } = await import("../kappa-decide.mjs");
  const cases = [[2, true, true, "keep"], [2, true, false, "keep"], [1, true, true, "take"], [1, true, false, "take"], [1, false, true, "held"], [2, false, true, "held"], [1, false, false, "none"], [2, false, false, "none"], [6, false, true, "held"], [6, false, false, "none"]];
  for (const [step, whole, other, answer] of cases) assert.equal(await take({ step, listK: 1, headK: 1, whole, other }), answer, `step ${step}, whole ${whole}, other ${other}`);
  assert.equal(await take({ step: 1, listK: 1, headK: 2, whole: true, other: false }), "none", "a list that is not the one the head names is never taken");
  assert.equal(await take({ step: 1, listK: 0, headK: 0, whole: true, other: true }), "held", "a list not read is never taken");
  const { why } = await import("../kappa-decide.mjs");
  assert.equal(await why({ step: 1, listK: 1, headK: 2, whole: true }), "release.list-not-promoted");
  assert.equal(await why({ step: 6, listK: 0, headK: 0, whole: false }), "release.promotion-missing");
});

test("the note is believed only in one store with no failed read: every other case measures (the hub's measureAnswer)", async () => {
  const { files } = await import("../kappa-decide.mjs");
  assert.equal(await files({ step: 2, oneStore: true, readFailed: false }), "recorded");
  for (const f of [{ step: 1, oneStore: true, readFailed: false }, { step: 6, oneStore: true, readFailed: false }, { step: 2, oneStore: false, readFailed: false }, { step: 2, oneStore: true, readFailed: true }, { step: 2 }])
    assert.equal(await files(f), "measure", JSON.stringify(f));
  const { ask } = await import("../kappa-decide.mjs");
  for (const bad of [[0x66, 2, 3, 2], [0x66, 8, 1, 2], [0x74, 1, 1, 1, 3, 1], [0x74, 0, 1, 1, 1, 2], [0x77, 1, 1, 1, 3]])
    assert.equal(await ask(Uint8Array.from(bad)), "refuse: malformed", "a value outside its range is refused at the route: " + bad);
});

test("planted: a block of the current release is lost from the one store; the read fails, and the next opening measures and opens nothing broken", async () => {
  const r0 = await release(0), root = r0.cid, store = new Map();
  const keep = { get: async (k) => store.get("k:" + k), set: async (k, v) => { store.set("k:" + k, v); } };
  const held = { get: async (c) => store.get("b:" + c), set: async (c, b) => { store.set("b:" + c, b); } };
  const m = { [A]: mirrorFiles({ channel: root, tip: r0.cid, blocks: r0.blocks }) };
  const first = await openSite({ channel: root, mirrors: [A], keep, held, oneStore: true, fetcher: fetcherFor(m) });
  assert.equal(first.taken, "take");
  const big = [...store.keys()].find((k) => k.startsWith("b:") && store.get(k).length > 100000); store.delete(big);
  const down = fetcherFor({ [A]: "down" });
  const s = await openSite({ channel: root, mirrors: [A], keep, held, oneStore: true, fetcher: down });
  assert.equal(s.taken, "keep", "the note is believed: one store, no failed read yet");
  await assert.rejects(s.file("big.bin"));
  await assert.rejects(openSite({ channel: root, mirrors: [A], keep, held, oneStore: true, fetcher: down }), (e) => e.code === "release.files", "after the failed read the files are measured, and a release with a file missing is not opened");
  const again = await openSite({ channel: root, mirrors: [A], keep, held, oneStore: true, fetcher: fetcherFor(m) });
  assert.equal(again.taken, "keep", "an honest mirror makes it whole again, and it is the release already current"); assert.deepEqual((await again.file("big.bin")).bytes, site(0).get("big.bin"));
});
