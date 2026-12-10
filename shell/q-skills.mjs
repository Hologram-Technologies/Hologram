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

/** Words as compared: lower case, spaces collapsed, ends trimmed, one end mark dropped (as agent-phrases.mjs). */
export const wordsOf = (text) => String(text ?? "").toLowerCase().replace(/\s+/g, " ").trim().replace(/[.!?]$/, "").trim().split(" ").filter(Boolean);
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
  if (!Array.isArray(r.calls) || r.calls.length < 1 || r.calls.length > MOST.calls) refuse("skill.calls", `a skill has 1 to ${MOST.calls} calls`);
  for (const c of r.calls) {
    if (!c || typeof c.tool !== "string" || c.tool.length < 1 || c.tool.length > MOST.tool) refuse("skill.calls", "a call names a tool");
    if (!tools.has(c.tool)) refuse("skill.tool", `${c.tool} is not one of Q's tools`);
    // A skill may list skills, never save or run one: no skill reaches another.
    if (c.tool === "skill.save" || c.tool === "skill.run") refuse("skill.tool", `a skill cannot call ${c.tool}`);
    if (!Array.isArray(c.args) || c.args.length > MOST.args) refuse("skill.calls", `a call has at most ${MOST.args} values`);
    for (const a of c.args) {
      if (!a || typeof a.name !== "string" || !/^[a-z_][a-z0-9_]{0,31}$/i.test(a.name)) refuse("skill.calls", "a value has a name");
      if (isHole(a.slot)) { if (a.slot.hole >= holes) refuse("skill.unbound", "a call uses a hole its words do not bind"); if (a.slot.as !== undefined && a.slot.as !== "number") refuse("skill.calls", "a hole is a word, or a number"); }
      else if (!(a.slot && ["string", "number", "boolean"].includes(typeof a.slot.lit) && String(a.slot.lit).length <= MOST.value)) refuse("skill.calls", `a value is at most ${MOST.value} characters`);
    }
  }
  if (!FROM.includes(r.from)) refuse("skill.from", "a skill says who it came from: person, model or agent");
  if (typeof r.tainted !== "boolean") refuse("skill.tainted", "a skill says whether untrusted text was read");
  const kept = { schema: SKILL_SCHEMA, words: r.words, calls: r.calls, from: r.from, tainted: r.tainted, received: r.received === true, ...(r.received === true || !r.traces ? {} : { traces: r.traces }) };
  if (enc.encode(JSON.stringify(kept)).length > MOST.bytes) refuse("skill.size", `a skill is at most ${MOST.bytes} bytes`);
  return kept;
}

/** Whether the words would also be one of `fixed` (word lists the phrase book answers): such a skill is not kept. */
export const shadows = (record, fixed) => fixed.some((f) => fits(record.words, f));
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
  try { record = shapeOf({ schema: SKILL_SCHEMA, words, calls, from: leastCaller(a.from ?? "model", b.from ?? "model"), tainted: Boolean(a.tainted || b.tainted) }, tools); } catch { return null; }
  // Both runs must come back from the record exactly as they were made.
  const same = (run, w) => JSON.stringify(expand(record, w)) === JSON.stringify(run.calls.map((c) => ({ name: c.name, input: Object.fromEntries(Object.keys(c.input ?? {}).sort().map((k) => [k, c.input[k]])) })));
  return same(a, wa) && same(b, wb) ? record : null;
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
  async function readRecord(entry) { const text = dec.decode(await store.getBlob(entry.label)); return text.startsWith("\\begin{lexlean}") ? recordOfLexlean(text, tools()) : JSON.parse(text); }
  /** Keep a record (shaped again here, never trusted); gives its label. A record that shadows a phrase is refused. */
  async function save(record) {
    const kept = shapeOf(record, tools());
    if (shadows(kept, fixed())) refuse("skill.shadow", "those words already do something: a skill needs other words");
    const { label } = await store.putBlob(enc.encode(lexleanOf(kept)));
    await put((now) => (now.some((e) => e.label === label) ? null : [...now, { label, said: said(kept) }]));
    return label;
  }
  async function remove(label) { await put((now) => (now.some((e) => e.label === label) ? now.filter((e) => e.label !== label) : null)); }
  /** The one skill the words fit, with its calls; null for none, or for more than one (no guessing between skills). */
  async function match(text) {
    const words = wordsOf(text);
    const found = [];
    for (const e of await load()) { const r = await recordOf(e).catch(() => null); if (!r) continue; let kept; try { kept = shapeOf(r, tools()); } catch { continue; } if (kept.received) continue; const calls = expand(kept, words); if (calls) found.push({ label: e.label, record: kept, calls }); }
    return found.length === 1 ? found[0] : null;
  }
  /** Every kept skill the words fit: [{ label, record, calls }]. */
  async function fitting(text) {
    const words = wordsOf(text), found = [];
    for (const e of await load()) { const r = await recordOf(e).catch(() => null); if (!r) continue; let kept; try { kept = shapeOf(r, tools()); } catch { continue; } if (kept.received) continue; const calls = expand(kept, words); if (calls) found.push({ label: e.label, record: kept, calls }); }
    return found;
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
      const record = skillFromRuns(before, now, tools());
      if (!record || shadows(record, fixed())) continue;
      if (silentOk(record) && !needsConfirm(record)) return { kept: await save(record), record };
      const { label } = await store.putBlob(enc.encode(JSON.stringify(record)));
      proposed.set(label, record);
      return { proposed: label, record };
    }
    runs.unshift(now); runs.length = Math.min(runs.length, 32);
    return null;
  }
  return {
    list: async () => Promise.all((await load()).map(async (e) => ({ ...e, record: await recordOf(e).catch(() => null) }))),
    save, remove, match, fitting, fromRun,
    /** The kept skill under this label, with the calls its words give, or null. */
    async byLabel(label, text) { const e = (await load()).find((x) => x.label === label); if (!e) return null; let r; try { r = shapeOf(await recordOf(e), tools()); } catch { return null; } if (r.received) return null; const calls = expand(r, text); return calls ? { label, record: r, calls } : null; },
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
    fromRun: (run) => skills.fromRun(run),
    asks: (record, tool) => callAsks(record, tool),
    keepWords: (text) => KEEP.includes(wordsOf(text).join(" ")),
    async keepLast() { const last = skills.pending()[0]; if (!last) return null; const label = await skills.accept(last.label); return { label, said: last.said }; },
  });
}

export const SKILL_TOOLS = Object.freeze({
  "skill.save": { action: "act", description: "Keep a skill for Q: words with holes written <name> (\"docs <topic>\"), and the calls they stand for, as { tool, input } with \"<name>\" where a hole's word goes. The person is shown it and keeps it or not; once kept, those words run the calls with no model, each judged as any call is.", schema: { type: "object", properties: { words: { type: "string" }, calls: { type: "array", items: { type: "object", properties: { tool: { type: "string" }, input: { type: "object" } }, required: ["tool"] } } }, required: ["words", "calls"] } },
  "skill.run": { action: "read", description: "Run a kept skill: by its label (blake3:…, from skill.list) with the words it is called with, or by words alone. A call never takes another call's output, so a watch is preceded by a look in the same skill or the session: its calls go one at a time through the same tools, judges and grants as any call, and the run stops at the first that is not ok (a refusal, or an ask, which is said). Words that fit no skill, or more than one, run nothing.", schema: { type: "object", properties: { words: { type: "string" }, label: { type: "string" } } } },
  "skill.list": { action: "read", description: "The skills the person keeps on this device: each one's label and its words and calls.", schema: { type: "object", properties: {} } },
});

/**
 * `tools` given back with skill.save and skill.list. A save is always the person's to allow (answered ask until
 * they say yes, which shows them the skill); the record is shaped and checked here, never trusted from the caller.
 * Who asked is the caller's: an outside agent through the bridge is "agent", the session's model "model".
 */
export function withSkills(tools, { skills, names = () => new Set([...tools.list().map((t) => t.name), "skill.list"]) }) {
  // This shell's own web and skill tools say their kind; a plugin's or outside server's say-so is not taken.
  declareReads([...Object.entries(SKILL_TOOLS)].filter(([, t]) => t.action === "read").map(([n]) => n));
  const own = (n) => Object.hasOwn(SKILL_TOOLS, n);
  async function one(c, caller) {
    try {
      if (c.name === "skill.run") {
        // By label: exactly that skill, with the words given (none, for a fixed skill). Else by words.
        const fits = c.input?.label ? [await skills.byLabel?.(String(c.input.label), String(c.input?.words ?? ""))].filter(Boolean) : skills.fitting ? await skills.fitting(String(c.input?.words ?? "")) : [await skills.match(String(c.input?.words ?? ""))].filter(Boolean);
        if (fits.length > 1) return { id: c.id, name: c.name, answer: "ok", result: { several: fits.map((f) => ({ label: f.label, skill: said(f.record) })), note: "several kept skills fit these words: nothing was run; use words only one fits" } };
        const found = fits[0];
        if (!found) return { id: c.id, name: c.name, answer: "ok", result: { none: true, note: "no kept skill has these words" } };
        const ran = [];
        for (const [i, x] of found.calls.entries()) {
          // An act of a skill from a model, an agent or untrusted text is the person's to allow first.
          if (callAsks(found.record, x.name) && !caller?.consent?.has?.(c.id)) return { id: c.id, name: c.name, answer: "ask", result: { skill: said(found.record), at: x.name, ran } };
          const [r] = own(x.name) ? [await one({ id: `${c.id}.${i}`, name: x.name, input: x.input }, caller)] : await tools.call([{ id: `${c.id}.${i}`, name: x.name, input: x.input }], caller);
          ran.push({ name: x.name, answer: r?.answer ?? "none", ...(r?.result !== undefined ? { result: r.result } : {}) });
          if (r?.answer !== "ok" || r.result?.error) return { id: c.id, name: c.name, answer: "ok", result: { skill: said(found.record), stopped: x.name, ran } };
        }
        return { id: c.id, name: c.name, answer: "ok", result: { skill: said(found.record), ran } };
      }
      if (c.name === "skill.list") return { id: c.id, name: c.name, answer: "ok", result: { skills: (await skills.list()).map((e) => ({ label: e.label, said: e.said })) } };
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
  const r = shapeOf(record, new Set(record.calls.map((c) => c.tool)));
  const words = listOf("Slot", r.words.map(slotText));
  const calls = listOf("Call", r.calls.map((c) => `(ctor Call.call ${lit(c.tool)} ${listOf("Arg", c.args.map((a) => `(ctor Arg.arg ${lit(a.name)} ${slotText(a.slot)})`))})`));
  const def = (name, result, body) => `definition{name: ${name}, parameters: [], result: ${result}, body: ${body}}`;
  return [
    "\\begin{lexlean}{Skill}",
    "\\useglossary{lexlean.std.bool@1.2.0}",
    "\\useglossary{lexlean.std.nat@1.2.0}",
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
export function recordOfLexlean(text, tools) {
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
  const record = shapeOf({ schema: SKILL_SCHEMA, words, calls, from: str("madeBy"), tainted: body("untrusted") === "true", received: body("received") === "true" }, tools);
  if (lexleanOf(record) !== text) refuse("skill.text", "not the canonical form");
  return record;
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
    if (!e.record || !publishable(e.record)) continue;
    const text = lexleanOf(e.record);
    const { label } = await store.putBlob(new TextEncoder().encode(text));
    texts[label] = text;
  }
  const index = JSON.stringify({ schema: "hologram.skills-index/1", skills: Object.keys(texts).sort() });
  const { label } = await store.putBlob(new TextEncoder().encode(index));
  return { index, label, texts };
}
