// How many workers a kernel's words hold (desk-kernel.mjs poolOf): one for all its words, a second only near a
// recycle, none while idle; and an answer does not depend on which other words the worker answered.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { poolOf, openWindowFrame, openFit, openKeys, uiKernel } from "../desk-kernel.mjs";

function fakes() {
  const made = [];
  const start = () => { const one = { asked: [], ended: false, ready: Promise.resolve(), end() { this.ended = true; }, ask(word, line) { this.asked.push(word); return Promise.resolve(`${word}:${line}`); } }; made.push(one); return one; };
  const timers = []; const later = (fn) => { timers.push(fn); return timers.length; }; const never = (id) => { if (id) timers[id - 1] = null; };
  return { made, start, later, never, idleNow: () => timers.splice(0).forEach((fn) => fn?.()) };
}

test("every word of a kernel is answered by the same one worker", async () => {
  const f = fakes(); const pool = poolOf({ start: f.start, later: f.later, never: f.never });
  assert.equal(pool.held(), 0);
  assert.equal(pool.open(), true);
  assert.equal(pool.open(), true);
  assert.equal(pool.held(), 1, "opening twice holds one");
  const words = ["window", "rules", "match", "wake", "means", "dock", "home", "rooms", "set", "fit", "keys"];
  const answers = await Promise.all(words.map((w) => pool.ask(w, "1 2")));
  assert.deepEqual(answers, words.map((w) => `${w}:1 2`));
  assert.equal(pool.held(), 1);
  assert.equal(f.made.length, 1);
});

test("the next worker is made only near a recycle, and the old one is ended at the swap", async () => {
  const f = fakes(); const pool = poolOf({ start: f.start, recycleAfter: 32, warmBefore: 8, later: f.later, never: f.never });
  let most = 0;
  for (let i = 1; i <= 100; i += 1) {
    await pool.ask("window", String(i));
    most = Math.max(most, pool.held());
    if (i === 23) assert.equal(pool.held(), 1, "no standby before the recycle is near");
    if (i === 24) assert.equal(pool.held(), 2, "the standby is made eight asks before");
    if (i === 33) assert.equal(pool.held(), 1, "the old worker is ended at the swap");
  }
  assert.equal(most, 2, "never more than two at once");
  assert.equal(f.made.filter((w) => !w.ended).length, pool.held());
  for (const w of f.made) assert.ok(w.asked.length <= 32);
});

test("a kernel not asked for a while is let go, and the next ask opens it again", async () => {
  const f = fakes(); const pool = poolOf({ start: f.start, later: f.later, never: f.never });
  await pool.ask("fit", "1 1");
  assert.equal(pool.held(), 1);
  f.idleNow();
  assert.equal(pool.held(), 0);
  assert.equal(await pool.ask("fit", "1 1"), "fit:1 1");
  assert.equal(pool.held(), 1);
});

test("where no worker can start, the ask says so and nothing is held", async () => {
  const pool = poolOf({ start: () => null });
  await assert.rejects(pool.ask("fit", "1 1"), { code: "desk.worker.none" });
  assert.equal(pool.held(), 0);
});

test("a word's answer does not depend on which other words the kernel answered before it", async () => {
  const shell = new URL("../", import.meta.url);
  const bytes = async (path) => new Uint8Array(await readFile(new URL(path, shell)));
  const alone = String(await openFit({ bytes })("1172 1227"));
  const fit = openFit({ bytes }), keys = openKeys({ bytes }), frame = openWindowFrame({ bytes });
  await keys("0"); await frame("0").catch(() => {}); await keys("1");
  assert.equal(String(await fit("1172 1227")), alone);
  await frame("1 2 3").catch(() => {});
  assert.equal(String(await fit("1172 1227")), alone);
});

// The kernel and its listing (uiKernel), from the site as it would answer: fetch and the service worker's releases are
// stood in for, the kernel is the real one. `site` is what the network gives, `held` what a release on this device has.
const SITE = "ui-kernel/", FILES = ["listing.json", "hologram-ui.holo"];
const good = Object.fromEntries(await Promise.all(FILES.map(async (name) => [name, new Uint8Array(await readFile(new URL(`../${SITE}${name}`, import.meta.url)))])));
const other = new TextEncoder().encode(JSON.stringify({ address: `blake3:${"0".repeat(64)}` }));
async function from({ site, held = {}, online = true }, work) {
  const kept = new Map(Object.entries(held)), asked = [], was = { fetch: globalThis.fetch, caches: globalThis.caches };
  const nameOf = (url) => String(url).split("/").pop();
  globalThis.caches = { keys: async () => ["holospace-shell-1", "holospace-ide"], open: async (name) => ({ delete: async (url) => name === "holospace-shell-1" && kept.delete(nameOf(url)) }) };
  globalThis.fetch = async (url, { method = "GET", cache = "default" } = {}) => {
    const name = nameOf(url); asked.push(`${method} ${name} ${cache}`);
    const bytes = method === "GET" && kept.has(name) ? kept.get(name) : online ? site[name] : null;
    if (!online && !bytes) throw new TypeError("fetch failed");
    return bytes ? new Response(method === "HEAD" ? null : bytes) : new Response(null, { status: 404 });
  };
  try { return await work({ asked, kept }); } finally { Object.assign(globalThis, was); }
}

test("a kernel that is the one its listing names opens, asked for once", async () => {
  await from({ site: good }, async ({ asked }) => {
    assert.match(String(await (await uiKernel()).ask("fit", "1172 1227")), /^[0-9 ]+$/);
    assert.deepEqual(asked.sort(), ["GET hologram-ui.holo default", "GET listing.json default"]);
  });
});

test("a kept listing of another release is read once more past what is kept, and then the kernel opens", async () => {
  await from({ site: good, held: { ...good, "listing.json": other } }, async ({ asked, kept }) => {
    assert.match(String(await (await uiKernel()).ask("fit", "1172 1227")), /^[0-9 ]+$/);
    assert.equal(kept.size, 0, "both are taken out of the release first");
    assert.deepEqual(asked.filter((a) => a.endsWith("reload")).sort(), ["GET hologram-ui.holo reload", "GET listing.json reload"]);
  });
});

test("a pair that still differs is refused, and so are a damaged kernel and a listing that is none", async () => {
  const damaged = good["hologram-ui.holo"].slice(); damaged[damaged.length >> 1] ^= 1;
  for (const site of [{ ...good, "listing.json": other }, { ...good, "hologram-ui.holo": damaged }, { ...good, "listing.json": new TextEncoder().encode("<html>") }]) {
    await from({ site }, async ({ asked }) => {
      await assert.rejects(uiKernel(), { code: "desk.kernel.mixed" });
      assert.equal(asked.filter((a) => a.startsWith("GET")).length, 4, "asked for twice, never more");
    });
  }
});

test("with no network what is kept is left where it is, and a file that never arrives is said to be missing", async () => {
  await from({ site: {}, held: { ...good, "listing.json": other }, online: false }, async ({ kept }) => {
    await assert.rejects(uiKernel(), { code: "desk.kernel.mixed" });
    assert.deepEqual([...kept.keys()].sort(), [...FILES].sort());
  });
  await from({ site: {}, online: false }, () => assert.rejects(uiKernel(), { code: "desk.kernel.missing" }));
  await from({ site: { "listing.json": good["listing.json"] } }, () => assert.rejects(uiKernel(), { code: "desk.kernel.missing" }));
});
