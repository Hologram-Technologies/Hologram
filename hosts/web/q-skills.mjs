// q-skills.mjs: skills for Q made of its own tools, run with no model. A skill is a record (hologram.skill/1): words
// with holes, and the tool calls they stand for, with the same holes. It adds no power: each call it expands to goes
// through the same tools, judges and grants as any other call, one at a time, stopping at the first that is not ok.
//
// Where a skill comes from:
//   - skillFromRuns(a, b): two runs (the words asked, the calls made) with the same shape, differing only where the words
//     differ, give one record with a hole there. A call value that differs must be the differing word itself.
//   - an agent asks for one with skill.save { words, calls }: holes written <name>.
// The rules here are a HAND-WRITTEN MIRROR of QSkill.lex.tex (admitRecord, leastCaller, silentOk, callAsks,
// needsConfirm), NOT PROVED: the proofs cover the model, not this file. test/q-skill-records.test.mjs checks the
// model's named cases against it; checking it against QSkill's own evaluator on every vector and on generated records
// is still to do, and the aim is to have the evaluator decide.
//
// A hole is always a whole value: a word is never spliced into fixed text. So a skill cannot put a word into the
// query or host of a fixed address; an address either is fixed in the skill or is wholly the words of the request.
//
// Every record is kept as a blob named by its BLAKE3 label; one tag names the newest list, written only if it still
// names the list read (two windows never lose a save). Nothing here sends anything anywhere.

import { kappa } from "./hash.mjs";
import { decode as cborDecode, fromBlocks, toBlocks } from "./kappa-blocks.mjs";
import { cidOf, labelOfCid } from "./kappa-cid.mjs";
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

/** Words as typed: spaces collapsed, ends trimmed, one end mark dropped (as agent-phrases.mjs). A blank binds these. */
export const typedOf = (text) => String(text ?? "").replace(/\s+/g, " ").trim().replace(/[.!?]$/, "").trim().split(" ").filter(Boolean);
/** Words as compared with a skill's fixed words: the typed words folded to lower case, nothing else (QSkill's fold). */
export const wordsOf = (text) => typedOf(text).map((w) => w.toLowerCase());
const isHole = (s) => s && typeof s === "object" && Number.isInteger(s.hole);
const holeText = /^<([a-z][a-z0-9-]{0,15})>$/;

/** The least standing of two callers: person > model > agent; the record keeps the lower. */
export const leastCaller = (a, b) => FROM[Math.max(FROM.indexOf(a), FROM.indexOf(b))];

/** A record's shape, held to its bounds; anything else, or a key not listed, is refused. Gives the record as kept. */
export function shapeOf(r, tools) {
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
  // QSkill.soundPattern: at least one fixed word, so words alone never run a skill.
  if (holes === r.words.length) refuse("skill.words", "a skill has at least one fixed word");
  if (!Array.isArray(r.calls) || r.calls.length < 1 || r.calls.length > MOST.calls) refuse("skill.calls", `a skill has 1 to ${MOST.calls} calls`);
  for (const c of r.calls) {
    if (!c || typeof c.tool !== "string" || c.tool.length < 1 || c.tool.length > MOST.tool) refuse("skill.calls", "a call names a tool");
    if (!tools.has(c.tool)) refuse("skill.tool", `${c.tool} is not one of Q's tools`);
    // A skill may list skills, never save or run one: no skill reaches another.
    if (c.tool === "skill.save" || c.tool === "skill.run" || c.tool === "skill.alias") refuse("skill.tool", `a skill cannot call ${c.tool}`);
    if (!Array.isArray(c.args) || c.args.length > MOST.args) refuse("skill.calls", `a call has at most ${MOST.args} values`);
    for (const a of c.args) {
      if (!a || typeof a.name !== "string" || !/^[a-z_][a-z0-9_]{0,31}$/i.test(a.name)) refuse("skill.calls", "a value has a name");
      if (isHole(a.slot)) { if (a.slot.hole >= holes) refuse("skill.unbound", "a call uses a hole its words do not bind"); if (a.slot.as !== undefined && a.slot.as !== "number") refuse("skill.calls", "a hole is a word, or a number"); }
      else if (!(a.slot && ["string", "number", "boolean"].includes(typeof a.slot.lit) && String(a.slot.lit).length <= MOST.value)) refuse("skill.calls", `a value is at most ${MOST.value} characters`);
    }
  }
  // QSkill.soundPattern: every blank is used by one of the calls.
  for (let h = 0; h < holes; h += 1) if (!r.calls.some((c) => c.args.some((a) => isHole(a.slot) && a.slot.hole === h))) refuse("skill.unused", `<${h + 1}> is in the words but no call uses it`);
  if (!FROM.includes(r.from)) refuse("skill.from", "a skill says who it came from: person, model or agent");
  if (typeof r.tainted !== "boolean") refuse("skill.tainted", "a skill says whether untrusted text was read");
  const kept = { schema: SKILL_SCHEMA, words: r.words, calls: r.calls, from: r.from, tainted: r.tainted, received: r.received === true, ...(r.received === true || !r.traces ? {} : { traces: r.traces }) };
  if (enc.encode(JSON.stringify(kept)).length > MOST.bytes) refuse("skill.size", `a skill is at most ${MOST.bytes} bytes`);
  return kept;
}

/** Whether the words would also be one of `fixed` (word lists the phrase book answers): such a skill is not kept. */
export const shadows = (record, fixed) => fixed.some((f) => fits(record.words, f));
const fits = (slots, words) => slots.length === words.length && slots.every((s, i) => (isHole(s) ? words[i].length > 0 : s.lit === words[i].toLowerCase()));

/** The calls the words stand for, or null when they do not fit: { name, input } each. A blank carries the word as typed. */
export function expand(record, text) {
  const words = Array.isArray(text) ? text : typedOf(text);
  if (!fits(record.words, words)) return null;
  const bound = record.words.flatMap((s, i) => (isHole(s) ? [words[i]] : []));
  const value = (slot) => (!isHole(slot) ? slot.lit : slot.as === "number" ? Number(bound[slot.hole]) : bound[slot.hole]);
  const calls = record.calls.map((c) => ({ name: c.tool, input: Object.fromEntries(c.args.map((a) => [a.name, value(a.slot)])) }));
  // A number hole takes only a number: other words do not fit.
  return calls.some((c) => Object.values(c.input).some((v) => typeof v === "number" && !Number.isFinite(v))) ? null : calls;
}

/** Read-class or act-class, from the tool table, never from the record. */
export const actClass = (record) => record.calls.some((c) => isAct(c.tool));
/** Kept and run with no one shown first when it only reads, whatever runs it came from: a read
 * changes nothing, and each of its calls is still judged against the person's grants. */
export const silentOk = (record) => !actClass(record);
/** Each act of a skill from a model, an agent or untrusted text asks the person before it runs. */
export const callAsks = (record, tool) => isAct(tool) && (record.from !== "person" || record.tainted);
/** A hole in what a call writes to (its first value) is the person's to confirm. */
export const targetHoles = (record) => record.calls.some((c) => WRITES.has(c.tool) && c.args.length > 0 && isHole(c.args[0].slot));
export const needsConfirm = (record) => !silentOk(record) || targetHoles(record);

/**
 * One record from two runs, { words, calls: [{ name, input }], from, tainted }, or null. The words must be as many,
 * differing in at least one place; the calls the same tools in the same order with the same value names; and every
 * value that differs must be the two runs' words at one differing place, which becomes that hole.
 */
export function skillFromRuns(a, b, tools) {
  const ta = typedOf(a.words), tb = typedOf(b.words), wa = ta.map((w) => w.toLowerCase()), wb = tb.map((w) => w.toLowerCase());
  if (wa.length !== wb.length || wa.length === 0 || !Array.isArray(a.calls) || !Array.isArray(b.calls) || a.calls.length !== b.calls.length || a.calls.length === 0) return null;
  const holeAt = new Map();
  // A blank is where the typed words differ, as the model is handed them: a difference only in case is a blank no call
  // uses, and is refused. A fixed word is kept folded.
  const words = wa.map((w, i) => (ta[i] === tb[i] ? { lit: w } : (holeAt.set(i, holeAt.size), { hole: holeAt.get(i) })));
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
      const at = [...holeAt.keys()].find((p) => ta[p] === String(u) && tb[p] === String(v));
      if (at === undefined) return null; // a value that changed without the words: no skill
      args.push({ name: k, slot: typeof u === "number" && typeof v === "number" ? { hole: holeAt.get(at), as: "number" } : { hole: holeAt.get(at) } });
    }
    calls.push({ tool: x.name, args });
  }
  let record;
  try { record = shapeOf({ schema: SKILL_SCHEMA, words, calls, from: leastCaller(a.from ?? "model", b.from ?? "model"), tainted: Boolean(a.tainted || b.tainted) }, tools); } catch { return null; }
  // Both runs must come back from the record exactly as they were made.
  const same = (run, w) => JSON.stringify(expand(record, w)) === JSON.stringify(run.calls.map((c) => ({ name: c.name, input: Object.fromEntries(Object.keys(c.input ?? {}).sort().map((k) => [k, c.input[k]])) })));
  return same(a, ta) && same(b, tb) ? record : null;
}

/** A record from an agent's ask: words with <holes>, and calls whose values may be "<hole>" exactly. */
export function recordFromAsk({ words, calls }, { from, tainted, tools }) {
  const names = [];
  const slots = wordsOf(words).map((w) => { const m = holeText.exec(w); if (!m) return { lit: w }; if (names.includes(m[1])) refuse("skill.words", `<${m[1]}> is named twice`); names.push(m[1]); return { hole: names.length - 1 }; });
  const shaped = (Array.isArray(calls) ? calls : []).map((c) => ({ tool: String(c?.tool ?? c?.name ?? ""), args: Object.entries(c?.input ?? c?.args ?? {}).map(([name, v]) => {
    const m = typeof v === "string" ? holeText.exec(v) : null;
    if (m && !names.includes(m[1])) refuse("skill.unbound", `<${m[1]}> is in a call but not in the words`);
    return { name, slot: m ? { hole: names.indexOf(m[1]) } : { lit: v } };
  }) }));
  return shapeOf({ schema: SKILL_SCHEMA, words: slots, calls: shaped, from, tainted: Boolean(tainted) }, tools);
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
export function openSkills({ store, labelOf, tools = () => new Set(), fixed = () => [], name = "skills", locks = globalThis.navigator?.locks ?? null }) {
  let head = null, list = null, writing = Promise.resolve();
  const runs = []; // the last runs of this session, for making skills: { words, calls, from, tainted }
  const proposed = new Map(); // label -> record, shown to the person before it is kept
  // Every kept text is one object: blocks { data, next? }, its label the BLAKE3 of the first. It is read only through the
  // one reader, which checks every block against its κ and gives nothing until the whole text is there.
  const readText = (label) => getText(store, label);
  // What was kept before, as plain bytes under their BLAKE3, read once by the conversion and checked the same way.
  async function readBytes(label) {
    const bytes = await store.getBlob(label);
    if (!bytes || kappa(bytes) !== label) refuse("skill.address", `${label} is not the text read under it`);
    return bytes;
  }
  const readOld = async (label) => dec.decode(await readBytes(label));
  const DROPPED = `${name}.dropped`;
  async function load() {
    if (list) return list;
    head = (await store.getTag(SKILL_REPOSITORY, name)) ?? null;
    if (!head) return (list = []);
    // Converted or not is read from the head's own bytes: a block { data, next? } is the Kept object, and then the whole
    // of it is read or nothing is (never converted again); anything else is the old JSON list (QKeep.convertAnswer).
    const first = await readBytes(head);
    if (isBlock(first)) {
      const kept = await readText(head).catch((error) => refuse("skill.missing", `the kept list is not whole here yet: ${error?.message ?? error}`));
      return (list = keptOf(kept).map((label) => ({ label })));
    }
    const text = dec.decode(first);
    // Conditional on the head read: where another window converted first, its list is read instead.
    try { return (list = await convert(text)); } catch (error) { if (error?.code !== "store.conflict") throw error; list = null; return load(); }
  }
  /** The old JSON list rewritten as LexLean records and a Kept text; what cannot be read or admitted is dropped and shown. */
  async function convert(text) {
    let old = [];
    try { old = JSON.parse(text).skills; } catch { old = []; }
    const now = new Map(), aliases = [], out = [];
    for (const e of Array.isArray(old) ? old : []) {
      try {
        const was = await readOld(e.label);
        // A change of form, not an admission: the tools a record names are taken as it states them, so a skill whose
        // tool is not connected now is converted and kept, and runs once the tool is there (QKeep.runAnswer).
        const r = was.startsWith("\\begin{lexlean}") ? recordOfLexlean(was, STATED) : JSON.parse(was);
        if (r.schema === "hologram.alias/1") { aliases.push([e, r]); continue; }
        const label = await putText(store, lexleanOf(shapeOf(r, STATED)));
        now.set(e.label, label);
      } catch (error) { out.push({ label: e.label, said: e.said, why: String(error?.message ?? error) }); }
    }
    for (const [e, r] of aliases) {
      const skill = now.get(r.label);
      if (!skill) { out.push({ label: e.label, said: e.said, why: "the skill it names was not carried over" }); continue; }
      now.set(e.label, await putText(store, aliasText({ words: r.words, label: skill, as: r.as ?? "" })));
    }
    const labels = [...new Set(now.values())];
    // What was dropped is kept beside the list before the list moves on, so it is shown until the person dismisses it.
    const lines = out.map((i) => `${i.label} ${i.said ?? ""}: ${i.why}`.replace(/[\u0000-\u001f\u007f]/g, " "));
    await store.setTag(SKILL_REPOSITORY, DROPPED, await putText(store, droppedText(lines)));
    const label = await putText(store, keptText(labels));
    await store.setTag(SKILL_REPOSITORY, name, label, { expect: head });
    head = label;
    return labels.map((l) => ({ label: l }));
  }
  // The store's conditional write reads, then writes: windows of one browser also take one lock, so they never race.
  const locked = (fn) => (locks ? locks.request(`${SKILL_REPOSITORY}/${name}`, fn) : fn());
  const put = (fn) => (writing = writing.then(() => locked(async () => {
    for (let tries = 0; tries < 8; tries += 1) {
      list = null; await load();
      const next = await fn(list.slice());
      if (!next) return list;
      const label = await putText(store, keptText(next.map((e) => e.label)));
      try { await store.setTag(SKILL_REPOSITORY, name, label, { expect: head }); head = label; list = next; return list; }
      catch (error) { if (error?.code !== "store.conflict") throw error; }
    }
    refuse("skill.busy", "another window kept changing the skills");
  })));
  // A kept skill is its canonical LexLean text (lexleanOf), an alias its own (aliasText); nothing else is read.
  // A record never changes under its label (it is the BLAKE3 of the text), so each is read and parsed once.
  const parsed = new Map();
  async function recordOf(entry) { if (parsed.has(entry.label)) return parsed.get(entry.label); const r = await readRecord(entry); parsed.set(entry.label, r); return r; }
  async function readRecord(entry) { const text = await readText(entry.label); return ALIAS_LINE.test(text) ? aliasOf(text) : recordOfLexlean(text, tools()); }
  /** Keep a record (shaped again here, never trusted); gives its label. A record that shadows a phrase is refused. */
  async function save(record) {
    const kept = shapeOf(record, tools());
    if (shadows(kept, fixed())) refuse("skill.shadow", "those words already do something: a skill needs other words");
    // One spelling, so one label: kept once (old spellings were rewritten when the list was converted).
    const label = await putText(store, lexleanOf(kept));
    await put((now) => (now.some((e) => e.label === label) ? null : [...now, { label }]));
    return label;
  }
  async function remove(label) { await put((now) => (now.some((e) => e.label === label) ? now.filter((e) => e.label !== label) : null)); }
  // Seeds: one-call skills projected from the tools' own declarations (seedsOf), each kept by the BLAKE3 of its LexLean
  // text. They answer only when no kept skill fits: a person's or agent's skill always comes first.
  let seeds = [];
  async function setSeeds(records, names = tools()) {
    const out = [];
    for (const r of records) { try { const kept = shapeOf(r, names); if (shadows(kept, fixed())) continue; const label = await putText(store, lexleanOf(kept)); parsed.set(label, kept); out.push({ label, record: kept, seed: true }); } catch { /* a tool a seed cannot be made for */ } }
    seeds = out;
    return out.length;
  }
  // Aliases: other words for a skill, each a LexLean record (hologram.alias/2: the words, the skill's address, and the
  // words it is run with). Kept in the same list as skills.
  const isAlias = (r) => r && r.schema === ALIAS_SCHEMA;
  async function keptEntries() {
    const out = [];
    for (const e of await load()) { const r = await recordOf(e).catch(() => null); if (!r) continue; if (isAlias(r)) { out.push({ label: e.label, alias: r }); continue; } let kept; try { kept = shapeOf(r, tools()); } catch { continue; } if (!kept.received) out.push({ label: e.label, record: kept }); }
    return out;
  }
  /** Every skill the words fit: kept skills and aliases first, and seeds only when none of those fits. */
  async function fitting(text) {
    // Fixed words are compared folded; a blank carries the word as typed. Only exact fits: no synonyms, no word apart
    // (QSkill.runExact); a request that fits nothing is the person's or a model's to answer.
    const typed = typedOf(text), joined = wordsOf(text).join(" "), found = [];
    for (const e of await keptEntries()) {
      if (e.alias) { if (e.alias.words === joined) { const hit = await byLabel(e.alias.label, e.alias.as); if (hit) found.push({ ...hit, via: e.label }); } continue; }
      const calls = expand(e.record, typed); if (calls) found.push({ label: e.label, record: e.record, calls });
    }
    if (found.length) return found;
    for (const s of seeds) { const calls = expand(s.record, typed); if (calls) found.push({ label: s.label, record: s.record, calls, seed: true }); }
    return found;
  }
  /** The one skill the words fit, with its calls; null for none, or for more than one (no guessing between skills). */
  async function match(text) { const found = await fitting(text); return found.length === 1 ? found[0] : null; }
  /** The skill under this label (kept or seed), with the calls the words give; a fixed skill needs no words. */
  async function byLabel(label, text = "") {
    let r = null;
    const e = (await load()).find((x) => x.label === label);
    if (e) { try { const got = await recordOf(e); if (!isAlias(got)) r = shapeOf(got, tools()); } catch { return null; } }
    else r = seeds.find((s) => s.label === label)?.record ?? null;
    if (!r || r.received) return null;
    const words = typedOf(text).length || r.words.some(isHole) ? typedOf(text) : r.words.map((s) => s.lit);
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
    const own = await putText(store, aliasText({ words: w, label, as: wordsOf(as).join(" ") }));
    await put((now) => (now.some((e) => e.label === own) ? null : [...now, { label: own }]));
    return { label: own, target: hit };
  }
  /**
   * A run Q just made (the words, the calls with their answers, who drove it, whether it read untrusted text). Only
   * calls that ran (answer ok) count. When it and an earlier run teach one record, a record that only reads is kept at
   * once, whoever drove the runs; one with an act waits for the person (pending / accept).
   */
  async function fromRun(run) {
    const calls = (run.calls ?? []).filter((c) => c.answer === "ok" && !c.result?.error).map((c) => ({ name: c.name, input: c.input ?? {} }));
    if (!calls.length || calls.length !== (run.calls ?? []).length) return null;
    const now = { words: run.words, calls, from: run.from ?? "model", tainted: Boolean(run.tainted) };
    for (const before of runs) {
      const record = skillFromRuns(before, now, tools());
      if (!record || shadows(record, fixed())) continue;
      if (silentOk(record) && !needsConfirm(record)) return { kept: await save(record), record };
      const label = await putText(store, lexleanOf(record));
      proposed.set(label, record);
      return { proposed: label, record };
    }
    runs.unshift(now); runs.length = Math.min(runs.length, 32);
    return null;
  }
  return {
    // Each with how it is said: a skill's own words and calls, an alias's words and the skill they run.
    list: async () => Promise.all((await load()).map(async (e) => {
      const record = await recordOf(e).catch(() => null);
      const target = isAlias(record) ? await recordOf({ label: record.label }).catch(() => null) : record;
      return { ...e, record, said: target ? `${isAlias(record) ? `${record.words} = ` : ""}${said(target)}` : "" };
    })),
    /** What the one-time conversion of the old list could not carry over, one line each, until the person dismisses it. */
    dropped: () => droppedSkills(store, name),
    dismissDropped: () => dismissDropped(store, name),
    save, remove, match, fitting, fromRun, byLabel, nearest, alias, setSeeds,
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
    asks: (record, tool) => callAsks(record, tool),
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
        if (actClass(target.record) && !caller?.consent?.has?.(c.id)) return { id: c.id, name: c.name, answer: "ask", result: { alias: String(c.input?.words ?? ""), skill: said(target.record), runs: target.calls.map(({ name, input }) => ({ name, input })) } };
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
        const ran = [], runs = found.calls.map(({ name, input }) => ({ name, input }));
        // A yes is kept with what its question showed (the calls, as text): it counts when that is what runs now.
        const agreed = caller?.consent?.get?.(c.id) === JSON.stringify(runs);
        // An act of a skill from a model, an agent or untrusted text is the person's to allow before any call of the skill runs.
        for (const x of found.calls) if (callAsks(found.record, x.name) && !agreed) return { id: c.id, name: c.name, answer: "ask", result: { skill: said(found.record), at: x.name, ran, runs } };
        for (const [i, x] of found.calls.entries()) {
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
        // What the one-time conversion could not carry over is said beside the skills, while there is any.
        const dropped = (await skills.dropped?.()) ?? [];
        if (!q) return { id: c.id, name: c.name, answer: "ok", result: { skills: kept, seeds: seeded, ...(dropped.length ? { dropped } : {}) } };
        const near = skills.nearest ? await skills.nearest(q, 20) : [];
        return { id: c.id, name: c.name, answer: "ok", result: { skills: near.map((n) => ({ ...n, ...(seeded.find((s) => s.label === n.label) ? { seed: true } : {}) })) } };
      }
      if (caller?.allowed === "read") return { id: c.id, name: c.name, answer: "refuse", result: { why: "keeping a skill writes: the person allows this caller only to read" } };
      const from = caller?.from ?? (tools.session?.principal === "outside" ? "agent" : "model");
      const record = recordFromAsk(c.input ?? {}, { from, tainted: tools.session?.tainted === true, tools: names() });
      if (!silentOk(record) && !caller?.consent?.has?.(c.id)) return { id: c.id, name: c.name, answer: "ask", result: { skill: said(record) } };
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
// LexLean takes no bare percent sign, and no space character but the plain one, anywhere in a source: each is written
// by its number (\u0025). Skills kept before that were spelled `bare`, and are still read under their own label.
const numbered = (s) => s.replace(/[%\u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`);
const bare = (s) => s;
const lit = (s, spell) => {
  if (/[\u0000-\u001f\u007f]/.test(s)) refuse("skill.text", "a skill's text holds no control character");
  return `"${spell(String(s).replace(/\\/g, "\\\\").replace(/"/g, "\\\""))}"`;
};
const unlit = (s) => JSON.parse(`"${s}"`);
const listOf = (type, items) => items.reduceRight((rest, item) => `(cons ${item} ${rest})`, `(nil ${type})`);
const slotText = (s, spell) => (isHole(s) ? `(ctor Slot.${s.as === "number" ? "numHole" : "hole"} ${s.hole})`
  : typeof s.lit === "number" && Number.isSafeInteger(s.lit) && s.lit >= 0 ? `(ctor Slot.num ${s.lit})`
  : typeof s.lit === "boolean" ? `(ctor Slot.flag ${s.lit})`
  : typeof s.lit === "string" ? `(ctor Slot.text ${lit(s.lit, spell)})`
  : refuse("skill.text", "a value is a word, a whole number or a flag"));
export function lexleanOf(record, spell = numbered) {
  const r = shapeOf(record, new Set(record.calls.map((c) => c.tool)));
  const words = listOf("Slot", r.words.map((s) => slotText(s, spell)));
  const calls = listOf("Call", r.calls.map((c) => `(ctor Call.call ${lit(c.tool, spell)} ${listOf("Arg", c.args.map((a) => `(ctor Arg.arg ${lit(a.name, spell)} ${slotText(a.slot, spell)})`))})`));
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
    def("schema", "String", lit(SKILL_SCHEMA, spell)),
    def("words", "(List Slot)", words),
    def("calls", "(List Call)", calls),
    def("madeBy", "String", lit(r.from, spell)),
    def("untrusted", "Bool", String(r.tainted)),
    def("received", "Bool", String(r.received === true)),
    "\\end{semanticmodule}",
    "\\end{lexlean}",
    "",
  ].join("\n");
}
/** The record a canonical skill text holds, or a refusal: any text lexleanOf would not write is refused. */
export function recordOfLexlean(text, tools) {
  const body = (name) => { const m = new RegExp(`^definition\\{name: ${name}, parameters: \\[\\], result: [^,]+(?:, [^,]+)?, body: ([^\\n]*)\\}$`, "m").exec(text); if (!m) refuse("skill.text", `no ${name}`); return m[1]; };
  const STR = /^"((?:[^"\\]|\\["\\]|\\u[0-9a-f]{4})*)"/;
  const parseSlot = (s) => {
    let m;
    if ((m = /^\(ctor Slot\.text ("(?:[^"\\]|\\["\\]|\\u[0-9a-f]{4})*")\)/.exec(s))) return [{ lit: unlit(m[1].slice(1, -1)) }, m[0].length];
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
  const record = shapeOf({ schema: SKILL_SCHEMA, words, calls, from: str("madeBy"), tainted: body("untrusted") === "true", received: body("received") === "true" }, tools);
  if (![lexleanOf(record), lexleanOf(record, bare)].includes(text)) refuse("skill.text", "not the canonical form");
  return record;
}

/** Every tool name, as a record states it: what a conversion reads a record against. */
const STATED = Object.freeze({ has: () => true });
const isBlock = (bytes) => { try { const b = cborDecode(bytes); return b?.data instanceof Uint8Array && Object.keys(b).every((k) => k === "data" || k === "next"); } catch { return false; } };
/**
 * What the one-time conversion of the old list could not carry over, one line each, until the person dismisses it.
 * Read alone, never by loading the list, so a view that asks before Q's tools are known starts no conversion.
 */
export async function droppedSkills(store, name = "skills") { const at = await store.getTag(SKILL_REPOSITORY, `${name}.dropped`); return at ? droppedOf(await getText(store, at)) : []; }
/** The person has seen what was dropped: it is no longer shown. Its old bytes stay until they remove them. */
export async function dismissDropped(store, name = "skills") { await store.setTag(SKILL_REPOSITORY, `${name}.dropped`, await putText(store, droppedText([]))); }
/** A text kept as one object, read through the one reader: every block checked against its κ, the whole or nothing. */
export const getText = async (store, label) => dec.decode(await fromBlocks(cidOf(label, "dag-cbor"), (cid) => store.getBlob(labelOfCid(cid).label).catch(() => null)));
/** Keep a text as one object (its blocks in `store`); gives its label, the BLAKE3 of the first block. */
export async function putText(store, text) {
  const { root, blocks } = toBlocks(enc.encode(text));
  for (const block of blocks.values()) await store.putBlob(block);
  return labelOfCid(root).label;
}

// ---- The kept list and aliases as LexLean records (Skill.QKeep: Kept and Alias) ----------------------------------------
// Each is one module text, written one way and read only in that way, like a skill's. An address is the skill's BLAKE3,
// spelled 0x and 64 lower-case hex digits; a list holds an address at most once.
export const KEPT_SCHEMA = "hologram.kept/1", ALIAS_SCHEMA = "hologram.alias/2", DROPPED_SCHEMA = "hologram.dropped/1";
const ALIAS_LINE = new RegExp(`^definition\\{name: schema, parameters: \\[\\], result: String, body: "${ALIAS_SCHEMA}"\\}$`, "m");
const moduleText = (defs) => ["\\begin{lexlean}{Skill}", "\\useglossary{lexlean.std.bool@1.2.0}", "\\useglossary{lexlean.std.nat@1.2.0}",
  "\\useglossary{prism.arch@1.0.0}", "\\title{Text application model}", "\\begin{semanticmodule}",
  ...defs.map(([name, result, body]) => `definition{name: ${name}, parameters: [], result: ${result}, body: ${body}}`), "\\end{semanticmodule}", "\\end{lexlean}", ""].join("\n");
const ADDRESS = /^blake3:([0-9a-f]{64})$/;
const bytesOf = (label) => `0x${(ADDRESS.exec(label) ?? refuse("skill.text", `${label} is not an address`))[1]}`;
/** The Kept text of these labels, in the order kept. */
export const keptText = (labels) => moduleText([["schema", "String", lit(KEPT_SCHEMA, numbered)], ["skills", "(List Bytes)", listOf("Bytes", labels.map(bytesOf))]]);
/** The labels a Kept text holds; any other text, or an address twice, is refused. */
export function keptOf(text) {
  const labels = [...(/^definition\{name: skills, parameters: \[\], result: \(List Bytes\), body: (.*)\}$/m.exec(text)?.[1] ?? "").matchAll(/0x([0-9a-f]{64})/g)].map((m) => `blake3:${m[1]}`);
  if (new Set(labels).size !== labels.length) refuse("skill.text", "a kept list names a skill once");
  if (keptText(labels) !== text) refuse("skill.text", `not a ${KEPT_SCHEMA}`);
  return labels;
}
/** The Alias text: `words` run the skill under `label` with the words `as` ("" for none). */
export const aliasText = ({ words, label, as }) => moduleText([["schema", "String", lit(ALIAS_SCHEMA, numbered)], ["word", "String", lit(words, numbered)], ["skill", "Bytes", bytesOf(label)], ["fill", "String", lit(as, numbered)]]);
/** What the conversion dropped, as text: one line each (the old label, how it was said, and why). */
const droppedText = (lines) => moduleText([["schema", "String", lit(DROPPED_SCHEMA, numbered)], ["dropped", "(List String)", listOf("String", lines.map((line) => lit(line, numbered)))]]);
/** The lines a dropped text holds; any other text is refused. */
function droppedOf(text) {
  const lines = [...(/^definition\{name: dropped, parameters: \[\], result: \(List String\), body: (.*)\}$/m.exec(text)?.[1] ?? "").matchAll(/"((?:[^"\\]|\\["\\]|\\u[0-9a-f]{4})*)"/g)].map((m) => unlit(m[1]));
  if (droppedText(lines) !== text) refuse("skill.text", `not a ${DROPPED_SCHEMA}`);
  return lines;
}
/** The alias an Alias text holds, { schema, words, label, as }; any other text is refused. */
export function aliasOf(text) {
  const str = (name) => { const m = new RegExp(`^definition\\{name: ${name}, parameters: \\[\\], result: String, body: "((?:[^"\\\\]|\\\\["\\\\]|\\\\u[0-9a-f]{4})*)"\\}$`, "m").exec(text); return m ? unlit(m[1]) : refuse("skill.text", `no ${name}`); };
  const skill = /^definition\{name: skill, parameters: \[\], result: Bytes, body: 0x([0-9a-f]{64})\}$/m.exec(text) ?? refuse("skill.text", "no skill");
  const alias = { schema: ALIAS_SCHEMA, words: str("word"), label: `blake3:${skill[1]}`, as: str("fill") };
  if (aliasText(alias) !== text) refuse("skill.text", `not a ${ALIAS_SCHEMA}`);
  return alias;
}

// ---- What may be published ------------------------------------------------------------------------------------------
// The owner's rule (2026-12-10): only skills that only read, and carry no constant from a person's runs. A skill's own
// words may be fixed (they are how it is called); a call's values may be holes, whole numbers or flags, never fixed text
// (a host, a path, a name). A received skill is never published again.
export const publishable = (record) => !record.received && silentOk(record)
  && record.calls.every((c) => c.args.every((a) => isHole(a.slot) || typeof a.slot.lit === "number" || typeof a.slot.lit === "boolean"));

/**
 * The publishable kept skills as an index in the registry's manner: each skill's canonical LexLean text by the
 * BLAKE3 label it is kept under, and an index of those labels, sorted, as canonical JSON with no clock, kept under
 * its own BLAKE3 label. Gives { index, label, texts: { label: text } }. Writes nothing anywhere else.
 */
export async function publication(skills, store) {
  const texts = {};
  for (const e of await skills.list()) {
    if (!e.record || e.record.schema !== SKILL_SCHEMA || !publishable(e.record)) continue;
    const text = lexleanOf(e.record);
    const label = await putText(store, text);
    texts[label] = text;
  }
  const index = keptText(Object.keys(texts));
  const label = await putText(store, index);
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
