// The mirror's ad stopping (mirror-block.mjs) against the LexLean model it replays (model/network/browser/app/src/MirrorBlock.lex.tex):
// the model's body is pinned, and its proved sentences are checked for every kind, switch and allowance up to 8.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { AD_HOSTS, LIST, REQUEST, patternsFor, requestKind, stopRequest } from "../mirror-block.mjs";

const model = readFileSync(new URL("../../../model/network/browser/app/src/MirrorBlock.lex.tex", import.meta.url), "utf8");
const bodyOf = (name) => model.match(new RegExp(`name: ${name},[\\s\\S]*?body: (.*),\\n`))?.[1];

test("the model's body is the one this list looks up", () => {
  assert.equal(bodyOf("stopRequest"), "(if ((on =? 1) && ((allowed =? 0) && (kind =? 1))) then 1 else 0)");
});

test("the page's list is the proved file, byte for byte", () => {
  assert.equal(LIST, readFileSync(new URL("../mirror-block.answers", import.meta.url), "utf8"));
});

test("what is not three whole numbers from 0 up still answers as it did", () => {
  for (const bad of [undefined, null, true, false, "1", "0", 1.5, NaN, Infinity, -1]) {
    assert.equal(stopRequest(bad, 1, 0), 0);
    assert.equal(stopRequest(1, bad, 0), 0);
    assert.equal(stopRequest(1, 1, bad), 0);
  }
  assert.equal(stopRequest(1, 1, -0), 1);
});

test("the proved sentences hold for the rule", () => {
  for (let k = 0; k <= 8; k += 1) for (let on = 0; on <= 8; on += 1) for (let a = 0; a <= 8; a += 1) {
    const s = stopRequest(k, on, a);
    assert.ok(s <= 1, "a request is stopped or let through");
    if (k === 0) assert.equal(s, 0, "the page itself is never stopped");
    if (on === 0) assert.equal(s, 0, "nothing is stopped when switched off");
    if (a === 1) assert.equal(s, 0, "nothing is stopped on a site the person allowed");
    if (s === 1) assert.equal(k, 1, "only requests to a listed host are stopped");
  }
});

test("requests fall in the expected kinds", () => {
  assert.equal(requestKind("news.example", "news.example"), REQUEST.page);
  assert.equal(requestKind("securepubads.g.doubleclick.net", "news.example"), REQUEST.listed);
  assert.equal(requestKind("cdn.example", "news.example"), REQUEST.other);
  assert.equal(requestKind("notdoubleclick.net", "news.example"), REQUEST.other);
  // A listed site opened on purpose is the page itself: nothing of it is stopped.
  assert.equal(requestKind("static.doubleclick.net", "www.doubleclick.net"), REQUEST.page);
});

test("the engine's patterns follow the switch and the person's allowance", () => {
  assert.equal(patternsFor("news.example").length, AD_HOSTS.length * 2);
  assert.deepEqual(patternsFor("news.example", { on: false }), []);
  assert.deepEqual(patternsFor("news.example", { allowed: true }), []);
  assert.deepEqual(patternsFor("www.taboola.com"), []);
});
