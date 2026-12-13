// Skills read from a hub's bucket (q-skills-hub.mjs, SKILL-07, open): every block checked by openStorage, every text
// held to its key and to the writer's own form, every record shaped against this device's tools. A holder is never
// trusted, and a skill that arrives is kept off.
import assert from "node:assert/strict";
import test from "node:test";
import { blake3, toHex, ready } from "../hash.mjs";
import { putObject, writeBucket } from "../kappa-bucket.mjs";
import { toBlocks } from "../kappa-blocks.mjs";
import { heldSource } from "../kappa-sources.mjs";
import { openStorage } from "../kappa-storage.mjs";
import { memoryBacking, openStore } from "../store.mjs";
import { kernels } from "./helpers.mjs";
import { lexleanOf, openSkills, recordFromAsk, said } from "../q-skills.mjs";
import { MODULES, holohubSources, keepFromHub, skillsFromHub } from "../q-skills-hub.mjs";
await ready;

const TOOLS = new Set(["web.open", "web.part"]);
const utf8 = new TextEncoder();
const hex = (bytes) => toHex(blake3(bytes));
const ask = (words, calls, tools = TOOLS) => recordFromAsk({ words, calls }, { from: "person", tools });
const docs = lexleanOf(ask("docs <t>", [{ tool: "web.open", input: { url: "<t>" } }]));
const part = lexleanOf(ask("section <n>", [{ tool: "web.part", input: { part: "<n>" } }]));
const other = lexleanOf(ask("fly <x>", [{ tool: "drone.fly", input: { to: "<x>" } }], new Set(["drone.fly"])));
const arrived = lexleanOf({ ...ask("news <t>", [{ tool: "web.open", input: { url: "<t>" } }]), received: true });
const loose = docs.replace("body: false}", "body: false }");

const files = new Map([
  [`${MODULES}${hex(utf8.encode(docs))}.lex.tex`, utf8.encode(docs)],
  [`${MODULES}${hex(utf8.encode(part))}.lex.tex`, utf8.encode(part)],
  [`${MODULES}${hex(utf8.encode(other))}.lex.tex`, utf8.encode(other)],
  [`${MODULES}${hex(utf8.encode(arrived))}.lex.tex`, utf8.encode(arrived)],
  [`${MODULES}${hex(utf8.encode(loose))}.lex.tex`, utf8.encode(loose)],
  [`${MODULES}${"0".repeat(64)}.lex.tex`, utf8.encode(part)],
  [`${MODULES}notes.txt`, utf8.encode("not a module")],
  ["prose-skill/SKILL.md", utf8.encode("---\nname: prose\n---\nRead the page.\n")],
]);
const blocks = new Map(), entries = new Map();
for (const [key, bytes] of files) { const o = putObject(bytes); entries.set(key, o.entry); for (const [c, b] of o.blocks) blocks.set(c, b); }
const made = writeBucket(entries);
for (const [c, b] of made.blocks) blocks.set(c, b);
const names = { name: "names", resolve: async (n) => (n === "hologram/skills" ? made.version : null) };
const storageOf = (...more) => openStorage({ sources: [names, ...more, heldSource("held", blocks)], policy: { hedge: 5 } });

test("the modules of a bucket are read, each held to its key, the writer's form and this device's tools", async () => {
  const got = await skillsFromHub(storageOf(), { tools: TOOLS, kernels });
  assert.equal(got.version, made.version);
  assert.deepEqual(got.skills.map((s) => said(s.record)).sort(), ["docs <1> -> web.open url=<1>", "section <1> -> web.part part=<1>"]);
  const one = got.skills.find((s) => said(s.record).startsWith("docs"));
  assert.equal(one.label, `blake3:${hex(utf8.encode(docs))}`);
  assert.equal(one.cid, toBlocks(utf8.encode(docs)).root, "its address is the CID of its chain's first block");
  assert.equal(one.key, `${MODULES}${hex(utf8.encode(docs))}.lex.tex`);
  assert.deepEqual(got.refused.map((r) => r.code).sort(), ["skill.admit", "skill.key", "skill.received", "skill.text"]);
  assert.equal(got.refused.find((r) => r.code === "skill.key").key, `${MODULES}${"0".repeat(64)}.lex.tex`);
  assert.ok(![...got.skills, ...got.refused].some((x) => x.key.includes("SKILL.md") || x.key.endsWith("notes.txt")), "other keys are not modules");
});

test("a holder that sends other bytes is struck, and the same skills come back", async () => {
  const liar = { name: "liar", get: async (c) => utf8.encode(`not ${c}`) };
  const storage = openStorage({ sources: [names, liar, heldSource("held", blocks)], policy: { hedge: 5, order: ["liar"] } });
  const got = await skillsFromHub(storage, { tools: TOOLS, kernels });
  assert.equal(got.skills.length, 2);
  assert.deepEqual(storage.struck(), ["liar"]);
});

test("a module larger than a skill can be is refused before it is read", async () => {
  const big = new Map(entries), text = utf8.encode(`${docs}${" ".repeat(70000)}`);
  const o = putObject(text), more = new Map(blocks);
  big.set(`${MODULES}${hex(text)}.lex.tex`, o.entry);
  for (const [c, b] of o.blocks) more.set(c, b);
  const v = writeBucket(big); for (const [c, b] of v.blocks) more.set(c, b);
  const data = new Set(o.blocks.keys()), asked = [];
  const counting = { name: "held", kind: "held", get: async (c) => { if (data.has(c)) asked.push(c); return more.get(c) ?? null; } };
  const got = await skillsFromHub(openStorage({ sources: [{ name: "names", resolve: async () => v.version }, counting] }), { tools: TOOLS, kernels });
  assert.deepEqual(asked, [], "none of its blocks was asked for");
  assert.equal(got.refused.filter((r) => r.code === "skill.size").length, 1);
  assert.equal(got.skills.length, 2);
});

test("a skill kept from a hub is kept off: it is listed, and its words run nothing", async () => {
  const store = openStore(memoryBacking(new Map()), kernels), skills = openSkills({ kernels, store, tools: () => TOOLS });
  const got = await skillsFromHub(storageOf(), { tools: TOOLS, kernels });
  const kept = await keepFromHub(skills, got.skills.find((s) => said(s.record).startsWith("docs")));
  assert.match(kept, /^blake3:[0-9a-f]{64}$/);
  const listed = await skills.list();
  assert.equal(listed.length, 1);
  assert.equal(listed[0].record.received, true);
  assert.equal(await skills.match("docs zig"), null);
});

test("a hub's two routes as sources: its bucket versions name a bucket, its block route gives blocks", async () => {
  const asked = [];
  const fetcher = async (url, init) => {
    asked.push(String(url));
    if (String(url) === "https://hub.example/_hologram/containers/buckets") return new Response(JSON.stringify({ "hologram/skills": made.version }), { status: 200 });
    const m = /^https:\/\/hub\.example\/_hologram\/containers\/ipfs\/([a-z0-9]+)\?format=raw$/.exec(String(url));
    const b = m ? blocks.get(m[1]) : null;
    return b ? new Response(b, { status: 200 }) : new Response('{"status":"not held"}', { status: 404 });
  };
  const storage = openStorage({ sources: holohubSources("https://hub.example", fetcher) });
  const got = await skillsFromHub(storage, { tools: TOOLS, kernels });
  assert.equal(got.skills.length, 2);
  assert.equal(asked[0], "https://hub.example/_hologram/containers/buckets");
  assert.ok(asked.every((u) => u === "https://hub.example/_hologram/containers/buckets" || u.startsWith("https://hub.example/_hologram/containers/ipfs/")), "only the two routes are asked");
  assert.ok(asked.some((u) => u.includes("/ipfs/")));
  await assert.rejects(openStorage({ sources: holohubSources("https://hub.example", fetcher) }).info("other/bucket"), (e) => e.code === "BucketNotFound");
});
