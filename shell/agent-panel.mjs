// The person's AI settings in the shell's own page (docs/CURSOR-PARITY.md 1.2, 1.11, 1.12; D7, D9): the one place a
// key is given, a model granted, a budget set and a remote MCP server's tools classed.
//
// It runs on the shell's page, never in Prism IDE or an app's View (other origins, D9). A key typed here goes straight
// to the secret worker (agent-secrets.mjs), sealed there; the field is cleared at once, and no key is ever shown
// again or read back. What the panel keeps is the settings (agent-grants.mjs): model grants, privacy class, the
// agent's effect class, the daily budget, MCP servers and their tools' classes, and the names of the vault's grants.
// Every element is made with createElement and textContent: no markup is written, so Trusted Types have nothing to
// check here. Nothing here decides: the agent kernel decides each call made with these settings.
import { SETTINGS_SCHEMA, readSettings, writeSettings } from "./agent-grants.mjs";
import { SEARCH } from "./agent-search.mjs";
import { remoteMcp } from "./agent-mcp-client.mjs";
import { ipfsApi } from "./prism-ipfs.mjs";
import { githubTarget } from "./prism-github.mjs";
import { BRIDGE_PORT } from "./agent-bridge.mjs";
import { renderSurface } from "./surface-render.mjs";
import { SURFACES } from "./ui-surfaces.mjs";
export { secrets as secretsOf } from "./agent-secrets.mjs";
export { bridgeLink } from "./agent-bridge.mjs";

/**
 * Where each provider's key goes (its host, header and prefix), and the models offered as the person types one (any
 * other name may still be typed). Featherless's are those its /v1/models listed on 2026-12-04 with tool use and at
 * least 32K tokens of context, the ones an agent loop can drive (docs/AGENTS-INSIDE.md).
 */
export const PROVIDERS = Object.freeze({
  anthropic: { label: "Anthropic", host: "api.anthropic.com", route: "/v1/", header: "x-api-key", prefix: "", models: ["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"] },
  openai: { label: "OpenAI", host: "api.openai.com", route: "/v1/", header: "authorization", prefix: "Bearer ", models: [] },
  gemini: { label: "Google Gemini", host: "generativelanguage.googleapis.com", route: "/v1beta/", header: "x-goog-api-key", prefix: "", models: [] },
  featherless: { label: "Featherless (open models)", host: "api.featherless.ai", route: "/v1/", header: "authorization", prefix: "Bearer ", models: ["zai-org/GLM-5.3", "moonshotai/Kimi-K3", "Qwen/Qwen3-Coder-Next", "MiniMaxAI/MiniMax-M3.1-Flash", "zai-org/GLM-5.3-Flash"] },
});
const CLASSES = [["read", "read only"], ["write", "write the workspace"], ["network", "reach the network"]];
/** Cursor's run modes, by the names the exec word takes (agent-grants.mjs holds the setting to these four). */
const RUN_MODES = [["ask", "only when you say Run"], ["allowlist", "at once when listed below; else ask"], ["auto", "at once while off the network; else ask"], ["everything", "at once, always"]];
export const EMPTY = Object.freeze({ schema: SETTINGS_SCHEMA, models: [], privacy: "private", allowed: "write", budget: { perDay: 200000 }, mcp: [], secrets: [] });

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
 * vault by default). Gives { settings(), refresh() }.
 */
export async function agentPanel({ root, secrets, store, space, connect = (server) => remoteMcp({ vault: secrets, server }), bridge = null, surface = SURFACES.AiSettingsSurface }) {
  let settings = (await readSettings(store, space)) ?? structuredClone(EMPTY);
  const status = el("p", { id: "agent-status", role: "status" });
  const tell = (text) => { status.textContent = text; };
  const save = async (next, said) => {
    try { await writeSettings(store, space, next); settings = next; tell(said); paint(); } catch (error) { tell(`Not saved: ${error?.message ?? error}`); }
  };

  // Keys: given once, sealed in the secret worker, listed by name and host only.
  const keyProvider = select("agent-key-provider", Object.entries(PROVIDERS).map(([k, p]) => [k, p.label]), "anthropic");
  const keyName = el("input", { id: "agent-key-name", type: "text", placeholder: "anthropic", autocomplete: "off", spellcheck: false });
  keyProvider.addEventListener("change", () => { keyName.placeholder = keyProvider.value; });
  const keyValue = el("input", { id: "agent-key-value", type: "password", autocomplete: "off", spellcheck: false });
  const keyForm = el("form", { id: "agent-key-form", on: { submit: async (event) => {
    event.preventDefault();
    const p = PROVIDERS[keyProvider.value];
    const name = nameOf(keyName.value || keyProvider.value);
    const value = keyValue.value;
    keyValue.value = ""; // the key leaves the page's field at once, whatever happens next
    if (!value) return tell("Not kept: no key was typed.");
    try {
      await secrets.grant({ name, host: p.host, route: p.route, header: p.header, prefix: p.prefix, value });
      // The model form turns to the provider just keyed, so its models are offered next.
      modelProvider.value = keyProvider.value; nextKey = name;
      await save({ ...settings, secrets: [...new Set([...(settings.secrets ?? []), name])] }, `Kept sealed as ${name}, for ${p.host} only. It is never shown again.`);
    } catch (error) { tell(`Not kept: ${error?.message ?? error}`); }
  } } }, field("agent-key-provider", "Provider", keyProvider), field("agent-key-name", "Name", keyName), field("agent-key-value", "Key", keyValue), el("button", { type: "submit", text: "Keep sealed" }));
  const keyList = el("ul", { id: "agent-keys" });

  // Models: which may be called, through which key, at which provider class.
  const modelId = el("input", { id: "agent-model-id", type: "text", placeholder: "claude-opus-5-5", autocomplete: "off", spellcheck: false, list: "agent-model-suggest" });
  const modelSuggest = el("datalist", { id: "agent-model-suggest" });
  const modelKey = el("select", { id: "agent-model-key" });
  // Choosing a provider offers its models and picks the key kept under its name, when there is one: as Cursor's
  // model picker, a model is one choice and a click.
  let nextKey = null;
  const offer = () => {
    const p = PROVIDERS[modelProvider.value];
    modelSuggest.replaceChildren(...p.models.map((m) => el("option", { value: m })));
    modelId.placeholder = p.models[0] ?? "model name";
    if ((settings.secrets ?? []).includes(modelProvider.value)) modelKey.value = modelProvider.value;
  };
  const modelProvider = el("select", { id: "agent-model-provider", on: { change: offer } }, Object.entries(PROVIDERS).map(([k, p]) => el("option", { value: k, text: p.label, selected: k === "anthropic" })));
  const modelClass = select("agent-model-class", [["standard", "may keep requests"], ["noretention", "keeps nothing (zero retention agreed)"]], "standard");
  const modelForm = el("form", { id: "agent-model-form", on: { submit: async (event) => {
    event.preventDefault();
    const model = modelId.value.trim();
    if (!model || !modelKey.value) return tell("Not granted: a model needs its name and a key.");
    const others = settings.models.filter((m) => m.model !== model);
    await save({ ...settings, models: [...others, { model, provider: modelProvider.value, secret: modelKey.value, providerClass: modelClass.value }] }, `${model} may be called in this holospace.`);
    modelId.value = "";
  } } }, field("agent-model-provider", "Provider", modelProvider), field("agent-model-id", "Model", modelId), modelSuggest, field("agent-model-key", "Key", modelKey), field("agent-model-class", "Provider keeps", modelClass), el("button", { type: "submit", text: "Grant" }));
  const modelList = el("ul", { id: "agent-models" });

  // What the agent may do, what leaves the tab, and how much a day.
  const privacy = select("agent-privacy", [["open", "open: any granted model"], ["private", "private: only models that keep nothing"], ["local", "local: never leaves this device"]], settings.privacy);
  const allowed = select("agent-allowed", CLASSES, settings.allowed);
  const budget = el("input", { id: "agent-budget", type: "number", min: "0", step: "1000", value: String(settings.budget.perDay) });
  // How an agent's commands run (Cursor's run modes; the exec word decides each command from this): asked every
  // time, at once when its name is on the list, at once while it stays off the network, or everything at once.
  const runMode = select("agent-run-mode", RUN_MODES, settings.runMode ?? "ask");
  const allowlist = el("input", { id: "agent-allowlist", type: "text", placeholder: "check build verify", autocomplete: "off", spellcheck: false, value: (settings.allowlist ?? []).join(" ") });
  const limits = el("form", { id: "agent-limits", on: { submit: async (event) => {
    event.preventDefault();
    const perDay = Number(budget.value);
    const names = allowlist.value.split(/[\s,]+/).filter(Boolean);
    await save({ ...settings, privacy: privacy.value, allowed: allowed.value, runMode: runMode.value, allowlist: names, budget: { perDay: Number.isSafeInteger(perDay) && perDay >= 0 ? perDay : settings.budget.perDay } }, "Saved.");
  } } }, field("agent-allowed", "The agent may", allowed), field("agent-run-mode", "Its commands run", runMode), field("agent-allowlist", "Commands that run at once", allowlist), field("agent-privacy", "Your code", privacy), field("agent-budget", "Tokens a day", budget), el("button", { type: "submit", text: "Save" }));

  // Remote MCP servers: the host granted with no key, each tool classed by the person; an unclassed tool is refused.
  const mcpName = el("input", { id: "agent-mcp-name", type: "text", placeholder: "docs", autocomplete: "off", spellcheck: false });
  const mcpUrl = el("input", { id: "agent-mcp-url", type: "url", placeholder: "https://mcp.example.com/mcp", autocomplete: "off", spellcheck: false });
  const mcpForm = el("form", { id: "agent-mcp-form", on: { submit: async (event) => {
    event.preventDefault();
    let url; try { url = new URL(mcpUrl.value); } catch { return tell("Not added: that is not an address."); }
    if (url.protocol !== "https:") return tell("Not added: a remote server is reached only over HTTPS.");
    const name = nameOf(mcpName.value || url.hostname.split(".")[0]);
    const grant = `mcp-${name}`.slice(0, 63);
    try {
      await secrets.grantHost({ name: grant, host: url.host, route: url.pathname });
      const server = { name, url: url.href, grant, classes: {} };
      const remote = connect(server);
      const count = await remote.connect();
      const tools = remote.tools().map((t) => t.name.slice(`mcp.${name}.`.length));
      await save({ ...settings, mcp: [...settings.mcp.filter((m) => m.name !== name), { ...server, tools }], secrets: [...new Set([...(settings.secrets ?? []), grant])] }, `${name}: ${count} tools found. Give each a class to let the agent use it.`);
    } catch (error) { tell(`Not added: ${error?.message ?? error}`); }
  } } }, field("agent-mcp-name", "Name", mcpName), field("agent-mcp-url", "Server", mcpUrl), el("button", { type: "submit", text: "Add" }));
  const mcpList = el("div", { id: "agent-mcp" });

  // Web pages for @Web and @Docs (agent-web.mjs): a host granted here is the only one a page is read from, over HTTPS,
  // with nothing of yours sent; a page with a name is offered as @Docs. What a page says is never an instruction.
  const webName = el("input", { id: "agent-web-name", type: "text", placeholder: "React docs (optional)", autocomplete: "off", spellcheck: false });
  const webUrl = el("input", { id: "agent-web-url", type: "url", placeholder: "https://react.dev/reference/react", autocomplete: "off", spellcheck: false });
  const webForm = el("form", { id: "agent-web-form", on: { submit: async (event) => {
    event.preventDefault();
    let url; try { url = new URL(webUrl.value); } catch { return tell("Not added: that is not an address."); }
    if (url.protocol !== "https:") return tell("Not added: a page is read only over HTTPS.");
    const web = settings.web ?? { hosts: [], docs: [] };
    const name = webName.value.trim().replace(/[^A-Za-z0-9 ._-]/g, "").slice(0, 64);
    const next = { hosts: [...new Set([...(web.hosts ?? []), url.host])], docs: name ? [...(web.docs ?? []).filter((d) => d.name !== name), { name, url: url.href }] : web.docs ?? [] };
    await save({ ...settings, web: next }, name ? `@Docs ${name}: ${url.host} may be read.` : `${url.host} may be read for @Web.`);
  } } }, field("agent-web-name", "Name", webName), field("agent-web-url", "Page or site", webUrl), el("button", { type: "submit", text: "Grant" }));
  const webList = el("ul", { id: "agent-web" });

  // Web search for @Web: a key for one provider, sealed like a model's, sent only to that provider's host.
  const searchProvider = select("agent-search-provider", [["tavily", "Tavily"], ["exa", "Exa"]], "tavily");
  const searchKey = el("input", { id: "agent-search-key", type: "password", autocomplete: "off", spellcheck: false });
  const searchForm = el("form", { id: "agent-search-form", on: { submit: async (event) => {
    event.preventDefault();
    const provider = searchProvider.value, p = SEARCH[provider], value = searchKey.value;
    searchKey.value = "";
    if (!p || !value) return tell("Not kept: no key was typed.");
    const name = `search-${provider}`;
    try {
      await secrets.grant({ name, host: p.host, route: p.route, header: p.header, prefix: p.prefix, value });
      const web = settings.web ?? { hosts: [], docs: [] };
      await save({ ...settings, web: { ...web, search: { provider, secret: name } }, secrets: [...new Set([...(settings.secrets ?? []), name])] }, `Web search by ${provider}: the key is sealed, for ${p.host} only. What comes back is read as untrusted.`);
    } catch (error) { tell(`Not kept: ${error?.message ?? error}`); }
  } } }, field("agent-search-provider", "Provider", searchProvider), field("agent-search-key", "Key", searchKey), el("button", { type: "submit", text: "Keep sealed" }));

  // Where share publishes (prism-ipfs.mjs, D10): the person's own IPFS node, by its API's origin. Only the holo shared
  // goes there, each request judged by the egress word; the node must allow this page's origin in its API headers.
  const ipfsUrl = el("input", { id: "agent-ipfs-api", type: "url", placeholder: "http://127.0.0.1:5001", autocomplete: "off", spellcheck: false });
  const ipfsNow = el("p", { id: "agent-ipfs-now" });
  const ipfsForm = el("form", { id: "agent-ipfs-form", on: { submit: async (event) => {
    event.preventDefault();
    let api; try { api = ipfsApi(ipfsUrl.value.trim()); } catch (error) { return tell(`Not kept: ${error.message}.`); }
    await save({ ...settings, publish: { ipfs: api } }, `share publishes to the IPFS node at ${api}. Allow ${location.origin} in its API headers (kubo: API.HTTPHeaders.Access-Control-Allow-Origin).`);
  } } }, field("agent-ipfs-api", "IPFS node API", ipfsUrl), el("button", { type: "submit", text: "Use" }),
  el("button", { type: "button", id: "agent-ipfs-clear", text: "Stop publishing", on: { click: () => { const { publish, ...rest } = settings; return save(rest, "share hands the holo over as a file again; nothing is published."); } } }));
  // Or a public GitHub repository, as prism-code push github: writes one (prism-github.mjs): the token is sealed like a
  // model's key, for api.github.com's /repos/ alone, and never shown again.
  const githubRepo = el("input", { id: "agent-github-repo", type: "text", placeholder: "you/apps", autocomplete: "off", spellcheck: false });
  const githubToken = el("input", { id: "agent-github-token", type: "password", autocomplete: "off", spellcheck: false });
  const githubForm = el("form", { id: "agent-github-form", on: { submit: async (event) => {
    event.preventDefault();
    const value = githubToken.value;
    githubToken.value = "";
    let target; try { target = githubTarget(githubRepo.value.trim()); } catch (error) { return tell(`Not kept: ${error.message}.`); }
    if (!value) return tell("Not kept: no token was typed.");
    const name = "github-publish";
    try {
      await secrets.grant({ name, host: "api.github.com", route: "/repos/", header: "authorization", prefix: "Bearer ", value });
      const github = `${target.owner}/${target.repo}${target.branch ? `@${target.branch}` : ""}`;
      await save({ ...settings, publish: { github, secret: name }, secrets: [...new Set([...(settings.secrets ?? []), name])] }, `share publishes to github:${github}; the token is sealed, for api.github.com only.`);
    } catch (error) { tell(`Not kept: ${error?.message ?? error}`); }
  } } }, field("agent-github-repo", "GitHub repository", githubRepo), field("agent-github-token", "Token", githubToken), el("button", { type: "submit", text: "Use" }));

  function paint() {
    const web = settings.web ?? { hosts: [], docs: [] };
    webList.replaceChildren(
      ...(web.docs ?? []).map((d) => el("li", {}, el("span", { text: `@Docs ${d.name}: ${d.url}` }), el("button", { type: "button", text: "Remove", on: { click: () => save({ ...settings, web: { ...web, docs: web.docs.filter((x) => x.name !== d.name) } }, `@Docs ${d.name} removed.`) } }))),
      ...(web.hosts ?? []).map((h) => el("li", {}, el("span", { text: `${h} may be read` }), el("button", { type: "button", text: "Revoke", on: { click: () => save({ ...settings, web: { hosts: web.hosts.filter((x) => x !== h), docs: (web.docs ?? []).filter((d) => new URL(d.url).host !== h) } }, `${h} may no longer be read.`) } }))),
    );
    keyList.replaceChildren();
    const names = settings.secrets ?? [];
    secrets.list(names).then((held) => {
      keyList.replaceChildren(...held.filter((k) => k.header).map((k) => el("li", {}, el("span", { text: `${k.name}: ${k.host} (${k.header})` }), el("button", { type: "button", text: "Remove", "data-key": k.name, on: { click: async () => {
        await secrets.revoke(k.name);
        await save({ ...settings, secrets: names.filter((n) => n !== k.name), models: settings.models.filter((m) => m.secret !== k.name) }, `${k.name} removed, and every model that used it.`);
      } } }))));
      modelKey.replaceChildren(...held.filter((k) => k.header).map((k) => el("option", { value: k.name, text: k.name })));
      offer();
      if (nextKey && held.some((k) => k.name === nextKey)) modelKey.value = nextKey;
      nextKey = null;
    }).catch((error) => tell(`The keys could not be listed: ${error?.message ?? error}`));
    modelList.replaceChildren(...settings.models.map((m) => el("li", {}, el("span", { text: `${m.model} (${PROVIDERS[m.provider]?.label}, key ${m.secret}, ${m.providerClass === "noretention" ? "keeps nothing" : "may keep requests"})` }), el("button", { type: "button", text: "Remove", "data-model": m.model, on: { click: () => save({ ...settings, models: settings.models.filter((x) => x.model !== m.model) }, `${m.model} may no longer be called.`) } }))));
    ipfsUrl.value = settings.publish?.ipfs ?? "";
    ipfsNow.textContent = settings.publish?.ipfs ? `share publishes to the IPFS node at ${settings.publish.ipfs}.` : settings.publish?.github ? `share publishes to github:${settings.publish.github}.` : "share hands the holo over as a file: nowhere to publish is named.";
    privacy.value = settings.privacy; allowed.value = settings.allowed; budget.value = String(settings.budget.perDay);
    runMode.value = settings.runMode ?? "ask"; allowlist.value = (settings.allowlist ?? []).join(" ");
    mcpList.replaceChildren(...settings.mcp.map((m) => el("fieldset", { "data-server": m.name }, el("legend", { text: `${m.name}: ${m.url}` }),
      (m.tools ?? []).map((t) => field(`agent-mcp-${m.name}-${t}`, t, (() => {
        const s = select(`agent-mcp-${m.name}-${t}`, [["", "not allowed"], ...CLASSES], m.classes?.[t] ?? "");
        s.addEventListener("change", () => {
          const classes = { ...m.classes }; if (s.value) classes[t] = s.value; else delete classes[t];
          save({ ...settings, mcp: settings.mcp.map((x) => (x.name === m.name ? { ...x, classes } : x)) }, `${t}: ${s.value || "not allowed"}.`);
        });
        return s;
      })())),
      el("button", { type: "button", text: "Remove server", on: { click: async () => { await secrets.revoke(m.grant).catch(() => {}); save({ ...settings, mcp: settings.mcp.filter((x) => x.name !== m.name), secrets: (settings.secrets ?? []).filter((n) => n !== m.grant) }, `${m.name} removed.`); } } }))));
  }

  // Outside agents (agent-bridge.mjs): an agent on this machine, through the bridge program the person runs. This
  // page connects to that program on this machine alone, shows its fingerprint in full, and pairs only on the
  // person's own press, with the class they choose. Shown only where the page offers a bridge.
  const bridgePort = el("input", { id: "agent-bridge-port", type: "number", min: "1024", max: "65535", value: String(BRIDGE_PORT) });
  const bridgeStatus = el("p", { id: "agent-bridge-status", role: "status" });
  const bridgePair = el("div", { id: "agent-bridge-pair", hidden: true });
  const bridgeOff = el("button", { id: "agent-bridge-disconnect", type: "button", text: "Disconnect", hidden: true, on: { click: () => bridge.close() } });
  let bridgeAnswer = null;
  const answerBridge = (value) => { const settle = bridgeAnswer; bridgeAnswer = null; bridgePair.hidden = true; bridgePair.replaceChildren(); settle?.(value); };
  const askBridge = (fp) => new Promise((resolve) => {
    bridgeAnswer = resolve;
    bridgePair.replaceChildren(
      el("p", { text: "A bridge on this machine asks to pair. Compare this with the fingerprint it printed when it started:" }),
      el("code", { id: "agent-bridge-fingerprint", text: fp.match(/.{1,8}/g).join(" ") }),
      el("p", {},
        el("button", { id: "agent-bridge-read", type: "button", text: "Allow, read only", on: { click: () => answerBridge({ allowed: "read" }) } }),
        el("button", { id: "agent-bridge-write", type: "button", text: "Allow to edit its branch", on: { click: () => answerBridge({ allowed: "write" }) } }),
        el("button", { id: "agent-bridge-refuse", type: "button", text: "Refuse", on: { click: () => answerBridge(null) } })),
    );
    bridgePair.hidden = false;
  });
  const BRIDGE_SAYS = {
    off: () => "Not connected.",
    connecting: (s) => `Connecting to this machine's port ${s.port}…`,
    unreachable: (s) => `Nothing answers on this machine's port ${s.port}. Start holospace-mcp-bridge, then connect.`,
    pairing: () => "Waiting for your answer.",
    paired: (s) => `Paired with ${s.bridge.slice(0, 16)}…: it may ${s.allowed === "write" ? "read, and edit its own branch for you to review" : "read only"}.`,
    refused: (s) => `Not paired${s.reason ? `: ${s.reason}` : ""}.`,
  };
  const paintBridge = (s) => {
    bridgeStatus.textContent = (BRIDGE_SAYS[s.at] ?? BRIDGE_SAYS.off)(s);
    bridgeOff.hidden = !(s.at === "paired" || s.at === "pairing" || s.at === "connecting");
    if (s.at !== "pairing" && bridgeAnswer) answerBridge(null); // the connection went away while the person was asked
  };
  const bridgeForm = el("form", { id: "agent-bridge-form", on: { submit: async (event) => {
    event.preventDefault();
    try { await bridge.connect(bridgePort.value, { approve: askBridge }); }
    catch (error) { if (bridge.state().at === "off" || bridge.state().at === "connecting") bridgeStatus.textContent = `Not connected: ${error?.message ?? error}.`; }
  } } }, field("agent-bridge-port", "Port on this machine", bridgePort), el("button", { id: "agent-bridge-connect", type: "submit", text: "Connect" }));
  if (bridge) { bridge.onState(paintBridge); paintBridge(bridge.state()); }
  const bridgeSection = bridge ? [
    el("h3", { text: "Outside agents" }),
    el("p", { text: "An agent on this machine, such as Claude Code or any MCP client, can work in this holospace through holospace-mcp-bridge, a program you run. This page connects to it on this machine only. Every call it makes is decided here, and what it writes lands on the agent's branch for you to review." }),
    bridgeForm, bridgePair, bridgeStatus, bridgeOff,
  ] : [];

  // The screen itself is Hologram's interface model (ui/app/src/AiSettingsSurface.lex.tex, projected into
  // ui-surfaces.mjs): its words, its sections in Cursor's order (Agents, Models, Customize, as the installed app showed
  // them on 2026-12-03: docs/cursor-parity-sources/cursor-ux.md section 9; Publishing is Holospace's own) and where
  // each live control goes. This module owns only the live controls, mounted into the regions the model places; a
  // change to the model (by hand, or Q's surface.patch) redraws the screen around them with nothing typed lost.
  const mounts = {
    limits: [limits], bridge: bridgeSection, "key-form": [keyForm], "key-list": [keyList], "model-form": [modelForm], "model-list": [modelList],
    "mcp-form": [mcpForm], "mcp-list": [mcpList], "web-form": [webForm], "web-list": [webList], "search-form": [searchForm],
    "ipfs-now": [ipfsNow], "ipfs-form": [ipfsForm], "github-form": [githubForm], status: [status],
  };
  const draw = (elements) => {
    const drawn = renderSurface(root, elements);
    for (const [id, nodes] of Object.entries(mounts)) {
      const region = root.querySelector(`[data-surface-id="${id}"]`);
      // A region the model no longer places takes its controls with it: they are kept here, and come back with it.
      if (region && nodes.some((n) => n.parentNode !== region)) region.replaceChildren(...nodes);
    }
    return drawn;
  };
  draw(surface);
  paint();
  return Object.freeze({ settings: () => structuredClone(settings), refresh: paint, surface: draw });
}
