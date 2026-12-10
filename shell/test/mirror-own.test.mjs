// mirror-own.mjs: a kept page is named by its own bytes, any change shows, and the wallet's words carry the name.
import assert from "node:assert/strict";
import test from "node:test";
import { checkKept, keepPage, ownWords } from "../mirror-own.mjs";

const root = `blake3:${"ab".repeat(32)}`;

test("a kept page is named by its own bytes and checked by that name", () => {
  const k = keepPage({ url: "https://en.wikipedia.org/wiki/Holography", title: "Holography", root, at: "2026-12-10T16:00:00.000Z" });
  assert.match(k.name, /^blake3:[0-9a-f]{64}$/);
  assert.equal(keepPage({ ...k.record }).name, k.name, "the same page kept the same way has the same name");
  assert.ok(checkKept(k.record, k.name));
  assert.ok(!checkKept({ ...k.record, root: `blake3:${"cd".repeat(32)}` }, k.name), "another drawing of the page is another record");
  assert.ok(!checkKept({ ...k.record, url: "https://example.com/" }, k.name));
});

test("only a drawn web page is kept", () => {
  assert.throws(() => keepPage({ url: "file:///etc/passwd", root }), { code: "own.url" });
  assert.throws(() => keepPage({ url: "https://example.com/", root: "none" }), { code: "own.root" });
});

test("the wallet signs readable words that carry the record's name", () => {
  const k = keepPage({ url: "https://example.com/a", title: "A", root, at: "2026-12-10T16:00:00.000Z" });
  const w = ownWords(k);
  assert.ok(w.includes(k.name));
  assert.ok(w.includes("https://example.com/a"));
  assert.ok(w.length <= 1000);
});
