// The hologram.skill/1 form, held to its bytes (SKILL-06, open): one record, the exact module text it is written as,
// the BLAKE3 label of that text, and the CID of its one block (as the hub reader names it). Another repository that reads or writes this form
// (holohub.io) holds the same vector: a change to the writer that moves a byte fails here before it moves a κ.
import assert from "node:assert/strict";
import test from "node:test";
import { blake3, toHex } from "../hash.mjs";
import { decode, fromBlocks, toBlocks } from "../kappa-blocks.mjs";
import { labelOfCid } from "../kappa-cid.mjs";
import { memoryBacking, openStore } from "../store.mjs";
import { kernels } from "./helpers.mjs";
import { SKILL_SCHEMA, getText, lexleanOf, openSkills, recordOfLexlean } from "../q-skills.mjs";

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
  const { root: cid, blocks } = toBlocks(utf8.encode(lexleanOf(RECORD)));
  for (const [, bytes] of blocks) await store.putBlob(bytes);
  assert.equal(cid, CID);
  assert.deepEqual(labelOfCid(cid), { label: BLOCK_LABEL, codec: "dag-cbor" });
  assert.notEqual(labelOfCid(cid).label, LABEL, "the CID names the block's bytes; the label names the text's");
  const block = await store.getBlob(BLOCK_LABEL);
  assert.equal(block.length, 1514);
  const map = decode(block);
  assert.deepEqual(Object.keys(map), ["data"]);
  assert.equal(new TextDecoder().decode(map.data), TEXT);
  const back = await fromBlocks(cid, async (one) => store.getBlob(labelOfCid(one).label));
  assert.deepEqual(recordOfLexlean(new TextDecoder().decode(back), TOOLS), RECORD);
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

// LexLean refuses a bare percent sign, and every space character but the plain one, anywhere in a source (LLL1002): the
// writer gives each by its number. Skills kept before that hold them bare, and are still read under their own label.
const withText = (also) => { const r = structuredClone(RECORD); r.calls[1].args[1].slot.lit = also; return r; };
const textWith = (written) => TEXT.replace('"a \\"q\\" b"', () => `"${written}"`);

test("hologram.skill/1: a percent sign and an unusual space are written by their numbers, and read back as themselves", () => {
  const cases = [["50% off", "50\\u0025 off"], ["\\%", "\\\\\\u0025"], ["\\u0025", "\\\\u0025"], ["\\u0025%", "\\\\u0025\\u0025"],
    ["a b\u0085c　d﻿e", "a\\u00a0b\\u0085c\\u3000d\\ufeffe"], ["a b c", "a\\u2028b\\u2029c"]];
  for (const [value, written] of cases) {
    const record = withText(value);
    assert.equal(lexleanOf(record), textWith(written));
    assert.deepEqual(recordOfLexlean(textWith(written), TOOLS), record);
  }
});

test("hologram.skill/1: a text kept with those characters bare is still read; one that mixes the two, or numbers any other character, is refused", () => {
  for (const value of ["50% off", "a b", "a b"]) assert.deepEqual(recordOfLexlean(textWith(value), TOOLS), withText(value));
  for (const written of ["5% and 6\\u0025", "\\u0035", "\\u00A0"]) assert.throws(() => recordOfLexlean(textWith(written), TOOLS), (e) => e.code === "skill.text", written);
});

test("hologram.skill/1: a skill kept with a bare percent sign is rewritten in the one spelling when the old list is converted, and is not kept a second time", async () => {
  const store = openStore(memoryBacking(new Map()), kernels);
  const { label: old } = await store.putBlob(utf8.encode(textWith("50% off")));
  const label = labelOfCid(toBlocks(utf8.encode(textWith("50\\u0025 off"))).root).label; // kept as one object: the BLAKE3 of its block
  // And one that names a tool not connected now: converted and kept, not dropped; it runs once the tool is there.
  const waiting = { schema: "hologram.skill/1", words: [{ lit: "plug" }, { hole: 0 }], calls: [{ tool: "plugin.look", args: [{ name: "q", slot: { hole: 0 } }] }], from: "person", tainted: false };
  const { label: pending } = await store.putBlob(utf8.encode(JSON.stringify(waiting)));
  const manifest = await store.putBlob(utf8.encode(JSON.stringify({ schema: "hologram.skills/1", prev: null, skills: [{ label: old, said: "" }, { label: pending, said: "" }] })));
  await store.setTag("holospace/skills", "skills", manifest.label, { expect: null });
  const skills = openSkills({ store, tools: () => TOOLS });
  assert.equal((await skills.match("docs lean now")).label, label, "it answers under the label of the one spelling");
  assert.notEqual(label, old);
  assert.equal(await skills.save(withText("50% off")), label);
  assert.equal((await skills.list()).length, 2);
  assert.deepEqual(await skills.dropped(), [], "nothing is dropped for a tool not connected");
  assert.equal(await skills.match("plug news"), null, "not runnable while its tool is not there");
  const plugged = openSkills({ store, tools: () => new Set([...TOOLS, "plugin.look"]) });
  assert.deepEqual((await plugged.match("plug news")).calls, [{ name: "plugin.look", input: { q: "news" } }], "it runs once the tool connects");
  assert.notEqual(await store.getTag("holospace/skills", "skills"), manifest.label, "the old list is not read again");
  // A kept list whose later block is not here yet is not read, and never taken for the old list: nothing is converted.
  const { keptText, putText } = await import("../q-skills.mjs");
  const many = Array.from({ length: 4000 }, (_, i) => `blake3:${toHex(blake3(utf8.encode(String(i))))}`);
  const big = await putText(store, keptText(many));
  await store.setTag("holospace/skills", "skills", big);
  const { blocks } = toBlocks(utf8.encode(keptText(many)));
  const later = labelOfCid([...blocks.keys()].find((cid) => labelOfCid(cid).label !== big)).label;
  const partial = { ...store, getBlob: async (at) => (at === later ? null : store.getBlob(at)) };
  await assert.rejects(openSkills({ store: partial, tools: () => TOOLS }).list(), (e) => e.code === "skill.missing");
  assert.equal(await store.getTag("holospace/skills", "skills"), big, "the tag is unchanged");
  const other = await skills.save(withText("60% off"));
  assert.notEqual(other, label);
  assert.equal(await getText(store, other), textWith("60\\u0025 off"));
});
