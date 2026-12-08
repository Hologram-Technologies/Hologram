// The AI settings panel (shell/agent-panel.mjs) as a projection of its model, ui/app/src/AgentPanel.lex.tex (UI-06,
// UI-07): the words and codes the panel carries are the model's (ui-surfaces.mjs, written by ui-sync.mjs), every
// answer comes from the ui kernel's panel word (the model's step and view, run by the pinned holo), and the screen
// agent-panel.mjs draws is the model's view of the state it holds, which a host keeping a piece of the panel's state
// of its own is caught failing.
import assert from "node:assert/strict";
import { readFile, writeFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { PANEL_CODES, PANEL_SAYS } from "../ui-surfaces.mjs";
import { readAgentPanel } from "../agent-panel-read.mjs";
import { openPanel } from "../desk-kernel.mjs";
import { PROVIDERS, agentPanel, readPanelAnswer, sayOf } from "../agent-panel.mjs";

const shell = new URL("../", import.meta.url);
const model = await readFile(new URL("../ui/app/src/AgentPanel.lex.tex", shell), "utf8");
const ask = openPanel({ bytes: async (path) => new Uint8Array(await readFile(new URL(path, shell))) });
const { on: ON, form: FORM, do: DO, outcome: OUT, bridge: AT, pick: PICK } = PANEL_CODES;
const NAMES = Object.keys(PROVIDERS);
const event = (kind, a = 0, b = 0, c = 0, d = 0) => [kind, a, b, c, d].join(" ");
const answer = async (lines) => {
  let state = "", last = null;
  for (const line of lines) { last = readPanelAnswer(await ask(state ? `${line} ${state}` : line)); state = last.state; }
  return last;
};
const say = (n) => PANEL_SAYS[n - 1];
const sayCode = (text) => PANEL_SAYS.indexOf(text) + 1;

test("the words and codes agent-panel.mjs carries are the model's", () => {
  const read = readAgentPanel(model);
  assert.deepEqual([...PANEL_SAYS], read.says);
  assert.deepEqual(JSON.parse(JSON.stringify(PANEL_CODES)), read.codes);
  // Providers are numbered by their place in PROVIDERS, from 1; the model's offer falls back to the first.
  assert.equal(NAMES[0], "anthropic");
});

test("the panel word answers what the model's theorems state", async () => {
  // no_key_typed_is_never_kept, a_key_of_another_provider_is_never_kept, a_key_of_its_own_provider_is_sealed
  const none = await answer([event(ON.submit, FORM.key, 0, 0, 1)]);
  assert.deepEqual([say(none.view.say), none.view.effect], ["Not kept: no key was typed.", 0]);
  const other = await answer([event(ON.submit, FORM.key, 1, 4, 1)]);
  assert.match(say(other.view.say), /^Not kept: that looks like a \{owner\} key/);
  assert.equal(other.view.effect, 0);
  assert.equal((await answer([event(ON.submit, FORM.key, 1, 4, 4)])).view.effect, DO.grantKey);
  // a_server_without_https_is_never_added
  const http = await answer([event(ON.submit, FORM.server, 1, 0)]);
  assert.deepEqual([say(http.view.say), http.view.effect], ["Not added: a remote server is reached only over HTTPS.", 0]);
  // a_kept_key_turns_the_model_form_to_it
  const kept = await answer([event(ON.done, DO.grantKey, OUT.done, 4), event(ON.keysListed, 1, 1, 0)]);
  assert.deepEqual([kept.view.pick, kept.view.modelProvider, kept.view.offer], [PICK.keptKey, 4, 4]);
  // a_bridge_that_stops_pairing_withdraws_the_question
  const withdrawn = await answer([event(ON.bridgeState, AT.pairing), event(ON.pairAsked), event(ON.bridgeState, AT.off)]);
  assert.deepEqual([withdrawn.view.effect, withdrawn.view.pairShown, say(withdrawn.view.bridgeSay)], [DO.settleNone, false, "Not connected."]);
  // a_screen_change_that_did_not_hold_is_put_back, a_quarantined_screen_is_never_drawn
  const back = await answer([event(ON.drawAsked, 0, 2), event(ON.done, DO.putSurface, OUT.failed)]);
  assert.deepEqual([back.view.effect, back.view.held], [DO.restoreSurface, 0]);
  assert.equal((await answer([event(ON.drawAsked, 1, 3)])).view.effect, 0);
  // Rows: each row's word, after the state.
  const { state: first } = await answer([event(ON.drawAsked)]);
  const rows = readPanelAnswer(await ask(`${event(ON.look)} ${first} 1 0 0 0 1 1 0 0 2 0 1 0 3 1 1 1 3 1 1 0 4 0 0 0`));
  assert.deepEqual(rows.rows, [0, sayCode("{name}: {host} ({header})"), sayCode("{name} ({label}, key {key}, keeps nothing)"), 0, 1, sayCode("{name}: {why}")]);
  assert.match(await ask("1 2"), /^refused: ask panel with its numbers$/);
});

test("an ask is fast enough for a click or a keystroke", async () => {
  // Each ask a distinct request (the state's last field varies), so none is answered from the kernel's memo.
  const { state } = await answer([event(ON.drawAsked)]);
  const numbers = state.split(" ");
  const times = [];
  for (let i = 0; i < 200; i++) {
    const t = performance.now();
    numbers[16] = String(1000 + i); // trying: any number, so each request is new
    await ask(`${event(ON.submit, FORM.server, 1, 0)} ${numbers.join(" ")} 1 1 0 0`);
    times.push(performance.now() - t);
  }
  times.sort((a, b) => a - b);
  const at = (q) => times[Math.floor(q * (times.length - 1))];
  console.log(`panel ask, one row, uncached: median ${at(0.5).toFixed(2)} ms, p95 ${at(0.95).toFixed(2)} ms, max ${at(1).toFixed(2)} ms`);
  assert.ok(at(0.5) < 50);
});

// A page with nothing but what agent-panel.mjs and the surface renderer touch.
function fakePage() {
  const doc = { activeElement: null };
  class Text { constructor(data) { this.data = data; this.nodeType = 3; this.parentNode = null; } get nextSibling() { return sibling(this, 1); } get textContent() { return this.data; } remove() { detach(this); } }
  const detach = (n) => { if (n.parentNode) { n.parentNode.childNodes.splice(n.parentNode.childNodes.indexOf(n), 1); n.parentNode = null; } };
  const sibling = (n, by) => (n.parentNode ? n.parentNode.childNodes[n.parentNode.childNodes.indexOf(n) + by] ?? null : null);
  class Element {
    constructor(tag) { Object.assign(this, { tagName: tag.toUpperCase(), ownerDocument: doc, childNodes: [], parentNode: null, attrs: new Map(), listeners: {}, hidden: false, spellcheck: true, files: null, _value: undefined }); }
    get id() { return this.attrs.get("id") ?? ""; } set id(v) { this.attrs.set("id", String(v)); }
    get value() { if (this._value !== undefined) return this._value; if (this.tagName === "SELECT") return this.all().find((n) => n.tagName === "OPTION")?.value ?? ""; return ""; }
    set value(v) { this._value = String(v); }
    get firstChild() { return this.childNodes[0] ?? null; } get nextSibling() { return sibling(this, 1); }
    get isConnected() { return true; }
    get textContent() { return this.childNodes.map((c) => c.textContent).join(""); }
    set textContent(v) { this.replaceChildren(new Text(String(v))); }
    setAttribute(k, v) { this.attrs.set(k, String(v)); } getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; } removeAttribute(k) { this.attrs.delete(k); } hasAttribute(k) { return this.attrs.has(k); }
    addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn); }
    fire(type, init = {}) { const e = { target: this, preventDefault() {}, ...init }; for (const fn of this.listeners[type] ?? []) fn(e); }
    click() { this.fire("click"); }
    appendChild(n) { detach(n); n.parentNode = this; this.childNodes.push(n); return n; }
    append(...ns) { for (const n of ns) this.appendChild(typeof n === "string" ? new Text(n) : n); }
    insertBefore(n, ref) { detach(n); n.parentNode = this; const at = ref ? this.childNodes.indexOf(ref) : -1; this.childNodes.splice(at < 0 ? this.childNodes.length : at, 0, n); return n; }
    replaceChildren(...ns) { for (const c of [...this.childNodes]) detach(c); this.append(...ns); }
    remove() { detach(this); }
    contains(n) { for (let p = n; p; p = p.parentNode) if (p === this) return true; return false; }
    all() { return this.childNodes.filter((c) => c instanceof Element).flatMap((c) => [c, ...c.all()]); }
    querySelector(selectors) {
      const tests = selectors.split(",").map((s) => s.trim()).map((s) => s.startsWith("#") ? (n) => n.id === s.slice(1) : (n) => n.getAttribute("data-surface-id") === /"(.*)"/.exec(s)[1]);
      return this.all().find((n) => tests.some((t) => t(n))) ?? null;
    }
  }
  Object.assign(doc, { createElement: (tag) => new Element(tag), createTextNode: (data) => new Text(data) });
  const kept = new Map();
  Object.assign(globalThis, { document: doc, localStorage: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) }, location: { origin: "http://127.0.0.1" } });
  return { root: doc.createElement("div") };
}

/** A store, a secret worker and a bridge, in memory: what the panel's effects reach. */
function world() {
  const blobs = new Map(), tags = new Map(), held = new Map();
  let n = 0;
  const store = { putBlob: async (bytes) => { const label = `blake3:${String(++n).padStart(64, "0")}`; blobs.set(label, bytes); return { label }; }, setTag: async (r, t, l) => tags.set(`${r}/${t}`, l), getTag: async (r, t) => tags.get(`${r}/${t}`) ?? null, getBlob: async (l) => blobs.get(l) };
  const secrets = { grant: async (g) => held.set(g.name, { name: g.name, host: g.host, header: g.header }), grantHost: async (g) => held.set(g.name, { name: g.name, host: g.host }), list: async (names) => names.filter((x) => held.has(x)).map((x) => held.get(x)), revoke: async (x) => held.delete(x) };
  const heard = new Set();
  let at = { at: "off" };
  const bridge = { state: () => at, onState: (fn) => heard.add(fn), connect: async () => {}, close: () => {}, set: (s) => { at = s; for (const fn of heard) fn(s); } };
  return { store, secrets, bridge };
}

/** The screen equals view(state): every part of the panel the model holds is drawn where, and as, its view says. */
async function screenIsTheView(start) {
  const { root } = fakePage();
  const { store, secrets, bridge } = world();
  const panel = await start({ root, secrets, store, space: `blake3:${"cd".repeat(32)}`, bridge, ask });
  const $ = (id) => root.querySelector(`#${id}`);
  const submit = (id) => root.fire("submit", { target: $(id) });
  const change = (id, value) => { $(id).value = value; root.fire("change", { target: $(id) }); };
  // A Featherless key pasted while the form says Anthropic: refused. Then keyed for Featherless: kept, and the model
  // form turns to it. A server over plain HTTP: refused. The bridge connecting.
  $("agent-key-value").value = "rc_0123456789abcdef0123";
  submit("agent-key-form");
  await panel.settled();
  change("agent-key-provider", "featherless");
  $("agent-key-value").value = "rc_0123456789abcdef0123";
  submit("agent-key-form");
  await panel.settled();
  bridge.set({ at: "connecting", port: 7337 });
  $("agent-mcp-url").value = "http://mcp.example.com/mcp";
  submit("agent-mcp-form");
  await panel.settled();
  await new Promise((done) => setTimeout(done, 20));
  await panel.settled();
  const { state } = panel.state();
  // The model's view of the state the host holds: the panel word with a look (kind 0 asks nothing).
  const { view } = readPanelAnswer(await ask(`${event(ON.look)} ${state}`));
  const shape = (n) => new RegExp(`^${say(n).replace(/[.*+?^$()|[\]\\]/g, "\\$&").replace(/\{\w+\}/g, ".*")}$`);
  const screen = {
    status: shape(view.say).test($("agent-status").textContent),
    bridgeSays: shape(view.bridgeSay).test($("agent-bridge-status").textContent),
    pairShown: !$("agent-bridge-pair").hidden,
    offShown: !$("agent-bridge-disconnect").hidden,
    keyPlaceholder: $("agent-key-name").getAttribute("placeholder"),
    modelProvider: $("agent-model-provider").value,
    suggested: $("agent-model-suggest").childNodes.map((o) => o.value),
    publishes: shape(view.publishSay).test($("agent-ipfs-now").textContent),
  };
  const wanted = { status: true, bridgeSays: true, pairShown: view.pairShown, offShown: view.offShown, keyPlaceholder: NAMES[view.keyProvider - 1], modelProvider: NAMES[view.modelProvider - 1], suggested: PROVIDERS[NAMES[view.offer - 1]].models, publishes: true };
  assert.deepEqual(screen, wanted, "the screen is not the model's view of the state the host holds");
  // What those steps left: Featherless keyed and offered, the HTTP server refused, the bridge connecting.
  assert.equal($("agent-status").textContent, "Not added: a remote server is reached only over HTTPS.");
  assert.deepEqual([view.modelProvider, panel.settings().secrets], [4, ["featherless"]]);
  assert.equal($("agent-bridge-status").textContent, "Connecting to this machine's port 7337…");
}

test("the screen agent-panel.mjs draws is view(state)", () => screenIsTheView(agentPanel));

test("a host that keeps its own disconnect button is caught: its screen is not view(state)", async () => {
  // The planted defect: agent-panel.mjs with one piece of the panel's state outside the model, whether the bridge is
  // paired, kept by the host and deciding whether Disconnect shows.
  const source = await readFile(new URL("agent-panel.mjs", shell), "utf8");
  const drawOff = "bridgeOff.hidden = !view.offShown;";
  const heard = "const paintBridge = (s) => send(";
  assert.ok(source.includes(drawOff) && source.includes(heard), "agent-panel.mjs draws the model's Disconnect");
  const planted = source.replace(drawOff, "bridgeOff.hidden = !ownPaired;").replace(heard, "let ownPaired = false;\n  const paintBridge = (s) => (ownPaired = s.at === \"paired\", 0) || send(")
    .replace(/from "\.\/([^"]+)"/g, (_, file) => `from ${JSON.stringify(new URL(file, shell).href)}`);
  const dir = await mkdtemp(join(tmpdir(), "planted-panel-"));
  try {
    await writeFile(join(dir, "agent-panel.mjs"), planted);
    const { agentPanel: plantedPanel } = await import(pathToFileURL(join(dir, "agent-panel.mjs")).href);
    const caught = await screenIsTheView(plantedPanel).then(() => null, (error) => error);
    assert.match(String(caught?.message), /the screen is not the model.s view/);
    console.log(`planted: ${caught.message.split("\n").filter((l) => /offShown/.test(l)).map((l) => l.trim()).join(" ")}`);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("the status line says the model's words, filled from what the event carried", () => {
  assert.equal(sayOf(sayCode("Kept sealed as {name}, for {host} only. It is never shown again."), { name: "featherless", host: "api.featherless.ai" }), "Kept sealed as featherless, for api.featherless.ai only. It is never shown again.");
  assert.equal(sayOf(0), "");
});
