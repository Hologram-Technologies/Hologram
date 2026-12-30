// mirror-own.mjs: a kept page is named by its own bytes, any change shows, and the wallet's words carry the name.
import assert from "node:assert/strict";
import test from "node:test";
import { checkKept, keepPage, ownWords, upgradeKept, KEPT } from "../mirror-own.mjs";
import { labelOfCid } from "../kappa-cid.mjs";
import { decode } from "../kappa-blocks.mjs";
import { bytesOf } from "../mirror-own.mjs";
import { labelOf } from "../store.mjs";

const root = `blake3:${"ab".repeat(32)}`;

test("a kept page is named by its own bytes and checked by that name", () => {
  const k = keepPage({ url: "https://en.wikipedia.org/wiki/Holography", title: "Holography", root, at: "2026-12-10T16:00:00.000Z" });
  assert.equal(labelOfCid(k.name).codec, "dag-cbor", "named by the CIDv1 of its DAG-CBOR block");
  const block = decode(bytesOf(k.record));
  assert.equal(block.kind, KEPT);
  assert.equal(labelOfCid(block.root.cid ?? block.root).label, root, "the root is a CID link to the page's κ");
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

import { readFileSync } from "node:fs";
import { GATE, LIST, WHO, walletAsk, walletGate } from "../mirror-own.mjs";

test("the page's wallet list is the proved file, byte for byte", () => {
  assert.equal(LIST, readFileSync(new URL("../q-wallet.answers", import.meta.url), "utf8"));
});

test("what is not five whole numbers from 0 up is refused", () => {
  for (const bad of [undefined, null, true, false, "1", "0", 1.5, NaN, Infinity, -1]) {
    assert.equal(walletGate(0, 0, 1, 1, bad), 0);
    assert.equal(walletGate(0, bad, 1, 1, 1), 0);
    assert.equal(walletGate(bad, 0, 1, 1, 1), 0);
  }
  assert.equal(walletGate(0, -0, 1, 1, 1), 2);
});

test("walletGate keeps the five proved rules of QWallet on every input", () => {
  for (const who of [0, 1]) for (const ask of [0, 1, 2]) for (const w of [0, 1]) for (const t of [0, 1]) for (const d of [0, 1]) {
    const g = walletGate(who, ask, w, t, d);
    assert.ok(g === 0 || ask === 0, "only owning a page reaches the wallet");
    if (d === 0) assert.notEqual(g, 2, "nothing signed without the device check");
    if (w === 0) assert.equal(g, 0, "the words carry the page name");
    if (t === 0) assert.equal(g, 0, "test networks only");
    assert.equal(walletGate(1, ask, w, t, d), walletGate(0, ask, w, t, d), "Q gets no more than the person");
  }
});

test("walletAsk: a kept page becomes one request to show the person; anything else is null", () => {
  const k = keepPage({ url: "https://example.com/a", title: "A", root, at: "2026-12-10T16:00:00.000Z" });
  const a = walletAsk(k, { who: WHO.q });
  assert.equal(a.kind, "hologram/wallet-ask/1");
  assert.equal(a.who, "q");
  assert.ok(a.words.includes(k.name));
  assert.equal(walletAsk(k, { testNet: false }), null, "a main network is refused");
  assert.equal(walletAsk({ record: { ...k.record, url: "https://evil.example/" }, name: k.name }), null, "a record that is not its name is refused");
  assert.equal(GATE.signIt, 2);
});

test("a page kept in form 1 (JSON) is upgraded to form 2 once it checks; one that does not check is dropped", () => {
  const r1 = { kind: "hologram/kept-page/1", url: "https://example.com/a", title: "A", root, at: "2026-12-10T16:00:00.000Z" };
  const name1 = labelOf(new TextEncoder().encode(JSON.stringify(r1)));
  const up = upgradeKept({ record: r1, name: name1 });
  assert.equal(up.record.kind, KEPT);
  assert.ok(checkKept(up.record, up.name));
  assert.equal(up.name, keepPage({ ...r1 }).name);
  assert.equal(upgradeKept({ record: { ...r1, title: "B" }, name: name1 }), null);
  assert.equal(upgradeKept(up), up, "a form 2 page is kept as it is");
});

test("a piece whose block is over 262144 bytes is named by the first block of its chain", async () => {
  const { nameOfRecord, blockOfPiece } = await import("../mirror-keep.mjs");
  const { toBlocks, cidOfBlock } = await import("../kappa-blocks.mjs");
  const small = ["t", "hello"], big = ["t", "x".repeat(300000)];
  assert.equal(nameOfRecord(small), cidOfBlock(blockOfPiece(small)));
  assert.equal(nameOfRecord(big), toBlocks(blockOfPiece(big)).root);
  assert.throws(() => keepPage({ url: `https://example.com/${"a".repeat(270000)}`, root }), { code: "own.size" });
});
