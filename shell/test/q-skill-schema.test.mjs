// The hologram.skill/1 form, held to its bytes (SKILL-06, open): one record, the exact module text it is written as,
// the BLAKE3 label of that text, and the CID of its one block. Another repository that reads or writes this form
// (holohub.io) holds the same vector: a change to the writer that moves a byte fails here before it moves a κ.
import assert from "node:assert/strict";
import test from "node:test";
import { blake3, toHex } from "../hash.mjs";
import { decode } from "../kappa-blocks.mjs";
import { labelOfCid } from "../kappa-cid.mjs";
import { memoryBacking, openStore } from "../store.mjs";
import { kernels } from "./helpers.mjs";
import { SKILL_SCHEMA, lexleanOf, recordOfLexlean, putSkill, getSkill } from "../q-skills.mjs";

const TOOLS = new Set(["web.open", "web.part"]);
const RECORD = Object.freeze({
  schema: "hologram.skill/1",
  words: [{ lit: "docs" }, { hole: 0 }, { lit: "now" }],
  calls: [
    { tool: "web.open", args: [{ name: "url", slot: { hole: 0 } }] },
    { tool: "web.part", args: [{ name: "part", slot: { lit: 0 } }, { name: "also", slot: { lit: 'a "q" b' } }, { name: "flag", slot: { lit: true } }] },
  ],
  from: "agent", tainted: true, received: false,
});
const TEXT = [
  "\\begin{lexlean}{Skill}",
  "\\useglossary{lexlean.std.bool@1.2.0}",
  "\\useglossary{lexlean.std.nat@1.2.0}",
  "\\useglossary{prism.arch@1.0.0}",
  "\\title{Text application model}",
  "\\begin{semanticmodule}",
  "inductive{name: Slot, type_parameters: [], parameters: [], constructors: [{name: text, fields: [String]}, {name: num, fields: [Nat]}, {name: flag, fields: [Bool]}, {name: hole, fields: [Nat]}, {name: numHole, fields: [Nat]}]}",
  "inductive{name: Arg, type_parameters: [], parameters: [], constructors: [{name: arg, fields: [String, Slot]}]}",
  "inductive{name: Call, type_parameters: [], parameters: [], constructors: [{name: call, fields: [String, (List Arg)]}]}",
  'definition{name: schema, parameters: [], result: String, body: "hologram.skill/1"}',
  'definition{name: words, parameters: [], result: (List Slot), body: (cons (ctor Slot.text "docs") (cons (ctor Slot.hole 0) (cons (ctor Slot.text "now") (nil Slot))))}',
  'definition{name: calls, parameters: [], result: (List Call), body: (cons (ctor Call.call "web.open" (cons (ctor Arg.arg "url" (ctor Slot.hole 0)) (nil Arg))) (cons (ctor Call.call "web.part" (cons (ctor Arg.arg "part" (ctor Slot.num 0)) (cons (ctor Arg.arg "also" (ctor Slot.text "a \\"q\\" b")) (cons (ctor Arg.arg "flag" (ctor Slot.flag true)) (nil Arg))))) (nil Call)))}',
  'definition{name: madeBy, parameters: [], result: String, body: "agent"}',
  "definition{name: untrusted, parameters: [], result: Bool, body: true}",
  "definition{name: received, parameters: [], result: Bool, body: false}",
  "\\end{semanticmodule}",
  "\\end{lexlean}",
  "",
].join("\n");
const LABEL = "blake3:e016bf0cc3f46108fb35b1762979c8cc82c1cdb9b9d7cb3d0bd99aa3ed343be1";
const CID = "bafyr4iafxwoy3zdr76r5clsl55yalesw4ey35y64sedmduarde3zdkvvqu";
const BLOCK_LABEL = "blake3:05bd9d8de471ffa3d12e4bef70059256e131bee3dc9106c1d011193791aab585";
const utf8 = new TextEncoder();

test("hologram.skill/1: the record is written as exactly this text, and the text is read back as the record", () => {
  assert.equal(SKILL_SCHEMA, "hologram.skill/1");
  assert.equal(lexleanOf(RECORD), TEXT);
  assert.equal(utf8.encode(TEXT).length, 1505);
  assert.deepEqual(recordOfLexlean(TEXT, TOOLS), RECORD);
});

test("hologram.skill/1: the label is the BLAKE3 of the text's UTF-8 bytes, and the store names it so", async () => {
  assert.equal(`blake3:${toHex(blake3(utf8.encode(TEXT)))}`, LABEL);
  const store = openStore(memoryBacking(new Map()), kernels);
  assert.equal((await store.putBlob(utf8.encode(lexleanOf(RECORD)))).label, LABEL);
});

test("hologram.skill/1: as blocks it is one DAG-CBOR block { data: the text }, named by a CID that is not the text's label", async () => {
  const store = openStore(memoryBacking(new Map()), kernels);
  const cid = await putSkill(store, RECORD);
  assert.equal(cid, CID);
  assert.deepEqual(labelOfCid(cid), { label: BLOCK_LABEL, codec: "dag-cbor" });
  assert.notEqual(labelOfCid(cid).label, LABEL, "the CID names the block's bytes; the label names the text's");
  const block = await store.getBlob(BLOCK_LABEL);
  assert.equal(block.length, 1514);
  const map = decode(block);
  assert.deepEqual(Object.keys(map), ["data"]);
  assert.equal(new TextDecoder().decode(map.data), TEXT);
  assert.deepEqual(await getSkill(store, cid, TOOLS), RECORD);
});

test("hologram.skill/1: only the writer's own text is read: another line end, space, order or schema is refused", () => {
  const refused = (text) => assert.throws(() => recordOfLexlean(text, TOOLS), (e) => e.code === "skill.text");
  refused(TEXT.replace(/\n/g, "\r\n"));
  refused(TEXT.slice(0, -1));
  refused(`${TEXT}\n`);
  refused(TEXT.replace("body: true}", "body: true }"));
  refused(TEXT.replace("hologram.skill/1", "hologram.skill/2"));
  const lines = TEXT.split("\n"); [lines[11], lines[12]] = [lines[12], lines[11]];
  refused(lines.join("\n"));
});

test("hologram.skill/1: a call's values keep the order they were given in, so another order is another skill", () => {
  const swapped = structuredClone(RECORD); swapped.calls[1].args.reverse();
  assert.notEqual(lexleanOf(swapped), TEXT);
  assert.deepEqual(recordOfLexlean(lexleanOf(swapped), TOOLS), swapped);
});
