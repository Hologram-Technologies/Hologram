// How many workers a kernel's words hold (desk-kernel.mjs poolOf): one for all its words, a second only near a
// recycle, none while idle; and an answer does not depend on which other words the worker answered.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { poolOf, openWindowFrame, openFit, openKeys } from "../desk-kernel.mjs";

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
