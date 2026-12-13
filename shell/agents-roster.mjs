// The home's agents (docs/Q-BOT-PHASE1.md): the list in the sidebar, and the one small card that names, renames or
// deletes one. Q is first and primary; the others are the person's named agents, pinned ones first. An agent is a
// project of its own with its module in it (agent-roster.mjs), so opening one is opening its project, and everything
// the home already does for a project (the chat, the files, the terminal, the app) it does for an agent.
//
// The page decides nothing here either: each act is the roster word's (HK-96), and a module LexLean refuses is not
// kept. Which card is open, what it says and offers, and what an act's answer leads to are the card's model's
// (ui/app/src/AgentCard.lex.tex, the ui kernel's card word); every word on screen is the desk's model's
// (ui/app/src/AgentDesk.lex.tex, projected into ui-surfaces.mjs).
import { CARD_CODES, CARD_SAYS, DESK } from "./ui-surfaces.mjs";
import { sayWith } from "./desk-words.mjs";
import { openRoster, pathOf, readAgent } from "./agent-roster.mjs";
import { openCard } from "./desk-kernel.mjs";

const el = (tag, props = {}, ...children) => {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "text") node.textContent = v;
    else if (k === "class") node.className = v;
    else if (k === "on") for (const [type, f] of Object.entries(v)) node.addEventListener(type, f);
    else if (v === true) node.setAttribute(k, "");
    else if (v !== false && v != null) node.setAttribute(k, v);
  }
  for (const child of children.flat()) if (child != null && child !== false) node.append(child);
  return node;
};
const SVG = "http://www.w3.org/2000/svg";
const glyph = (d) => { const s = document.createElementNS(SVG, "svg"); s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true"); s.setAttribute("class", "row-icon"); for (const part of d.split("|")) { const p = document.createElementNS(SVG, "path"); p.setAttribute("d", part); s.append(p); } return s; };
export const AGENT_ICON = "M12 4a4 4 0 0 1 4 4v1a4 4 0 0 1-8 0V8a4 4 0 0 1 4-4z|M5 20a7 7 0 0 1 14 0";
const ICON = { more: "M6 12h.01M12 12h.01M18 12h.01", plus: "M12 5v14M5 12h14", pin: "M9 4h6l-1 6 3 3H7l3-3z|M12 13v7", edit: "M4 20h4L19 9l-4-4L4 16z", trash: "M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13" };
const dec = new TextDecoder(), enc = new TextEncoder();

const { on: ON, card: CARD, outcome: OUT, refusal: REFUSAL, do: DO, head: HEAD, focus: FOCUS } = CARD_CODES;
const { stateNumbers: STATE_NUMBERS, rowNumbers: ROW_NUMBERS, viewNumbers: VIEW_NUMBERS, shownNumbers: SHOWN_NUMBERS } = CARD_CODES;
const SAY_PRIMARY = CARD_SAYS.indexOf("agents.primary") + 1;

/** Say `n` of the card's model: a key of DESK, filled from `fill`; a roster answer DESK has no words for is said as it is. */
export const deskSay = (n, fill = {}) => {
  if (!n) return "";
  const key = CARD_SAYS[n - 1].replace(/\{(\w+)\}/g, (_, k) => String(fill[k] ?? ""));
  return key in DESK ? sayWith(DESK, key, fill) : key.replace(/^roster\./, "");
};

/** An answer of the card word read into its parts: `state`, the numbers to send back, and `view`, what to draw. */
export function readCardAnswer(text) {
  if (/^refused/.test(text)) throw Object.assign(new Error(text), { code: "card.refused" });
  const n = text.trim().split(" ").map(Number);
  const used = STATE_NUMBERS + ROW_NUMBERS * n[STATE_NUMBERS - 1];
  const v = n.slice(used);
  const [card, of, busy, headSay, headForm, buttonSay, fieldShown, fieldFromName, note, refused, detailsShown, focus, offerWrite, keepModel, statusSay, effect, effectOf, effectArg, rowCount] = v;
  const rows = [];
  for (let i = 0, at = VIEW_NUMBERS; i < rowCount; i++, at += SHOWN_NUMBERS) {
    const [r, current, dot, markSay, pinSay] = v.slice(at, at + SHOWN_NUMBERS);
    rows.push({ n: r, current: current === 1, dot: dot === 1, markSay, pinSay });
  }
  return { state: n.slice(0, used).join(" "), view: { card, of, busy, headSay, headForm, buttonSay, fieldShown: fieldShown === 1, fieldFromName: fieldFromName === 1, note, refused: refused === 1, detailsShown: detailsShown === 1, focus, offerWrite: offerWrite === 1, keepModel: keepModel === 1, statusSay, effect, effectOf, effectArg, rows } };
}

/**
 * `list` and `card`: the sidebar's list and the card's element. `kernels()`: the kernels. `remembered()` and
 * `remember(list)`: what this browser keeps of projects (an agent is an entry with `agent: { pinned }`). `open()`: the
 * open project or null. `choose(id)`: opens one. `begin(name)`: makes a project of that name ({ id, space, ai }).
 * `project(id)`: an agent's project, opened. `q()`: what Q holds now. `forget(id)`: removes what is kept of a project.
 * `menu(button, groups)`: the page's own picker. `working(id)`: whether the agent works there. `say(text)`.
 * `changed()`: the page draws itself again (it calls draw). `ask` is the card word (the ui kernel's, by default).
 * Gives { draw(), create(), options(), agents, read, settled(), state() }.
 */
export function agentsSide({ list, card, kernels, remembered, remember, open, choose, begin, project, q, forget, menu, working = () => false, say = () => {}, changed = () => {}, ask = openCard() }) {
  const agents = () => remembered().filter((p) => p.agent).map((p) => ({ id: p.id, name: p.name, pinned: p.agent.pinned === true, at: p.at }));
  const save = (next) => {
    const by = new Map(next.map((a) => [a.id, a]));
    remember(remembered().filter((p) => !p.agent || by.has(p.id)).map((p) => (by.has(p.id) ? { ...p, name: by.get(p.id).name, agent: { pinned: by.get(p.id).pinned === true } } : p)));
  };
  const check = async (p, path) => { const said = await p.ai.check({ path }).catch(() => null); return said?.checked === true && said.ok === true; };
  const read = async (id) => { const p = await project(id); const mine = agents().find((a) => a.id === id); return readAgent(dec.decode(await p.space.workspace.readFile(pathOf(mine.name)))); };
  const roster = () => openRoster({
    kernels: kernels(), list: agents, save, q,
    // A new agent: a project of its own begun by init, its module written as the person's file, kept only when LexLean accepts it.
    make: async ({ agent, text, path }) => {
      const p = await begin(agent.name);
      await p.space.workspace.writeFile(path, enc.encode(text));
      if (await check(p, path)) return p.id;
      await forget(p.id);
      return null;
    },
    rewrite: async ({ id, text, path, was }) => {
      const p = await project(id);
      const before = await p.space.workspace.readFile(was).catch(() => null);
      await p.space.workspace.writeFile(path, enc.encode(text));
      if (await check(p, path)) { if (was !== path) await p.space.workspace.delete(was).catch(() => null); return true; }
      // Refused: the module is put back as it was, and nothing of the change is kept.
      if (was !== path) await p.space.workspace.delete(path).catch(() => null); else if (before) await p.space.workspace.writeFile(was, before);
      return false;
    },
    drop: ({ id }) => forget(id),
  });

  // ---- the model: the list and the card are the card word's (ui/app/src/AgentCard.lex.tex) ----------------------
  // Each press and each act's answer is sent with the state the model last answered; the answer is held as the state,
  // its view drawn and its effect carried out. What the host keeps besides is data: the number it gives each agent's
  // id (Q is 0), the agents as the roster word last listed them, the details just read, and what fills the card's
  // words (the name typed, the roster word's answer, an error's message).
  const numbers = new Map();
  const numberOf = (id) => { if (!numbers.has(id)) numbers.set(id, numbers.size + 1); return numbers.get(id); };
  let byNumber = new Map(); // n -> the agent as last listed
  let state = "";
  let view = null;
  let chain = Promise.resolve();
  let fill = {}; // what the note's words are filled with
  let detail = null; // { now, held }: the details read for the card
  let done = null; // what the roster word answered the card's last act
  const pending = new Set(); // every event whose effect is not yet carried out
  function send(kind, a = 0, b = 0, c = 0, rows = []) {
    const answered = chain.then(async () => {
      if (!state) state = readCardAnswer(await ask(`${ON.look} 0 0 0`)).state;
      const before = view;
      const answer = readCardAnswer(await ask([kind, a, b, c, state, ...rows].join(" ")));
      state = answer.state;
      view = answer.view;
      paint(before);
      return answer;
    });
    chain = answered.catch((error) => console.error("the agents' card did not answer:", error));
    // The effect is carried out once the answer is drawn, outside the chain: an effect sends its own end.
    const whole = answered.then((answer) => perform(answer.view).then(() => answer));
    pending.add(whole);
    whole.catch((error) => console.error("the agents' card's effect failed:", error)).finally(() => pending.delete(whole));
    return whole;
  }
  const agentOf = (n) => byNumber.get(n) ?? null;
  async function perform(shown) {
    const a = shown.effectOf ? agentOf(shown.effectOf) : null;
    if (shown.effect === DO.read) {
      const [now, held] = await Promise.all([read(a.id), q()]);
      detail = { now, held };
      return send(ON.detailsRead, shown.effectOf, held.allowed !== "read" ? 1 : 0, (held.models ?? []).includes(now.model) ? 1 : 0);
    }
    if (shown.effect === DO.pin) { await roster().pin(a.id, shown.effectArg === 1); return changed(); }
    if (shown.effect === DO.act) {
      const name = field.value;
      fill = { name: name.trim() };
      let out;
      try { out = await acts[shown.effectArg](a, name); } catch (error) { fill = { why: String(error?.message ?? error) }; return send(ON.done, OUT.failed); }
      fill = { ...fill, answer: out.answer };
      done = out;
      return send(ON.done, out.answer === "allow" ? OUT.allow : OUT.refused, out.answer === "unchecked" ? REFUSAL.unchecked : REFUSAL.answered, a && open()?.id === a.id ? 1 : 0);
    }
    if (shown.effect === DO.goNew) { changed(); if (typeof done?.agent?.id === "string") await choose(done.agent.id); }
    else if (shown.effect === DO.retitle) { if (done?.agent) open().name = done.agent.name; changed(); }
    else if (shown.effect === DO.goHome) { changed(); await choose(""); }
    else if (shown.effect === DO.reread) { open().agent = await read(a.id); changed(); }
    else if (shown.effect === DO.changed) changed();
  }
  // The acts the card carries out, by the card the model has open; each is the roster word's to decide.
  const acts = {
    [CARD.new]: async (_, name) => roster().create({ name }),
    [CARD.rename]: async (a, name) => roster().rename(a.id, name, { read }),
    // The person's press on Delete, on a card that says what cannot be undone, is the fresh yes the word asks for.
    [CARD.delete]: async (a) => roster().remove(a.id, { consent: true }),
    // The details: the roster word decides again on Save, the person's fresh yes.
    [CARD.details]: async (a) => roster().grant(a.id, { effect: holds.value, hosts: detail.now.hosts, model: modelPick.value }, { consent: true, read }),
  };

  // ---- the card: one name field, or one question ------------------------------------------------------------------
  const title = el("h3", { id: "agent-card-title" });
  const field = el("input", { id: "agent-name", type: "text", maxlength: "30", autocomplete: "off", spellcheck: "false", "aria-labelledby": "agent-card-title" });
  const note = el("p", { id: "agent-note", role: "status" });
  // The details: what the agent may hold, and its model (B11). Each choice offers only what the model says Q holds.
  const holds = el("select", { id: "agent-holds", "aria-label": DESK["agents.holds"] });
  const modelPick = el("select", { id: "agent-model", "aria-label": DESK["agents.model"] });
  const details = el("div", { id: "agent-details", hidden: true },
    el("label", {}, el("span", { text: DESK["agents.holds"] }), holds), el("label", {}, el("span", { text: DESK["agents.model"] }), modelPick));
  const yes = el("button", { id: "agent-yes", type: "button" });
  const no = el("button", { id: "agent-no", type: "button", text: DESK["agents.cancel"] });
  card.hidden = true;
  let told = true;
  card.replaceChildren(title, field, details, note, yes, no);
  yes.addEventListener("click", () => send(ON.submit));
  no.addEventListener("click", () => send(ON.cancel));
  card.addEventListener("keydown", (event) => { if (event.key === "Enter") { event.preventDefault(); send(ON.submit); } else if (event.key === "Escape") { event.preventDefault(); send(ON.cancel); } });

  /** The view drawn: the card as the model has it, and the list. */
  function paint(before) {
    const a = agentOf(view.of);
    const opened = view.card !== before?.card || view.of !== before?.of;
    card.hidden = view.card === CARD.none;
    // Framed, the frame is told while the card is shown, as it is for the settings, so nothing of its own is drawn over it.
    if (told !== card.hidden && globalThis.parent?.postMessage && globalThis.parent !== globalThis) { told = card.hidden; globalThis.parent.postMessage({ hologramFrame: 1, type: "keys", open: !card.hidden }, location.origin); }
    details.hidden = !view.detailsShown;
    const head = deskSay(view.headSay);
    title.textContent = view.headForm === HEAD.spaced ? `${head} ${a?.name ?? ""}` : view.headForm === HEAD.colon ? `${head}: ${a?.name ?? ""}` : head;
    yes.textContent = deskSay(view.buttonSay);
    yes.disabled = view.busy === 1;
    field.hidden = !view.fieldShown;
    field.placeholder = DESK["agents.name"];
    if (opened && view.card !== CARD.none) fill = { name: a?.name ?? "" };
    note.textContent = deskSay(view.note, fill);
    note.className = view.refused ? "refused" : "";
    if (view.statusSay !== (before?.statusSay ?? 0)) say(deskSay(view.statusSay, { name: field.value.trim() }));
    if (view.detailsShown && opened && detail) {
      holds.replaceChildren(...["read", ...(view.offerWrite ? ["write"] : [])].map((e) => el("option", { value: e, text: DESK[`agents.holds.${e}`] })));
      holds.value = detail.now.effect;
      modelPick.replaceChildren(el("option", { value: "", text: DESK["agents.model.q"] }), ...(detail.held.models ?? []).map((m) => el("option", { value: m, text: m })));
      modelPick.value = view.keepModel ? detail.now.model : "";
    }
    if (opened && view.card !== CARD.none) {
      field.value = view.fieldFromName ? a?.name ?? "" : "";
      ({ [FOCUS.holds]: holds, [FOCUS.no]: no, [FOCUS.field]: field })[view.focus]?.focus();
      if (view.focus === FOCUS.field) field.select();
    }
    list.replaceChildren(...view.rows.map((r) => {
      const ag = agentOf(r.n);
      if (!ag) return null;
      const row = el("button", { type: "button", class: "row", "data-agent": ag.id, "aria-current": String(r.current), on: { click: () => choose(ag.primary ? "" : ag.id) } },
        glyph(AGENT_ICON), el("span", { class: "dot", hidden: !r.dot }), el("span", { class: "name", text: ag.name }),
        r.markSay === SAY_PRIMARY ? el("span", { class: "age", text: deskSay(r.markSay) }) : r.markSay ? el("span", { class: "age pinned", text: "•", title: deskSay(r.markSay) }) : null);
      if (!r.pinSay) return row;
      const more = el("button", { type: "button", class: "side-icon agent-more", "aria-label": sayWith(DESK, "agents.more", { name: ag.name }), title: sayWith(DESK, "agents.more", { name: ag.name }), "aria-haspopup": "dialog", "aria-expanded": "false", on: { click: () => menu(more, () => actions(r.n, ag)) } }, glyph(ICON.more));
      return el("div", { class: "agent-row" }, row, more);
    }).filter(Boolean), el("button", { type: "button", class: "row", id: "new-agent", on: { click: create } }, glyph(ICON.plus), DESK["agents.new"]));
  }

  /** "New agent": a name, and it is made. What it is for is the first message. */
  const create = () => send(ON.create);
  /** What an agent's menu offers, as the page's picker takes it, from the view as it is when the menu opens. */
  const actions = (n, a) => { const r = view.rows.find((x) => x.n === n) ?? { n, pinSay: 0 }; return [{ title: a.name, options: [
    { name: DESK["agents.details"], icon: ICON.more, pick: () => send(ON.details, r.n) },
    { name: DESK["agents.rename"], icon: ICON.edit, pick: () => send(ON.rename, r.n) },
    { name: deskSay(r.pinSay), icon: ICON.pin, pick: () => send(ON.pin, r.n) },
    { name: DESK["agents.delete"], icon: ICON.trash, pick: () => send(ON.remove, r.n) },
  ] }]; };

  /** The list as the roster word gives it (Q first, pinned ones next), sent for the model to draw. */
  function draw() {
    const shown = openRoster({ kernels: null, list: agents, save, q }).shown();
    byNumber = new Map(shown.map((a) => [a.primary ? 0 : numberOf(a.id), a]));
    const at = open();
    const rows = shown.flatMap((a) => [a.primary ? 0 : numberOf(a.id), a.pinned ? 1 : 0, working(a.id) ? 1 : 0]);
    // Which agent is open, as a fact: the open project among the agents listed, or none (Q).
    const mine = shown.find((a) => !a.primary && a.id === at?.id);
    return send(ON.listed, mine ? numberOf(mine.id) : 0, 0, 0, rows);
  }

  /** The agents as the start picker's options (a narrow window has no sidebar): each one, then "New agent". */
  const options = () => [...(view?.rows ?? []).filter((r) => r.n !== 0 && agentOf(r.n)).map((r) => ({ name: agentOf(r.n).name, icon: AGENT_ICON, chosen: r.current, pick: () => choose(agentOf(r.n).id) })), { name: DESK["agents.new"], icon: ICON.plus, pick: create }];

  return Object.freeze({ draw, create, options, agents, read, settled: async () => { while (pending.size) await Promise.allSettled([...pending]); await chain; }, state: () => ({ state, view }) });
}
