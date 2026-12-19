// Two-way and one-way doors (HK-92, docs/AGENTS-INSIDE.md section 8a): what an agent may do at once, and what waits
// for the person. A change the frame can undo exactly is a two-way door and goes ahead at once, so Q stays as fast as
// Cursor's Agent mode; one it cannot undo (anything that leaves the device, a deletion with no copy, a key) is a
// one-way door and waits for the person's fresh yes, with the host's own checks passed and a way that can be undone
// offered first. An agent never changes Hologram's frozen core: its kernel words, and the template's bound files.
//
// The word is the agent kernel's (model/foundation/agent/app/src/HolospaceDoor.lex.tex, made by tools/kernel-words from
// test/specs/door.json, its theorems proved by Lean's kernel). Until the shell's pinned agent kernel carries it (a pin
// follows a release: pin.mjs), the same rules are read here from DOOR, which test/door.test.mjs holds equal to that
// spec, as github-push.mjs holds its vcs table: the kernel answers first, and this table only where the pinned kernel
// does not know the word. The facts are measured by the frame, never stated by the agent.
import { ask } from "./agent-kernel.mjs";

/** The rules of the door word, as test/specs/door.json writes them: first match wins; else `otherwise`. */
export const DOOR = Object.freeze({
  fields: Object.freeze({ reversible: ["yes", "no"], core: ["no", "yes"], principal: ["agent", "person"], consent: ["none", "fresh"], checks: ["none", "passed", "failed"], alternative: ["none", "offered"] }),
  rules: Object.freeze([
    { when: { core: "yes", principal: "agent" }, then: "refuse" },
    { when: { reversible: "yes", core: "no" }, then: "go" },
    { when: { checks: "failed" }, then: "refuse" },
    { when: { consent: "none" }, then: "ask" },
    { when: { checks: "passed", alternative: "offered" }, then: "go" },
  ]),
  otherwise: "refuse",
});

/** The door word's answer from its rules: "go", "ask" or "refuse"; a fact missing or not one of its values is "invalid". */
export function doorTable(facts) {
  for (const [name, values] of Object.entries(DOOR.fields)) if (!values.includes(facts?.[name])) return "invalid";
  for (const rule of DOOR.rules) if (Object.entries(rule.when).every(([k, v]) => facts[k] === v)) return rule.then;
  return DOOR.otherwise;
}

/** The door word: the pinned agent kernel's, or, where that kernel does not know the word yet, the same rules here. */
export async function decideDoor(kernels, facts) {
  const table = doorTable(facts);
  if (table === "invalid") return "invalid";
  const said = await ask(kernels, "door", facts).catch(() => "invalid");
  return said === "invalid" ? table : said;
}

/** Hologram's own kernel projects, by the name in their prism.toml: the frozen core an agent never changes. */
export const CORE_PROJECTS = Object.freeze(["holospace", "holospace-agent-kernel", "holospace-voice-kernel", "holospace-net-kernel", "holospace-runtime-kernel", "holospace-work-kernel"]);

/**
 * Whether `path` (relative to the workspace) is in the frozen core: a file of a Prism project whose prism.toml names
 * one of Hologram's kernels, or a template's bound policy file anywhere. `projectOf(path)` gives the folder of the
 * project that holds it ("" for the workspace) or null; `nameOf(folder)` gives that project's name.
 */
export function isCore(path, projectOf, nameOf) {
  const file = path.split("/").pop();
  if (file === "template.lock" || file === "template-contract.json") return true;
  const folder = projectOf(path);
  return folder !== null && CORE_PROJECTS.includes(nameOf(folder));
}

/** A project's name, from the text of its prism.toml ([application] name), or null. */
export const projectName = (toml) => /^\s*name\s*=\s*"([^"]+)"/m.exec(String(toml ?? ""))?.[1] ?? null;
