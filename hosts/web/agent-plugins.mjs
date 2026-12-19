// Q's plugins (docs/Q-HARNESS.md, feature 1): everything that extends Q is a plugin, and every plugin is a proved
// Prism app. A plugin is a .holo whose model answers `manifest` with what it offers (its name, its tools and the class
// of each, the hosts it may reach, the surfaces it adds) and answers each tool's request line. The manifest is the
// model's own answer, sealed in the holo and replayed as one of its acceptance vectors, so it cannot say one thing and
// do another. DeepSeek Harness makes everything a plugin with no isolation (its plugins run in-process); here a plugin
// is a guest with no capabilities, called only through its dispatch, and the kernel's words decide every step:
//   install   the holo verifies and every vector replays (proof), it is held to its label (pin), what it offers is
//             within the person's grant (reach), and the person said yes (consent): the extend word (HK-79);
//   each call the tool word (HK-27) with the class the manifest gave the tool; a write lands on Q's branch as a
//             surface patch, written as LexLean by the one writer, so the source rule (HK-71) decides it too.
// Removing a plugin forgets its record; nothing else of it remains in the session.
import { loadArchive, parseArchiveAsync } from "./vendor/prism-code/src/index.mjs";
import { ask } from "./agent-kernel.mjs";
import { labelOf } from "./store.mjs";

const enc = new TextEncoder();
const dec = new TextDecoder();
const refuse = (code, message, extra = {}) => { throw Object.assign(new Error(message), { code, ...extra }); };

const NAME = /^[a-z][a-z0-9-]{0,47}$/;
const TOOL = /^[a-z][a-z0-9-]{0,23}\.[a-z][a-z0-9-]{0,23}$/;
const HOST = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/;
const CLASSES = ["read", "write", "network"];
/** What a plugin's request line may carry: an element id and a short text, nothing that could break the line or the JSON. */
const ID = /^[a-z][a-z0-9-]{0,47}$/;
const TEXT = /^[^\n\r"\\]{1,100}$/;
const PLUGIN_TOOL_SCHEMA = Object.freeze({
  type: "object",
  properties: {
    path: { type: "string", description: "the surface module the tool adds to (app/src/<Name>Surface.lex.tex), for a write tool" },
    parent: { type: "string", description: "the element of that surface that will hold what the tool adds" },
    id: { type: "string", description: "a new element id (a-z, 0-9 and -), for what the tool adds" },
    text: { type: "string", description: "the words the tool takes: a title or a label, up to 100 characters" },
  },
  required: [],
  additionalProperties: false,
});

/** The manifest a plugin's model answered, checked for its shape. Anything else is refused: the holo is not a plugin. */
export function checkManifest(text) {
  let m;
  try { m = JSON.parse(text); } catch { refuse("plugin.manifest", "the holo's answer to manifest is not a plugin manifest"); }
  if (!NAME.test(m?.name ?? "")) refuse("plugin.manifest", "a plugin's name is a-z, 0-9 and -, from a letter");
  if (!Array.isArray(m.tools) || m.tools.length === 0 || m.tools.length > 32) refuse("plugin.manifest", "a plugin offers 1 to 32 tools");
  const names = new Set();
  for (const t of m.tools) {
    if (!TOOL.test(t?.name ?? "")) refuse("plugin.manifest", `${JSON.stringify(t?.name)} is not a plugin tool's name (prefix.name)`);
    if (names.has(t.name)) refuse("plugin.manifest", `${t.name} is offered twice`);
    names.add(t.name);
    if (!CLASSES.includes(t.class)) refuse("plugin.manifest", `${t.name}'s class is read, write or network`);
    if (typeof t.description !== "string" || !t.description || t.description.length > 600) refuse("plugin.manifest", `${t.name} has no description`);
  }
  const hosts = Array.isArray(m.hosts) ? m.hosts : refuse("plugin.manifest", "a manifest lists the hosts it may reach, none included");
  for (const h of hosts) if (!HOST.test(h)) refuse("plugin.manifest", `${JSON.stringify(h)} is not a host`);
  const surfaces = Array.isArray(m.surfaces) ? m.surfaces.map(String) : [];
  return Object.freeze({ name: m.name, version: String(m.version ?? ""), description: String(m.description ?? "").slice(0, 300), tools: m.tools.map((t) => Object.freeze({ name: t.name, class: t.class, description: t.description })), hosts, surfaces });
}

/**
 * Reads a holo as a plugin: its label, whether it verifies with every vector replayed (`proof`), its manifest, and its
 * guest for calls. A holo that does not verify is never opened for calls.
 */
export async function readPlugin(bytes) {
  const label = labelOf(bytes);
  let app;
  try { app = await loadArchive(await parseArchiveAsync(bytes), { capabilities: null, capabilitySet: undefined, allowUnverified: false }); } catch (error) {
    return { label, proof: "unchecked", manifest: null, app: null, error: error?.code ?? String(error?.message ?? error) };
  }
  if (app.identities?.verified !== true) return { label, proof: "unchecked", manifest: null, app: null, error: "unverified" };
  const replay = await app.acceptance();
  if (replay.total === 0 || replay.failed.length !== 0) return { label, proof: "unchecked", manifest: null, app: null, error: `${replay.failed.length} of ${replay.total} vectors fail` };
  const manifest = checkManifest(dec.decode(await app.dispatch(enc.encode("manifest"))));
  return { label, proof: "checked", manifest, app, vectors: replay.total };
}

const rank = (c) => CLASSES.indexOf(c);

/**
 * Whether what a manifest offers is within the person's grant: every tool's class at most `allowed`, and every host
 * one the person granted. A network tool is wider for now: no plugin reaches the network in this slice, so one that
 * asks to is refused at install, by the extend word, not called and failed later.
 */
export const reachOf = (manifest, { allowed = "write", hosts = [] } = {}) =>
  manifest.tools.every((t) => t.class !== "network" && rank(t.class) <= rank(allowed)) && manifest.hosts.every((h) => hosts.includes(h)) ? "within" : "wider";

/** The request line a plugin's tool is asked: its name, then the id and the text when it takes them. */
export function lineFor(tool, input = {}) {
  const words = [tool];
  if (input.id !== undefined) { if (!ID.test(String(input.id))) refuse("plugin.input", "id is a-z, 0-9 and -, from a letter"); words.push(String(input.id)); }
  if (input.text !== undefined) { if (!TEXT.test(String(input.text))) refuse("plugin.input", "text is 1 to 100 characters, with no quote, backslash or line break"); words.push(String(input.text)); }
  return words.join(" ");
}

/**
 * The person's plugins in one tab: installed (each a label the person kept, with its bytes in `store`), opened when
 * first used and kept open. `settings()` gives { allowed, hosts, trust }; `onChange(records)` persists the records.
 * `records` is what was persisted: [{ label, name, consent: true }].
 */
export function openPlugins({ kernels, store, records = [], settings = () => ({}), onChange = () => {} }) {
  const kept = new Map(records.filter((r) => /^blake3:[0-9a-f]{64}$/.test(r?.label ?? "")).map((r) => [r.label, { label: r.label, name: String(r.name ?? "") }]));
  const opened = new Map();
  const persist = () => onChange([...kept.values()].map((r) => ({ label: r.label, name: r.name, consent: true })));

  /** What the extend word answers for a plugin read from `bytes`, with or without the person's yes. */
  async function judge(read, { origin = "user", consent = false } = {}) {
    const s = await settings();
    const reach = read.manifest ? reachOf(read.manifest, s) : "wider";
    // The bytes are named by their label, read here; open() holds a kept plugin's bytes to that label again.
    const pin = "held";
    return ask(kernels, "extend", { kind: "plugin", origin, pin, trust: s.trust === "not" ? "not" : "granted", reach, proof: read.proof, consent: consent ? "fresh" : "none" });
  }

  /**
   * Installs a holo as a plugin: `origin` "user" (the person chose it in the AI settings) or "agent" (Q proposed it);
   * `consent` is the person's yes. Gives { answer: load | ask | refuse, label, manifest?, why? }: kept only on load.
   */
  async function install(bytes, { origin = "user", consent = false } = {}) {
    const read = await readPlugin(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes));
    const answer = await judge(read, { origin, consent });
    if (answer !== "load") return { answer, label: read.label, manifest: read.manifest, why: read.error ?? (read.manifest && reachOf(read.manifest, await settings()) === "wider" ? "it asks for more than you granted" : null) };
    await store.putBlob(bytes);
    kept.set(read.label, { label: read.label, name: read.manifest.name });
    opened.set(read.label, read);
    await persist();
    return { answer, label: read.label, manifest: read.manifest };
  }

  /** Removes one: one click, and its tools are gone from the next turn on. */
  async function remove(label) { const had = kept.delete(label); opened.delete(label); if (had) await persist(); return had; }

  /** A kept plugin, opened (verified and replayed again) the first time it is needed in this tab. */
  async function open(label) {
    if (opened.has(label)) return opened.get(label);
    const bytes = await store.getBlob(label);
    if (!bytes || labelOf(bytes) !== label) refuse("plugin.missing", `the plugin ${label} is not held here`);
    const read = await readPlugin(bytes);
    if ((await judge(read, { consent: true })) !== "load") refuse("plugin.refused", `the plugin ${label} no longer loads`);
    opened.set(label, read);
    return read;
  }

  /** Every kept plugin, opened: [{ label, name, manifest }]. One that no longer loads is left out and said so. */
  async function list() {
    const out = [];
    for (const r of kept.values()) {
      try { const read = await open(r.label); out.push({ label: r.label, name: read.manifest.name, manifest: read.manifest }); } catch (error) { out.push({ label: r.label, name: r.name, error: error?.code ?? "failed" }); }
    }
    return out;
  }

  /** The tools of every loaded plugin, as agentTools offers them: { name, description, schema, effect, plugin }. */
  async function tools() {
    const out = [];
    for (const p of await list()) for (const t of p.manifest?.tools ?? []) out.push({ name: t.name, description: `${t.description} (plugin ${p.name})`, schema: PLUGIN_TOOL_SCHEMA, effect: t.class, plugin: p.label });
    return out;
  }

  /** Asks the plugin's guest one tool's line; gives its answer as text. `invalid` is the guest's refusal. */
  async function call(label, tool, input) {
    const read = await open(label);
    if (!read.manifest.tools.some((t) => t.name === tool)) refuse("plugin.tool", `${tool} is not a tool of ${read.manifest.name}`);
    const answer = dec.decode(await read.app.dispatch(enc.encode(lineFor(tool, input))));
    if (answer === "invalid") refuse("plugin.invalid", `${read.manifest.name} answered invalid to ${tool}: give what its description asks for`);
    return answer;
  }

  return Object.freeze({ install, remove, list, tools, call, settings, read: readPlugin, records: () => [...kept.values()] });
}
