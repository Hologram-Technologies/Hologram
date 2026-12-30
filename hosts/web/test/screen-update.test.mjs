// The home page's first tree, wrapped as a screen update (model/foundation/screen). The page's current code comes from
// an uncertified build (ahead.json certified: false, LexLean 8cc842abbc). A k shows bytes are unchanged, not that a
// result is correct. Collision resistance of BLAKE3 is assumed, not proved.
//
// The refusal decision is read from hosts/web/screen-update.answers, the model's proved list of 32 fact cases
// (has last, same model, predecessor ok, sequence ok, repeated: each 0 or 1). That list does not cover every update
// record: addresses are not enumerated. Computing those five facts from the records is plumbing. The DOM stand-in
// below is only so page/render.mjs can draw in Node; it is not a second renderer.
import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { names, roots } from "../page/model/ahead.mjs";
import { RUNTIME } from "../page/ts-runtime.mjs";
import { sender, receiver } from "../page/stream.mjs";
import { createRenderer } from "../page/render.mjs";
import { canonical, recordAddress } from "../page/kappa.mjs";
import { kappa } from "../page/vendor/prism-code-0.11.14/src/blake3.mjs";
import { openAnswers } from "../browser-act.mjs";

class El {
  constructor(tag) {
    this.tagName = String(tag).toUpperCase();
    this.children = [];
    this.attrs = {};
    this.style = { setProperty() {}, removeProperty() {} };
    this.className = "";
    this.dataset = {};
    this.hidden = false;
    this.namespaceURI = "http://www.w3.org/1999/xhtml";
  }
  addEventListener() {}
  setAttribute(k, v) { this.attrs[k] = v; }
  removeAttribute(k) { delete this.attrs[k]; }
  append(...xs) { this.children.push(...xs); }
  replaceChildren(...xs) { this.children = xs; }
  querySelector() { return null; }
  querySelectorAll() { return []; }
  getBoundingClientRect() { return { bottom: 0, top: 0, left: 0, width: 0, height: 0 }; }
  matches() { return false; }
  closest() { return null; }
  animate() { return { finished: Promise.resolve() }; }
  remove() {}
}

function installDom() {
  globalThis.Element = El;
  globalThis.document = {
    createElement: (t) => new El(t),
    createElementNS: (_n, t) => new El(t),
    createTextNode: (t) => ({ data: t }),
    body: new El("body"),
    hidden: false,
  };
  globalThis.getComputedStyle = () => ({ getPropertyValue: () => "" });
  globalThis.matchMedia = () => ({ matches: true });
  globalThis.innerHeight = 800;
  globalThis.innerWidth = 1200;
  globalThis.devicePixelRatio = 1;
}

const ahead = JSON.parse(await readFile(new URL("../page/model/ahead.json", import.meta.url), "utf8"));
const answers = await readFile(new URL("../screen-update.answers", import.meta.url), "utf8");
const judge = openAnswers(answers);
const ANSWER = ["accept", "wrong predecessor", "sequence gap", "wrong model", "repeated"];

function firstHomeTree() {
  const values = names.map((n) => RUNTIME[n]);
  const fns = {};
  for (const [k, make] of Object.entries(roots)) fns[k] = make(...values);
  const model = fns.turn(fns.fresh(), 1n, 0n, "");
  return fns.home(800n, 0n, model, null, null, null, null, null, null, "", null);
}

function updateOf({ model, previous, seq, root }) {
  return { model, previous, root, seq };
}

function facts(last, cand) {
  const hasLast = last ? 1 : 0;
  const sameModel = !last || last.model === cand.model ? 1 : 0;
  const predOk = !last ? (cand.previous == null ? 1 : 0) : (cand.previous === last.k ? 1 : 0);
  const seqOk = !last ? (cand.seq === 0 ? 1 : 0) : (cand.seq === last.seq + 1 ? 1 : 0);
  const repeated = last && cand.k === last.k ? 1 : 0;
  return [hasLast, sameModel, predOk, seqOk, repeated];
}

function decide(last, cand) {
  return ANSWER[judge(...facts(last, cand))];
}

test("the page's ahead build is uncertified, and the first home tree checks, addresses and draws", async () => {
  assert.equal(ahead.certified, false);
  const tree = firstHomeTree();
  const frame = sender().frame(tree);
  assert.ok(frame.nodes.length > 0);
  for (const [address, node] of frame.nodes) assert.equal(recordAddress(node), address);
  const built = receiver().take(frame);
  const record = updateOf({ model: ahead.model, previous: null, seq: 0, root: frame.root });
  const text = canonical(record);
  const k = kappa(new TextEncoder().encode(text));
  assert.equal(k, recordAddress(record));
  assert.equal(decide(null, { ...record, k }), "accept");
  installDom();
  const mount = new El("div");
  const drawn = createRenderer(mount, {
    hosts: ["example.org", "example.net"],
    media: { lazy() {}, play() {}, font() {}, forget() {}, adopt() {} },
    onEvent() {},
  }).render(built);
  assert.ok(drawn.nodes > 0);
  assert.equal(mount.children.length, 1);
});

test("a tampered node is refused by the stream receiver", () => {
  const frame = sender().frame(firstHomeTree());
  const [address, node] = frame.nodes[0];
  const tampered = { ...node, f: node.f.map((v, i) => (i === 0 ? `${v}x` : v)) };
  assert.notEqual(recordAddress(tampered), address);
  assert.throws(() => receiver().take({ root: frame.root, nodes: [[address, tampered], ...frame.nodes.slice(1)] }), /does not match its address/);
});

test("a tampered update record does not keep its address", () => {
  const frame = sender().frame(firstHomeTree());
  const record = updateOf({ model: ahead.model, previous: null, seq: 0, root: frame.root });
  const k = recordAddress(record);
  const tampered = { ...record, seq: 1 };
  assert.notEqual(recordAddress(tampered), k);
  assert.notEqual(kappa(new TextEncoder().encode(canonical(tampered))), k);
});

test("a wrong predecessor is refused by the proved answer list", () => {
  const frame = sender().frame(firstHomeTree());
  const first = updateOf({ model: ahead.model, previous: null, seq: 0, root: frame.root });
  const last = { ...first, k: recordAddress(first) };
  assert.equal(decide(null, last), "accept");
  const wrong = updateOf({ model: ahead.model, previous: "blake3:" + "0".repeat(64), seq: 1, root: frame.root });
  wrong.k = recordAddress(wrong);
  assert.equal(decide(last, wrong), "wrong predecessor");
  const gap = updateOf({ model: ahead.model, previous: last.k, seq: 3, root: frame.root });
  gap.k = recordAddress(gap);
  assert.equal(decide(last, gap), "sequence gap");
  const other = updateOf({ model: "blake3:" + "1".repeat(64), previous: last.k, seq: 1, root: frame.root });
  other.k = recordAddress(other);
  assert.equal(decide(last, other), "wrong model");
  assert.equal(decide(last, last), "repeated");
});
