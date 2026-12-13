// q-skills.mjs: skills for Q made of its own tools, run with no model. A skill is a record (hologram.skill/1): words
// with holes, and the tool calls they stand for, with the same holes. It adds no power: each call it expands to goes
// through the same tools, judges and grants as any other call, one at a time, stopping at the first that is not ok.
//
// Where a skill comes from:
//   - skillFromRuns(a, b): two runs (the words asked, the calls made) with the same shape, differing only where the words
//     differ, give one record with a hole there. A call value that differs must be the differing word itself.
//   - an agent asks for one with skill.save { words, calls }: holes written <name>.
// What is decided is the skill kernel's (skill/, QSkill.lex.tex, SKILL-01 and SKILL-04, pinned by κ in
// kernels/kernel.json): whether a record is admitted (admitRecord), whether it is act class, runs unseen or needs the
// person (actClass, silentOk, needsConfirm), whether one of its calls asks (callAsks), and the least of two callers
// (leastCaller). This file holds a record to its bounds, writes it as numbers, and reads the answer: it decides none of
// those. test/q-skill-kernel.test.mjs held it against the hand-written mirror it replaced on 3,000 records.
//
// A hole is always a whole value: a word is never spliced into fixed text. So a skill cannot put a word into the
// query or host of a fixed address; an address either is fixed in the skill or is wholly the words of the request.
//
// Every record is kept as a blob named by its BLAKE3 label; one tag names the newest list, written only if it still
// names the list read (two windows never lose a save). Nothing here sends anything anywhere.

import { toBlocks, fromBlocks, encode as cborEncode, decode as cborDecode, Link } from "./kappa-blocks.mjs";
import { labelOfCid } from "./kappa-cid.mjs";
export const SKILL_SCHEMA = "hologram.skill/1";
export const SKILL_REPOSITORY = "holospace/skills";
export const MOST = Object.freeze({ bytes: 4096, words: 16, holes: 8, calls: 8, args: 8, word: 40, value: 200, tool: 64 });
// Tools whose first value is a target written to.
// The tools known only to read; any other tool, a new or unknown one included, counts as an act (unknown never passes).
// Core's tools declared read in agent-tools.mjs TOOLS (as of this change), and the web and Linux tools that only read.
// A tool not here is an act: a plugin's or an outside server's own word that it only reads is not taken. agents.* are left
// out although core classes them read: starting a helper spends model calls, which no skill does unseen.
export const READS = new Set(["web.open","web.read","web.part","web.back","web.forward","browser_snapshot","read_file","machine.look","machine.list","machine.watch","skill.list","list_files","codebase_search","knowledge_search","search","read_rule","diff","surface.read","catalogue.search","prism.verify","prism.vectors","prism.inspect","lexlean_check","lexlean_snapshot","lexlean_format","lexlean_explain","prism.eval","prism.audit"]);
/** Tools this shell's own wrappers declare read (a web or skill tool's action) are added to READS; nothing is removed. */
export const declareReads = (names) => { for (const n of names) READS.add(String(n)); };
const isAct = (tool) => !READS.has(tool);
export const WRITES = Object.freeze(new Set(["browser_type", "machine.run", "machine.type"]));
const FROM = Object.freeze(["person", "model", "agent"]);
const refuse = (code, message) => { throw Object.assign(new Error(message), { code }); };
const enc = new TextEncoder(), dec = new TextDecoder();

// A small fixed set of words that mean the same in a request: used only when nothing fits as written.
const SAME = Object.freeze({ which: "what", show: "list", display: "list", get: "list", the: "my", our: "my", are: "is", have: "is", got: "is", machine: "machines", file: "files", skill: "skills", tab: "tabs", page: "pages" });
export const canon = (w) => SAME[w] ?? w;

/** Words as compared: lower case, spaces collapsed, ends trimmed, one end mark dropped (as agent-phrases.mjs). */
export const wordsOf = (text) => String(text ?? "").toLowerCase().replace(/\s+/g, " ").trim().replace(/[.!?]$/, "").trim().split(" ").filter(Boolean);
const isHole = (s) => s && typeof s === "object" && Number.isInteger(s.hole);
const holeText = /^<([a-z][a-z0-9-]{0,15})>$/;


/**
 * A record's shape, held to its bounds; anything else, or a key not listed, is refused. Gives the record as kept.
 * Whether it is admitted (its tools, its bound holes, a first call, no fixed phrase taken) is the kernel's: admit.
 */
export function shapeOf(r) {
  const keys = new Set(["schema", "words", "calls", "from", "tainted", "traces", "received"]);
  if (!r || typeof r !== "object" || Array.isArray(r)) refuse("skill.shape", "a skill is an object");
  for (const k of Object.keys(r)) if (!keys.has(k)) refuse("skill.shape", `a skill has no ${k}`);
  if (r.schema !== SKILL_SCHEMA) refuse("skill.shape", `a skill is ${SKILL_SCHEMA}`);
  if (!Array.isArray(r.words) || r.words.length < 1 || r.words.length > MOST.words) refuse("skill.words", `a skill has 1 to ${MOST.words} words`);
  let holes = 0;
  for (const s of r.words) {
    if (isHole(s)) { if (s.hole !== holes) refuse("skill.words", "holes are numbered in order"); holes += 1; }
    else if (!(s && typeof s.lit === "string" && /^[^\s]{1,40}$/.test(s.lit) && s.lit === s.lit.toLowerCase())) refuse("skill.words", "a word is 1 to 40 characters, lower case, with no space");
  }
  if (holes > MOST.holes) refuse("skill.words", `a skill has at most ${MOST.holes} holes`);
  if (!Array.isArray(r.calls) || r.calls.length > MOST.calls) refuse("skill.calls", `a skill has at most ${MOST.calls} calls`);
  for (const c of r.calls) {
    if (!c || typeof c.tool !== "string" || c.tool.length < 1 || c.tool.length > MOST.tool) refuse("skill.calls", "a call names a tool");
    if (!Array.isArray(c.args) || c.args.length > MOST.args) refuse("skill.calls", `a call has at most ${MOST.args} values`);
    for (const a of c.args) {
      if (!a || typeof a.name !== "string" || !/^[a-z_][a-z0-9_]{0,31}$/i.test(a.name)) refuse("skill.calls", "a value has a name");
      if (isHole(a.slot)) { if (!(a.slot.hole <= MOST.holes)) refuse("skill.calls", "a hole is numbered"); if (a.slot.as !== undefined && a.slot.as !== "number") refuse("skill.calls", "a hole is a word, or a number"); }
      else if (!(a.slot && ["string", "number", "boolean"].includes(typeof a.slot.lit) && String(a.slot.lit).length <= MOST.value)) refuse("skill.calls", `a value is at most ${MOST.value} characters`);
    }
  }
  if (!FROM.includes(r.from)) refuse("skill.from", "a skill says who it came from: person, model or agent");
  if (typeof r.tainted !== "boolean") refuse("skill.tainted", "a skill says whether untrusted text was read");
  const kept = { schema: SKILL_SCHEMA, words: r.words, calls: r.calls, from: r.from, tainted: r.tainted, received: r.received === true, ...(r.received === true || !r.traces ? {} : { traces: r.traces }) };
  if (enc.encode(JSON.stringify(kept)).length > MOST.bytes) refuse("skill.size", `a skill is at most ${MOST.bytes} bytes`);
  return kept;
}

const fits = (slots, words) => slots.length === words.length && slots.every((s, i) => (isHole(s) ? words[i].length > 0 : s.lit === words[i]));

/** The calls the words stand for, or null when they do not fit: { name, input } each. */
export function expand(record, text) {
  const words = Array.isArray(text) ? text : wordsOf(text);
  if (!fits(record.words, words)) return null;
  const bound = record.words.flatMap((s, i) => (isHole(s) ? [words[i]] : []));
  const value = (slot) => (!isHole(slot) ? slot.lit : slot.as === "number" ? Number(bound[slot.hole]) : bound[slot.hole]);
  const calls = record.calls.map((c) => ({ name: c.tool, input: Object.fromEntries(c.args.map((a) => [a.name, value(a.slot)])) }));
  // A number hole takes only a number: other words do not fit.
  return calls.some((c) => Object.values(c.input).some((v) => typeof v === "number" && !Number.isFinite(v))) ? null : calls;
}

// ---- The skill kernel ------------------------------------------------------------------------------------------------
// Requests are the word "skill", a kind (0 admit, 1 class, 2 least caller), then numbers: each tool, word and value is
// numbered from 1 in the order it is first written, a slot is 0 and a value's number or 1 and a hole's, a call is its
// tool, its count of values and their slots, and a record its count of words, their slots, its count of calls, the
// calls. A word the record holds is the same number as that word in a fixed phrase.
// A skill may list skills, never save, run or alias one: those tools are not in the table a record is checked against.
const NOT_IN_A_SKILL = new Set(["skill.save", "skill.run", "skill.alias"]);
const numbering = () => { const ids = new Map(); return (key) => { if (!ids.has(key)) ids.set(key, ids.size + 1); return ids.get(key); }; };
const recordNums = (id, r) => [
  r.words.length, ...r.words.flatMap((w) => (isHole(w) ? [1, w.hole] : [0, id(`w:${w.lit}`)])),
  r.calls.length, ...r.calls.flatMap((c) => [id(`t:${c.tool}`), c.args.length, ...c.args.flatMap((a) => (isHole(a.slot) ? [1, a.slot.hole] : [0, id(`v:${typeof a.slot.lit}:${a.slot.lit}`)]))]),
];
const asked = new Map();
async function askSkill(kernels, nums) {
  const line = nums.join(" ");
  if (asked.has(line)) return asked.get(line);
  if (!kernels?.skill) refuse("skill.kernel", "the skill kernel is not open");
  if (line.length + 6 > 4096) refuse("skill.size", "this skill is too large for the skill kernel to check");
  const out = String(await kernels.skill.decide(line));
  if (!/^\d+( \d+)*$/.test(out)) refuse("skill.kernel", `the skill kernel refused the request: ${out}`);
  const answer = out.split(" ").map(Number);
  if (asked.size >= 4096) asked.delete(asked.keys().next().value);
  asked.set(line, answer);
  return answer;
}
/**
 * Whether the skill kernel admits a shaped record (QSkill.admitRecord, SKILL-01): every tool in `tools` (a Set), every
 * hole a call uses bound by its words, at least one call, and its words taking none of `fixed` (word lists). Only the
 * phrases as long as its words are sent: the kernel compares lengths before words, so no other phrase can be taken.
 */
export async function admit(kernels, record, tools, fixed = []) {
  const id = numbering();
  const table = [...tools].filter((t) => !NOT_IN_A_SKILL.has(t)).map((t) => id(`t:${t}`));
  const phrases = fixed.filter((f) => f.length === record.words.length);
  const nums = [0, table.length, ...table, phrases.length, ...phrases.flatMap((f) => [f.length, ...f.map((w) => id(`w:${w}`))]), ...recordNums(id, record)];
  return (await askSkill(kernels, nums))[0] === 1;
}
/** Admitted, or refused with the reason the kernel's two answers give (with and without the fixed phrases). */
export async function admitted(kernels, record, tools, fixed = []) {
  if (await admit(kernels, record, tools, fixed)) return record;
  if (fixed.length && (await admit(kernels, record, tools, []))) refuse("skill.shadow", "those words already do something: a skill needs other words");
  refuse("skill.admit", "the skill kernel does not admit this skill: it needs a call, each call one of Q's tools (never skill.save, skill.run or skill.alias), and each hole a call uses bound by its words");
}
/**
 * A record's class, by the skill kernel (QSkill.actClass, silentOk, needsConfirm, callAsks; SKILL-04): { act, silent,
 * confirm, asks(tool) }, asks giving a promise. Read tools are READS and write targets WRITES; only those the record
 * calls are sent. Whether a call asks depends on its tool, who made the record and whether it read untrusted text, so a
 * tool the record does not call is asked as one more call of it.
 */
export async function classOf(kernels, record, also = null) {
  const id = numbering();
  if (also) record = { ...record, calls: [...record.calls, { tool: also, args: [] }] };
  const tools = [...new Set(record.calls.map((c) => c.tool))];
  const reads = tools.filter((t) => READS.has(t)).map((t) => id(`t:${t}`)), writes = tools.filter((t) => WRITES.has(t)).map((t) => id(`t:${t}`));
  const [act, silent, confirm, ...bits] = await askSkill(kernels, [1, reads.length, ...reads, writes.length, ...writes, FROM.indexOf(record.from), record.tainted ? 1 : 0, ...recordNums(id, record)]);
  const asks = new Map(record.calls.map((c, i) => [c.tool, bits[i] === 1]));
  const asksOf = async (tool) => (asks.has(tool) ? asks.get(tool) : (await classOf(kernels, record, tool)).asks(tool));
  return { act: act === 1, silent: silent === 1, confirm: confirm === 1, asks: asksOf };
}
/** The least standing of two callers (person > model > agent), by the skill kernel (QSkill.leastCaller). */
export async function leastCaller(kernels, a, b) {
  const [n] = await askSkill(kernels, [2, Math.max(0, FROM.indexOf(a)), Math.max(0, FROM.indexOf(b))]);
  return FROM[n];
}

/**
 * One record from two runs, { words, calls: [{ name, input }], from, tainted }, or null. The words must be as many,
 * differing in at least one place; the calls the same tools in the same order with the same value names; and every
 * value that differs must be the two runs' words at one differing place, which becomes that hole.
 */
export async function skillFromRuns(kernels, a, b, tools, fixed = []) {
  const wa = wordsOf(a.words), wb = wordsOf(b.words);
  if (wa.length !== wb.length || wa.length === 0 || !Array.isArray(a.calls) || !Array.isArray(b.calls) || a.calls.length !== b.calls.length || a.calls.length === 0) return null;
  const holeAt = new Map();
  const words = wa.map((w, i) => (w === wb[i] ? { lit: w } : (holeAt.set(i, holeAt.size), { hole: holeAt.get(i) })));
  if (holeAt.size === 0) return null;
  const calls = [];
  for (let i = 0; i < a.calls.length; i += 1) {
    const x = a.calls[i], y = b.calls[i];
    const keys = Object.keys(x.input ?? {}).sort();
    if (x.name !== y.name || keys.join() !== Object.keys(y.input ?? {}).sort().join()) return null;
    const args = [];
    for (const k of keys) {
      const u = x.input[k], v = y.input[k];
      if (u === v) { args.push({ name: k, slot: { lit: u } }); continue; }
      const at = [...holeAt.keys()].find((p) => wa[p] === String(u) && wb[p] === String(v));
      if (at === undefined) return null; // a value that changed without the words: no skill
      args.push({ name: k, slot: typeof u === "number" && typeof v === "number" ? { hole: holeAt.get(at), as: "number" } : { hole: holeAt.get(at) } });
    }
    calls.push({ tool: x.name, args });
  }
  let record;
  try { record = shapeOf({ schema: SKILL_SCHEMA, words, calls, from: await leastCaller(kernels, a.from ?? "model", b.from ?? "model"), tainted: Boolean(a.tainted || b.tainted) }); } catch { return null; }
  if (!(await admit(kernels, record, tools, fixed))) return null;
  // Both runs must come back from the record exactly as they were made.
  const same = (run, w) => JSON.stringify(expand(record, w)) === JSON.stringify(run.calls.map((c) => ({ name: c.name, input: Object.fromEntries(Object.keys(c.input ?? {}).sort().map((k) => [k, c.input[k]])) })));
  return same(a, wa) && same(b, wb) ? record : null;
}

/** A record from an agent's ask: words with <holes>, and calls whose values may be "<hole>" exactly. */
export function recordFromAsk({ words, calls }, { from, tainted }) {
  const names = [];
  const slots = wordsOf(words).map((w) => { const m = holeText.exec(w); if (!m) return { lit: w }; if (names.includes(m[1])) refuse("skill.words", `<${m[1]}> is named twice`); names.push(m[1]); return { hole: names.length - 1 }; });
  const shaped = (Array.isArray(calls) ? calls : []).map((c) => ({ tool: String(c?.tool ?? c?.name ?? ""), args: Object.entries(c?.input ?? c?.args ?? {}).map(([name, v]) => {
    const m = typeof v === "string" ? holeText.exec(v) : null;
    if (m && !names.includes(m[1])) refuse("skill.unbound", `<${m[1]}> is in a call but not in the words`);
    return { name, slot: m ? { hole: names.indexOf(m[1]) } : { lit: v } };
  }) }));
  return shapeOf({ schema: SKILL_SCHEMA, words: slots, calls: shaped, from, tainted: Boolean(tainted) });
}

/** A record in words, as the person is shown it: "docs <1> -> web.open url=<1>; web.part part=0". */
export function said(record) {
  const w = record.words.map((s) => (isHole(s) ? `<${s.hole + 1}>` : s.lit)).join(" ");
  const c = record.calls.map((x) => `${x.tool}${x.args.length ? " " : ""}${x.args.map((a) => `${a.name}=${isHole(a.slot) ? `<${a.slot.hole + 1}${a.slot.as === "number" ? "#" : ""}>` : JSON.stringify(a.slot.lit)}`).join(" ")}`).join("; ");
  return `${w} -> ${c}`;
}

/**
 * The person's skills on this device, in `store` (shell/store.mjs). `tools()` gives the names of Q's tools now;
 * `fixed()` the word lists the phrase book answers. Gives { list, save, remove, match, fromRun, pending }.
 */
export function openSkills({ store, kernels, labelOf, tools = () => new Set(), fixed = () => [], name = "skills", locks = globalThis.navigator?.locks ?? null }) {
  let head = null, list = null, writing = Promise.resolve();
  const runs = []; // the last runs of this session, for making skills: { words, calls, from, tainted }
  const proposed = new Map(); // label -> record, shown to the person before it is kept
  async function load() {
    if (list) return list;
    head = (await store.getTag(SKILL_REPOSITORY, name)) ?? null;
    if (!head) return (list = []);
    try { const manifest = JSON.parse(dec.decode(await store.getBlob(head))); list = Array.isArray(manifest.skills) ? manifest.skills : []; } catch { list = []; }
    return list;
  }
  // The store's conditional write reads, then writes: windows of one browser also take one lock, so they never race.
  const locked = (fn) => (locks ? locks.request(`${SKILL_REPOSITORY}/${name}`, fn) : fn());
  const put = (fn) => (writing = writing.then(() => locked(async () => {
    for (let tries = 0; tries < 8; tries += 1) {
      list = null; await load();
      const next = await fn(list.slice());
      if (!next) return list;
      const { label } = await store.putBlob(enc.encode(JSON.stringify({ schema: "hologram.skills/1", prev: head, skills: next })));
      try { await store.setTag(SKILL_REPOSITORY, name, label, { expect: head }); head = label; list = next; return list; }
      catch (error) { if (error?.code !== "store.conflict") throw error; }
    }
    refuse("skill.busy", "another window kept changing the skills");
  })));
  // A kept skill is its canonical LexLean text (lexleanOf); a record kept before that, as JSON, is still read.
  // A record never changes under its label (it is the BLAKE3 of the text), so each is read and parsed once.
  const parsed = new Map();
  async function recordOf(entry) { if (parsed.has(entry.label)) return parsed.get(entry.label); const r = await readRecord(entry); parsed.set(entry.label, r); return r; }
  async function readRecord(entry) { const text = dec.decode(await store.getBlob(entry.label)); return text.startsWith("\\begin{lexlean}") ? recordOfLexlean(text) : JSON.parse(text); }
  /** Keep a record (shaped again here and put to the kernel, never trusted); gives its label. */
  async function save(record) {
    const kept = await admitted(kernels, shapeOf(record), tools(), fixed());
    const { label } = await store.putBlob(enc.encode(lexleanOf(kept)));
    await put((now) => (now.some((e) => e.label === label) ? null : [...now, { label, said: said(kept) }]));
    return label;
  }
  async function remove(label) { await put((now) => (now.some((e) => e.label === label) ? now.filter((e) => e.label !== label) : null)); }
  // Seeds: one-call skills projected from the tools' own declarations (seedsOf), each kept by the BLAKE3 of its LexLean
  // text. They answer only when no kept skill fits: a person's or agent's skill always comes first.
  let seeds = [];
  async function setSeeds(records, names = tools()) {
    const out = [];
    for (const r of records) { try { const kept = shapeOf(r); if (!(await admit(kernels, kept, names, fixed()))) continue; const { label } = await store.putBlob(enc.encode(lexleanOf(kept))); parsed.set(label, kept); out.push({ label, record: kept, seed: true }); } catch { /* a tool a seed cannot be made for */ } }
    seeds = out;
    return out.length;
  }
  // Aliases: other words for a skill, each a κ object (hologram.alias/1: the words, the skill's label, and the words
  // they stand for). Kept in the same list as skills.
  const isAlias = (r) => r && r.schema === "hologram.alias/1";
  async function keptEntries() {
    const out = [];
    for (const e of await load()) { const r = await recordOf(e).catch(() => null); if (!r) continue; if (isAlias(r)) { out.push({ label: e.label, alias: r }); continue; } let kept; try { kept = shapeOf(r); if (!(await admit(kernels, kept, tools()))) continue; } catch { continue; } if (!kept.received) out.push({ label: e.label, record: kept }); }
    return out;
  }
  /** Every skill the words fit: kept skills and aliases first, and seeds only when none of those fits. */
  async function fitting(text) {
    const words = wordsOf(text), joined = words.join(" "), found = [];
    for (const e of await keptEntries()) {
      if (e.alias) { if (e.alias.words === joined) { const hit = await byLabel(e.alias.label, e.alias.as); if (hit) found.push({ ...hit, via: e.label }); } continue; }
      const calls = expand(e.record, words); if (calls) found.push({ label: e.label, record: e.record, calls });
    }
    if (found.length) return found;
    for (const s of seeds) { const calls = expand(s.record, words); if (calls) found.push({ label: s.label, record: s.record, calls, seed: true }); }
    if (found.length) return found;
    // Loose, only when nothing fits exactly: first a small fixed set of synonyms on both sides, then a skill whose fixed
    // words differ from these in one place. Either is used only when exactly one skill fits, and the answer says which.
    const all = [...(await keptEntries()).filter((e) => e.record), ...seeds];
    const syn = words.map(canon);
    // A hole keeps the word as written; only fixed words are compared through the synonyms.
    const bySyn = all.map((e) => ({ e, calls: e.record.words.length === words.length ? expand({ ...e.record, words: e.record.words.map((s) => (isHole(s) ? s : { lit: canon(String(s.lit)) })) }, e.record.words.map((s, i) => (isHole(s) ? words[i] : syn[i]))) : null })).filter((x) => x.calls);
    if (bySyn.length === 1) return [{ label: bySyn[0].e.label, record: bySyn[0].e.record, calls: bySyn[0].calls, loose: "the same words" }];
    const near = [];
    for (const e of all) {
      const slots = e.record.words;
      if (slots.length !== syn.length || slots.filter((s) => !isHole(s)).length < 2) continue;
      let off = -1, bad = false;
      slots.forEach((s, i) => { if (!isHole(s) && canon(String(s.lit)) !== syn[i]) { if (off >= 0) bad = true; off = i; } });
      if (bad || off < 0) continue;
      const calls = expand(e.record, slots.map((s, i) => (i === off ? String(s.lit) : words[i])));
      if (calls) near.push({ label: e.label, record: e.record, calls, loose: "one word apart" });
    }
    return near.length === 1 ? near : [];
  }
  /** The one skill the words fit, with its calls; null for none, or for more than one (no guessing between skills). */
  async function match(text) { const found = await fitting(text); return found.length === 1 ? found[0] : null; }
  /** The skill under this label (kept or seed), with the calls the words give; a fixed skill needs no words. */
  async function byLabel(label, text = "") {
    let r = null;
    const e = (await load()).find((x) => x.label === label);
    if (e) { try { const got = await recordOf(e); if (!isAlias(got)) { r = shapeOf(got); if (!(await admit(kernels, r, tools()))) return null; } } catch { return null; } }
    else r = seeds.find((s) => s.label === label)?.record ?? null;
    if (!r || r.received) return null;
    const words = wordsOf(text).length || r.words.some(isHole) ? wordsOf(text) : r.words.map((s) => s.lit);
    const calls = expand(r, words);
    return calls ? { label, record: r, calls } : null;
  }
  /** The skills whose own words share the most with these, best first, with no model: [{ label, said, shared }]. */
  async function nearest(text, most = 5) {
    const want = new Set(wordsOf(text));
    const all = [...(await keptEntries()).filter((e) => e.record), ...seeds];
    return all.map((e) => ({ label: e.label, said: said(e.record), shared: e.record.words.filter((s) => !isHole(s) && want.has(String(s.lit))).length }))
      .filter((x) => x.shared > 0).sort((a, b) => b.shared - a.shared || a.said.localeCompare(b.said)).slice(0, most);
  }
  /** Keep other words for a skill: `words` run the skill under `label` as `as` would. Gives the alias's label. */
  async function alias(words, label, as = "") {
    const w = wordsOf(words).join(" ");
    if (!w) refuse("skill.words", "an alias needs words");
    if (fixed().some((f) => f.join(" ") === w)) refuse("skill.shadow", "those words already do something");
    const hit = await byLabel(label, as);
    if (!hit) refuse("skill.none", "no skill has this label, or the words do not fit it");
    const record = { schema: "hologram.alias/1", words: w, label, as: wordsOf(as).join(" ") };
    const { label: own } = await store.putBlob(enc.encode(JSON.stringify(record)));
    await put((now) => (now.some((e) => e.label === own) ? null : [...now, { label: own, said: `${w} = ${said(hit.record)}` }]));
    return { label: own, target: hit };
  }
  /**
   * A run Q just made (the words, the calls with their answers, who drove it, whether it read untrusted text). Only
   * calls that ran (answer ok) count. When it and an earlier run teach one record, a record that only reads is kept at
   * once, whoever drove the runs; one with an act waits for the person (pending / accept).
   */
  async function fromRun(run) {
    const calls = (run.calls ?? []).filter((c) => c.answer === "ok").map((c) => ({ name: c.name, input: c.input ?? {} }));
    if (!calls.length || calls.length !== (run.calls ?? []).length) return null;
    const now = { words: run.words, calls, from: run.from ?? "model", tainted: Boolean(run.tainted) };
    for (const before of runs) {
      const record = await skillFromRuns(kernels, before, now, tools(), fixed());
      if (!record) continue;
      const c = await classOf(kernels, record);
      if (c.silent && !c.confirm) return { kept: await save(record), record };
      const { label } = await store.putBlob(enc.encode(JSON.stringify(record)));
      proposed.set(label, record);
      return { proposed: label, record };
    }
    runs.unshift(now); runs.length = Math.min(runs.length, 32);
    return null;
  }
  return {
    list: async () => Promise.all((await load()).map(async (e) => ({ ...e, record: await recordOf(e).catch(() => null) }))),
    save, remove, match, fitting, fromRun, byLabel, nearest, alias, setSeeds,
    classOf: (record) => classOf(kernels, record),
    seeds: () => seeds.slice(),
    pending: () => [...proposed].map(([label, record]) => ({ label, record, said: said(record) })),
    async accept(label) { const r = proposed.get(label); if (!r) refuse("skill.none", "no such proposal"); proposed.delete(label); return save(r); },
    decline(label) { proposed.delete(label); },
  };
}

/** The words that keep the skill the last runs proposed. */
export const KEEP = Object.freeze(["keep the skill", "keep that skill", "keep skill"]);

/** What agent-session.mjs asks of the person's skills: match, fromRun, asks, keepWords, keepLast. */
export function skillSettings(skills) {
  return Object.freeze({
    match: (text) => skills.match(text),
    nearest: (text) => (skills.nearest ? skills.nearest(text) : []),
    byLabel: (label, text) => (skills.byLabel ? skills.byLabel(label, text) : null),
    alias: (words, label, as) => (skills.alias ? skills.alias(words, label, as) : null),
    fromRun: (run) => skills.fromRun(run),
    asks: async (record, tool) => (await skills.classOf(record)).asks(tool),
    keepWords: (text) => KEEP.includes(wordsOf(text).join(" ")),
    async keepLast() { const last = skills.pending()[0]; if (!last) return null; const label = await skills.accept(last.label); return { label, said: last.said }; },
  });
}

export const SKILL_TOOLS = Object.freeze({
  "skill.save": { action: "act", description: "Keep a skill for Q: words with holes written <name> (\"docs <topic>\"), and the calls they stand for, as { tool, input } with \"<name>\" where a hole's word goes. The person is shown it and keeps it or not; once kept, those words run the calls with no model, each judged as any call is.", schema: { type: "object", properties: { words: { type: "string" }, calls: { type: "array", items: { type: "object", properties: { tool: { type: "string" }, input: { type: "object" } }, required: ["tool"] } } }, required: ["words", "calls"] } },
  "skill.run": { action: "read", description: "Run a kept skill: by its label (blake3:…, from skill.list) with the words it is called with, or by words alone. A call never takes another call's output, so a watch is preceded by a look in the same skill or the session: its calls go one at a time through the same tools, judges and grants as any call, and the run stops at the first that is not ok (a refusal, or an ask, which is said). Words that fit no skill, or more than one, run nothing.", schema: { type: "object", properties: { words: { type: "string" }, label: { type: "string" } } } },
  "skill.list": { action: "read", description: "The skills on this device: those kept, and one seed for each tool (words from its name and fields). Each with its label and its words and calls; a seed's holes list the values a field allows, where its tool says.", schema: { type: "object", properties: { words: { type: "string", description: "only skills sharing these words, best first" } } } },
  "skill.alias": { action: "read", description: "Keep other words for a skill: `words` then run the skill under `label` as its words `as` would (\"show my desktop\" for \"machine look <id>\" as \"machine look desktop\"). An alias for a skill with an act is shown to the person first.", schema: { type: "object", properties: { words: { type: "string" }, label: { type: "string" }, as: { type: "string" } }, required: ["words", "label"] } },
});

/**
 * One seed per tool, from its declaration alone: words from its name ("machine.look" gives "machine look"), then a
 * hole for each field it needs (all its fields, when it names none as needed, up to four). A field of a number is a
 * number hole. A tool whose needed fields are not words or numbers (a list, an object) has no seed. Gives
 * { record, choices: { hole: [values] } } for each.
 */
export function seedsOf(list) {
  const out = [];
  for (const t of list) {
    if (!t?.name || Object.hasOwn(SKILL_TOOLS, t.name) || t.name === "skill.save") continue;
    const props = t.schema?.properties ?? {};
    const need = Array.isArray(t.schema?.required) && t.schema.required.length ? t.schema.required : Object.keys(props).slice(0, 4);
    if (need.length > 4 || need.some((p) => !props[p] || !["string", "number", "integer", undefined].includes(props[p].type))) continue;
    const name = String(t.name).toLowerCase().split(/[._\s-]+/).filter(Boolean);
    if (!name.length || name.some((w) => w.length > 40)) continue;
    const words = [...name.map((w) => ({ lit: w })), ...need.map((_, i) => ({ hole: i }))];
    const args = need.map((p, i) => ({ name: p, slot: props[p].type === "number" || props[p].type === "integer" ? { hole: i, as: "number" } : { hole: i } }));
    const choices = Object.fromEntries(need.map((p, i) => [i, Array.isArray(props[p].enum) ? props[p].enum.map(String) : null]).filter(([, v]) => v));
    out.push({ record: { schema: SKILL_SCHEMA, words, calls: [{ tool: t.name, args }], from: "person", tainted: false }, choices });
  }
  return out;
}

/**
 * `tools` given back with skill.save and skill.list. A save is always the person's to allow (answered ask until
 * they say yes, which shows them the skill); the record is shaped and checked here, never trusted from the caller.
 * Who asked is the caller's: an outside agent through the bridge is "agent", the session's model "model".
 */
export function withSkills(tools, { skills, names = () => new Set([...tools.list().map((t) => t.name), "skill.list"]) }) {
  // This shell's own web and skill tools say their kind; a plugin's or outside server's say-so is not taken.
  declareReads([...Object.entries(SKILL_TOOLS)].filter(([, t]) => t.action === "read").map(([n]) => n));
  const own = (n) => Object.hasOwn(SKILL_TOOLS, n);
  // Seeds from the tools as they are now: a seed stands for one call of one tool, so it is as safe as calling that
  // tool (each act is still judged when it runs). Made again whenever the tools change; the same declaration gives the
  // same text, so the same label.
  const projected = seedsOf(tools.list());
  const choicesOf = new Map();
  const seeding = skills.setSeeds ? skills.setSeeds(projected.map((s) => s.record), names()).then(() => { for (const s of skills.seeds()) { const p = projected.find((x) => JSON.stringify(x.record.calls) === JSON.stringify(s.record.calls)); if (p) choicesOf.set(s.label, p.choices); } }) : Promise.resolve();
  async function one(c, caller) {
    await seeding.catch(() => null);
    try {
      if (c.name === "skill.alias") {
        const target = await skills.byLabel(String(c.input?.label ?? ""), String(c.input?.as ?? ""));
        if (!target) return { id: c.id, name: c.name, answer: "refuse", result: { why: "no skill has this label, or those words do not fit it" } };
        if (caller?.allowed === "read") return { id: c.id, name: c.name, answer: "refuse", result: { why: "keeping words writes: the person allows this caller only to read" } };
        if ((await skills.classOf(target.record)).act && !caller?.consent?.has?.(c.id)) return { id: c.id, name: c.name, answer: "ask", result: { alias: String(c.input?.words ?? ""), skill: said(target.record) } };
        const kept = await skills.alias(String(c.input?.words ?? ""), target.label, String(c.input?.as ?? ""));
        return { id: c.id, name: c.name, answer: "ok", result: { kept: kept.label, skill: said(target.record) } };
      }
      if (c.name === "skill.run") {
        // By label: exactly that skill, with the words given (none, for a fixed skill). Else by words.
        const fits = c.input?.label ? [await skills.byLabel?.(String(c.input.label), String(c.input?.words ?? ""))].filter(Boolean) : skills.fitting ? await skills.fitting(String(c.input?.words ?? "")) : [await skills.match(String(c.input?.words ?? ""))].filter(Boolean);
        if (fits.length > 1) return { id: c.id, name: c.name, answer: "ok", result: { several: fits.map((f) => ({ label: f.label, skill: said(f.record) })), note: "several kept skills fit these words: nothing was run; use words only one fits" } };
        const found = fits[0];
        if (!found) {
          if (c.input?.label) return { id: c.id, name: c.name, answer: "ok", result: { none: true, note: (await skills.byLabel(String(c.input.label), "")) || (await skills.list()).some((e) => e.label === c.input.label) || skills.seeds?.().some((s) => s.label === c.input.label) ? "the words do not fit this skill" : "no skill has this label" } };
          // Nothing fits: the skills whose words share the most with these, with no model, so the caller can pick.
          return { id: c.id, name: c.name, answer: "ok", result: { none: true, note: "no skill has these words", nearest: skills.nearest ? await skills.nearest(String(c.input?.words ?? "")) : [] } };
        }
        const ran = [], judged = await skills.classOf(found.record);
        for (const [i, x] of found.calls.entries()) {
          // An act of a skill from a model, an agent or untrusted text is the person's to allow first.
          if ((await judged.asks(x.name)) && !caller?.consent?.has?.(c.id)) return { id: c.id, name: c.name, answer: "ask", result: { skill: said(found.record), at: x.name, ran } };
          const [r] = own(x.name) ? [await one({ id: `${c.id}.${i}`, name: x.name, input: x.input }, caller)] : await tools.call([{ id: `${c.id}.${i}`, name: x.name, input: x.input }], caller);
          ran.push({ name: x.name, answer: r?.answer ?? "none", ...(r?.result !== undefined ? { result: r.result } : {}) });
          if (r?.answer !== "ok" || r.result?.error) return { id: c.id, name: c.name, answer: "ok", result: { skill: said(found.record), stopped: x.name, ran } };
        }
        return { id: c.id, name: c.name, answer: "ok", result: { skill: said(found.record), ran } };
      }
      if (c.name === "skill.list") {
        const kept = (await skills.list()).map((e) => ({ label: e.label, said: e.said }));
        const seeded = (skills.seeds?.() ?? []).map((s) => ({ label: s.label, said: said(s.record), seed: true, ...(Object.keys(choicesOf.get(s.label) ?? {}).length ? { choices: choicesOf.get(s.label) } : {}) }));
        const q = String(c.input?.words ?? "");
        if (!q) return { id: c.id, name: c.name, answer: "ok", result: { skills: kept, seeds: seeded } };
        const near = skills.nearest ? await skills.nearest(q, 20) : [];
        return { id: c.id, name: c.name, answer: "ok", result: { skills: near.map((n) => ({ ...n, ...(seeded.find((s) => s.label === n.label) ? { seed: true } : {}) })) } };
      }
      if (caller?.allowed === "read") return { id: c.id, name: c.name, answer: "refuse", result: { why: "keeping a skill writes: the person allows this caller only to read" } };
      const from = caller?.from ?? (tools.session?.principal === "outside" ? "agent" : "model");
      const record = recordFromAsk(c.input ?? {}, { from, tainted: tools.session?.tainted === true });
      if (!(await skills.classOf(record)).silent && !caller?.consent?.has?.(c.id)) return { id: c.id, name: c.name, answer: "ask", result: { skill: said(record) } };
      return { id: c.id, name: c.name, answer: "ok", result: { kept: await skills.save(record), skill: said(record) } };
    } catch (error) {
      return { id: c.id, name: c.name, answer: "refuse", result: { why: String(error?.message ?? error), code: error?.code ?? "skill.error" } };
    }
  }
  return Object.freeze({
    ...tools,
    list: () => [...tools.list(), ...Object.entries(SKILL_TOOLS).map(([name, t]) => ({ name, description: t.description, schema: t.schema }))],
    async call(calls, caller) {
      const others = calls.filter((c) => !own(c.name));
      const theirs = others.length ? await tools.call(others, caller) : [];
      const mine = []; for (const c of calls.filter((x) => own(x.name))) mine.push(await one(c, caller));
      const by = new Map([...theirs, ...mine].map((r) => [r.id, r]));
      return calls.map((c) => by.get(c.id)).filter(Boolean);
    },
  });
}

// ---- A skill as LexLean text ----------------------------------------------------------------------------------------
// Each kept skill is also one canonical LexLean module: its words, calls, who made it and whether it read untrusted
// text, as values of the module's own types. The record's κ is the BLAKE3 of that text, so the same skill has the same
// label on every device. lexleanOf writes the one canonical form; recordOfLexlean reads only that form back.
const lit = (s) => {
  if (/[\u0000-\u001f\u007f]/.test(s)) refuse("skill.text", "a skill's text holds no control character");
  return `"${String(s).replace(/\\/g, "\\\\").replace(/"/g, "\\\"")}"`;
};
const unlit = (s) => s.replace(/\\(["\\])/g, "$1");
const listOf = (type, items) => items.reduceRight((rest, item) => `(cons ${item} ${rest})`, `(nil ${type})`);
const slotText = (s) => (isHole(s) ? `(ctor Slot.${s.as === "number" ? "numHole" : "hole"} ${s.hole})`
  : typeof s.lit === "number" && Number.isSafeInteger(s.lit) && s.lit >= 0 ? `(ctor Slot.num ${s.lit})`
  : typeof s.lit === "boolean" ? `(ctor Slot.flag ${s.lit})`
  : typeof s.lit === "string" ? `(ctor Slot.text ${lit(s.lit)})`
  : refuse("skill.text", "a value is a word, a whole number or a flag"));
export function lexleanOf(record) {
  const r = shapeOf(record);
  const words = listOf("Slot", r.words.map(slotText));
  const calls = listOf("Call", r.calls.map((c) => `(ctor Call.call ${lit(c.tool)} ${listOf("Arg", c.args.map((a) => `(ctor Arg.arg ${lit(a.name)} ${slotText(a.slot)})`))})`));
  const def = (name, result, body) => `definition{name: ${name}, parameters: [], result: ${result}, body: ${body}}`;
  return [
    "\\begin{lexlean}{Skill}",
    "\\useglossary{lexlean.std.bool@1.2.0}",
    "\\useglossary{lexlean.std.nat@1.2.0}",
    "\\useglossary{prism.arch@1.0.0}",
    "\\title{Text application model}",
    "\\begin{semanticmodule}",
    "inductive{name: Slot, type_parameters: [], parameters: [], constructors: [{name: text, fields: [String]}, {name: num, fields: [Nat]}, {name: flag, fields: [Bool]}, {name: hole, fields: [Nat]}, {name: numHole, fields: [Nat]}]}",
    "inductive{name: Arg, type_parameters: [], parameters: [], constructors: [{name: arg, fields: [String, Slot]}]}",
    "inductive{name: Call, type_parameters: [], parameters: [], constructors: [{name: call, fields: [String, (List Arg)]}]}",
    def("schema", "String", lit(SKILL_SCHEMA)),
    def("words", "(List Slot)", words),
    def("calls", "(List Call)", calls),
    def("madeBy", "String", lit(r.from)),
    def("untrusted", "Bool", String(r.tainted)),
    def("received", "Bool", String(r.received === true)),
    "\\end{semanticmodule}",
    "\\end{lexlean}",
    "",
  ].join("\n");
}
/** The record a canonical skill text holds, or a refusal: any text lexleanOf would not write is refused. */
export function recordOfLexlean(text) {
  const body = (name) => { const m = new RegExp(`^definition\\{name: ${name}, parameters: \\[\\], result: [^,]+(?:, [^,]+)?, body: (.*)\\}$`, "m").exec(text); if (!m) refuse("skill.text", `no ${name}`); return m[1]; };
  const STR = /^"((?:[^"\\]|\\["\\])*)"/;
  const parseSlot = (s) => {
    let m;
    if ((m = /^\(ctor Slot\.text ("(?:[^"\\]|\\["\\])*")\)/.exec(s))) return [{ lit: unlit(m[1].slice(1, -1)) }, m[0].length];
    if ((m = /^\(ctor Slot\.num (\d+)\)/.exec(s))) return [{ lit: Number(m[1]) }, m[0].length];
    if ((m = /^\(ctor Slot\.flag (true|false)\)/.exec(s))) return [{ lit: m[1] === "true" }, m[0].length];
    if ((m = /^\(ctor Slot\.hole (\d+)\)/.exec(s))) return [{ hole: Number(m[1]) }, m[0].length];
    if ((m = /^\(ctor Slot\.numHole (\d+)\)/.exec(s))) return [{ hole: Number(m[1]), as: "number" }, m[0].length];
    refuse("skill.text", "not a slot");
  };
  const parseList = (s, type, item) => {
    const out = [];
    while (s.startsWith("(cons ")) { const [v, n] = item(s.slice(6)); out.push(v); s = s.slice(6 + n + 1); }
    if (!s.startsWith(`(nil ${type})`)) refuse("skill.text", "not a list");
    return [out, s.length];
  };
  const parseArg = (s) => { const m = /^\(ctor Arg\.arg /.exec(s); if (!m) refuse("skill.text", "not an arg"); const n = STR.exec(s.slice(m[0].length)); const [slot, k] = parseSlot(s.slice(m[0].length + n[0].length + 1)); return [{ name: unlit(n[1]), slot }, m[0].length + n[0].length + 1 + k + 1]; };
  const parseCall = (s) => { const m = /^\(ctor Call\.call /.exec(s); if (!m) refuse("skill.text", "not a call"); const t = STR.exec(s.slice(m[0].length)); const rest = s.slice(m[0].length + t[0].length + 1); const [args] = parseList(rest, "Arg", parseArg); const used = rest.indexOf("(nil Arg)") + "(nil Arg)".length; const closing = (rest.slice(0, used).match(/\(cons /g) ?? []).length; return [{ tool: unlit(t[1]), args }, m[0].length + t[0].length + 1 + used + closing + 1]; };
  const words = parseList(body("words"), "Slot", parseSlot)[0];
  const calls = parseList(body("calls"), "Call", parseCall)[0];
  const str = (name) => { const m = STR.exec(body(name)); if (!m) refuse("skill.text", `${name} is text`); return unlit(m[1]); };
  if (str("schema") !== SKILL_SCHEMA) refuse("skill.text", "not a hologram.skill/1");
  const record = shapeOf({ schema: SKILL_SCHEMA, words, calls, from: str("madeBy"), tainted: body("untrusted") === "true", received: body("received") === "true" });
  if (lexleanOf(record) !== text) refuse("skill.text", "not the canonical form");
  return record;
}

// ---- What may be published ------------------------------------------------------------------------------------------
// The owner's rule (2026-12-10): only skills that only read, and carry no constant from a person's runs. A skill's own
// words may be fixed (they are how it is called); a call's values may be holes, whole numbers or flags, never fixed text
// (a host, a path, a name). A received skill is never published again.
export const publishable = async (skills, record) => !record.received && (await skills.classOf(record)).silent
  && record.calls.every((c) => c.args.every((a) => isHole(a.slot) || typeof a.slot.lit === "number" || typeof a.slot.lit === "boolean"));

/**
 * The publishable kept skills as an index in the registry's manner: each skill's canonical LexLean text by the
 * BLAKE3 label it is kept under, and an index of those labels, sorted, as canonical JSON with no clock, kept under
 * its own BLAKE3 label. Gives { index, label, texts: { label: text } }. Writes nothing anywhere else.
 */
export async function publication(skills, store) {
  const texts = {};
  for (const e of await skills.list()) {
    if (!e.record || e.record.schema !== SKILL_SCHEMA || !(await publishable(skills, e.record))) continue;
    const text = lexleanOf(e.record);
    const { label } = await store.putBlob(new TextEncoder().encode(text));
    texts[label] = text;
  }
  const index = JSON.stringify({ schema: "hologram.skills-index/1", skills: Object.keys(texts).sort() });
  const { label } = await store.putBlob(new TextEncoder().encode(index));
  return { index, label, texts };
}

// ---- Saying a result in words, by rule ------------------------------------------------------------------------------
const plain = (v) => (v === null || v === undefined ? "" : typeof v === "string" ? v : typeof v === "number" || typeof v === "boolean" ? String(v) : JSON.stringify(v));
const short = (s, most = 200) => { const one = String(s).replace(/\s+/g, " ").trim(); return one.length > most ? `${one.slice(0, most - 1)}…` : one; };
/**
 * A tool's result as readable text, with no model: text as it is; a list as one line per item (an object item as its
 * name-like field, then its other short fields); an object as "field: value" lines. At most `most` lines.
 */
export function sayResult(result, most = 20) {
  if (result === null || result === undefined) return "";
  if (typeof result !== "object") return short(plain(result), 2000);
  const item = (x) => {
    if (x === null || typeof x !== "object") return short(plain(x));
    const head = x.name ?? x.title ?? x.id ?? x.label ?? x.path ?? null;
    const rest = Object.entries(x).filter(([k, v]) => !["name", "title", "id", "label", "path"].includes(k) || (head === null)).filter(([, v]) => v !== null && typeof v !== "object").slice(0, 4).map(([k, v]) => `${k} ${short(plain(v), 60)}`);
    return [head === null ? null : short(plain(head), 80), ...rest].filter(Boolean).join(", ");
  };
  if (Array.isArray(result)) {
    if (!result.length) return "Nothing.";
    return [...result.slice(0, most).map((x) => `- ${item(x)}`), ...(result.length > most ? [`… and ${result.length - most} more`] : [])].join("\n");
  }
  const keys = Object.keys(result).filter((k) => !["untrusted", "note"].includes(k));
  const list = keys.find((k) => Array.isArray(result[k]));
  if (keys.length === 1 && list) return sayResult(result[list], most);
  return keys.slice(0, most).map((k) => (Array.isArray(result[k]) ? `${k}:\n${sayResult(result[k], 10).split("\n").map((l) => `  ${l}`).join("\n")}` : typeof result[k] === "object" && result[k] !== null ? `${k}: ${item(result[k])}` : `${k}: ${short(plain(result[k]))}`)).join("\n");
}

// ---- Skills as κ-addressed blocks (the UOR Containers format; kappa-blocks.mjs, kappa-cid.mjs) ---------------------
// A skill's canonical LexLean text is one object: cut into DAG-CBOR blocks, named by the CID of its first block. The
// index of published skills is a DAG-CBOR map { schema, skills: [links] }, cut the same way. Blocks are kept in the
// device's store under the plain BLAKE3 of their bytes, which is the digest their CID names.

/** Keep an object's bytes as blocks in `store`; gives the CID of its first block. */
export async function putBlocks(store, bytes) {
  const { root, blocks } = toBlocks(bytes);
  for (const [cid, block] of blocks) { const { label } = await store.putBlob(block); if (label !== labelOfCid(cid).label) refuse("blocks.store", "the store named a block by another digest"); }
  return root;
}
/** An object's bytes from its CID, each block read from `store` and checked against its κ. */
export const getBlocks = (store, root) => fromBlocks(root, async (cid) => store.getBlob(labelOfCid(cid).label).catch(() => null));

/** A skill as blocks: gives the CID of its LexLean text. */
export const putSkill = (store, record) => putBlocks(store, enc.encode(lexleanOf(record)));
/** A skill from its CID: its LexLean text read back, checked block by block, and parsed strictly. */
/** A skill read back by its CID: held to its form only; it is admitted, by the kernel, when it is kept (openSkills). */
export async function getSkill(store, cid) { return recordOfLexlean(dec.decode(await getBlocks(store, cid))); }

/** The publishable kept skills as an index of links, itself kept as blocks: { root, skills: [cid] }. */
export async function publicationBlocks(skills, store) {
  const cids = [];
  for (const e of await skills.list()) { if (!e.record || e.record.schema !== SKILL_SCHEMA || !(await publishable(skills, e.record))) continue; cids.push(await putSkill(store, e.record)); }
  cids.sort();
  const root = await putBlocks(store, cborEncode({ schema: "hologram.skills-index/2", skills: cids.map((c) => new Link(c)) }));
  return { root, skills: cids };
}
/** The skills an index names, each pulled by CID and checked. */
export async function skillsFromIndex(store, root) {
  const index = cborDecode(await getBlocks(store, root));
  if (index?.schema !== "hologram.skills-index/2" || !Array.isArray(index.skills)) refuse("skills.index", "not a hologram.skills-index/2");
  const out = [];
  for (const l of index.skills) { if (!(l instanceof Link)) refuse("skills.index", "an index lists links"); out.push({ cid: l.cid, record: await getSkill(store, l.cid) }); }
  return out;
}
