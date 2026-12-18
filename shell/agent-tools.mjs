// The agent's tools (docs/CURSOR-PARITY.md 1.16, 6.5, 6.7; HK-27): the same tools for the in-tab agent and for an
// external agent over MCP, each with its effect class, each call decided by the agent kernel's tool word.
//
// Effect classes are Foundry's (FA-96): 0 reads nothing outside the call, 1 writes the workspace, 2 reaches the
// network; any tool not listed here is class 3, which no grant allows. Where the host can run a Linux machine, the
// machine and cluster tools (agent-machines.mjs) are offered beside these, each with its class. Files are the agent's branch (agent-branch.mjs):
// a write lands there, never in the live tree. Prism's verbs are prism-code's own, run by the holospace's Prism shell
// (`exec`), with prism-code's names, arguments, exit codes and --json reports (prism/report/1), so a skill written for
// `npx prism-code` drives them unchanged. A result is kept in the store and named by its κ.
import { askAll } from "./agent-kernel.mjs";
import { canonical } from "./agent-context.mjs";
import { filesOf } from "./agent-branch.mjs";
import { registered } from "./agent-register.mjs";
import { rulesFor, rulesOf } from "./agent-rules.mjs";
import { openIndex } from "./agent-index.mjs";
import { CATALOG, applyPatch, readSurface, treeOf, writeSurface } from "./surface.mjs";
import { reachOf } from "./agent-plugins.mjs";
import { applies, rewriteText, stepsWith } from "./skill.mjs";
import { MACHINE_TOOLS, machineTools } from "./agent-machines.mjs";
import { fetches } from "./agent-always.mjs";
import { readLine } from "./machine-command.mjs";
import { fleetKernel } from "./fleet.mjs";
import { argumentsProblem } from "./agent-q.mjs";

/** What surface.read tells a model of each component: its variants, and whether it holds text, children or an action. */
const COMPONENTS = Object.fromEntries(Object.entries(CATALOG).map(([slot, c]) => [slot, { ...(c.variants ? { variants: c.variants } : {}), ...(c.text ? { text: true } : {}), ...(c.kids ? { children: true } : {}), ...(c.action ? { action: true } : {}) }]));

const enc = new TextEncoder();
const dec = new TextDecoder();
const CLASS = Object.freeze(["read", "write", "network", "other"]);
// Class 4: typing, keys and pointing in a machine. Not on the ladder above: a grant gives it on its own (caller.controls).
const EFFECTS = Object.freeze(["read", "write", "network", "control"]);
/** lexlean-mcp's selection of modules (its TOOLS.md): the project, and either the files named or all of them. */
const SELECTION = {
  project: { type: "string", description: "the project folder, the one that holds prism.toml" },
  files: { type: "array", items: { type: "string" }, description: "modules to select, as paths from the model folder (src/App.lex.tex); none selects the entrypoints" },
  all: { type: "boolean", description: "every module beneath every source root; not with files" },
};
const selected = (a) => (a.all === true ? ["--all"] : (Array.isArray(a.files) ? a.files.map(String) : []));
/**
 * lexlean-mcp's tools that are not carried out here, each with why and what to use instead. They are answered when
 * called by name, so an agent that knows them from a gateway is told plainly, and they are not offered in the list.
 */
export const UNSUPPORTED = Object.freeze({
  lexlean_format_rewrite: "lexlean_format rewrites nothing here: the LexLean in this tab runs no command that changes a project (LLV7010; UOR-Foundation/lexlean#669). Call it with check_only: true to learn whether a module is canonical.",
  lexlean_build: "LexLean's own build writes the project, which the LexLean in this tab does not do (LLV7010; UOR-Foundation/lexlean#669). prism.build builds the app here.",
  lexlean_verify: "LexLean's own verify writes the project, which the LexLean in this tab does not do (LLV7010). prism.check proves every theorem with Lean's kernel here, and prism.verify judges a build.",
  lexlean_verify_control: "there is no verification task to control here: prism.check and prism.verify answer when they are done.",
  lexlean_draft_write: "there is no draft store here: a module is a file of your branch. Write it with write_file, then call lexlean_format and lexlean_check.",
  lexlean_draft_read: "there is no draft store here: read a module with read_file. A module read as data needs LexLean's SDK within reach (UOR-Foundation/lexlean#666).",
  lexlean_draft_assemble: "a module assembled from its data needs LexLean's SDK within reach, which this LexLean does not give (UOR-Foundation/lexlean#666). Write the module as text with write_file, then call lexlean_format and lexlean_check.",
  lexlean_lexicon_search: "no command of this LexLean reads a lexicon (UOR-Foundation/lexlean#667). The lexicons a project uses are its own files under language/: use search and read_file.",
  lexlean_lexicon_read: "no command of this LexLean reads a lexicon (UOR-Foundation/lexlean#667). The lexicons a project uses are its own files under language/: use read_file.",
  lexlean_profiles: "profiles are a gateway's; here the project's own lexlean.toml says its language and lexicons: use read_file.",
  lexlean_present: "presenting an attested rendering is a gateway's; here prism.audit reads a holo's proof record.",
  lexlean_attestation: "attestations here are a holo's own: prism.inspect and prism.audit read them.",
  lexlean_export: "LexLean's production export needs its full compiler and Lean, which do not run in a tab (LLC0205).",
});
/** A LexLean diagnostic code, as LexLean writes one (LLP2003); toolchain-job.mjs holds explain to the same shape. */
const LEXLEAN_CODE = /^LL[A-Z][0-9]{4}$/;
const str = (description) => ({ type: "string", description });
const obj = (properties, required = Object.keys(properties)) => ({ type: "object", properties, required, additionalProperties: false });
const dirArg = { dir: str("the project folder, relative to the workspace (\".\" for the workspace itself)") };

/**
 * name -> { effect, description, schema, argv?, words?, whole?, refuses? }. argv(args) gives a prism verb's words: run as
 * a Prism shell line, or with `words` handed to the shell as they are, so free text (a request, an input) is never read
 * as a line. `whole`: a model folder inside a template workspace is run at the workspace, where its register is.
 * `refuses`: arguments the tool will not take, each with why, said when one is given.
 */
export const TOOLS = Object.freeze({
  read_file: { effect: "read", description: "Read a file of the workspace (the agent's branch).", schema: obj({ path: str("path relative to the workspace") }) },
  list_files: { effect: "read", description: "List the files of the workspace, or of a folder in it.", schema: obj({ dir: str("folder relative to the workspace; \"\" for all") }, []) },
  codebase_search: { effect: "read", description: "Search the codebase for a question's words: where they are defined first, then the files that use them together. Ignored and secret files are never in the index.", schema: obj({ query: str("what to look for, in words or names") }) },
  knowledge_search: { effect: "read", description: "Search the holospace's knowledge base: every document of the workspace (Markdown, text, code, PDF, Word, PowerPoint, Excel, CSV, OpenDocument, EPUB, HTML), by names, the links between them and meaning. Each source comes numbered; cite the sentence it supports with [n].", schema: obj({ query: str("the question, in words"), mode: { type: "string", enum: ["mix", "local", "global", "hybrid", "naive"], description: "LightRAG's modes: mix (default: names, the graph, words and meaning), local (names and their neighbours), global (relations between names), hybrid (both), naive (words and meaning only)" } }, ["query"]) },
  search: { effect: "read", description: "Find lines matching a regular expression in the workspace's files.", schema: obj({ pattern: str("a JavaScript regular expression"), dir: str("folder to search; \"\" for all") }, ["pattern"]) },
  write_file: { effect: "write", description: "Write a LexLean module (.lex.tex) on the agent's branch (never the live tree), in a workspace that holds a Prism project. Any other file is refused: registers, manifests, the app's page and code are not an agent's to write.", schema: obj({ path: str("path relative to the workspace"), content: str("the whole new content") }) },
  delete_file: { effect: "write", description: "Delete a LexLean module (.lex.tex) on the agent's branch. Any other file is refused.", schema: obj({ path: str("path relative to the workspace") }) },
  read_rule: { effect: "read", description: "Read one of the project's rules by its name, when the instructions offer it.", schema: obj({ name: str("the rule's name, as offered") }) },
  diff: { effect: "read", description: "The branch's changes against the live tree it started from.", schema: obj({}, []) },
  checkpoint: { effect: "write", description: "Keep the branch as it is now as a checkpoint, named by its κ.", schema: obj({ note: str("what this step did") }, []) },
  restore: { effect: "write", description: "Put checkpoint n back into the branch.", schema: obj({ n: { type: "integer", minimum: 0 } }) },
  remember: { effect: "write", description: "Propose a memory every later request will read: a preference or fact the person stated. The person says yes before it is saved.", schema: obj({ text: str("the memory, one or two sentences") }) },
  run_command: { effect: "write", description: "Run a command line in the holospace's terminal (its Prism shell). Whether it runs now or waits for the person is the exec word's.", schema: obj({ command: str("the command line") }) },
  // Interfaces as LexLean data (surface.mjs): read as the tree the person sees, changed only by patches, which are
  // written back as the module's canonical LexLean on the branch. One renderer draws every surface in Prism's catalogue.
  "surface.read": { effect: "read", description: "Read an interface: a surface module of the model (app/src/<Name>Surface.lex.tex) as the tree the person sees, each element's id, component (slot), text, variant and action, with the components a surface may use and their variants. Change it with surface.patch, never with write_file.", schema: obj({ path: str("the surface module, relative to the workspace") }) },
  "surface.patch": { effect: "write", description: "Change an interface, or start one, by patches applied in order: {set: id, field: text|variant|action|slot, value}, {add: {id, parent, slot, text?, variant?, action?}, after?: id}, {move: id, parent, after?: id}, {remove: id}. The module is written again on your branch as canonical LexLean; a patch that would break the surface is refused and nothing changes. Every element names its slot (a component surface.read lists). To start one, give module (its LexLean name, e.g. HomeSurface) and add the root first with parent \"\", in one call: {module: \"HomeSurface\", path: \"app/src/HomeSurface.lex.tex\", patches: [{add: {id: \"home\", parent: \"\", slot: \"page\"}}, {add: {id: \"title\", parent: \"home\", slot: \"heading\", text: \"Habits\"}}, {add: {id: \"add\", parent: \"home\", slot: \"button\", text: \"Add habit\", variant: \"brand\", action: \"habit add\"}}]}. An action is a request line the app's model answers.", schema: obj({ path: str("the surface module, relative to the workspace"), patches: { type: "array", items: { type: "object" }, description: "the patches, in order" }, module: str("the module's name, only when starting a new surface") }, ["path", "patches"]) },
  // Plugins (agent-plugins.mjs): Q may propose installing a holo of the workspace as a plugin; the extend word decides,
  // and it waits for the person's yes. The installed plugins' own tools are offered beside these, each with its class.
  "plugins.install": { effect: "write", description: "Propose installing a Prism app (.holo) of the workspace as one of your plugins: it must verify with every vector replayed, offer only what the person granted, and the person says yes before it is installed. Its tools are offered to you from your next turn.", schema: obj({ holo: str("the .holo, relative to the workspace") }) },
  // Skills Q learned (skill.mjs): one call replays a kept skill's steps, each decided again by the tool word.
  "skill.run": { effect: "write", description: "Run a skill you learned: its steps, as tool calls, with its variables filled in. Use it when a learned skill applies to the request; it takes the place of doing those steps one by one.", schema: obj({ name: str("the skill's name, as offered"), vars: { type: "object", description: "the skill's variables, each a string", additionalProperties: { type: "string" } } }, ["name"]) },
  // Helpers Q starts (agent-helpers.mjs): each on its own branch, in a role of Hologram's model, its class never wider
  // than Q's; the delegate word decides the start and the merge.
  "agents.start": { effect: "read", description: "Start a helper agent in the background, on its own branch, and get its id at once. Roles: explorer (reads only, fast model), modeller (writes the LexLean model, strong model), reviewer (runs the checks and reads the diff), designer (changes interfaces by surface patches only). Start several in one turn to split a task; then call agents.wait.", schema: obj({ role: { type: "string", enum: ["explorer", "modeller", "reviewer", "designer"], description: "the helper's role" }, goal: str("what the helper is to do, in full: it sees nothing of this conversation"), model: str("a granted model by name; leave out for the role's own"), class: { type: "string", enum: ["read", "write"], description: "narrow the role's class further; leave out for the role's" } }, ["role", "goal"]) },
  "agents.wait": { effect: "read", description: "Wait for helpers to finish (all of them when no ids are given): each one's answer, the files its branch changed, its turns and tool calls.", schema: obj({ ids: { type: "array", items: { type: "string" }, description: "helper ids, as agents.start gave them" } }, []) },
  "agents.merge": { effect: "write", description: "Merge a finished helper's branch into yours: only once the LexLean it changed checks, and only where you have not changed the same file since.", schema: obj({ id: str("the helper's id") }) },
  "agents.discard": { effect: "read", description: "Discard a helper's branch: nothing of it reaches yours.", schema: obj({ id: str("the helper's id") }) },
  // The catalogue (agent-catalogue.mjs): Skillz and the Hermes marketplace, one search, answered from data kept here.
  "catalogue.search": { effect: "read", description: "Find skills, MCP servers and plugins for what the person needs (Skillz and the Hermes Agent marketplace): each with what it does, where it comes from, its licence, and where it runs. A skill that runs here is added by the person in one click (AI settings, Skills); tell them its name.", schema: obj({ query: str("what is needed, in words"), kind: { type: "string", enum: ["skill", "mcp", "plugin"], description: "only this kind" } }, ["query"]) },
  "prism.init": { effect: "write", description: "prism-code init: start a Prism app (template/2, prism.toml, the Prism skill).", schema: obj({ dir: str("new project folder"), name: str("the app's name") }, ["dir"]), argv: (a) => ["init", a.dir, ...(a.name ? ["--name", a.name] : [])] },
  "prism.register": { effect: "write", description: "Register a capability the model proves: its ID, one line that states it, and the theorems of the model that prove it (Module.name). The toolchain writes the row in model/ids.toml and its scenario in features/suites/, in the template's form; an ID already registered is written again. An agent cannot write those files itself. Run prism.build after: it writes CONFORMANCE.md from the register and refuses the row unless Lean's kernel proves every theorem named.", schema: { type: "object", properties: { dir: str("the project folder, relative to the workspace (\".\" for the workspace itself)"), id: str("the ID, as APP-02"), statement: str("what is claimed, one line"), theorems: { type: "array", items: { type: "string" }, description: "the theorems that prove it, each Module.name" }, then: str("the scenario's outcome, one line; the statement when left out") }, required: ["id", "statement", "theorems"], additionalProperties: false },
    refuses: { failure: "a public failure (R5) is the person's to register, not an agent's", negative: "a public failure's rejecting scenario (R5) is the person's to register, not an agent's" } },
  "prism.check": { effect: "write", whole: true, description: "prism-code check --json: LexLean checks the model and Lean's kernel proves every theorem; R1 to R6. Given the model folder of a template workspace (<project>/app), it checks the whole workspace, where the register is.", schema: obj(dirArg, []), argv: (a) => ["check", a.dir ?? ".", "--json"] },
  "prism.generate": { effect: "write", description: "prism-code generate: the typed client of the app's verified build in a language (js with TypeScript declarations, rust, python), derived from the model and written under .prism/generate/<lang>/; never edit those files, change the model.", schema: obj({ holo: str("the app's .holo, as build wrote it"), lang: { type: "string", enum: ["js", "rust", "python"], description: "the language" } }, ["holo"]), argv: (a) => ["generate", a.holo, "--lang", a.lang ?? "js", "--json"] },
  "prism.build": { effect: "write", whole: true, description: "prism-code build --json: check, then write the holo and CONFORMANCE.md, replaying every acceptance vector. Given the model folder of a template workspace (<project>/app), it builds the whole workspace, where the register is.", schema: obj(dirArg, []), argv: (a) => ["build", a.dir ?? ".", "--json"] },
  "prism.verify": { effect: "read", description: "prism-code verify --json: judge what was built and prove it again with Lean's kernel. Never remembered.", schema: obj(dirArg, []), argv: (a) => ["verify", a.dir ?? ".", "--json"] },
  "prism.vectors": { effect: "read", description: "prism-code vectors --json: replay a holo's acceptance vectors.", schema: obj({ holo: str("the .holo, relative to the workspace") }, []), argv: (a) => ["vectors", ...(a.holo ? [a.holo] : []), "--json"] },
  "prism.inspect": { effect: "read", description: "prism-code inspect --json: a holo's sections, digests, manifest and model, without running it.", schema: obj({ holo: str("the .holo") }), argv: (a) => ["inspect", a.holo, "--json"] },
  "prism.run": { effect: "write", words: true, description: "prism-code run: answer one request with the last build, or hand it to the holospace to run.", schema: obj({ dir: str("project folder"), input: str("one request") }, ["dir"]), argv: (a) => ["run", a.dir, ...(a.input !== undefined ? ["--input", a.input] : [])] },
  "lexlean_check": { effect: "read", description: "LexLean's check alone: the model read, typed and linked, with LexLean's diagnostics (code, file, line, column) and what each code means. It proves nothing: prism.check also has Lean's kernel prove every theorem.", schema: obj(SELECTION, ["project"]), cd: (a) => a.project, argv: (a) => ["lexlean", "--diagnostic-format", "json", "check", ...selected(a)] },
  "lexlean_snapshot": { effect: "read", description: "LexLean's semantic snapshot of the selection, when it checks; check's diagnostics when it does not.", schema: obj(SELECTION, ["project"]), cd: (a) => a.project, argv: (a) => ["lexlean", "--diagnostic-format", "json", "snapshot", ...selected(a)] },
  "lexlean_format": { effect: "read", description: "LexLean's fmt --check: whether each selected module is in LexLean's one canonical spelling. Here check_only must be true: this LexLean does not rewrite a file.", schema: obj({ ...SELECTION, check_only: { type: "boolean", description: "compare only; must be true here" } }, ["project"]), cd: (a) => a.project, argv: (a) => ["lexlean", "--diagnostic-format", "json", "fmt", "--check", ...selected(a)], unless: (a) => (a.check_only === true ? null : UNSUPPORTED.lexlean_format_rewrite) },
  "lexlean_explain": { effect: "read", description: "LexLean's explain: what one or more of its diagnostic codes mean (LLP2003), each its registered entry. A failed prism.check already carries these for the codes it reports.", schema: obj({ codes: { type: "array", items: { type: "string" }, description: "diagnostic codes" } }, ["codes"]), argv: (a) => ["explain", "--json", ...(Array.isArray(a.codes) ? a.codes : []).filter((code) => LEXLEAN_CODE.test(String(code)))] },
  "prism.eval": { effect: "read", words: true, description: "prism-code eval --json: what the model answers each request before anything is built (proves nothing, writes nothing); with vectors, every acceptance vector it states is run too. A request is passed as it is, of any length, newlines included (a step request s<state>\\n<event>).", schema: obj({ dir: str("project folder"), requests: { type: "array", items: { type: "string" }, description: "requests to answer" }, vectors: { type: "boolean", description: "also run every stated acceptance vector" } }, ["dir"]), cd: (a) => a.dir ?? ".", argv: (a) => ["eval", ...(Array.isArray(a.requests) ? a.requests.map(String) : []), ...(a.vectors ? ["--vectors"] : []), "--json"] },
  "prism.lock": { effect: "write", description: "prism-code lock --json: write lexlean.lock again after lexlean.toml or a lexicon changed, only when LexLean accepts it; with check, only say whether it is current.", schema: obj({ dir: str("project folder"), check: { type: "boolean", description: "only say whether the lock is current" } }, ["dir"]), argv: (a) => ["lock", a.dir ?? ".", ...(a.check ? ["--check"] : []), "--json"] },
  "prism.defects": { effect: "write", description: "prism-code defects --json: plant each defect model/brief.toml names in a copy, run check and every stated example there, and require the model to refuse it; a defect it misses is a guarantee that does not bite.", schema: obj(dirArg, []), argv: (a) => ["defects", a.dir ?? ".", "--json"] },
  "prism.audit": { effect: "read", description: "audit a holo: inspect, vectors and verify read in this page, its proof record re-proved by Lean's kernel; the audit, with each finding, kept beside the holo by its label.", schema: obj(dirArg, []), argv: (a) => ["audit", a.dir ?? ".", "--json"] },
  "prism.share": { effect: "network", description: "prism-code push with no server: put the judged holo in a store the person chose and print its holo:// link.", schema: obj(dirArg, []), argv: (a) => ["share", a.dir ?? ".", "--json"] },
});

/** The tools as a provider's tool list (name, description, schema), and as MCP's tools/list. */
export const toolList = () => Object.entries(TOOLS).map(([name, t]) => ({ name, description: t.description, schema: t.schema }));
// What a tool refuses, with why, rides in MCP's own place for what a protocol does not define (_meta), so every door says it.
export const mcpToolList = () => Object.entries(TOOLS).map(([name, t]) => ({ name, description: t.description, inputSchema: t.schema, annotations: { readOnlyHint: t.effect === "read", openWorldHint: t.effect === "network" }, ...(t.refuses ? { _meta: { "hologram/refuses": t.refuses } } : {}) }));

/** A shell argument: words the Prism shell reads as one word each, quoted, never an operator. */
const quote = (word) => `'${String(word).replace(/'/g, "'\\''")}'`;

/**
 * The tools over a branch. `exec(line, { verb })` runs a Prism shell line in the branch's workspace and gives { status, out }
 * (`verb`: the line is a prism-code verb of these tools, whose writes are the toolchain's, not the agent's);
 * `store` keeps results. `session` is { tainted, offline } for the tool word.
 * `call(calls, caller)` decides and runs a turn's calls: calls [{ id, name, input }]; caller { granted, live, signed,
 * bound, scope: Set | "all", allowed: "read" | "write" | "network", consent: Set of call ids the person said yes to,
 * controls?: true when the grant also gives control (typing, keys and pointing in a machine), mode?: the run mode for
 * this caller's commands and control, in place of the person's own (a pairing's "without asking" is "everything") }.
 * Gives one { id, name, answer, result?, label? } per call, in order: answer "ok" ran, "ask" waits for the person, any
 * other answer is the tool word's refusal by name.
 */
/** Commands that reach the network (installers, fetchers, publishing): what the exec word is told of a command line. */
const NETWORK = /^(?:npm|npx|pnpm|yarn|bun|deno|pip|curl|wget|share|push|pull)(?:\s|$)|^git\s+(?:clone|fetch|pull|push)(?:\s|$)/;
/** The commands of a line when it can be read in full; a line that cannot counts as one that uses the network. */
const usesNetwork = (line) => readLine(line)?.every((words) => !NETWORK.test(words.join(" "))) !== true;
const outside = (line) => (readLine(line)?.flat() ?? line.split(/\s+/)).some((w) => w.startsWith("/") || w.split("/").includes(".."));

export function agentTools({ kernels, branch, exec = null, store, root = "/workspace", session = { tainted: false, offline: false }, remotes = [], runMode = "auto", allowlist = [], index = null, memories = null, embedder = null, knowledge = null, privacy = "open", pdf = null, plugins = null, catalogue = null, personSkills = async () => [], machines = null }) {
  // The machine and cluster tools (agent-machines.mjs), offered only where the host can run a machine.
  const machineRows = machines ? MACHINE_TOOLS : {};
  const machine = machineTools({ fleet: fleetKernel(kernels), machines });
  // The skills this session may run (agent-session.mjs gives them): [{ name, skill }], loaded by the extend word.
  let skillsNow = async () => [];
  const useSkills = (fn) => { skillsNow = fn; };
  // Repair at a failed check (docs/Q-HARNESS.md; the repair word, HK-1033). A skill whose every step is a `rewrite`
  // (find and replace in one module) is tried when lexlean_check or prism.check fails on that one module and the skill's
  // words are all in the diagnostics. Each rewrite is a write_file call the tool word decides as any other, on the
  // branch; the check is run again; the repair word then says keep, ask, drop or withdraw. Anything but keep puts the
  // module back as it was. Which skills did harm in this project is the host's to keep where an agent cannot write it
  // (`harms`); with none given it is kept for this session only.
  const REPAIR_TRIES = 3;
  const REPAIRED = ["lexlean_check", "prism.check"];
  const harmed = new Set();
  let harms = { seen: async (name) => harmed.has(name), note: async (name) => { harmed.add(name); } };
  const useHarms = (kept) => { harms = kept; };
  /**
   * A rewrite step as the write it is: the module's new text, or why not. `diagnostics` are the failed check's for
   * this module, which a hole may bind from (skill.mjs); a rewrite the model runs itself has none.
   */
  const asWrite = (step, diagnostics = []) => {
    const path = rel(step.input?.path), find = step.input?.find, replace = step.input?.replace;
    if (typeof find !== "string" || !find || typeof replace !== "string") return { error: "rewrite.form", message: "a rewrite names a path, the text to find and its replacement" };
    const at = `${root}/${path}`;
    if (!path.endsWith(".lex.tex") || !branch.vfs.fs.exists(at)) return { error: "rewrite.path", message: `${path} is no LexLean module of the branch` };
    const held = branch.vfs.fs.readFile(at);
    const text = typeof held === "string" ? held : dec.decode(held);
    const made = rewriteText(step.input, text, diagnostics);
    if (made.error) return { error: made.error, message: `${path}: ${made.message}` };
    return { name: "write_file", input: { path, content: made.content } };
  };
  /** Every theorem the project's modules state on the branch: "<path>#<name>" -> its parameters and statement, spaces joined. */
  const theoremsOf = (project) => {
    const stated = new Map();
    for (const [path, bytes] of filesOf(branch.vfs, root)) {
      if (!path.endsWith(".lex.tex") || path.split("/").includes(".prism") || (project !== "" && !path.startsWith(`${project}/`))) continue;
      const text = typeof bytes === "string" ? bytes : dec.decode(bytes);
      for (const m of text.matchAll(/theorem\{\s*name:\s*([A-Za-z_][\w']*)\s*,([\s\S]*?)\n\s*proof:/g)) stated.set(`${path}#${m[1]}`, m[2].replace(/\s+/g, " ").trim());
    }
    return stated;
  };
  /**
   * Tries the fitting repair skills at a failed check `c` (its result `failed`). Gives the check's result after a
   * kept repair, the failed result with what was tried, or null when no skill fits. `sub` takes every call made, each
   * marked as the harness's and as within `c`.
   */
  async function repairAfter(c, failed, caller, sub) {
    const project = rel(String(c.input?.project ?? c.input?.dir ?? "")).replace(/^\.$/, "").replace(/\/+$/, "");
    const diagnostics = Array.isArray(failed.report?.diagnostics) ? failed.report.diagnostics : [];
    const paths = [...new Set([
      ...diagnostics.map((d) => d?.primary?.path).filter((p) => typeof p === "string").map((p) => [project, "app", p].filter(Boolean).join("/")),
      ...(failed.places ?? []).map((p) => p.file)])].filter((p) => typeof p === "string" && p.endsWith(".lex.tex") && branch.vfs.fs.exists(`${root}/${p}`));
    if (paths.length !== 1) return null;
    const path = paths[0];
    const said = diagnostics.map((d) => `${d?.code ?? ""} ${d?.message ?? ""}`).join(" ");
    const fits = (await skillsNow()).filter((k) => k.skill.steps.every((s) => s.tool === "rewrite") && applies(k.skill, said)).slice(0, REPAIR_TRIES);
    if (!fits.length) return null;
    const inner = { ...caller, repairing: true, consent: new Set() };
    const facts = { origin: "own", principal: session.principal === "outside" ? "outside" : "agent", tainted: session.tainted ? "yes" : "no", consent: caller.consent?.has?.(c.id) ? "fresh" : "none" };
    const judge = async (more) => (await askAll(kernels, [["repair", { ...facts, ...more }]]))[0];
    const held = branch.vfs.fs.readFile(`${root}/${path}`);
    const before = typeof held === "string" ? held : dec.decode(held);
    const stated = theoremsOf(project);
    const back = async () => {
      await branch.write(path, before);
      const now = branch.vfs.fs.readFile(`${root}/${path}`);
      if ((typeof now === "string" ? now : dec.decode(now)) !== before) throw Object.assign(new Error(`${path} could not be put back as it was before the repair`), { code: "repair.rollback" });
    };
    const tried = [];
    for (const [n, k] of fits.entries()) {
      const harm = (await harms.seen(k.name)) ? "seen" : "none";
      // Before anything is written: would the word keep this skill's rewrite here even if it checked and proved?
      const best = await judge({ checks: "passed", claims: "proved", harm });
      if (best !== "keep" && best !== "ask") { tried.push({ skill: k.name, answer: best }); continue; }
      let steps;
      try { steps = stepsWith(k.skill, { path }); } catch (error) { tried.push({ skill: k.name, answer: "drop", error: error?.code ?? "failed" }); continue; }
      let ok = true;
      for (const step of steps) {
        const write = asWrite(step, diagnostics.filter((d) => [project, "app", d?.primary?.path].filter(Boolean).join("/") === path || d?.primary?.path === undefined));
        if (write.error || write.input.path !== path) { tried.push({ skill: k.name, answer: "drop", error: write.error ?? "rewrite.path" }); ok = false; break; }
        const [w] = await call([{ id: `${c.id}-repair-${n + 1}-${step.id}`, ...write }], inner);
        sub.push({ ...w, input: { path, skill: k.name }, within: c.id, by: "harness" });
        if (w.answer !== "ok" || (w.result && typeof w.result === "object" && "error" in w.result)) { tried.push({ skill: k.name, answer: w.answer === "ok" ? "drop" : w.answer, ...(w.result?.error ? { error: w.result.error } : {}) }); ok = false; break; }
      }
      if (!ok) { await back(); continue; }
      const [again] = await call([{ id: `${c.id}-repair-${n + 1}-check`, name: c.name, input: c.input ?? {} }], inner);
      sub.push({ ...again, input: c.input ?? {}, within: c.id, by: "harness" });
      const checks = again.answer === "ok" && again.result?.status === 0 ? "passed" : "failed";
      let claims = "none";
      if (checks === "passed") {
        const after = theoremsOf(project);
        if ([...stated].some(([name, statement]) => after.get(name) !== statement)) claims = "failed";
        else if (stated.size > 0 && c.name === "prism.check") claims = "proved";
        else if (stated.size > 0) {
          const [proved] = await call([{ id: `${c.id}-repair-${n + 1}-prove`, name: "prism.check", input: { dir: project || "." } }], inner);
          sub.push({ ...proved, input: { dir: project || "." }, within: c.id, by: "harness" });
          claims = proved.answer === "ok" && proved.result?.status === 0 ? "proved" : "failed";
        }
      }
      const answer = await judge({ checks, claims, harm });
      tried.push({ skill: k.name, answer });
      if (answer === "keep") {
        return { ...again.result, repaired: { skill: k.name, path, failed: { status: failed.status, diagnostics: diagnostics.slice(0, 8).map((d) => ({ code: d?.code ?? null, message: String(d?.message ?? "").slice(0, 300), line: d?.primary?.line_start ?? null })) },
          note: `The check failed. The learned skill ${k.name} rewrote ${path} and the check then passed${claims === "proved" ? ", with every theorem the project stated still stated and proved" : ""}. The file is no longer what you wrote: read it before you change it again.` } };
      }
      await back();
      if (claims === "failed") await harms.note(k.name);
      if (answer === "ask") break;
    }
    return { ...failed, repair: { tried, ...(tried.at(-1)?.answer === "ask" ? { waiting: `The learned skill ${tried.at(-1).skill} repairs this, and it waits for the person's yes; the module is as you left it.` } : {}) } };
  }
  // The helpers this session may start (agent-session.mjs gives them).
  let helpers = null;
  const useHelpers = (h) => { helpers = h; };
  async function helping(name, input, caller) {
    if (!helpers) return { error: "this session starts no helpers" };
    if (name === "agents.start") return helpers.start({ role: input.role, goal: input.goal, model: input.model ?? null, class: input.class ?? null, holder: caller.allowed });
    if (name === "agents.wait") return helpers.wait(Array.isArray(input.ids) ? input.ids.map(String) : null);
    if (name === "agents.merge") return helpers.merge(String(input.id ?? ""));
    return helpers.discard(String(input.id ?? ""));
  }
  // The person's plugins' tools (agent-plugins.mjs), read again before each request that offers tools (refresh).
  let pluginTools = new Map();
  const refresh = async () => { pluginTools = new Map(plugins ? (await plugins.tools()).filter((t) => !TOOLS[t.name]).map((t) => [t.name, t]) : []); };
  // The knowledge base over the branch (knowledge.mjs): brought to the branch's files before each search; a file it
  // has seen is not read again (its digest is found by its address). The hits of this request are kept for citing.
  let base = knowledge;
  const hits = [];
  const known = async () => { base ??= (await import("./knowledge.mjs")).openKnowledge({ kernels, store, privacy, pdf }); await base.sync(branch.vfs, root); return base; };
  // The codebase index over the branch (agent-index.mjs, HK-32), brought to the branch as it is before each search.
  let codebaseIndex = index;
  const indexed = async () => { codebaseIndex ??= openIndex({ kernels, vfs: branch.vfs, root }); await codebaseIndex.refresh(); return codebaseIndex; };
  // The session's trust after each thing it reads is the taint word's (HK-31): only the person clears it.
  const taintBy = async (event, principal = "agent") => {
    const answer = await askAll(kernels, [["taint", { state: session.tainted ? "tainted" : "clean", event, principal }]]).then((a) => a[0]);
    if (answer === "clean" || answer === "tainted") session.tainted = answer === "tainted";
    return answer;
  };
  // Remote MCP servers' tools (agent-mcp-client.mjs), each with the class the person gave it, "other" if none.
  const remote = () => new Map(remotes.flatMap((r) => r.tools().map((t) => [t.name, { ...t, server: r }])));
  // A lexlean-mcp tool not carried out here only reads: it is answered with why, and what to use instead.
  const rowOf = (name) => TOOLS[name] ?? machineRows[name] ?? pluginTools.get(name) ?? remote().get(name);
  const effectOf = (name) => rowOf(name)?.effect ?? (Object.hasOwn(UNSUPPORTED, name) ? "read" : "other");
  const rel = (p) => String(p ?? "").replace(/^\/+/, "");
  /**
   * The Prism project a folder is in: the nearest folder at or above `dir` with a prism.toml, which is where its
   * register (model/ids.toml) is. In a template workspace `<project>/app` holds the model and no register, so
   * prism-code run there checks no contract (R1 to R6); run at the project, it does. A folder in none is itself.
   */
  const projectOf = (dir) => {
    const parts = rel(dir).split("/").filter(Boolean);
    return parts.map((_, i) => parts.slice(0, parts.length - i).join("/")).concat(["."]).find((d) => branch.vfs.fs.exists(`${root}/${d}/prism.toml`)) ?? dir;
  };
  /** A surface module on the branch, patched and written again as canonical LexLean (surface.patch and plugins). */
  async function patchSurface(path, patches, module = "") {
    if (!path.endsWith(".lex.tex")) return { error: "surface.path", message: "a surface is a LexLean module: a path ending .lex.tex" };
    const at = `${root}/${path}`;
    const held = branch.vfs.fs.exists(at) ? readSurface(dec.decode(branch.vfs.fs.readFile(at))) : null;
    const name = held?.module ?? String(module ?? "");
    const elements = applyPatch(held?.elements ?? [], Array.isArray(patches) ? patches : []);
    await branch.write(path, writeSurface({ module: name, elements }));
    return { written: path, module: name, elements: elements.length };
  }
  const candidates = new Map();
  /** A holo of the branch read as a plugin, once per request: what install is judged on and what it installs. */
  const candidate = async (holo) => {
    const path = rel(holo);
    if (!candidates.has(path)) {
      const at = `${root}/${path}`;
      if (!path.endsWith(".holo") || !branch.vfs.fs.exists(at)) return null;
      const bytes = branch.vfs.fs.readFile(at);
      candidates.set(path, { bytes, read: await plugins.read(bytes) });
    }
    return candidates.get(path);
  };
  // yes: the person said yes to this very call (its id in caller.consent); a machine's own judge may let an act it
  // would ask about go then, never one it refuses.
  // The exec word's consent for a call: the person's yes to it just now; else a kind of call they always allow for this
  // pairing (caller.standing, the ids a rule of theirs covers); else none. The word decides what a standing yes may do.
  const standingOf = (caller, c) => (caller.consent?.has?.(c.id) ? "fresh" : caller.standing?.has?.(c.id) ? "standing" : "none");

  async function runOne(name, input, yes = false) {
    const own = pluginTools.get(name);
    if (own) {
      const answer = await plugins.call(own.plugin, name, input);
      if (own.effect !== "write") return answer;
      // A write tool answers surface patches; "$parent" is the element the call named. They land on the branch as
      // LexLean, through the one writer, and a patch that would break the surface is refused with nothing written.
      let patches;
      try { patches = JSON.parse(answer); } catch { return { error: "plugin.answer", message: `${name} answered no patches` }; }
      const parent = String(input.parent ?? "");
      const fill = (v) => (v === "$parent" ? parent : v);
      return patchSurface(rel(input.path), patches.map((p) => (p?.add ? { ...p, add: Object.fromEntries(Object.entries(p.add).map(([k, v]) => [k, fill(v)])) } : p)));
    }
    if (name === "catalogue.search") {
      if (!catalogue) return { error: "this session has no catalogue" };
      return catalogue.search(String(input.query ?? ""), { kind: ["skill", "mcp", "plugin"].includes(input.kind) ? input.kind : null });
    }
    if (name === "plugins.install") {
      if (!plugins) return { error: "this session has no plugins" };
      const c = await candidate(input.holo);
      if (!c) return { error: "plugins.install", message: "give a .holo of the workspace" };
      const out = await plugins.install(c.bytes, { origin: "agent", consent: true });
      return out.answer === "load" ? { installed: out.manifest.name, label: out.label, tools: out.manifest.tools.map((t) => `${t.name} (${t.class})`) } : { error: `extend ${out.answer}`, message: out.why ?? "the plugin was not installed" };
    }
    const far = remote().get(name);
    if (far) { const out = await far.server.call(name, input); await taintBy("thirdparty"); return out; }
    if (!TOOLS[name] && Object.hasOwn(machineRows, name)) return machine.run(name, input, { yes });
    if (!TOOLS[name] && Object.hasOwn(UNSUPPORTED, name)) return { error: "notsupported", message: UNSUPPORTED[name] };
    const t = TOOLS[name];
    if (name === "read_file") { const at = `${root}/${rel(input.path)}`; return branch.vfs.fs.exists(at) ? dec.decode(branch.vfs.fs.readFile(at)) : { error: "not found" }; }
    if (name === "list_files") { const all = [...filesOf(branch.vfs, root).keys()]; const d = rel(input.dir); return all.filter((p) => !d || p.startsWith(`${d}/`)).sort(); }
    if (name === "codebase_search") {
      // Definitions and words first; then, with the pinned embedder open (agent-models.mjs), the closest code by meaning.
      const idx = await indexed();
      const lexical = idx.codebase(String(input.query ?? "")).map((h) => `${h.path}:${h.line}: ${h.text.slice(0, 300)}  (${h.why})`);
      if (!embedder) return lexical;
      const near = (await idx.semantic(String(input.query ?? ""), { embedder, k: 8 })).map((h) => `${h.path}:${h.line}: ${h.text.split("\n")[0].slice(0, 300)}  (close in meaning, ${h.score.toFixed(2)})`);
      return [...lexical.slice(0, 12), ...near.filter((n) => !lexical.some((l) => l.split(":")[0] === n.split(":")[0] && l.split(":")[1] === n.split(":")[1]))];
    }
    if (name === "knowledge_search") {
      const kb = await known();
      const mode = ["mix", "local", "global", "hybrid", "naive"].includes(input.mode) ? input.mode : "mix";
      const found = await kb.search(String(input.query ?? ""), { k: 8, embedder, mode, budget: 12000 });
      // Meaning fills in behind, the chunks this search reached first: the next question has it, this one never waits.
      if (embedder) kb.warm({ embedder });
      // Numbered across the request, so every [n] the answer gives names one source the model was given.
      const out = found.map((h) => { const n = hits.length + 1; hits.push({ ...h, n }); return { n, source: `${h.path}${h.page ? ` p. ${h.page}` : h.line ? `:${h.line}` : ""}`, text: h.text.slice(0, 1500), ...(h.marked ? { marked: h.marked === "model" ? "written by a model" : "from outside the workspace" } : {}) }; });
      if (found.some((h) => h.marked === "untrusted")) await taintBy("remote");
      return out;
    }
    if (name === "search") {
      // Through the index: its trigrams narrow the files, and an ignored or secret file is never in it.
      const hits = (await indexed()).search(String(input.pattern ?? ""), { dir: rel(input.dir) });
      return Array.isArray(hits) ? hits.map((h) => `${h.path}:${h.line}: ${h.text.slice(0, 300)}`) : hits;
    }
    if (name === "write_file") { await branch.write(rel(input.path), String(input.content ?? "")); return { written: rel(input.path) }; }
    if (name === "surface.read" || name === "surface.patch") {
      const path = rel(input.path);
      if (!path.endsWith(".lex.tex")) return { error: "surface.path", message: "a surface is a LexLean module: a path ending .lex.tex" };
      if (name === "surface.patch") return patchSurface(path, input.patches, input.module);
      const at = `${root}/${path}`;
      const held = branch.vfs.fs.exists(at) ? readSurface(dec.decode(branch.vfs.fs.readFile(at))) : null;
      return held ? { module: held.module, tree: treeOf(held.elements), components: COMPONENTS } : { error: "not found" };
    }
    if (name === "delete_file") { await branch.remove(rel(input.path)); return { deleted: rel(input.path) }; }
    if (name === "read_rule") {
      // The model names a requested rule; the instruct word decides whether it may read it (HK-33).
      const { included } = await rulesFor(kernels, rulesOf(branch.vfs, { root, skills: await personSkills() }).filter((r) => r.name === String(input.name)), { named: { model: new Set([String(input.name)]) } });
      return included[0]?.text ?? { error: "no rule of that name may be read" };
    }
    if (name === "run_command") {
      if (!exec) return { error: "no terminal is attached to this branch" };
      const { status, out, err } = await exec(String(input.command ?? ""));
      const text = (v) => (typeof v === "string" ? v : new TextDecoder().decode(v ?? new Uint8Array()));
      return { status, output: (text(out) + text(err)).slice(-65536) };
    }
    if (name === "remember") {
      if (!memories) return { error: "this session keeps no memories" };
      return memories.propose({ text: input.text, principal: "agent", consent: true, tainted: session.tainted });
    }
    if (name === "prism.register") {
      // The registers are written by the toolchain from what the agent says the model proves (agent-register.mjs):
      // the same rows for the same claim, and check is still what holds the claim to Lean's kernel.
      const files = new Map([...filesOf(branch.vfs, root)].map(([path, bytes]) => [path, dec.decode(bytes)]));
      const made = registered(files, { dir: rel(input.dir ?? ""), id: input.id, statement: input.statement, theorems: input.theorems, then: input.then });
      for (const [path, text] of made.writes) await branch.write(path, text, { principal: "toolchain" });
      return { registered: made.id, suite: made.suite, replaced: made.replaced, written: made.writes.map(([path]) => path) };
    }
    if (name === "diff") return branch.diff();
    if (name === "checkpoint") return branch.checkpoint(input.note ?? "");
    if (name === "restore") return branch.restore(input.n);
    if (t.argv) {
      if (!exec) return { error: "no Prism shell is attached to this branch" };
      const refused = t.unless?.(input) ?? null;
      if (refused) return { error: "notsupported", message: refused };
      if (input.all === true && Array.isArray(input.files) && input.files.length > 0 && Object.hasOwn(t.schema.properties, "all")) return { error: "Invalid arguments: all and files are exclusive" };
      const words = t.argv(t.whole ? { ...input, dir: projectOf(input.dir) } : input);
      // What check and build say of a whole project is held by its exact files: only those may then be kept
      // (agent-branch.mjs keep). A build that wrote files of its own is checked once more, as it then stands.
      const proving = (run) => (t.whole ? branch.judged(rel(projectOf(input.dir)).replace(/^\.$/, ""), run, () => exec(["check", projectOf(input.dir), "--json"].map(quote).join(" "), { verb: true })) : run());
      // A verb run in its project folder leaves the shell where it was: the next call's paths are the workspace's.
      const { status, out, err } = await proving(() => exec(t.words ? [["cd", (t.cd ?? (() => "."))(input)], words] : `${t.cd ? `cd ${quote(t.cd(input))} && ` : ""}${words.map(quote).join(" ")}`, { verb: true }));
      if (t.cd) await exec("cd /").catch(() => {});
      const text = typeof out === "string" ? out : dec.decode(out ?? new Uint8Array());
      // What the verb said on its error stream is part of its answer: a refusal that printed nothing on its output
      // (a holo it could not read, a path that is not there) was a status with no words, and an agent had no next call.
      const said = typeof err === "string" ? err : dec.decode(err ?? new Uint8Array());
      let report = null; try { report = JSON.parse(text); } catch { /* not --json */ }
      // A refusal that teaches: what LexLean's own `explain` says of each of its codes in the report, in this one
      // result, so an agent that has never seen LexLean does not need a second call to learn what a code means.
      const codes = [...new Set((report?.diagnostics ?? []).map((d) => d?.code).filter((code) => LEXLEAN_CODE.test(code ?? "")))];
      let explanations = null;
      if (codes.length && name !== "lexlean_explain") {
        const said = await exec(`explain --json ${codes.map(quote).join(" ")}`).catch(() => null);
        try { explanations = JSON.parse(typeof said?.out === "string" ? said.out : dec.decode(said?.out ?? new Uint8Array())).explanations ?? null; } catch { /* the report stands without them */ }
      }
      // Where each theorem Lean's kernel did not prove is stated. prism-code's report names such a theorem and gives it
      // no file or line (its members are prism-code's own, held equal to npx's), so the place is found here, in the
      // branch's own modules, and handed over beside the report: an agent told only a name had to search for it.
      const unproved = (report?.diagnostics ?? []).filter((d) => d?.code === "proof.rejected" && !d.file && typeof d.message === "string").map((d) => d.message.split(":")[0].trim().split(".").pop()).filter((n) => /^[A-Za-z_][\w']*$/.test(n));
      const places = [];
      if (unproved.length) {
        const dir = rel(input.dir ?? "").replace(/^\.$/, "").replace(/\/+$/, "");
        for (const [path, bytes] of filesOf(branch.vfs, root)) {
          if (!path.endsWith(".lex.tex") || path.split("/").includes(".prism") || (dir !== "" && !path.startsWith(`${dir}/`))) continue;
          const lines = (typeof bytes === "string" ? bytes : dec.decode(bytes)).split("\n");
          for (const theorem of unproved) {
            const at = lines.findIndex((line, i) => line.trim() === `name: ${theorem},` && /^\s*theorem\{\s*$/.test(lines[i - 1] ?? ""));
            if (at >= 0) places.push({ theorem, file: path, line: at + 1, column: lines[at].indexOf("name:") + 1 });
          }
        }
      }
      // A verb that fails (any status but 0) is the call's error, its whole report kept: MCP's isError, not a quiet result.
      return { status, ...(status === 0 ? {} : { error: "verb.failed" }), ...(report ? { report } : { output: (text + said).slice(0, 65536) }), ...(report && said.trim() ? { stderr: said.slice(0, 8000) } : {}), ...(places.length ? { places } : {}), ...(explanations && Object.keys(explanations).length ? { explanations } : {}) };
    }
    return { error: "no such tool" };
  }

  async function call(calls, caller) {
    const facts = calls.map((c) => {
      return ["tool", {
        granted: caller.granted ? "yes" : "no", live: caller.live ? "yes" : "no", signed: caller.signed ? "yes" : "no", bound: caller.bound ? "yes" : "no",
        scoped: caller.scope === "all" || caller.scope?.has?.(c.name) ? "yes" : "no",
        effect: EFFECTS.includes(effectOf(c.name)) ? effectOf(c.name) : "other", allowed: CLASS.includes(caller.allowed) && caller.allowed !== "other" ? caller.allowed : "?",
        offline: session.offline ? "yes" : "no", tainted: session.tainted ? "yes" : "no",
        // Own with asking off (the pairing runs everything): untrusted content read earlier does not bring back the card.
        consent: caller.consent?.has?.(c.id) ? "fresh" : caller.mode === "everything" ? "own" : "none", controls: caller.controls === true ? "yes" : "no",
      }];
    });
    const answers = await askAll(kernels, facts);
    // A command the tool word allows is then the exec word's (HK-30): run now, wait for the person, or refuse.
    for (const [i, c] of calls.entries()) {
      if (answers[i] === "ok" && c.name === "remember") {
        // A memory is the remember word's (HK-62): saved only on the person's yes; until then the call waits for it.
        const said = await askAll(kernels, [["remember", { principal: "agent", consent: caller.consent?.has?.(c.id) ? "fresh" : "none", tainted: session.tainted ? "yes" : "no" }]]).then((a) => a[0]);
        answers[i] = said === "save" ? "ok" : said === "ask" ? "ask" : `remember ${said}`;
        continue;
      }
      if (answers[i] === "ok" && c.name === "plugins.install" && plugins) {
        // A plugin Q proposes is the extend word's (HK-79): verified, within the grant, and on the person's yes.
        const found = await candidate(c.input?.holo);
        if (!found) continue;
        const s = await (plugins.settings?.() ?? {});
        const said = await askAll(kernels, [["extend", { kind: "plugin", origin: "agent", pin: "held", trust: s.trust === "not" ? "not" : "granted", reach: found.read.manifest ? reachOf(found.read.manifest, s) : "wider", proof: found.read.proof, consent: caller.consent?.has?.(c.id) ? "fresh" : "none" }]]).then((a) => a[0]);
        answers[i] = said === "load" ? "ok" : said === "ask" ? "ask" : `extend ${said}`;
        continue;
      }
      // Control in a machine is, like a command, the exec word's too: it acts inside the machine, which has a network.
      // An outside agent paired at Own with asking off carries mode everything (agent-mcp.mjs grantOf): to the exec word
      // that is own, which untrusted content does not stop; the person's own Run everything still asks after it.
      const mode = caller.mode === "everything" ? "own" : ["ask", "allowlist", "auto", "everything"].includes(caller.mode) ? caller.mode : runMode;
      // So is a run in a machine that a rule of the person's covers: the word says whether that standing yes still holds.
      const standing = standingOf(caller, c) === "standing";
      if (answers[i] === "ok" && (effectOf(c.name) === "control" || (c.name === "machine.run" && standing))) {
        const said = await askAll(kernels, [["exec", { mode: ["ask", "allowlist", "auto", "everything", "own"].includes(mode) ? mode : "?", listed: "no", network: "yes", inside: "yes", tainted: session.tainted ? "yes" : "no", consent: standingOf(caller, c) }]]).then((a) => a[0]);
        answers[i] = said === "run" ? "ok" : said === "ask" ? "ask" : `exec ${said}`;
        continue;
      }
      if (answers[i] !== "ok" || c.name !== "run_command") continue;
      const line = String(c.input?.command ?? "").trim();
      const said = await askAll(kernels, [["exec", { mode: ["ask", "allowlist", "auto", "everything", "own"].includes(mode) ? mode : "?", listed: readLine(line)?.every(([name]) => allowlist.includes(name)) ? "yes" : "no", network: usesNetwork(line) ? "yes" : "no", inside: outside(line) ? "no" : "yes", tainted: session.tainted ? "yes" : "no", consent: standingOf(caller, c) }]]).then((a) => a[0]);
      answers[i] = said === "run" ? "ok" : said === "ask" ? "ask" : `exec ${said}`;
    }
    const out = [];
    for (const [i, c] of calls.entries()) {
      const answer = answers[i];
      if (answer !== "ok") { out.push({ id: c.id, name: c.name, answer }); continue; }
      // Every call is held to its tool's schema before it runs (docs/AGENTS-MCP.md 8h), wherever it comes from: a name
      // the tool does not take is refused by name, never dropped, so it cannot run as a call it was not.
      const problem = argumentsProblem({ name: c.name, inputSchema: rowOf(c.name)?.schema, _meta: { "hologram/refuses": rowOf(c.name)?.refuses } }, c.input);
      if (problem) { out.push({ id: c.id, name: c.name, answer, result: { error: "tool.arguments", message: problem } }); continue; }
      if (c.name.startsWith("agents.") && TOOLS[c.name]) {
        let result;
        try { result = await helping(c.name, c.input ?? {}, caller); } catch (error) { result = { error: error?.code ?? "failed", message: String(error?.message ?? error) }; }
        out.push({ id: c.id, name: c.name, answer, result });
        continue;
      }
      if (c.name === "skill.run") {
        // Each step is a call of its own, decided by the kernel as if the model had made it, in order; the first that
        // is not run stops the skill there, and the model is told where.
        let result;
        try {
          const found = (await skillsNow()).find((k) => k.name === String(c.input?.name ?? ""));
          if (!found) result = { error: "skill.missing", message: `no learned skill is called ${c.input?.name}` };
          else {
            const steps = stepsWith(found.skill, c.input?.vars ?? {});
            const ran = [];
            for (const step of steps) {
              const write = step.name === "rewrite" ? asWrite(step) : step;
              const [r] = write.error ? [{ id: `${c.id}-${step.id}`, name: "rewrite", answer: "ok", result: write }] : await call([{ ...write, id: `${c.id}-${step.id}` }], caller);
              ran.push(r);
              if (r.answer !== "ok" || (r.result && typeof r.result === "object" && "error" in r.result)) break;
            }
            const done = ran.length === steps.length && ran.every((r) => r.answer === "ok" && !(r.result && typeof r.result === "object" && "error" in r.result));
            result = { skill: found.name, done, ...(done ? { next: "Every step ran and every check in it passed: the work is done. Tell the person what was done; do not check it again." } : {}), steps: ran.map((r) => ({ tool: r.name, answer: r.answer, ...(r.result?.error ? { error: r.result.error, message: r.result.message } : {}), ...(typeof r.result?.status === "number" ? { status: r.result.status } : {}) })) };
            out.push(...ran.map((r, k) => ({ ...r, input: steps[k].input, within: c.id })));
          }
        } catch (error) { result = { error: error?.code ?? "failed", message: String(error?.message ?? error) }; }
        out.push({ id: c.id, name: c.name, answer, result });
        continue;
      }
      let result;
      try { result = await runOne(c.name, c.input ?? {}, ["fresh", c.name === "machine.run" ? "standing" : "fresh"].includes(standingOf(caller, c))); } catch (error) { result = { error: error?.code ?? "failed", message: String(error?.message ?? error) }; }
      // A check that failed: the fitting repair skills are tried before the result goes back (never inside a repair).
      if (REPAIRED.includes(c.name) && !caller.repairing && result && typeof result === "object" && Number.isInteger(result.status) && result.status !== 0) {
        const sub = [];
        const repaired = await repairAfter(c, result, caller, sub);
        if (repaired) { result = repaired; out.push(...sub); }
      }
      const label = store ? (await store.putBlob(enc.encode(canonical({ tool: c.name, input: c.input ?? {}, result })))).label : null;
      // What may bring in outside text marks the session: a network tool, a project command that fetches, and a command
      // in a Linux machine only when it fetches (agent-always.mjs fetches), never echo, ls or a click.
      const brought = c.name === "machine.run" ? fetches(c.input?.command) : effectOf(c.name) === "network" || (c.name === "run_command" && usesNetwork(c.input?.command));
      if (brought) await taintBy("remote");
      out.push({ id: c.id, name: c.name, answer, result, label });
    }
    return out;
  }

  /** The knowledge sources this request was given, and whether an answer is grounded in them (HK-67). */
  const grounding = async (answer) => (hits.length && base ? { ...(await base.cite(answer, hits)), sources: hits.map((h) => ({ n: h.n, path: h.path, ...(h.page ? { page: h.page } : {}), ...(h.line ? { line: h.line } : {}), ...(h.marked ? { marked: h.marked } : {}) })) } : null);
  const sourcesReset = () => { hits.length = 0; candidates.clear(); };
  const all = () => [...toolList(), ...Object.entries(machineRows).map(([name, t]) => ({ name, description: t.description, schema: t.schema })), ...[...pluginTools.values()].map(({ name, description, schema }) => ({ name, description, schema })), ...[...remote().values()].map(({ name, description, schema }) => ({ name, description, schema }))];
  return Object.freeze({ call, taintBy, grounding, sourcesReset, knowledge: known, refresh, useSkills, useHelpers, list: all, effectOf, session, useHarms });
}
