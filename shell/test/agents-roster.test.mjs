// The agents list and its card (shell/agents-roster.mjs agentsSide) as a projection of the card's model,
// ui/app/src/AgentCard.lex.tex (UI-10, UI-11): the words and codes the card carries are the model's (ui-surfaces.mjs,
// written by ui-sync.mjs), every answer comes from the ui kernel's card word, each act is still the roster word's
// (the agent kernel's, HK-96), and the screen agents-roster.mjs draws is the model's view of the state it holds, which
// a host keeping a piece of the card's state of its own is caught failing.
import assert from "node:assert/strict";
import { readFile, writeFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { CARD_CODES, CARD_SAYS, DESK } from "../ui-surfaces.mjs";
import { readAgentCard } from "../agent-card-read.mjs";
import { openCard } from "../desk-kernel.mjs";
import { agentsSide, deskSay, readCardAnswer } from "../agents-roster.mjs";
import { kernels } from "./helpers.mjs";

const shell = new URL("../", import.meta.url);
const model = await readFile(new URL("../ui/app/src/AgentCard.lex.tex", shell), "utf8");
const ask = openCard({ bytes: async (path) => new Uint8Array(await readFile(new URL(path, shell))) });
const { on: ON, card: CARD, outcome: OUT, refusal: REFUSAL, do: DO, focus: FOCUS } = CARD_CODES;
const answer = async (events) => {
  let state = "", last = null;
  for (const [kind, a = 0, b = 0, c = 0, rows = []] of events) { last = readCardAnswer(await ask(state ? [kind, a, b, c, state, ...rows].join(" ") : [kind, a, b, c].join(" "))); state = last.state; }
  return last;
};
const listed = (open, ...rows) => [ON.listed, open, 0, 0, rows.flat()];

test("the words and codes agents-roster.mjs carries are the model's, and each word is Q's desk's", () => {
  const read = readAgentCard(model);
  assert.deepEqual([...CARD_SAYS], read.says);
  assert.deepEqual(JSON.parse(JSON.stringify(CARD_CODES)), read.codes);
  for (const key of CARD_SAYS.filter((k) => !k.includes("{"))) assert.ok(key in DESK, `${key} is one of Q's desk's words`);
});

test("the card word answers what the model's theorems state", async () => {
  // q_is_current_when_no_agent_is_open
  const list = await answer([[ON.look], listed(0, [0, 1, 0], [5, 1, 1], [6, 0, 0])]);
  assert.deepEqual(list.view.rows.map((r) => [r.n, r.current, r.dot, deskSay(r.markSay), deskSay(r.pinSay)]), [[0, true, false, DESK["agents.primary"], ""], [5, false, true, DESK["agents.unpin"], DESK["agents.unpin"]], [6, false, false, "", DESK["agents.pin"]]]);
  // a_second_press_while_the_card_works_asks_nothing
  const working = await answer([[ON.look], [ON.create], [ON.submit]]);
  assert.deepEqual([working.view.effect, working.view.busy, deskSay(working.view.statusSay, { name: "x" })], [DO.act, 1, DESK["agents.making"].replace("{name}", "x")]);
  assert.equal((await answer([[ON.look], [ON.create], [ON.submit], [ON.submit]])).view.effect, 0);
  // a_name_lexlean_refuses_is_said_and_the_card_stays_open
  const refused = await answer([[ON.look], [ON.create], [ON.submit], [ON.done, OUT.refused, REFUSAL.unchecked]]);
  assert.deepEqual([refused.view.card, refused.view.refused, refused.view.busy, deskSay(refused.view.note, { name: "bad" })], [CARD.new, true, 0, DESK["agents.unchecked"].replace("{name}", "bad")]);
  // deleting_the_open_agent_goes_home; q_is_never_renamed_or_deleted
  assert.equal((await answer([[ON.look], listed(5, [0, 1, 0], [5, 0, 0]), [ON.remove, 5], [ON.submit], [ON.done, OUT.allow, 0, 1]])).view.effect, DO.goHome);
  assert.equal((await answer([[ON.look], listed(0, [0, 1, 0]), [ON.rename, 0]])).view.card, CARD.none);
  // details_offer_write_only_when_q_holds_it
  const details = await answer([[ON.look], listed(0, [0, 1, 0], [5, 0, 0]), [ON.details, 5]]);
  assert.deepEqual([details.view.effect, details.view.effectOf], [DO.read, 5]);
  const read = await answer([[ON.look], listed(0, [0, 1, 0], [5, 0, 0]), [ON.detailsRead, 5, 0, 1]]);
  assert.deepEqual([read.view.card, read.view.offerWrite, read.view.keepModel, read.view.focus], [CARD.details, false, true, FOCUS.holds]);
  assert.match(await ask("1 2"), /^refused: ask card with its numbers$/);
});

test("an ask is fast enough for a click", async () => {
  const { state } = await answer([[ON.look], listed(0, ...Array.from({ length: 12 }, (_, i) => [i, 0, 0]))]);
  const times = [];
  for (let i = 0; i < 200; i++) {
    const rows = Array.from({ length: 12 }, (_, j) => [j === 0 ? 0 : j + 1000 * (i + 1), 0, 0]).flat();
    const t = performance.now();
    await ask([ON.listed, 0, 0, 0, state, ...rows].join(" "));
    times.push(performance.now() - t);
  }
  times.sort((a, b) => a - b);
  const at = (q) => times[Math.floor(q * (times.length - 1))];
  console.log(`card ask, 12 agents, uncached: median ${at(0.5).toFixed(2)} ms, p95 ${at(0.95).toFixed(2)} ms, max ${at(1).toFixed(2)} ms`);
  assert.ok(at(0.5) < 50);
});

// A page with nothing but what agents-roster.mjs touches.
function fakePage() {
  class Text { constructor(data) { this.data = data; this.parentNode = null; } get textContent() { return this.data; } }
  const detach = (n) => { if (n.parentNode) { n.parentNode.childNodes.splice(n.parentNode.childNodes.indexOf(n), 1); n.parentNode = null; } };
  class Element {
    constructor(tag) { Object.assign(this, { tagName: tag.toUpperCase(), childNodes: [], parentNode: null, attrs: new Map(), listeners: {}, hidden: false, disabled: false, value: "", placeholder: "" }); }
    get id() { return this.attrs.get("id") ?? ""; }
    get className() { return this.attrs.get("class") ?? ""; } set className(v) { this.attrs.set("class", String(v)); }
    get textContent() { return this.childNodes.map((c) => c.textContent).join(""); }
    set textContent(v) { this.replaceChildren(new Text(String(v))); }
    setAttribute(k, v) { if (k === "hidden") this.hidden = true; else this.attrs.set(k, String(v)); } getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; }
    addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn); }
    fire(type, init = {}) { const e = { target: this, preventDefault() {}, ...init }; for (let n = this; n; n = n.parentNode) for (const fn of n.listeners[type] ?? []) fn(e); }
    click() { if (!this.disabled) this.fire("click"); }
    append(...ns) { for (const n of ns) { const node = typeof n === "string" ? new Text(n) : n; detach(node); node.parentNode = this; this.childNodes.push(node); } }
    replaceChildren(...ns) { for (const c of [...this.childNodes]) detach(c); this.append(...ns); }
    focus() {} select() {}
    all() { return this.childNodes.filter((c) => c instanceof Element).flatMap((c) => [c, ...c.all()]); }
    byId(id) { return this.all().find((n) => n.id === id) ?? null; }
  }
  globalThis.document = { createElement: (tag) => new Element(tag), createElementNS: (_, tag) => new Element(tag) };
  return { list: new Element("div"), card: new Element("div") };
}

/** A home with Q, two named agents (scout pinned, critic open), and projects in memory, deciding by the real kernels. */
function home() {
  let kept = [{ id: "s".repeat(64), name: "scout", at: 2, agent: { pinned: true } }, { id: "c".repeat(64), name: "critic", at: 1, agent: { pinned: false } }];
  const files = new Map();
  const projectOf = (id, name) => ({ id, name, space: { workspace: { readFile: async (p) => files.get(`${id}/${p}`) ?? Promise.reject(new Error("none")), writeFile: async (p, b) => files.set(`${id}/${p}`, b), delete: async (p) => files.delete(`${id}/${p}`) } }, ai: { check: async () => ({ checked: true, ok: true }) } });
  let open = projectOf("c".repeat(64), "critic");
  const chosen = [], said = [];
  let menu = null, n = 0;
  return {
    remembered: () => kept, remember: (next) => { kept = next; },
    open: () => open, choose: async (id) => { chosen.push(id); open = id ? projectOf(id, kept.find((p) => p.id === id)?.name ?? "") : null; },
    begin: async (name) => { const p = projectOf(String(++n).padStart(64, "0"), name); kept = [...kept, { id: p.id, name, at: 10 + n }]; return p; },
    project: async (id) => projectOf(id, ""),
    q: async () => ({ allowed: "write", hosts: [], models: [] }),
    forget: async (id) => { kept = kept.filter((p) => p.id !== id); },
    menu: (button, groups) => { menu = groups; },
    pick: (name) => menu()[0].options.find((o) => o.name === name).pick(),
    working: (id) => id === "s".repeat(64),
    say: (text) => said.push(text),
    chosen, said,
  };
}

/** The screen equals view(state): the card and every row the model holds is drawn as its view says. */
async function screenIsTheView(start) {
  const { list, card } = fakePage();
  const h = home();
  let agentsList = null;
  agentsList = start({ list, card, kernels: () => kernels, ...h, changed: () => agentsList.draw(), ask });
  await agentsList.draw();
  await agentsList.settled();
  // A new agent, made by the roster word, and gone to. The open agent, critic, deleted from its menu: home again.
  list.byId("new-agent").click();
  await agentsList.settled();
  card.byId("agent-name").value = "builder";
  card.byId("agent-yes").click();
  await agentsList.settled();
  assert.equal(h.chosen.length, 1, "the new agent is gone to");
  await h.choose("c".repeat(64));
  await agentsList.draw();
  await agentsList.settled();
  list.all().find((n) => /agent-more/.test(n.className) && /critic/.test(n.getAttribute("aria-label") ?? "")).click();
  h.pick(DESK["agents.delete"]);
  await agentsList.settled();
  card.byId("agent-yes").click();
  await agentsList.settled();
  assert.deepEqual([h.chosen.at(-1), h.remembered().some((p) => p.name === "critic")], ["", false], "the open agent deleted: home again");
  // A name the roster word refuses: an empty one. The card says so and stays open.
  list.byId("new-agent").click();
  await agentsList.settled();
  card.byId("agent-name").value = "";
  card.byId("agent-yes").click();
  await agentsList.settled();
  const { state } = agentsList.state();
  const { view } = readCardAnswer(await ask(`${ON.look} 0 0 0 ${state}`));
  const $ = (id) => card.byId(id);
  const screen = {
    hidden: card.hidden, title: $("agent-card-title").textContent, button: $("agent-yes").textContent, busy: $("agent-yes").disabled,
    field: !$("agent-name").hidden, details: !$("agent-details").hidden, refused: $("agent-note").className === "refused",
    rows: list.all().filter((n) => n.getAttribute("data-agent") !== null).map((r) => ({ current: r.getAttribute("aria-current") === "true", dot: !r.all().find((x) => x.className === "dot").hidden, mark: r.all().find((x) => /^age/.test(x.className))?.className ?? "" })),
  };
  const wanted = {
    hidden: view.card === CARD.none, title: deskSay(view.headSay), button: deskSay(view.buttonSay), busy: view.busy === 1,
    field: view.fieldShown, details: view.detailsShown, refused: view.refused,
    rows: view.rows.map((r) => ({ current: r.current, dot: r.dot, mark: r.markSay === CARD_SAYS.indexOf("agents.primary") + 1 ? "age" : r.markSay ? "age pinned" : "" })),
  };
  assert.deepEqual(screen, wanted, "the screen is not the model's view of the state the host holds");
  // What those steps left: the card open for a new agent, refused; Q, scout (pinned, working) and builder listed.
  assert.deepEqual([view.card, view.refused, view.rows.length], [CARD.new, true, 3]);
  assert.match($("agent-note").textContent, /./);
}

test("the screen agents-roster.mjs draws is view(state)", () => screenIsTheView(agentsSide));

test("a host that keeps its own busy button is caught: its screen is not view(state)", async () => {
  // The planted defect: agents-roster.mjs with one piece of the card's state outside the model, whether the card is
  // working, set by the host on a press and cleared only when the card closes: a refused act leaves it pressed.
  const source = await readFile(new URL("agents-roster.mjs", shell), "utf8");
  const press = `yes.addEventListener("click", () => send(ON.submit));`;
  const drawn = "yes.disabled = view.busy === 1;";
  assert.ok(source.includes(press) && source.includes(drawn), "agents-roster.mjs draws the model's busy button");
  const planted = source.replace(press, `let ownBusy = false;\n  yes.addEventListener("click", () => { ownBusy = true; send(ON.submit); });`).replace(drawn, "if (view.card === CARD.none) ownBusy = false;\n    yes.disabled = ownBusy;")
    .replace(/from "\.\/([^"]+)"/g, (_, file) => `from ${JSON.stringify(new URL(file, shell).href)}`);
  const dir = await mkdtemp(join(tmpdir(), "planted-roster-"));
  try {
    await writeFile(join(dir, "agents-roster.mjs"), planted);
    const { agentsSide: plantedSide } = await import(pathToFileURL(join(dir, "agents-roster.mjs")).href);
    const caught = await screenIsTheView(plantedSide).then(() => null, (error) => error);
    assert.match(String(caught?.message), /the screen is not the model.s view/);
    console.log(`planted: ${caught.message.split("\n").filter((l) => /busy/.test(l)).map((l) => l.trim()).join(" ")}`);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
