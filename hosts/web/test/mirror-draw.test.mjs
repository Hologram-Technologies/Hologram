// The mirror's draw rules (mirror-draw.mjs) against the LexLean model they replay (model/network/browser/app/src/MirrorDraw.lex.tex).
// The model's proved sentences are checked here for every kind up to 64, and the model's two bodies are pinned, so a
// change to either side without the other fails.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { ATTR, NODE, attrKind, drawNode, keepAttr, nodeKind } from "../mirror-draw.mjs";

const model = readFileSync(new URL("../../../model/network/browser/app/src/MirrorDraw.lex.tex", import.meta.url), "utf8");
const bodyOf = (name) => model.match(new RegExp(`name: ${name},[\\s\\S]*?body: (.*),\\n`))?.[1];

test("the model's bodies are the ones these tables replay", () => {
  assert.equal(bodyOf("drawNode"), "(if ((kind =? 0) || (kind =? 5)) then 0 else (if (kind =? 2) then 2 else 1))");
  assert.equal(bodyOf("keepAttr"), "(if (kind =? 0) then 0 else 1)");
});

test("the proved sentences hold for the tables", () => {
  for (let k = 0; k <= 64; k += 1) {
    const d = drawNode(k);
    assert.ok(d <= 2, "every node is drawn, dropped or held");
    if (d === 0) assert.ok(k === NODE.plain || k === NODE.sheet, "only plain nodes and sheets are drawn");
    if (d === 2) assert.equal(k, NODE.frame, "only a frame holds its place");
    if (k >= 7) assert.equal(d, 1, "a node of no known kind is dropped");
    if (keepAttr(k) === 0) assert.equal(k, ATTR.plain, "only plain attributes are kept");
  }
  assert.equal(drawNode(NODE.script), 1);
  assert.equal(drawNode(-1), 1);
  assert.equal(drawNode(1.5), 1);
});

test("tags and attributes fall in the expected kinds", () => {
  assert.equal(drawNode(nodeKind("script", [])), 1);
  assert.equal(drawNode(nodeKind("noscript", [])), 1);
  assert.equal(drawNode(nodeKind("iframe", [["src", "https://a.example/"]])), 2);
  assert.equal(drawNode(nodeKind("embed", [])), 1);
  assert.equal(drawNode(nodeKind("base", [])), 1);
  assert.equal(drawNode(nodeKind("meta", [["http-equiv", "refresh"]])), 1);
  assert.equal(drawNode(nodeKind("link", [["rel", "stylesheet"]])), 0);
  assert.equal(drawNode(nodeKind("link", [["rel", "preload"]])), 1);
  assert.equal(drawNode(nodeKind("div", [])), 0);
  assert.equal(keepAttr(attrKind("onclick", "x()")), 1);
  assert.equal(keepAttr(attrKind("OnLoad", "x()")), 1);
  assert.equal(keepAttr(attrKind("href", " JavaScript:alert(1)")), 1);
  assert.equal(keepAttr(attrKind("srcdoc", "<p>")), 1);
  assert.equal(keepAttr(attrKind("class", "a b")), 0);
  assert.equal(keepAttr(attrKind("href", "https://a.example/")), 0);
});
