// A project's rules, as Cursor reads them, decided by the agent kernel's instruct word (HK-33; docs/CURSOR-PARITY.md
// 2.5, D24). A project made for Cursor or Claude Code behaves the same here: `.cursor/rules/**/*.mdc` (description,
// globs, alwaysApply), `AGENTS.md` (the root's always; a folder's for files under it), `CLAUDE.md`, the legacy
// `.cursorrules`, the person's own rules, and, in a Prism project, the Prism skill that `prism-code init` writes.
//
// Each rule is put to the word with its source and kind and the request's facts (does a file in context match its
// globs; did the person or the model name it). Fetched content and a model's reply are never instructions, whatever
// they say; a rule is text the model reads, and never changes a grant (the tool word does not read rules).
import { ask } from "./agent-kernel.mjs";
import { ignoreMatcher } from "./agent-context.mjs";
import { filesOf } from "./agent-branch.mjs";
import { labelOf } from "./store.mjs";
import { TOOLCHAIN } from "./toolchain-pin.mjs";
import { extendBy, extensionsIn } from "./agent-extend.mjs";

const dec = new TextDecoder();
const enc = new TextEncoder();

/** An .mdc file: { description, globs: [..], alwaysApply, body } from its front matter (YAML's simple scalars only). */
export function parseMdc(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text);
  if (!m) return { description: "", globs: [], alwaysApply: false, body: text };
  const fields = {};
  for (const line of m[1].split(/\r?\n/)) { const kv = /^([A-Za-z]+):\s*(.*)$/.exec(line); if (kv) fields[kv[1]] = kv[2].trim(); }
  const unquote = (v) => String(v ?? "").replace(/^["']|["']$/g, "");
  const globs = unquote(fields.globs ?? "").replace(/^\[|\]$/g, "").split(",").map((g) => unquote(g.trim())).filter(Boolean);
  return { description: unquote(fields.description ?? ""), globs, alwaysApply: /^true$/i.test(fields.alwaysApply ?? ""), body: m[2] };
}

/** Every rule of the workspace (and the person's), each { name, source, kind, description, globs, text, label }. */
export function rulesOf(vfs, { root = "/workspace", person = [], skills = [], skillPin = TOOLCHAIN.skill, extensionsFrom = null } = {}) {
  const files = filesOf(vfs, root);
  const out = [];
  const add = (r) => out.push({ ...r, label: labelOf(enc.encode(r.text)) });
  for (const [path, bytes] of files) {
    const text = dec.decode(bytes);
    if (/^\.cursor\/rules\/.+\.mdc?$/.test(path)) {
      const r = parseMdc(text);
      const kind = r.alwaysApply ? "always" : r.globs.length ? "glob" : r.description ? "requested" : "manual";
      add({ name: path.replace(/^\.cursor\/rules\//, "").replace(/\.mdc?$/, ""), source: "workspace", kind, description: r.description, globs: r.globs, text: r.body.trim() });
    } else if (/(^|\/)AGENTS\.md$/.test(path)) {
      const dir = path.slice(0, -"AGENTS.md".length);
      add({ name: dir ? `AGENTS.md (${dir.replace(/\/$/, "")})` : "AGENTS.md", source: "workspace", kind: dir ? "glob" : "always", description: "", globs: dir ? [`${dir}**`] : [], text: text.trim() });
    } else if (path === "CLAUDE.md" || path === ".cursorrules") {
      add({ name: path, source: "workspace", kind: "always", description: "", globs: [], text: text.trim() });
    } else if (path === ".agents/skills/prism/SKILL.md" || path === ".claude/skills/prism/SKILL.md") {
      // Only the skill the pinned release ships (skill/skills.json): an altered SKILL.md is never an instruction.
      // 0.11.21 keeps the skill once in .agents; .claude holds a pointer, whose bytes are not the pin.
      if (labelOf(bytes) !== skillPin) continue;
      // The Prism skill: always in a Prism project (prism.toml at the root), else asked for by its description.
      add({ name: "prism", source: "workspace", kind: files.has("prism.toml") || [...files.keys()].some((p) => p.endsWith("/prism.toml")) ? "always" : "requested", description: "Prism apps: LexLean models, prism-code init, check, build, verify", globs: [], text: text.trim() });
    }
  }
  // The project's own skills and custom agents (agent-extend.mjs), as rules: a skill is offered by its description
  // and read when asked for or named; a custom agent enters only when the person names it. Each is marked with what
  // it is, so rulesFor puts it to the extend word before the instruct word. A rule of the same name comes first.
  // (`extensionsFrom`: the files they are read from, when not this tree: a session gives the person's live tree.)
  const ext = extensionsIn(extensionsFrom ?? files);
  for (const s of ext.skills) if (!out.some((r) => r.name === s.name)) add({ name: s.name, source: "workspace", kind: "requested", description: s.description, globs: [], text: s.text, extends: { kind: "skill" } });
  for (const a of ext.agents) if (!out.some((r) => r.name === a.name)) add({ name: a.name, source: "workspace", kind: "manual", description: a.description, globs: [], text: a.text, extends: { kind: "agent", model: a.model, readonly: a.readonly } });
  // The skills the person added from the catalogue (agent-catalogue.mjs): theirs, pinned, offered by description.
  for (const s of skills) if (!out.some((r) => r.name === s.name)) add({ name: s.name, source: "person", kind: "requested", description: s.description, globs: [], text: s.text, extends: { kind: "skill", origin: "user", pin: "held", consent: "fresh" } });
  for (const [i, text] of person.entries()) add({ name: `your rule ${i + 1}`, source: "person", kind: "always", description: "", globs: [], text: String(text).trim() });
  return out.sort((a, b) => (a.name < b.name ? -1 : 1));
}

/**
 * The rules that enter one request: each put to the instruct word with whether a context file matches its globs and
 * who named it. `named` is { person: Set of names the person @-mentioned, model: Set of names the model asked for }.
 * Gives { included: [rule], offered: [requested rules not included, by name and description], text }.
 */
export async function rulesFor(kernels, rules, { files = [], named = {}, extend = extendBy(kernels), trust = "granted", granted = () => true } = {}) {
  const included = [], offered = [];
  for (const r of rules) {
    // A skill or a custom agent loads only as the extend word answers (HK-79): in a project the person has not
    // trusted it is left out, and one that asks for a model they did not grant is refused.
    if (r.extends && (await extend({ kind: r.extends.kind, origin: r.extends.origin ?? "workspace", pin: r.extends.pin ?? "none", consent: r.extends.consent ?? "none", trust, reach: r.extends.kind === "agent" && r.extends.model && !granted(r.extends.model) ? "wider" : "within" })) !== "load") continue;
    const match = r.globs.length ? ignoreMatcher(r.globs.join("\n")) : null;
    const answer = await ask(kernels, "instruct", {
      source: r.source, kind: r.kind,
      matched: match && files.some((f) => match(f)) ? "yes" : "no",
      mention: named.person?.has(r.name) ? "person" : named.model?.has(r.name) ? "model" : "none",
    });
    if (answer === "include") included.push(r);
    else if (answer === "skip" && r.kind === "requested") offered.push({ name: r.name, description: r.description });
  }
  const text = [
    ...included.map((r) => `<rule name=${JSON.stringify(r.name)}>\n${r.text}\n</rule>`),
    offered.length ? `Rules you may ask for by name with the read_rule tool:\n${offered.map((o) => `- ${o.name}: ${o.description}`).join("\n")}` : "",
  ].filter(Boolean).join("\n\n");
  return { included, offered, text };
}
