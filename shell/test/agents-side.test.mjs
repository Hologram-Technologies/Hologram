// The home sidebar's projects region (shell/agents-side.mjs sideProjects) as a projection of its model,
// ui/app/src/SideProjects.lex.tex (UI-08, UI-09): the words and codes the region carries are the model's
// (ui-surfaces.mjs, written by ui-sync.mjs), every answer comes from the ui kernel's side word (the model's step and
// view, run by the pinned holo), and the screen agents-side.mjs draws is the model's view of the state it holds, which
// a host keeping a piece of the region's state of its own is caught failing.
import assert from "node:assert/strict";
import { readFile, writeFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { SIDE_CODES, SIDE_SAYS } from "../ui-surfaces.mjs";
import { readSideProjects } from "../side-projects-read.mjs";
import { openSide } from "../desk-kernel.mjs";
import { readSideAnswer, sayOf, sideProjects } from "../agents-side.mjs";

const shell = new URL("../", import.meta.url);
const model = await readFile(new URL("../ui/app/src/SideProjects.lex.tex", shell), "utf8");
const ask = openSide({ bytes: async (path) => new Uint8Array(await readFile(new URL(path, shell))) });
const { on: ON, act: ACT, do: DO, section: SECTION, naming: NAMING } = SIDE_CODES;
const say = (n) => SIDE_SAYS[n - 1];
const answer = async (events) => {
  let state = "", last = null;
  for (const [kind, a = 0, b = 0, rows = []] of events) { last = readSideAnswer(await ask(state ? [kind, a, b, state, ...rows].join(" ") : [kind, a, b].join(" "))); state = last.state; }
  return last;
};
const listed = (current, ...rows) => [ON.listed, current, 0, rows.flat()];

test("the words and codes agents-side.mjs carries are the model's", () => {
  const read = readSideProjects(model);
  assert.deepEqual([...SIDE_SAYS], read.says);
  assert.deepEqual(JSON.parse(JSON.stringify(SIDE_CODES)), read.codes);
});

test("the side word answers what the model's theorems state", async () => {
  const first = await answer([[ON.look]]);
  assert.equal(first.view.empty, true, "nothing listed and no section of the person's: the region says nothing");
  // a_project_is_folded_unless_it_is_current
  const two = await answer([[ON.look], listed(7, [7, 0, 0, 0, 2], [8, 1, 0, 3, 3])]);
  assert.deepEqual(two.view.blocks.map((b) => [b.id, say(b.nameSay), b.rows.map((r) => [r.n, r.current, r.folded, r.chatsShown])]), [[SECTION.projects, "Projects", [[7, true, false, 2], [8, false, true, 0]]]]);
  assert.deepEqual([say(two.view.blocks[0].rows[1].dotSay), sayOf(two.view.blocks[0].rows[1].changedSay, { n: 3 })], ["Q is working", "3 files changed on Q's branch"]);
  // a_project_moved_to_a_new_section_is_drawn_there
  const moved = await answer([[ON.look], listed(7, [7, 0, 0, 0, 2]), [ON.projectMenu, 7], [ON.pick, ACT.newSection], [ON.nameEnd, 1, 1]]);
  assert.deepEqual([moved.view.effect, moved.view.effectOf, moved.view.blocks.map((b) => [b.id, b.rows.map((r) => r.n)])], [DO.name, 2, [[1, []], [2, [7]]]]);
  assert.equal(say(moved.view.blocks[0].emptySay), "A project begins with your first message.");
  // a_name_left_empty_makes_no_section
  const unnamed = await answer([[ON.look], listed(7, [7, 0, 0, 0, 2]), [ON.projectMenu, 7], [ON.pick, ACT.newSection], [ON.nameEnd, 1, 0]]);
  assert.deepEqual([unnamed.view.effect, unnamed.view.naming, unnamed.view.blocks.length], [0, NAMING.none, 1]);
  // the_projects_section_is_never_deleted, and the menu says so
  const menu = await answer([[ON.look], listed(7, [7, 0, 0, 0, 2]), [ON.sectionMenu, SECTION.projects]]);
  assert.equal(menu.view.deletable, false);
  assert.equal((await answer([[ON.look], listed(7, [7, 0, 0, 0, 2]), [ON.sectionMenu, SECTION.projects], [ON.pick, ACT.delete]])).view.blocks.length, 1);
  // a_pinned_project_is_drawn_first_under_pinned
  const pinned = await answer([[ON.look], listed(7, [7, 0, 0, 0, 2]), [ON.drop, 7, SECTION.pinned]]);
  assert.deepEqual(pinned.view.blocks.map((b) => [b.id, say(b.nameSay), b.menuable, b.rows.map((r) => r.n)]), [[SECTION.pinned, "Pinned", false, [7]], [SECTION.projects, "Projects", true, []]]);
  assert.match(await ask("1 2"), /^refused: ask side with its numbers$/);
});

test("an ask is fast enough for a click", async () => {
  // Each ask a distinct request (a project's chats vary), so none is answered from the kernel's memo.
  const { state } = await answer([[ON.look], listed(1, ...Array.from({ length: 20 }, (_, i) => [i + 1, 0, 0, 0, 1]))]);
  const times = [];
  for (let i = 0; i < 200; i++) {
    const rows = Array.from({ length: 20 }, (_, j) => [j + 1, 0, 0, 0, j === 0 ? 1000 + i : 1]).flat();
    const t = performance.now();
    await ask([ON.listed, 1, 0, state, ...rows].join(" "));
    times.push(performance.now() - t);
  }
  times.sort((a, b) => a - b);
  const at = (q) => times[Math.floor(q * (times.length - 1))];
  console.log(`side ask, 20 projects, uncached: median ${at(0.5).toFixed(2)} ms, p95 ${at(0.95).toFixed(2)} ms, max ${at(1).toFixed(2)} ms`);
  assert.ok(at(0.5) < 50);
});

// A page with nothing but what agents-side.mjs touches.
function fakePage() {
  const listeners = {};
  const doc = { activeElement: null, addEventListener: (type, fn) => (listeners[type] ??= []).push(fn) };
  class Text { constructor(data) { this.data = data; this.parentNode = null; } get textContent() { return this.data; } }
  const detach = (n) => { if (n.parentNode) { n.parentNode.childNodes.splice(n.parentNode.childNodes.indexOf(n), 1); n.parentNode = null; } };
  class Element {
    constructor(tag) { Object.assign(this, { tagName: tag.toUpperCase(), childNodes: [], parentNode: null, attrs: new Map(), listeners: {}, value: "", style: {} }); this.classList = { add: (c) => this.setAttribute("class", `${this.className} ${c}`.trim()), remove: (c) => this.setAttribute("class", this.className.split(" ").filter((x) => x !== c).join(" ")) }; }
    get className() { return this.attrs.get("class") ?? ""; } set className(v) { this.attrs.set("class", String(v)); }
    get textContent() { return this.childNodes.map((c) => c.textContent).join(""); }
    set textContent(v) { this.replaceChildren(new Text(String(v))); }
    get childElementCount() { return this.childNodes.filter((c) => c instanceof Element).length; }
    setAttribute(k, v) { this.attrs.set(k, String(v)); } getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; }
    addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn); }
    fire(type, init = {}) { const e = { target: this, preventDefault() {}, stopPropagation() {}, ...init }; for (const fn of doc.listenersOf("pointerdown", type)) fn(e); for (const fn of this.listeners[type] ?? []) fn(e); }
    click() { this.fire("click"); }
    append(...ns) { for (const n of ns) { const node = typeof n === "string" ? new Text(n) : n; detach(node); node.parentNode = this; this.childNodes.push(node); } }
    prepend(...ns) { const rest = [...this.childNodes]; this.childNodes = []; this.append(...ns, ...rest); }
    replaceChildren(...ns) { for (const c of [...this.childNodes]) detach(c); this.append(...ns); }
    remove() { detach(this); }
    contains(n) { for (let p = n; p; p = p.parentNode) if (p === this) return true; return false; }
    focus() { doc.activeElement = this; } select() {}
    getBoundingClientRect() { return { right: 100, top: 10, bottom: 40, height: 30 }; }
    all() { return this.childNodes.filter((c) => c instanceof Element).flatMap((c) => [c, ...c.all()]); }
    matches(selector) {
      const tag = /^([a-z]+)/.exec(selector)?.[1];
      const attrs = [...selector.matchAll(/\[([\w-]+)(?:="([^"]*)")?\]/g)];
      const classes = [...selector.replace(/\[.*?\]/g, "").matchAll(/\.([\w-]+)/g)].map((m) => m[1]);
      return (!tag || this.tagName === tag.toUpperCase()) && attrs.every(([, k, v]) => (v === undefined ? this.attrs.has(k) : this.getAttribute(k) === v)) && classes.every((c) => this.className.split(" ").includes(c));
    }
    querySelector(selector) { return this.all().find((n) => n.matches(selector)) ?? null; }
    querySelectorAll(selector) { return this.all().filter((n) => n.matches(selector)); }
  }
  // A press on anything is a pointerdown first, as on a page (agents-side.mjs listens for it on the document).
  doc.listenersOf = (first, type) => (type === "click" ? listeners[first] ?? [] : []);
  doc.fireKey = (key) => { for (const fn of listeners.keydown ?? []) fn({ key }); };
  Object.assign(doc, { createElement: (tag) => new Element(tag), createElementNS: (_, tag) => new Element(tag), body: new Element("body") });
  const kept = new Map();
  Object.assign(globalThis, { document: doc, innerHeight: 800, localStorage: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) } });
  return { root: doc.createElement("nav"), doc };
}

const A = "a".repeat(64), B = "b".repeat(64), C = "c".repeat(64);
const LIST = [{ id: A, name: "alpha", chats: [{ title: "first", at: 1 }, { title: "second", at: 2 }] }, { id: B, name: "beta", chats: [] }, { id: C, name: "gamma", chats: [{ title: "third", at: 3 }] }];

/** The screen equals view(state): every block, row and mark the model holds is drawn where, and as, its view says. */
async function screenIsTheView(start) {
  const { root, doc } = fakePage();
  const forgotten = [];
  const side = start({ root, choose: () => {}, forget: (id) => forgotten.push(id), ageOf: () => "1m", ask });
  const page = { list: LIST, current: A, working: new Set([B]), unread: new Set([C]), changes: new Map([[A, 2]]) };
  await side.draw(page);
  await side.settled();
  // alpha's menu: a new section named Proofs, alpha in it. beta's menu: Pin. gamma's chats opened. Proofs folded.
  root.querySelector(`[aria-label="More for alpha"]`).click();
  await side.settled();
  doc.body.querySelectorAll("button").find((b) => b.textContent.endsWith("New section…")).click();
  await side.settled();
  root.querySelector(".side-name").value = "Proofs";
  root.querySelector(".side-name").fire("keydown", { key: "Enter" });
  await side.settled();
  root.querySelector(`[aria-label="More for beta"]`).click();
  await side.settled();
  doc.body.querySelectorAll("button").find((b) => b.textContent.endsWith("Pin")).click();
  await side.settled();
  root.querySelector(`[aria-label="Show the chats of gamma"]`).click();
  await side.settled();
  await side.draw(page);
  await side.settled();
  root.querySelectorAll(".side-section-name").find((b) => b.textContent.startsWith("Proofs")).click();
  await side.settled();
  const { state, names } = side.state();
  // The model's view of the state the host holds: the side word with a look (kind 0 asks nothing).
  const { view } = readSideAnswer(await ask(`${ON.look} 0 0 ${state}`));
  const byNumber = new Map([...side.state().ids].map(([id, n]) => [n, id]));
  const screen = root.querySelectorAll("section.side-section").map((s) => ({
    section: s.getAttribute("data-section"),
    name: s.querySelector(".side-section-name")?.textContent ?? "",
    folded: s.querySelector(".side-section-name")?.getAttribute("aria-expanded") === "false",
    menu: s.querySelector("[data-more-section]") !== null,
    empty: s.querySelector(".side-empty")?.textContent ?? "",
    rows: s.querySelectorAll(".row.project").map((r) => ({ project: r.getAttribute("data-project"), current: r.getAttribute("aria-current") === "true", folded: r.querySelector(".side-fold")?.className.includes("folded") ?? null, chats: r.parentNode.querySelectorAll(".row.chat").length, dot: r.querySelector(".side-dot").className, changed: r.querySelector(".side-changes")?.textContent ?? "" })),
  }));
  const keyOf = (id) => (id === SECTION.pinned ? "pinned" : id === SECTION.projects ? "projects" : `s${id}`);
  const wanted = view.blocks.map((b) => ({
    section: keyOf(b.id),
    name: b.nameSay ? say(b.nameSay) : names.get(b.id),
    folded: b.folded,
    menu: b.menuable,
    empty: sayOf(b.emptySay),
    rows: b.rows.map((r) => ({ project: byNumber.get(r.n), current: r.current, folded: r.foldSay ? r.folded : null, chats: r.chatsShown, dot: `side-dot${r.dotSay === 17 ? " working" : r.dotSay === 18 ? " unread" : ""}`, changed: r.changedSay ? String(r.changed) : "" })),
  }));
  assert.deepEqual(screen, wanted, "the screen is not the model's view of the state the host holds");
  assert.equal(doc.body.querySelector(".side-menu") !== null, view.menu !== 0, "the menu is drawn when the model's view has it open");
  // What those steps left: beta pinned first, alpha in Proofs (folded), gamma in Projects with its chat shown.
  assert.deepEqual(screen.map((s) => [s.section, s.name, s.rows.map((r) => r.project)]), [["pinned", "Pinned", [B]], ["projects", "Projects", [C]], ["s2", "Proofs", []]]);
  assert.deepEqual([screen[1].rows[0].chats, screen[2].folded], [1, true]);
}

test("the screen agents-side.mjs draws is view(state)", () => screenIsTheView(sideProjects));

test("a host that keeps its own folds is caught: its screen is not view(state)", async () => {
  // The planted defect: agents-side.mjs with one piece of the region's state outside the model, whether a section is
  // folded, kept by the host and drawn from there; the model is never told.
  const source = await readFile(new URL("agents-side.mjs", shell), "utf8");
  const head = `"aria-expanded": String(!b.folded), on: { click: () => send(ON.foldSection, b.id) } }, el("span", { text: name }), glyph(ICON.chevron, \`chev\${b.folded ? " folded" : ""}\`)));`;
  const body = "b.folded ? null : el(\"div\", { class: \"side-list\" }";
  const store = "let menuNode = null;";
  assert.ok(source.includes(head) && source.includes(body) && source.includes(store), "agents-side.mjs draws the model's folds");
  const planted = source
    .replace(head, `"aria-expanded": String(!ownFolded.has(b.id)), on: { click: () => { if (ownFolded.has(b.id)) ownFolded.delete(b.id); else ownFolded.add(b.id); drawn = ""; paint(); } } }, el("span", { text: name }), glyph(ICON.chevron, "chev")));`)
    .replace(body, "ownFolded.has(b.id) ? null : el(\"div\", { class: \"side-list\" }")
    .replace(store, "let menuNode = null;\n  const ownFolded = new Set();")
    .replace(/from "\.\/([^"]+)"/g, (_, file) => `from ${JSON.stringify(new URL(file, shell).href)}`);
  const dir = await mkdtemp(join(tmpdir(), "planted-side-"));
  try {
    await writeFile(join(dir, "agents-side.mjs"), planted);
    const { sideProjects: plantedSide } = await import(pathToFileURL(join(dir, "agents-side.mjs")).href);
    const caught = await screenIsTheView(plantedSide).then(() => null, (error) => error);
    assert.match(String(caught?.message), /the screen is not the model.s view/);
    // The Proofs section: drawn folded (the host's own fold) where the model's view says it is open.
    const at = caught.message.split("\n").findIndex((l) => /name: 'Proofs'/.test(l));
    console.log(`planted: ${caught.message.split("\n").slice(Math.max(0, at - 6), at + 2).map((l) => l.trim()).join(" ")}`);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("a layout kept before the model is read into it, as the events that made it", async () => {
  const { root } = fakePage();
  localStorage.setItem("holospace-home-sections", JSON.stringify({ sections: [{ id: "projects", name: "Projects" }, { id: "sx1", name: "Later" }], placed: { [A]: "sx1" }, folded: { "section:sx1": true, [C]: false }, pinned: [B] }));
  const side = sideProjects({ root, choose: () => {}, ask });
  await side.settled();
  await side.draw({ list: LIST, current: null, working: new Set(), unread: new Set(), changes: new Map() });
  const { view, names } = side.state();
  assert.deepEqual(view.blocks.map((b) => [b.id, b.nameSay ? say(b.nameSay) : names.get(b.id), b.folded, b.rows.map((r) => [r.n, r.folded])]), [[0, "Pinned", false, [[2, true]]], [1, "Projects", false, [[3, false]]], [2, "Later", true, []]]);
});
