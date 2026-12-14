// The person's AI settings in the shell's own page (docs/CURSOR-PARITY.md 1.2, 1.11, 1.12; D7, D9): the one place a
// key is given, a model granted, a budget set and a remote MCP server's tools classed.
//
// It runs on the shell's page, never in Prism IDE or an app's View (other origins, D9). A key typed here goes straight
// to the secret worker (agent-secrets.mjs), sealed there; the field is cleared at once, and no key is ever shown
// again or read back. What the panel keeps is the settings (agent-grants.mjs): model grants, privacy class, the
// agent's effect class, the daily budget, MCP servers and their tools' classes, and the names of the vault's grants.
// Every element is made with createElement and textContent: no markup is written, so Trusted Types have nothing to
// check here. Nothing here decides: the agent kernel decides each call made with these settings.
//
// Nor does anything here decide what the panel says, offers, picks or shows, or what a form, a choice or a button
// does: the panel's model, ui/app/src/AgentPanel.lex.tex, does (its `step` and `view`, proved by Lean's kernel, run by
// the ui kernel's panel word, desk-kernel.mjs). This file is its host: it turns each submit, change, click and answer
// of an effect into the model's numbers (the facts it reads: a field is empty, an address is HTTPS), sends them with
// the state the model last answered, keeps that answer as the state, draws the view that came with it, and carries
// out the effect the view names: the secret worker, the store, the bridge, a plugin's install, the drawing of a
// version of the screen. Its words are the model's (PANEL_SAYS); filling in a name or a host is drawing.
import { SETTINGS_SCHEMA, readSettings, writeSettings } from "./agent-grants.mjs";
import { SEARCH } from "./agent-search.mjs";
import { remoteMcp } from "./agent-mcp-client.mjs";
import { ipfsApi } from "./prism-ipfs.mjs";
import { githubTarget } from "./prism-github.mjs";
import { BRIDGE_PORT } from "./agent-bridge.mjs";
import { renderSurface } from "./surface-render.mjs";
import { PANEL_CODES, PANEL_SAYS, SURFACES } from "./ui-surfaces.mjs";
import { LOCAL_CHAT } from "./agent-local-chat.mjs";
import { labelOf } from "./store.mjs";
import { openPanel } from "./desk-kernel.mjs";
export { secrets as secretsOf } from "./agent-secrets.mjs";
export { bridgeLink } from "./agent-bridge.mjs";

/**
 * Where each provider's key goes (its host, header and prefix), and the models offered as the person types one (any
 * other name may still be typed). Featherless's are those its /v1/models listed on 2026-12-04 with tool use and at
 * least 32K tokens of context, the ones an agent loop can drive, fastest first as measured in Hologram that day
 * (GLM-5.3-Flash about 2 s to first text, Qwen3-Coder-Next about 3 s, GLM-5.3 about 21 s: docs/AGENTS-INSIDE.md).
 * `hint` is what the model's name field shows while it is empty.
 */
export const PROVIDERS = Object.freeze({
  anthropic: { label: "Anthropic", host: "api.anthropic.com", route: "/v1/", header: "x-api-key", prefix: "", models: ["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"], hint: "claude-opus-5-5" },
  openai: { label: "OpenAI", host: "api.openai.com", route: "/v1/", header: "authorization", prefix: "Bearer ", models: [], hint: "model name" },
  gemini: { label: "Google Gemini", host: "generativelanguage.googleapis.com", route: "/v1beta/", header: "x-goog-api-key", prefix: "", models: [], hint: "model name" },
  featherless: { label: "Featherless (open models)", host: "api.featherless.ai", route: "/v1/", header: "authorization", prefix: "Bearer ", models: ["zai-org/GLM-5.3-Flash", "Qwen/Qwen3-Coder-Next", "zai-org/GLM-5.3", "moonshotai/Kimi-K3", "MiniMaxAI/MiniMax-M3.1-Flash"], hint: "zai-org/GLM-5.3-Flash" },
  // The model that runs in this tab (agent-local-chat.mjs): no key, no host; granting it is the yes to fetch it once.
  local: { label: "In this tab, no key", local: true, models: [LOCAL_CHAT.model], hint: LOCAL_CHAT.model },
});
/** The provider whose key this plainly is, by the prefix each writes its keys with, or null where it is not plain. */
const KEY_PREFIXES = Object.freeze([["anthropic", /^sk-ant-/], ["featherless", /^rc_[0-9a-f]{16,}$/], ["gemini", /^AIza/], ["openai", /^sk-proj-/]]);
export const keyOwner = (key) => KEY_PREFIXES.find(([, shape]) => shape.test(String(key).trim()))?.[0] ?? null;
/** The providers a key is sealed for: every one but the model in the tab, which needs none. */
export const KEYED = Object.freeze(Object.keys(PROVIDERS).filter((name) => !PROVIDERS[name].local));
const CLASSES = [["read", "read only"], ["write", "write the workspace"], ["network", "reach the network"]];
export const EMPTY = Object.freeze({ schema: SETTINGS_SCHEMA, models: [], privacy: "private", allowed: "write", budget: { perDay: 200000 }, mcp: [], secrets: [] });

// The panel word's vocabulary, the model's numbers (ui-surfaces.mjs, written by ui-sync.mjs).
const { on: ON, form: FORM, request: REQUEST, item: ITEM, do: DO, outcome: OUT, bridge: BRIDGE_AT, pick: PICK, paint: PAINT, row: ROW } = PANEL_CODES;
const { eventNumbers: EVENT_NUMBERS, stateNumbers: STATE_NUMBERS, viewNumbers: VIEW_NUMBERS } = PANEL_CODES;
// A provider by its number in the model's numbering (its place in PROVIDERS, from 1; 0 is none).
const NAMES = Object.keys(PROVIDERS);
const providerNumber = (name) => NAMES.indexOf(name) + 1;
const providerOf = (n) => PROVIDERS[NAMES[n - 1]] ?? null;
const bit = (v) => (v ? 1 : 0);
const why = (error) => String(error?.message ?? error);
/** The model's say `n`, its {name} and the like filled from `fill`; say 0 is nothing said. */
export const sayOf = (n, fill = {}) => (n > 0 ? String(PANEL_SAYS[n - 1] ?? "").replace(/\{(\w+)\}/g, (_, k) => String(fill[k] ?? "")) : "");

/**
 * An answer of the panel word read into its parts: `state`, the numbers to send back; `view`, what to draw; `rows`,
 * the model's word on each row sent with the event. Throws the model's refusal as it gave it.
 */
export function readPanelAnswer(text) {
  if (!/^\d+( \d+)*$/.test(text)) throw Object.assign(new Error(text), { code: "panel.refused" });
  const n = text.split(" ").map(Number);
  const v = n.slice(STATE_NUMBERS, STATE_NUMBERS + VIEW_NUMBERS);
  const [say, said, keyProvider, offer, modelProvider, pick, preset, clear, effect, paint, bridgeSay, pairShown, offShown, held, publishSay] = v;
  return {
    state: n.slice(0, STATE_NUMBERS).join(" "),
    view: { say, said: said === 1, keyProvider, offer, modelProvider, pick, preset: preset === 1, clear: clear === 1, effect, paint, bridgeSay, pairShown: pairShown === 1, offShown: offShown === 1, held, publishSay },
    rows: n.slice(STATE_NUMBERS + VIEW_NUMBERS),
  };
}

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "on") for (const [type, fn] of Object.entries(v)) node.addEventListener(type, fn);
    else if (k === "text") node.textContent = v;
    else if (k in node && k !== "list") node[k] = v;
    else node.setAttribute(k, v);
  }
  for (const c of children.flat()) if (c != null) node.append(c);
  return node;
}
const select = (id, options, value) => el("select", { id }, options.map(([v, t]) => el("option", { value: v, text: t, selected: v === value })));
const field = (id, label, input) => el("label", { for: id, class: "agent-field" }, el("span", { text: label }), input);
const nameOf = (text) => String(text ?? "").toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 62) || "key";

/**
 * Builds the panel into `root`. `secrets` is the secret worker's client; `store` this browser's store; `space` the
 * holospace's κ the settings are for. `fetchTools(server)` is how a remote server is reached (remoteMcp over the
 * vault by default). `ask` is the panel word (the ui kernel's, by default). Gives { settings(), refresh(),
 * surface(elements), state() }.
 */
export async function agentPanel({ root, secrets, store, space, connect = (server) => remoteMcp({ vault: secrets, server }), bridge = null, surface = SURFACES.AiSettingsSurface, plugins = null, kit = null, catalogue = null, addSkill = null, ask = openPanel(), pairs = null }) {
  // The person's settings, as the store keeps them (agent-grants.mjs): the data this panel edits, not its UI state.
  let settings = (await readSettings(store, space)) ?? structuredClone(EMPTY);
  // The screen and its forms are Hologram's interface model (ui/app/src/AiSettingsSurface.lex.tex, projected into
  // ui-surfaces.mjs): words, sections in Cursor's order (Agents, Models, Customize, as the installed app showed them on
  // 2026-12-03: docs/cursor-parity-sources/cursor-ux.md section 9; Publishing is Holospace's own), every field, label,
  // choice and button. This module carries them to the panel's model: a form's submit, a choice's change, a button's
  // request line, each by the control's id, delegated from the root so a redraw of the model never loses an answer.
  // It draws into the model's regions what the screen does not hold: the lists of what the person granted, the
  // status line, the suggestions for a model's name, and the bridge's pairing.
  const $ = (id) => root.querySelector(`#${id}`);
  const value = (id) => $(id)?.value ?? "";
  const status = el("p", { id: "agent-status", role: "status" });
  const keyList = el("ul", { id: "agent-keys" });
  const modelList = el("ul", { id: "agent-models" });
  const modelSuggest = el("datalist", { id: "agent-model-suggest" });
  // Your phrases: the words that do one Browser action with no model, taught (settings.phrases) or paired with the
  // person's own opens (agent-pairs.mjs); each says what it does, and Remove ends it.
  const phraseList = el("ul", { id: "agent-phrases" });
  const phrasePart = el("section", { id: "agent-phrases-part" }, el("h3", { text: "Your phrases" }), el("p", { text: "Words that make Q do one thing in the Browser, with no model. Short words you say twice, each time followed by your own open of one site, are paired with that site. A pairing ends after two failed uses, or when you remove it." }), phraseList);
  const doesOf = (a) => (a?.verb === "open" ? `opens ${(() => { try { return new URL(a.url).host; } catch { return a.url; } })()}` : a?.verb === "read" ? "reads the page" : a?.verb === "snapshot" ? "takes a snapshot" : "does nothing");
  const paintPhrases = async () => {
    const taught = (settings.phrases ?? []).map((p) => ({ ...p, paired: false }));
    const paired = pairs ? await pairs.records().catch(() => []) : [];
    const items = [...taught, ...paired];
    phraseList.replaceChildren(...(items.length ? items.map((p) => el("li", {}, el("span", { text: `"${p.words}" ${doesOf(p.action)}${p.paired ? ` (paired${p.uses ? `, used ${p.uses} time${p.uses === 1 ? "" : "s"}` : ""})` : " (taught)"}` }),
      el("button", { type: "button", text: "Remove", "data-phrase": p.words, on: { click: async () => {
        if (p.paired) { await pairs.remove(p.words); tell(`"${p.words}" removed.`); paintPhrases(); }
        else save({ ...settings, phrases: (settings.phrases ?? []).filter((x) => x.words !== p.words) }, `"${p.words}" removed.`);
      } } }))) : [el("li", { text: "None yet." })]));
  };
  const mcpList = el("div", { id: "agent-mcp" });
  const webList = el("ul", { id: "agent-web" });
  const ipfsNow = el("p", { id: "agent-ipfs-now" });
  // Plugins (agent-plugins.mjs): each a proved Prism app; installing it is its proof, what it asks for, and the
  // person's yes, which pressing Add is. The list says what each offers, and Remove forgets it.
  const pluginList = el("ul", { id: "agent-plugins" });
  // Skills (agent-catalogue.mjs): one search over Skillz and the Hermes Agent marketplace; each result says where it
  // runs, and a skill that runs here is added in one click (pinned, held to its blob, kept as the extend word answers).
  const skillResults = el("ul", { id: "agent-skill-results" });
  const skillList = el("ul", { id: "agent-skills" });
  const pluginFile = el("input", { type: "file", accept: ".holo", id: "agent-plugin-file", hidden: true, on: { change: async () => {
    const f = pluginFile.files?.[0]; pluginFile.value = "";
    if (f) send(ON.installFile, [bit(plugins)], { data: { bytes: new Uint8Array(await f.arrayBuffer()), name: f.name }, fill: { name: f.name } });
  } } });

  // The panel's state, as the model last answered it ("" before its first answer: the model's initial state), and its
  // view. What fills the words the view names: the status line's, from the event whose answer said it, and the
  // bridge's, from the bridge's own state.
  let state = "";
  let view = readPanelAnswer(Array(STATE_NUMBERS + VIEW_NUMBERS).fill(0).join(" ")).view;
  let statusFill = {};
  let bridgeFill = {};
  let chain = Promise.resolve();
  let keeping = Promise.resolve(); // the effects that write, one after another
  const inflight = new Set(); // every event not yet answered and carried out
  let lastKept = null; // the name the last key was sealed under: the secret worker's answer, offered when the model picks it
  /**
   * Ask the model: each event in turn, with the state the last answer left. `facts` may be a function, read when
   * sent; `rows` are sent after the state, and `drawRows(answer)` draws them before the view is drawn. Once drawn, the
   * effect the view names is carried out with `data`; what is given back is the answer, once that effect is done.
   */
  const send = (kind, facts = [], { rows = [], drawRows = null, data = {}, fill = {}, bridgeSaid = null, written = null } = {}) => {
    const answered = chain.then(async () => {
      const event = [kind, ...(typeof facts === "function" ? facts() : facts), 0, 0, 0, 0, 0].slice(0, EVENT_NUMBERS);
      const answer = readPanelAnswer(await ask([...event, ...(state ? [state, ...rows] : [])].join(" ")));
      state = answer.state;
      view = answer.view;
      // Settings a save wrote become the panel's as the model's answer to that save is drawn, not before.
      if (written) settings = written;
      if (view.said) statusFill = fill;
      if (bridgeSaid) bridgeFill = { ...bridgeFill, ...bridgeSaid };
      drawRows?.(answer);
      drawView();
      return answer;
    });
    chain = answered.catch((error) => console.error("the panel did not answer:", error));
    const whole = answered.then(async (answer) => { if (answer.view.effect) await perform(answer.view.effect, data, answer.view); return answer; }, () => null);
    inflight.add(whole);
    whole.finally(() => inflight.delete(whole));
    return whole;
  };
  /** An effect's end, told to the model. */
  const done = (effect, outcome, fact = 0, fill = {}, options = {}) => send(ON.done, [effect, outcome, fact], { fill, ...options });
  /** The settings written as `next` (the plugins' records kept as the registry wrote them), then told as `effect`'s end. */
  const saved = async (effect, next, fill = {}, fact = 0) => {
    if (plugins) next = { ...next, plugins: plugins.records().map((r) => ({ label: r.label, name: r.name, consent: true })) };
    try { await writeSettings(store, space, next); } catch (error) { return done(effect, OUT.unsaved, 0, { why: why(error) }); }
    return done(effect, OUT.done, fact, fill, { written: next });
  };

  // Each effect the model may name, carried out with what the event that asked it read.
  const install = async (effect, bytes, name) => {
    const out = await plugins.install(bytes, { origin: "user", consent: true }).catch((error) => ({ answer: "refuse", why: String(error?.message ?? error) }));
    return out.answer === "load"
      ? done(effect, OUT.done, 0, { name: out.manifest.name, what: out.manifest.tools.map((t) => `${t.name} (${t.class})`).join(", ") })
      : done(effect, OUT.failed, bit(out.why), { what: out.answer, why: out.why });
  };
  let candidates = new Map(); // a version of the screen by the number the model holds it by
  let lastMissing = []; // what the last version drawn lacked, as the probe found it
  let lastDrawn = null; // what drawing it did (renderSurface's count)
  const EFFECTS = {
    [DO.grantKey]: async ({ provider, name, typed }) => {
      const p = PROVIDERS[provider];
      try { await secrets.grant({ name, host: p.host, route: p.route, header: p.header, prefix: p.prefix, value: typed }); } catch (error) { return done(DO.grantKey, OUT.failed, 0, { why: why(error) }); }
      lastKept = name;
      return saved(DO.grantKey, { ...settings, secrets: [...new Set([...(settings.secrets ?? []), name])] }, { name, host: p.host }, providerNumber(provider));
    },
    [DO.grantLocal]: () => saved(DO.grantLocal, { ...settings, models: [{ model: LOCAL_CHAT.model, provider: "local", secret: null, providerClass: "local" }, ...settings.models.filter((m) => m.model !== LOCAL_CHAT.model)] }, { name: LOCAL_CHAT.name, size: Math.round(LOCAL_CHAT.size / 1e6) }),
    [DO.grantModel]: ({ model, provider, key, providerClass }) => saved(DO.grantModel, { ...settings, models: [...settings.models.filter((m) => m.model !== model), { model, provider, secret: key, providerClass }] }, { name: model }),
    [DO.searchSkills]: async ({ query }) => {
      let found;
      try { found = await catalogue.search(query); } catch (error) { return done(DO.searchSkills, OUT.failed, 0, { why: why(error) }); }
      return done(DO.searchSkills, OUT.done, bit(found.length), {}, { rows: found.flatMap((r) => [ROW.result, bit(r.kind === "skill"), bit(r.runs === "tab"), bit((settings.skills ?? []).some((k) => k.name === r.name))]), drawRows: ({ rows }) => {
        skillResults.replaceChildren(...found.map((r, i) => el("li", {}, el("span", { text: `${r.kind} · ${r.title}: ${r.does} — ${r.where} (${r.source}, ${r.licence})` }),
          rows[i] ? el("button", { type: "button", text: "Add", "data-add": r.name, on: { click: () => send(ON.addSkill, [], { data: { name: r.name }, fill: { name: r.name } }) } }) : null)));
      } });
    },
    [DO.saveLimits]: (limits) => saved(DO.saveLimits, { ...settings, ...limits, budget: { perDay: Number.isSafeInteger(limits.perDay) && limits.perDay >= 0 ? limits.perDay : settings.budget.perDay } }),
    [DO.addServer]: async ({ url, name }) => {
      const grant = `mcp-${name}`.slice(0, 63);
      let count, tools;
      try {
        await secrets.grantHost({ name: grant, host: url.host, route: url.pathname });
        const remote = connect({ name, url: url.href, grant, classes: {} });
        count = await remote.connect();
        tools = remote.tools().map((t) => t.name.slice(`mcp.${name}.`.length));
      } catch (error) { return done(DO.addServer, OUT.failed, 0, { why: why(error) }); }
      return saved(DO.addServer, { ...settings, mcp: [...settings.mcp.filter((m) => m.name !== name), { name, url: url.href, grant, classes: {}, tools }], secrets: [...new Set([...(settings.secrets ?? []), grant])] }, { name, count });
    },
    [DO.addPage]: ({ url, name }) => {
      const web = settings.web ?? { hosts: [], docs: [] };
      const next = { hosts: [...new Set([...(web.hosts ?? []), url.host])], docs: name ? [...(web.docs ?? []).filter((d) => d.name !== name), { name, url: url.href }] : web.docs ?? [] };
      return saved(DO.addPage, { ...settings, web: next }, { name, host: url.host }, bit(name));
    },
    [DO.grantSearch]: async ({ provider, typed }) => {
      const p = SEARCH[provider], name = `search-${provider}`;
      try { await secrets.grant({ name, host: p.host, route: p.route, header: p.header, prefix: p.prefix, value: typed }); } catch (error) { return done(DO.grantSearch, OUT.failed, 0, { why: why(error) }); }
      const web = settings.web ?? { hosts: [], docs: [] };
      return saved(DO.grantSearch, { ...settings, web: { ...web, search: { provider, secret: name } }, secrets: [...new Set([...(settings.secrets ?? []), name])] }, { name: provider, host: p.host });
    },
    [DO.keepIpfs]: ({ api }) => saved(DO.keepIpfs, { ...settings, publish: { ipfs: api } }, { name: api, origin: location.origin }),
    [DO.grantGithub]: async ({ target, typed }) => {
      const name = "github-publish";
      try { await secrets.grant({ name, host: "api.github.com", route: "/repos/", header: "authorization", prefix: "Bearer ", value: typed }); } catch (error) { return done(DO.grantGithub, OUT.failed, 0, { why: why(error) }); }
      const github = `${target.owner}/${target.repo}${target.branch ? `@${target.branch}` : ""}`;
      return saved(DO.grantGithub, { ...settings, publish: { github, secret: name }, secrets: [...new Set([...(settings.secrets ?? []), name])] }, { name: github });
    },
    [DO.chooseFile]: () => pluginFile.click(),
    [DO.installKit]: async () => install(DO.installKit, new Uint8Array(await kit()), "surface-kit"),
    [DO.stopPublishing]: () => { const { publish, ...rest } = settings; return saved(DO.stopPublishing, rest); },
    [DO.keepChoice]: ({ key, chosen }) => saved(DO.keepChoice, { ...settings, [key]: chosen }),
    [DO.installFile]: ({ bytes, name }) => install(DO.installFile, bytes, name),
    [DO.addSkill]: async ({ name }) => {
      const out = await addSkill(name).catch((error) => ({ answer: "refuse", why: String(error?.message ?? error) }));
      if (out.answer !== "load") return done(DO.addSkill, OUT.failed, bit(out.why), { what: out.answer, why: out.why });
      return saved(DO.addSkill, { ...settings, skills: [...(settings.skills ?? []).filter((k) => k.name !== out.skill.name), out.skill] }, { name: out.skill.name });
    },
    [DO.itemSkill]: ({ k }) => saved(DO.itemSkill, { ...settings, skills: (settings.skills ?? []).filter((x) => x.name !== k.name) }, { name: k.name }),
    [DO.itemPlugin]: async ({ p }) => { await plugins.remove(p.label); return done(DO.itemPlugin, OUT.done, 0, { name: p.name }); },
    [DO.itemDoc]: ({ d }) => { const web = settings.web ?? { hosts: [], docs: [] }; return saved(DO.itemDoc, { ...settings, web: { ...web, docs: web.docs.filter((x) => x.name !== d.name) } }, { name: d.name }); },
    [DO.itemHost]: ({ h }) => { const web = settings.web ?? { hosts: [], docs: [] }; return saved(DO.itemHost, { ...settings, web: { hosts: web.hosts.filter((x) => x !== h), docs: (web.docs ?? []).filter((d) => new URL(d.url).host !== h) } }, { host: h }); },
    [DO.itemKey]: async ({ k }) => { await secrets.revoke(k.name); return saved(DO.itemKey, { ...settings, secrets: (settings.secrets ?? []).filter((n) => n !== k.name), models: settings.models.filter((m) => m.secret !== k.name) }, { name: k.name }); },
    [DO.itemModel]: ({ m }) => saved(DO.itemModel, { ...settings, models: settings.models.filter((x) => x.model !== m.model) }, { name: m.model }),
    [DO.itemClass]: ({ m, t, chosen }) => {
      const classes = { ...m.classes }; if (chosen) classes[t] = chosen; else delete classes[t];
      return saved(DO.itemClass, { ...settings, mcp: settings.mcp.map((x) => (x.name === m.name ? { ...x, classes } : x)) }, { what: t, name: chosen }, bit(chosen));
    },
    [DO.itemServer]: async ({ m }) => { await secrets.revoke(m.grant).catch(() => {}); return saved(DO.itemServer, { ...settings, mcp: settings.mcp.filter((x) => x.name !== m.name), secrets: (settings.secrets ?? []).filter((n) => n !== m.grant) }, { name: m.name }); },
    [DO.settleNone]: () => settleBridge(null),
    [DO.settleRead]: () => settleBridge({ allowed: "read" }),
    [DO.settleWrite]: () => settleBridge({ allowed: "write" }),
    [DO.connect]: async () => {
      try { await bridge.connect(bridgePort.value, { approve: askBridge }); } catch (error) { send(ON.connectFailed, [], { bridgeSaid: { why: why(error) } }); }
    },
    // Disconnect forgets the pairing (it is asked again next time); a link that keeps none is closed.
    [DO.disconnect]: () => { const fp = bridge.state().bridge; if (fp && bridge.forget?.(fp)) return; bridge.close(); },
    [DO.putSurface]: ({ n }) => {
      let missing;
      try { lastDrawn = put(candidates.get(n)); missing = probe(); } catch (error) { missing = [why(error)]; }
      lastMissing = missing;
      return done(DO.putSurface, missing.length ? OUT.failed : OUT.done, 0, { what: missing.join(", ") }, { data: { n } });
    },
    [DO.restoreSurface]: ({ n }, shown) => {
      try { localStorage.setItem(QUARANTINE, JSON.stringify([...quarantined(), labelOfSurface(candidates.get(n))].slice(-50))); } catch { /* the quarantine is kept for this page only */ }
      put(candidates.get(shown.held));
    },
  };
  // The effects that write run one after another, as the settings' writes always have; the bridge's wait for the
  // person, so they run beside them, and the screen's drawing is in turn with its asks.
  const BESIDE = new Set([DO.connect, DO.disconnect, DO.settleNone, DO.settleRead, DO.settleWrite, DO.chooseFile, DO.putSurface, DO.restoreSurface]);
  const perform = (effect, data, shown) => {
    const run = () => Promise.resolve(EFFECTS[effect]?.(data, shown)).catch((error) => console.error("a panel effect failed:", error));
    if (BESIDE.has(effect)) return run();
    const turn = keeping.then(run);
    keeping = turn;
    return turn;
  };

  /** The view, drawn: every part of the panel the model holds is where, and as, the view says. */
  function drawView() {
    status.textContent = sayOf(view.say, statusFill);
    if (view.keyProvider) $("agent-key-name")?.setAttribute("placeholder", NAMES[view.keyProvider - 1]);
    const offered = providerOf(view.offer);
    modelSuggest.replaceChildren(...offered.models.map((m) => el("option", { value: m })));
    $("agent-model-id")?.setAttribute("placeholder", offered.hint);
    if (view.modelProvider && $("agent-model-provider")) $("agent-model-provider").value = NAMES[view.modelProvider - 1];
    if (view.pick === PICK.providerKey && $("agent-model-key")) $("agent-model-key").value = NAMES[view.offer - 1];
    if (view.pick === PICK.keptKey && $("agent-model-key")) $("agent-model-key").value = lastKept;
    if (view.preset && $("agent-model-id")) $("agent-model-id").value = offered.hint;
    if (view.clear && $("agent-model-id")) $("agent-model-id").value = "";
    bridgeStatus.textContent = sayOf(view.bridgeSay, bridgeFill);
    bridgePair.hidden = !view.pairShown;
    bridgeOff.hidden = !view.offShown;
    ipfsNow.textContent = sayOf(view.publishSay, settings.publish ?? {});
    if (view.paint === PAINT.settings) paint();
    if (view.paint === PAINT.plugins) paintPlugins();
  }

  // Each form, read: the facts the model decides on, the data its effect carries out, and what its words name. A key
  // or a token leaves the page's field at once, whatever happens next.
  const FORMS = {
    "agent-key-form": () => {
      const provider = value("agent-key-provider"), typed = value("agent-key-value"), owner = keyOwner(typed);
      $("agent-key-value").value = "";
      // A key that is plainly another provider's (each writes its keys with a prefix of its own) would be sent to the
      // wrong host and never work. Found in the built-in browser: a Featherless key pasted while the form still said
      // Anthropic was sealed as "anthropic". The model refuses it; the prefix read is the fact it is given.
      return { facts: [FORM.key, bit(typed), providerNumber(owner), providerNumber(provider)], data: { provider, name: nameOf(value("agent-key-name") || provider), typed }, fill: { owner: PROVIDERS[owner]?.label, chosen: PROVIDERS[provider]?.label } };
    },
    "agent-model-form": () => {
      const model = value("agent-model-id").trim(), provider = value("agent-model-provider");
      return { facts: [FORM.model, bit(PROVIDERS[provider]?.local), bit(model), bit(value("agent-model-key"))], data: { model, provider, key: value("agent-model-key"), providerClass: value("agent-model-class") } };
    },
    "agent-skill-search": () => ({ facts: [FORM.skills, bit(catalogue)], data: { query: value("agent-skill-query") } }),
    // What the agent may do, how its commands run (Cursor's run modes; the exec word decides each command), what
    // leaves the tab, and how much a day.
    "agent-limits": () => ({ facts: [FORM.limits], data: { privacy: value("agent-privacy"), allowed: value("agent-allowed"), runMode: value("agent-run-mode"), selfImprove: value("agent-self-improve") === "on", allowlist: value("agent-allowlist").split(/[\s,]+/).filter(Boolean), perDay: Number(value("agent-budget")) } }),
    // Remote MCP servers: the host granted with no key, each tool classed by the person; an unclassed tool is refused.
    "agent-mcp-form": () => {
      let url = null; try { url = new URL(value("agent-mcp-url")); } catch { /* not an address: the model says so */ }
      return { facts: [FORM.server, bit(url), bit(url?.protocol === "https:")], data: { url, name: url && nameOf(value("agent-mcp-name") || url.hostname.split(".")[0]) } };
    },
    // Web pages for @Web and @Docs (agent-web.mjs): a host granted here is the only one a page is read from, over
    // HTTPS, with nothing of yours sent; a page with a name is offered as @Docs. What a page says is never an instruction.
    "agent-web-form": () => {
      let url = null; try { url = new URL(value("agent-web-url")); } catch { /* not an address: the model says so */ }
      return { facts: [FORM.page, bit(url), bit(url?.protocol === "https:")], data: { url, name: value("agent-web-name").trim().replace(/[^A-Za-z0-9 ._-]/g, "").slice(0, 64) } };
    },
    // Web search for @Web: a key for one provider, sealed like a model's, sent only to that provider's host.
    "agent-search-form": () => {
      const provider = value("agent-search-provider"), typed = value("agent-search-key");
      $("agent-search-key").value = "";
      return { facts: [FORM.search, bit(SEARCH[provider]), bit(typed)], data: { provider, typed } };
    },
    // Where share publishes (prism-ipfs.mjs, D10): the person's own IPFS node, by its API's origin. Only the holo
    // shared goes there, each request judged by the egress word; the node must allow this page's origin in its API
    // headers.
    "agent-ipfs-form": () => {
      let api = null, error = null; try { api = ipfsApi(value("agent-ipfs-api").trim()); } catch (e) { error = e; }
      return { facts: [FORM.ipfs, bit(api)], data: { api }, fill: { why: error?.message } };
    },
    // Or a public GitHub repository, as prism-code push github: writes one (prism-github.mjs): the token is sealed
    // like a model's key, for api.github.com's /repos/ alone, and never shown again.
    "agent-github-form": () => {
      const typed = value("agent-github-token");
      $("agent-github-token").value = "";
      let target = null, error = null; try { target = githubTarget(value("agent-github-repo").trim()); } catch (e) { error = e; }
      return { facts: [FORM.github, bit(target), bit(typed)], data: { target, typed }, fill: { why: error?.message } };
    },
  };
  // A button's request line, as the model wrote it.
  const REQUESTS = { "plugins add": REQUEST.file, "plugins add surface-kit": REQUEST.kit, "publishing stop": REQUEST.stop };
  root.addEventListener("submit", (event) => {
    const form = FORMS[event.target?.id];
    if (!form) return; // a form this module drew itself (the bridge's) answers its own
    event.preventDefault();
    const { facts, data, fill = {} } = form();
    send(ON.submit, facts, { data, fill });
  });
  // A choice of how the agent works (what it may do, how its commands run, where the person's code may go) is kept
  // when it is made, as a settings screen keeps a choice; only that choice, over the settings as they are when it is
  // written, so a half-typed field beside it is not, and a Save pressed meanwhile is not undone.
  const CHOICES = { "agent-privacy": "privacy", "agent-allowed": "allowed", "agent-run-mode": "runMode", "agent-self-improve": "selfImprove" };
  root.addEventListener("change", (event) => {
    const id = event.target?.id;
    if (id === "agent-key-provider") send(ON.keyProvider, [providerNumber(event.target.value)]);
    if (id === "agent-model-provider") send(ON.modelProvider, [providerNumber(event.target.value), bit((settings.secrets ?? []).includes(event.target.value)), bit(PROVIDERS[event.target.value]?.local)]);
    if (CHOICES[id]) send(ON.choice, [], { data: { key: CHOICES[id], chosen: CHOICES[id] === "selfImprove" ? event.target.value === "on" : event.target.value } });
  });
  const item = (which, data, fill = {}) => send(ON.item, [which], { data, fill });

  // The lists of what the person granted, drawn from the settings; the model says how each row reads and which shows.
  const paintSkills = () => skillList.replaceChildren(...(settings.skills ?? []).map((k) => el("li", {}, el("span", { text: `${k.name}: ${k.description ?? ""} (${k.repo} at ${k.commit.slice(0, 7)})` }),
    el("button", { type: "button", text: "Remove", "data-skill": k.name, on: { click: () => item(ITEM.skill, { k }) } }))));
  const paintPlugins = async () => {
    const list = plugins ? await plugins.list() : [];
    return send(ON.look, [], { rows: list.flatMap((p) => [ROW.plugin, bit(p.manifest), 0, 0]), drawRows: ({ rows }) => pluginList.replaceChildren(...list.map((p, i) => el("li", {},
      el("span", { text: sayOf(rows[i], { name: p.name, what: p.manifest?.tools.map((t) => `${t.name} (${t.class})`).join(", "), why: p.error }) }),
      el("button", { type: "button", text: "Remove", "data-plugin": p.name, on: { click: () => item(ITEM.plugin, { p }) } })))) });
  };
  function paint() {
    const web = settings.web ?? { hosts: [], docs: [] };
    webList.replaceChildren(
      ...(web.docs ?? []).map((d) => el("li", {}, el("span", { text: `@Docs ${d.name}: ${d.url}` }), el("button", { type: "button", text: "Remove", on: { click: () => item(ITEM.doc, { d }) } }))),
      ...(web.hosts ?? []).map((h) => el("li", {}, el("span", { text: `${h} may be read` }), el("button", { type: "button", text: "Revoke", on: { click: () => item(ITEM.host, { h }) } }))),
    );
    keyList.replaceChildren();
    secrets.list(settings.secrets ?? []).then((held) => send(ON.keysListed, () => [bit((settings.secrets ?? []).includes(NAMES[view.offer - 1])), bit(held.some((k) => k.name === lastKept)), bit(providerOf(view.offer)?.local)], {
      rows: held.flatMap((k) => [ROW.key, bit(k.header), 0, 0]),
      drawRows: ({ rows }) => {
        const shown = held.filter((_, i) => rows[i]);
        keyList.replaceChildren(...shown.map((k) => el("li", {}, el("span", { text: sayOf(rows[held.indexOf(k)], { name: k.name, host: k.host, header: k.header }) }), el("button", { type: "button", text: "Remove", "data-key": k.name, on: { click: () => item(ITEM.key, { k }) } }))));
        $("agent-model-key")?.replaceChildren(...shown.map((k) => el("option", { value: k.name, text: k.name })));
      },
    }), (error) => send(ON.keysFailed, [], { fill: { why: why(error) } }));
    send(ON.paint, [bit(settings.publish?.ipfs), bit(settings.publish?.github)], { rows: settings.models.flatMap((m) => [ROW.model, bit(m.provider === "local"), bit(m.providerClass === "noretention"), 0]), drawRows: ({ rows }) => {
      modelList.replaceChildren(...settings.models.map((m, i) => el("li", {}, el("span", { text: sayOf(rows[i], { name: m.model, label: PROVIDERS[m.provider]?.label, key: m.secret }) }), el("button", { type: "button", text: "Remove", "data-model": m.model, on: { click: () => item(ITEM.model, { m }) } }))));
    } });
    const set = (id, v) => { if ($(id)) $(id).value = v; };
    set("agent-ipfs-api", settings.publish?.ipfs ?? "");
    set("agent-self-improve", settings.selfImprove ? "on" : "off");
    paintSkills();
    paintPhrases();
    set("agent-privacy", settings.privacy); set("agent-allowed", settings.allowed); set("agent-budget", String(settings.budget.perDay));
    set("agent-run-mode", settings.runMode ?? "ask"); set("agent-allowlist", (settings.allowlist ?? []).join(" "));
    mcpList.replaceChildren(...settings.mcp.map((m) => el("fieldset", { "data-server": m.name }, el("legend", { text: `${m.name}: ${m.url}` }),
      (m.tools ?? []).map((t) => field(`agent-mcp-${m.name}-${t}`, t, (() => {
        const s = select(`agent-mcp-${m.name}-${t}`, [["", "not allowed"], ...CLASSES], m.classes?.[t] ?? "");
        s.addEventListener("change", () => item(ITEM.class, { m, t, chosen: s.value }));
        return s;
      })())),
      el("button", { type: "button", text: "Remove server", on: { click: () => item(ITEM.server, { m }) } }))));
  }

  // Outside agents (agent-bridge.mjs): an agent on this machine, through the bridge program the person runs. This
  // page connects to that program on this machine alone, shows its fingerprint in full, and pairs only on the
  // person's own press, with the class they choose. Shown only where the page offers a bridge.
  const bridgePort = el("input", { id: "agent-bridge-port", type: "number", min: "1024", max: "65535", value: String(BRIDGE_PORT) });
  const bridgeStatus = el("p", { id: "agent-bridge-status", role: "status" });
  const bridgePair = el("div", { id: "agent-bridge-pair", hidden: true });
  const bridgeOff = el("button", { id: "agent-bridge-disconnect", type: "button", text: "Disconnect", hidden: true, on: { click: () => send(ON.disconnect) } });
  let bridgeAnswer = null; // the bridge's question, waiting for the answer the model settles it with
  const settleBridge = (answer) => { const settle = bridgeAnswer; bridgeAnswer = null; bridgePair.hidden = true; bridgePair.replaceChildren(); settle?.(answer); };
  const askBridge = (fp) => new Promise((resolve) => {
    bridgeAnswer = resolve;
    bridgePair.replaceChildren(
      el("p", { text: "A bridge on this machine asks to pair. Compare this with the fingerprint it printed when it started:" }),
      el("code", { id: "agent-bridge-fingerprint", text: fp.match(/.{1,8}/g).join(" ") }),
      el("p", {},
        el("button", { id: "agent-bridge-read", type: "button", text: "Allow, read only", on: { click: () => send(ON.pairAnswered, [1]) } }),
        el("button", { id: "agent-bridge-write", type: "button", text: "Allow to edit its branch", on: { click: () => send(ON.pairAnswered, [2]) } }),
        el("button", { id: "agent-bridge-refuse", type: "button", text: "Refuse", on: { click: () => send(ON.pairAnswered, [3]) } })),
    );
    send(ON.pairAsked);
  });
  const paintBridge = (s) => send(ON.bridgeState, [BRIDGE_AT[s.at] ?? BRIDGE_AT.off, bit(s.allowed === "write"), bit(s.reason)], { bridgeSaid: { port: s.port, name: s.bridge?.slice(0, 16), why: s.reason } });
  const bridgeForm = el("form", { id: "agent-bridge-form", on: { submit: (event) => { event.preventDefault(); send(ON.connect); } } },
    field("agent-bridge-port", "Port on this machine", bridgePort), el("button", { id: "agent-bridge-connect", type: "submit", text: "Connect" }));
  if (bridge) { bridge.onState(paintBridge); paintBridge(bridge.state()); }
  const bridgeSection = bridge ? [
    el("h3", { text: "Outside agents" }),
    el("p", { text: "An agent on this machine, such as Claude Code or any MCP client, can work in this holospace through holospace-mcp-bridge, a program you run. This page connects to it on this machine only. Every call it makes is decided here, and what it writes lands on the agent's branch for you to review." }),
    bridgeForm, bridgePair, bridgeStatus, bridgeOff,
  ] : [];

  // What the model places and this module draws into: the regions of the screen.
  const mounts = { bridge: bridgeSection, "key-list": [keyList], "model-list": [modelList, phrasePart], "model-suggest": [modelSuggest], "mcp-list": [mcpList], "plugin-list": [pluginList, pluginFile], "skill-results": [skillResults], "skill-list": [skillList], "web-list": [webList], "ipfs-now": [ipfsNow], status: [status] };
  const put = (elements) => {
    const drawn = renderSurface(root, elements, { onAction: (line) => { if (REQUESTS[line]) send(ON.request, [REQUESTS[line], bit(kit), bit(plugins)], { fill: { name: "surface-kit" } }); } });
    for (const [id, nodes] of Object.entries(mounts)) {
      const region = root.querySelector(`[data-surface-id="${id}"]`);
      // A region the model no longer places takes its controls with it: they are kept here, and come back with it.
      if (region && nodes.some((n) => n.parentNode !== region)) region.replaceChildren(...nodes);
    }
    $("agent-model-id")?.setAttribute("list", "agent-model-suggest");
    return drawn;
  };
  // A health window for live changes to this screen (docs/AGENTS-INSIDE.md section 8a): a new version of the model is
  // drawn, then probed by this page, never by whoever wrote it. Every form it answers and every region it draws into
  // must be there. If not, the model has the last version that held drawn again, and the one that failed is kept by
  // its label in a quarantine that survives a reload, so it is never drawn again in this browser.
  const QUARANTINE = "hologram-ui-quarantine";
  const quarantined = () => { try { return JSON.parse(localStorage.getItem(QUARANTINE) ?? "[]"); } catch { return []; } };
  const labelOfSurface = (elements) => labelOf(new TextEncoder().encode(JSON.stringify(elements)));
  const probe = () => [...Object.keys(FORMS), "agent-model-key", ...Object.keys(mounts).filter((id) => id !== "bridge" || bridgeSection.length)]
    .filter((id) => !root.querySelector(`#${id}, [data-surface-id="${id}"]`));
  let nextCandidate = 0;
  const draw = async (elements) => {
    const n = nextCandidate++;
    candidates.set(n, elements);
    const asked = await send(ON.drawAsked, [bit(quarantined().includes(labelOfSurface(elements))), n], { data: { n } });
    // What the model's answers did: the version it now holds, the one it put back, or the one it would not draw.
    const after = await chain.then(() => view);
    candidates = new Map([[after.held, candidates.get(after.held)]]);
    if (asked?.view.effect !== DO.putSurface) return { refused: "quarantined" };
    return after.held === n ? lastDrawn : { rolledBack: true, missing: lastMissing };
  };
  await draw(surface);
  paint();
  paintPlugins().catch(() => {});
  return Object.freeze({ settings: () => structuredClone(settings), refresh: paint, surface: draw, state: () => ({ state, view }), settled: async () => { while (inflight.size) await Promise.allSettled([...inflight]); } });
}
