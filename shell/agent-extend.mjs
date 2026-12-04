// What a project carries to extend an agent (docs/HOLO-BUILD-PLAN.md, step 2.1; Cursor's skills, custom agents,
// commands and hooks): read from the project's own files, in Cursor's places, and loaded only as the `extend` word
// answers.
//
// The decision is not made here. `decide({ kind, origin, pin, trust, reach })` gives load, ask or refuse: the
// `extend` word's answer (HK-79, provisional; its rule table is written and waits to be placed in the agent kernel,
// and `extendTable` below is that table until it is). What this file reads:
//   skills          .cursor/skills/<name>/SKILL.md, .agents/skills/<name>/SKILL.md, .claude/skills/<name>/SKILL.md
//                   (front matter: name, description). A skill is text an agent reads when it is asked for: offered
//                   by its description, or named by the person for a request ("use as a mode"). It is a rule like any
//                   other, so the instruct word still decides whether it enters (HK-33).
//   custom agents   .cursor/agents/<name>.md (front matter: name, description, model, readonly). Named by the person
//                   for a request; one marked readonly reads and does not write, whatever the mode.
//   commands        .cursor/commands/<name>.md: a prompt by its name (agent-link.mjs projectCommands reads them).
//   servers         .cursor/mcp.json. Listed by name; a remote one is added to the project's agent settings with no
//                   grant when the person trusts the project (agent-grants.mjs adoptCursorServers), and one that is a
//                   command to start is refused here (a browser cannot start it; holospace-mcp-bridge can).
//   hooks           .cursor/hooks.json. Listed, each as not run, with what it would have run: no person-written
//                   program runs on an agent's events here (the owner's answer to Q7). What a hook is for is a signed
//                   policy, a rule, or a guarantee in the project's LexLean model.
// The Prism skill that `prism-code init` writes is not one of these: it is held to the pinned release's own label
// (agent-rules.mjs) and nothing here changes that.
import { cursorMcpServers } from "./agent-grants.mjs";

const dec = new TextDecoder();

/** The extend word's rule table as written (HK-79, provisional): eight rules in order, otherwise load. */
export const extendTable = async ({ kind, origin, pin, trust, reach }) => {
  if (origin === "fetched" || origin === "model") return "refuse";
  if (kind === "hook") return "refuse";
  if (reach === "wider") return "refuse";
  if (pin === "differs") return "refuse";
  if ((origin === "plugin" || kind === "plugin") && pin === "none") return "refuse";
  if (trust === "not") return "ask";
  return "load";
};

/** A file's front matter (YAML's simple scalars only) and what follows it. */
export function frontMatter(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text);
  if (!m) return { fields: {}, body: text };
  const fields = {};
  for (const line of m[1].split(/\r?\n/)) { const kv = /^([A-Za-z_][A-Za-z0-9_-]*):\s*(.*)$/.exec(line); if (kv) fields[kv[1]] = kv[2].trim().replace(/^["']|["']$/g, ""); }
  return { fields, body: m[2] };
}
const NAME = /^[a-z0-9][a-z0-9._-]{0,47}$/;
const PLACES = [".cursor", ".agents", ".claude"];
const oneLine = (text, most = 300) => String(text ?? "").replace(/\s+/g, " ").trim().slice(0, most);

/**
 * What `files` (a Map of path to bytes, relative to the project's root) carry: { skills, agents, hooks }.
 * A skill or a custom agent is named by its folder or file; a name that is not a plain lower-case one is left out.
 * The Prism skill is not listed here.
 */
export function extensionsIn(files) {
  const skills = [], agents = [], hooks = [], servers = [];
  for (const [path, bytes] of files) {
    const skill = /^(\.cursor|\.agents|\.claude)\/skills\/([^/]+)\/SKILL\.md$/.exec(path);
    if (skill) {
      // The Prism skill is held to the pinned release's own label (agent-rules.mjs): no other file takes its name.
      if (skill[2] === "prism" || !NAME.test(skill[2])) continue;
      const { fields, body } = frontMatter(dec.decode(bytes));
      if (body.trim()) skills.push({ kind: "skill", name: skill[2], description: oneLine(fields.description) || `the ${skill[2]} skill`, text: body.trim(), path, from: PLACES.indexOf(skill[1]) });
      continue;
    }
    const agent = /^\.cursor\/agents\/([^/]+)\.md$/.exec(path);
    if (agent) {
      if (agent[1] === "prism" || !NAME.test(agent[1])) continue;
      const { fields, body } = frontMatter(dec.decode(bytes));
      if (body.trim()) agents.push({ kind: "agent", name: agent[1], description: oneLine(fields.description) || `the ${agent[1]} agent`, text: body.trim(), path, model: oneLine(fields.model, 80) || null, readonly: /^true$/i.test(fields.readonly ?? "") });
      continue;
    }
    if (path === ".cursor/mcp.json") {
      const found = cursorMcpServers(dec.decode(bytes));
      for (const s of found.remote) servers.push({ kind: "server", name: s.name, local: false });
      for (const s of found.local) servers.push({ kind: "server", name: s.name, local: true });
      continue;
    }
    if (path === ".cursor/hooks.json") {
      let parsed = null;
      try { parsed = JSON.parse(dec.decode(bytes)); } catch { hooks.push({ kind: "hook", event: "?", does: "hooks.json is not JSON", run: false }); continue; }
      for (const [event, list] of Object.entries(parsed?.hooks ?? {})) for (const h of Array.isArray(list) ? list : []) hooks.push({ kind: "hook", event: oneLine(event, 60), does: oneLine(h?.command ?? h?.url ?? "", 200), run: false });
    }
  }
  const byName = (a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
  // Two skills of one name: the first place wins (.cursor, then .agents, then .claude), whatever order the files come in.
  const one = new Map();
  for (const s of skills.sort((a, b) => a.from - b.from)) if (!one.has(s.name)) one.set(s.name, s);
  return { skills: [...one.values()].map(({ from, ...s }) => s).sort(byName), agents: agents.sort(byName), hooks, servers: servers.filter((s) => s.name).sort(byName) };
}

/**
 * Each of them with the word's answer: `state` is loaded, asked (an untrusted project: the person's call) or
 * refused, and a hook is always refused. `trust` is "granted" or "not"; `granted(model)` says whether a model a
 * custom agent names is one the person granted (one that is not asks for more than they gave: reach is wider).
 */
export async function admitExtensions(found, { decide = extendTable, trust = "granted", granted = () => true } = {}) {
  const stateOf = { load: "loaded", ask: "asked", refuse: "refused" };
  const one = async (e) => ({ ...e, state: stateOf[await decide({ kind: e.kind, origin: "workspace", pin: "none", trust, reach: e.kind === "agent" && e.model && !granted(e.model) ? "wider" : "within" })] ?? "refused" });
  // A server is added as the person's trust says; one that is a command to start is not one a browser can run.
  const servers = (found.servers ?? []).map((s) => ({ ...s, state: s.local ? "refused" : trust === "granted" ? "loaded" : "asked" }));
  return { skills: await Promise.all(found.skills.map(one)), agents: await Promise.all(found.agents.map(one)), hooks: await Promise.all(found.hooks.map(one)), servers };
}
