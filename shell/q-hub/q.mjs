// Q on holohub.io: one "Ask Q" panel on every page, for people and for agents.
//
// This file is the thin shell around the Q kernel (qhub/, a LexLean model built to a holo). It decides nothing and
// writes none of Q's words. It does five things the kernel cannot:
//   1. reads the page's own model (the object holohub drew the page from) and the person's own records on this device;
//   2. turns them into the kernel's request: a line of numbers, a new line, the person's words;
//   3. puts the kernel's answer on screen, filling its {n} slots with page values as plain text;
//   4. signs what the kernel says is done with the person's Prism ID (a non-extractable key on this device) and keeps
//      it as a record named by the BLAKE3 of its bytes, so every change is listed and can be undone;
//   5. offers the same ask to an agent in the tab (window.q).
// Nothing here talks to a server. The kernel runs in this tab; the words never leave it.
import { load } from "../vendor/prism-code/src/browser.mjs";
import { blake3Hex } from "../vendor/prism-code/src/blake3.mjs";
import { createPrism, signAction, verifyAction } from "../frame/source/identity/prism-id.mjs";

const AUDIENCE = "holohub.io";
const LEVELS = ["Off", "Read", "Write", "Own"];
const LEVEL_SAY = ["Q answers nothing about your things.", "Q reads and explains. It changes nothing.", "Q drafts changes. You confirm each one.", "Q acts on its own within your limits. Deleting still asks you."];
const PAGES = { home: 0, models: 1, model: 2, storage: 3, vault: 4, compute: 5, other: 6 };
const INTENT_ACT = { 2: 0, 3: 1, 4: 2 }; // kernel intent -> change record act (vault.new, model.run, vault.delete)
const RUN_PRICE = 2; // cents, test money: the price row comes from the Inference router's listing once it is wired
const YEAR = 365 * 864e5;
const enc = new TextEncoder();
const dec = new TextDecoder();

// ---------------------------------------------------------------- the device's own records (IndexedDB, never sent)
const db = new Promise((ok, no) => {
  const open = indexedDB.open("holohub-q", 1);
  open.onupgradeneeded = () => open.result.createObjectStore("kv");
  open.onsuccess = () => ok(open.result);
  open.onerror = () => no(open.error);
});
const kv = async (mode, fn) => { const d = await db; return new Promise((ok, no) => { const t = d.transaction("kv", mode); const r = fn(t.objectStore("kv")); t.oncomplete = () => ok(r?.result); t.onerror = () => no(t.error); }); };
const get = (k) => kv("readonly", (s) => s.get(k));
const put = (k, v) => kv("readwrite", (s) => s.put(v, k));

// ---------------------------------------------------------------- the kernel
let kernel = null;
const kernelReady = load(new URL("../../qhub/holohub-q-kernel.holo", import.meta.url).href).then((k) => {
  if (!k.identities.verified) throw new Error("Q's kernel failed its identity check");
  kernel = k;
  return k;
});
async function dispatch(text) {
  const k = await kernelReady;
  const t0 = performance.now();
  const out = dec.decode(await k.dispatch(enc.encode(text)));
  return { out, ms: performance.now() - t0 };
}

// ---------------------------------------------------------------- Prism ID: the one way in
let session = null;
async function prismId() {
  if (session) return session;
  session = (await get("session")) ?? null;
  return session;
}
async function signIn() {
  session = await createPrism({ deviceClass: "browser", protection: "software" });
  await put("session", session);
  return session;
}
/** The person's standing grant for Q, read only if their Prism ID signed it. A page cannot set it: unsigned is Off. */
async function grantOf(who) {
  const s = await prismId();
  if (!s) return { level: 0, limit: 0, signed: false };
  const envelope = await get(`grant.${who}`);
  if (!envelope) return { level: 1, limit: 0, signed: true, fresh: true };
  const ok = await verifyAction(s.prism, s.log, envelope, { audience: AUDIENCE, now: Date.now(), window: YEAR });
  if (!ok.allowed || envelope.body.action !== `q.grant.${who}`) return { level: 0, limit: 0, signed: false };
  return { level: envelope.body.payload.level, limit: envelope.body.payload.limit, signed: true };
}
async function setGrant(who, level, limit) {
  const s = await prismId();
  // Raising a level or a limit is meant to need the passkey's own prompt (prism-id presence); this device has none
  // bound yet, so the person's click in Q's settings is the gesture. Stated in the report as not yet enforced.
  const envelope = await signAction(s, `q.grant.${who}`, { level, limit }, { now: Date.now(), audience: AUDIENCE });
  await put(`grant.${who}`, envelope);
}

// ---------------------------------------------------------------- changes: signed, addressed, undoable
async function changes() { return (await get("changes")) ?? []; }
async function keepChange(act, subject, amount, note) {
  const { out } = await dispatch(`2 ${act} ${amount}\n${subject}`);
  if (out.startsWith("refused")) throw new Error(out);
  const kappa = `blake3:${blake3Hex(enc.encode(out))}`;
  const envelope = await signAction(await prismId(), "q.change", { kappa, record: out }, { now: Date.now(), audience: AUDIENCE });
  const list = await changes();
  list.unshift({ kappa, act, subject, amount, note, at: Date.now(), envelope, undone: false });
  await put("changes", list);
  return kappa;
}
function undo(kappa) { return oneAtATime(() => undoNow(kappa)); }
async function undoNow(kappa) {
  const list = await changes();
  const c = list.find((x) => x.kappa === kappa);
  if (!c || c.undone) return;
  // An undo is a new signed record naming the one it reverses; nothing is erased.
  c.undone = await signAction(await prismId(), "q.undo", { kappa }, { now: Date.now(), audience: AUDIENCE });
  await put("changes", list);
}
async function myVaults() {
  const list = await changes();
  const gone = new Set(list.filter((c) => c.act === 2 && !c.undone).map((c) => c.subject));
  return list.filter((c) => c.act === 0 && !c.undone && !gone.has(c.subject)).map((c) => c.subject);
}
async function spentToday() {
  const day = new Date().toDateString();
  return (await changes()).filter((c) => c.act === 1 && !c.undone && new Date(c.at).toDateString() === day).reduce((n, c) => n + c.amount, 0);
}

// ---------------------------------------------------------------- the page's own model
let pageModel = null;
document.addEventListener("hub:page", (e) => { pageModel = e.detail; });
function page() {
  const parts = location.pathname.split("/").filter(Boolean);
  const at = parts.findIndex((p) => ["models", "buckets", "storage", "compute", "docs", "spaces"].includes(p));
  const [section, a, b] = at < 0 ? [] : parts.slice(at);
  const m = pageModel?.kind === "model" ? pageModel.model : null;
  if (section === "models" && a && b && m) {
    const count = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)} million` : n >= 1e3 ? `${Math.round(n / 1e3)} thousand` : String(n ?? 0));
    const size = m.params ? (m.params >= 1e9 ? `${(m.params / 1e9).toFixed(m.params < 1e10 ? 1 : 0)} billion parameters` : `${Math.round(m.params / 1e6)} million parameters`) : m.weightBytes ? `${(m.weightBytes / 1e9).toFixed(1)} GB` : "of unknown size";
    return { kind: PAGES.model, id: m.id, slots: [m.name ?? m.id, m.org ?? m.id.split("/")[0], (m.task ?? "general tasks").replace(/-/g, " "), m.license ?? "not stated", size, count(m.downloads)] };
  }
  if (section === "models" && a && b) return { kind: PAGES.model, id: `${a}/${b}`, slots: [b, a, "general tasks", "not stated", "of unknown size", "an unknown number of"] };
  if (section === "models") return { kind: PAGES.models, slots: [] };
  if (section === "buckets" && a && b) return { kind: PAGES.vault, id: `${a}/${b}`, slots: [b, a, "", "", "the files listed on this page"] };
  if (section === "buckets" || section === "storage") return { kind: PAGES.storage, slots: [] };
  if (section === "compute") return { kind: PAGES.compute, slots: [] };
  if (!section) return { kind: PAGES.home, slots: [] };
  return { kind: PAGES.other, slots: [] };
}
const money = (c) => `$${(c / 100).toFixed(2)}`;

// ---------------------------------------------------------------- one ask, for a person or an agent
/**
 * Ask Q. `as` is "person" or "agent"; `confirm` is the person's own yes to a draft (an agent's yes is not counted:
 * the kernel ignores it). `untrusted` marks words that came from content Q or the agent read, not from the asker.
 * Gives { answer, intent, text, ms, kappa? }.
 */
// One ask at a time, across every tab of this site: the limit left is read, judged and the receipt kept as one step,
// so parallel asks (or two tabs) cannot each spend the same money, and no change record overwrites another.
let inTab = Promise.resolve();
function oneAtATime(fn) {
  if (navigator.locks?.request) return navigator.locks.request("holohub-q", fn);
  const next = inTab.then(fn, fn);
  inTab = next.catch(() => {});
  return next;
}
function ask(words, options = {}) { return oneAtATime(() => askNow(words, options)); }
async function askNow(words, { as = "person", confirm = false, untrusted = false } = {}) {
  const p = page();
  const s = await prismId();
  const g = await grantOf(as);
  const left = Math.max(0, g.limit - (await spentToday()));
  const amount = RUN_PRICE;
  const line = [1, p.kind, g.level, s && g.signed ? 1 : 0, as === "agent" ? 1 : 0, confirm ? 1 : 0, amount, left, untrusted ? 1 : 0].join(" ");
  // The kernel takes at most 1,024 bytes in all: the words are cut at 900 bytes of UTF-8, never inside a character.
  let clean = String(words).replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ");
  while (enc.encode(clean).length > 900) clean = clean.slice(0, Math.floor(clean.length * 0.9));
  const { out, ms } = await dispatch(`${line}\n${clean}`);
  const [head, name, ...rest] = out.split("\n");
  const [answer, intent] = head.split(" ").map(Number);
  let kappa = null;
  const slots = [...p.slots];
  slots[6] = money(amount);
  slots[7] = money(left);
  if (answer === 2) {
    const subject = intent === 2 ? name : p.id;
    kappa = await keepChange(INTENT_ACT[intent], subject, intent === 3 ? amount : 0, intent === 3 ? `ran ${p.slots[0]}` : intent === 2 ? `new vault ${name}` : `deleted ${p.slots[0]}`);
    slots[7] = money(Math.max(0, g.limit - (await spentToday())));
  }
  if (intent === 5) slots[8] = (await myVaults()).join(", ") || "none yet";
  const text = rest.join("\n").replace(/\{(\d)\}/g, (_, i) => slots[i] ?? "");
  return { answer, intent, text, ms, kappa, level: g.level, name };
}

// ---------------------------------------------------------------- the panel
const h = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) if (k === "on") for (const [e, f] of Object.entries(v)) el.addEventListener(e, f); else if (v !== false && v != null) el.setAttribute(k, v);
  for (const k of kids.flat()) if (k != null) el.append(k);
  return el;
};
let panel, log, input, levelChip, sendButton, empty, chips, isOpen = false;
const svg = (d, size = 18) => { const t = document.createElement("template"); t.innerHTML = `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`; return t.content.firstChild; };
const ICON = {
  history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>',
  fresh: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  close: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  up: '<path d="M12 19V5"/><path d="m5 12 7-7 7 7"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/>',
};
const iconButton = (name, label, onclick) => h("button", { type: "button", class: "q-icon", "aria-label": label, title: label, on: { click: onclick } }, svg(ICON[name]));
function say(who, text, extra) {
  empty.hidden = true;
  const row = h("div", { class: `q-msg q-${who}` }, h("div", { class: "q-text" }, text), extra);
  log.append(row);
  requestAnimationFrame(() => row.scrollIntoView({ block: "end", behavior: "smooth" }));
  return row;
}
const SUGGEST = { 0: ["What is HoloHub?"], 1: ["Explain this page"], 2: ["Explain this model", "Run it"], 3: ["Make a new vault called research-notes", "What is in my vaults?"], 4: ["Explain this vault", "Delete this vault"], 5: ["Explain this page"], 6: ["Explain this page"] };

async function send(words, confirm = false) {
  if (!words.trim()) return;
  if (!confirm) say("you", words);
  const thinking = h("div", { class: "q-msg q-q q-wait" }, h("span", { class: "q-dot" }), h("span", { class: "q-dot" }), h("span", { class: "q-dot" }));
  log.append(thinking);
  let r;
  try { r = await ask(words, { confirm }); } catch (error) { thinking.remove(); say("q", `Something went wrong on this device, and nothing changed: ${error?.message ?? error}`); return; }
  thinking.remove();
  const foot = h("div", { class: "q-foot" }, svg(ICON.shield, 12), `On this device · ${r.ms < 1 ? "<1" : Math.round(r.ms)} ms · nothing sent`);
  const row = say("q", r.text, foot);
  const actions = (...b) => row.insertBefore(h("div", { class: "q-actions" }, ...b), foot);
  if (r.answer === 1 || r.answer === 5) {
    const yes = h("button", { type: "button", class: "q-primary", on: { click: async () => { yes.disabled = no.disabled = true; await send(words, true); } } }, "Confirm");
    const no = h("button", { type: "button", class: "q-quiet", on: { click: () => { yes.disabled = no.disabled = true; say("q", "Cancelled. Nothing changed."); } } }, "Cancel");
    actions(yes, no);
  }
  if (r.answer === 3) actions(h("button", { type: "button", class: "q-primary", on: { click: async (e) => { e.target.disabled = true; await signIn(); await drawLevel(); say("q", "You're signed in with a Prism ID made on this device. Its key can't be copied out of this browser. Q is set to Read; change it from the level below."); } } }, "Sign in with Prism ID"));
  if (r.kappa) actions(h("button", { type: "button", class: "q-quiet", on: { click: async (e) => { await undo(r.kappa); e.target.disabled = true; say("q", "Undone. The change and its undo are both kept, signed."); } } }, "Undo"));
}

async function drawLevel() {
  const g = await grantOf("person");
  const s = await prismId();
  levelChip.replaceChildren(h("span", { class: "q-level-name" }, s ? LEVELS[g.level] : "Not signed in"), s && g.level === 3 ? h("span", { class: "q-level-sub" }, `${money(g.limit)}/day`) : "", svg('<path d="m6 9 6 6 6-6"/>', 14));
}

let saving = Promise.resolve();
function settings(view = "levels") {
  const sheet = h("div", { class: "q-settings" });
  (async () => {
    const s = await prismId();
    if (view === "changes") {
      const list = await changes();
      sheet.append(h("h4", {}, "Your changes"), list.length ? h("ul", { class: "q-changes" }, list.slice(0, 30).map((c) => h("li", {}, h("span", {}, `${c.note}${c.undone ? " · undone" : ""}`), h("code", { title: c.kappa }, c.kappa.slice(7, 15))))) : h("p", { class: "q-dim" }, "Nothing yet. Every change Q makes is listed here, signed, and can be undone."));
      return;
    }
    if (!s) { sheet.append(h("p", { class: "q-dim" }, "Sign in with your Prism ID to choose what Q may do."), h("button", { type: "button", class: "q-primary", on: { click: async () => { await signIn(); sheet.replaceWith(settings()); await drawLevel(); } } }, "Sign in with Prism ID")); return; }
    for (const who of ["person", "agent"]) {
      const g = await grantOf(who);
      const limit = h("input", { type: "number", min: "0", step: "0.01", value: (g.limit / 100).toFixed(2), "aria-label": "Daily limit in dollars" });
      let level = g.level;
      // One save reads both controls, and saves run one after another, so a later choice is never overwritten.
      const save = () => (saving = saving.then(async () => { await setGrant(who, level, Math.round(Number(limit.value) * 100) || 0); await drawLevel(); }));
      const pick = h("div", { class: "q-seg", role: "radiogroup", "aria-label": who === "person" ? "What Q may do for you" : "What agents may do through Q" },
        LEVELS.slice(1).map((l, i) => h("button", { type: "button", role: "radio", "aria-checked": String(g.level === i + 1), on: { click: async () => { level = i + 1; await save(); sheet.replaceWith(settings()); } } }, l)));
      limit.addEventListener("change", save);
      sheet.append(h("h4", {}, who === "person" ? "What Q may do for you" : "What agents may do through Q"), pick, h("p", { class: "q-dim" }, LEVEL_SAY[g.level]),
        h("label", { class: "q-limit" }, "Spend without asking, per day", limit));
    }
    sheet.append(h("p", { class: "q-dim" }, "Each choice is signed with your Prism ID on this device. A page cannot change it."),
      h("h4", {}, "AI model"), h("p", { class: "q-dim" }, "Off. Q answers from this page and your own records, on this device, with no AI model. Turning one on will show exactly what is sent first."));
  })();
  return sheet;
}
function showSheet(view) {
  const open = panel.querySelector(".q-settings");
  const same = open?.dataset.view === view;
  open?.remove();
  if (same) return;
  const sheet = settings(view);
  sheet.dataset.view = view;
  panel.querySelector(".q-head").after(sheet);
}

function grow() { input.style.height = "auto"; input.style.height = `${Math.min(input.scrollHeight, 200)}px`; sendButton.disabled = !input.value.trim(); }
function submit() { const w = input.value; input.value = ""; grow(); send(w); }

function mount() {
  if (document.getElementById("q-panel")) return;
  input = h("textarea", { rows: "1", placeholder: "How can I help with this page?", "aria-label": "Ask Q" });
  input.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); } });
  input.addEventListener("input", grow);
  sendButton = h("button", { type: "submit", class: "q-send", "aria-label": "Send", disabled: "" }, svg(ICON.up, 16));
  levelChip = h("button", { type: "button", class: "q-level", "aria-label": "What Q may do", on: { click: () => showSheet("levels") } });
  log = h("div", { class: "q-log", "aria-live": "polite" });
  empty = h("div", { class: "q-empty" }, h("div", { class: "q-mark" }, "Q"), h("h2", {}, "How can I help?"), h("p", {}, "I know what's on this page and what's yours on this device. Ask, or ask me to do something."));
  chips = h("div", { class: "q-chips" });
  const fillChips = () => { chips.replaceChildren(...(SUGGEST[page().kind] ?? []).map((t) => h("button", { type: "button", on: { click: () => send(t) } }, t))); };
  panel = h("aside", { id: "q-panel", class: "q-panel", "aria-label": "Ask Q", "aria-hidden": "true", inert: "" }, grip(),
    h("header", { class: "q-head" },
      h("span", { class: "q-title" }, "Q"),
      h("div", { class: "q-head-tools" },
        iconButton("history", "Your changes", () => showSheet("changes")),
        iconButton("fresh", "New chat", () => { log.replaceChildren(empty); empty.hidden = false; panel.querySelector(".q-settings")?.remove(); input.focus(); }),
        iconButton("more", "What Q may do", () => showSheet("levels")),
        iconButton("close", "Close", () => toggle(false)))),
    h("div", { class: "q-body" }, log),
    h("div", { class: "q-dock" }, chips,
      h("form", { class: "q-composer", on: { submit: (e) => { e.preventDefault(); submit(); } } }, input,
        h("div", { class: "q-composer-row" }, levelChip, h("span", { class: "q-private" }, svg(ICON.shield, 12), "Private to this device"), sendButton))));
  log.append(empty);
  document.body.append(panel);
  fillChips();
  addEventListener("popstate", fillChips);
  document.addEventListener("hub:page", fillChips);
  document.addEventListener("click", () => setTimeout(fillChips, 50));
  const button = () => {
    const tools = document.querySelector(".top-end");
    if (!tools || document.getElementById("q-open")) return;
    tools.prepend(h("button", { type: "button", id: "q-open", class: "q-open", "aria-controls": "q-panel", "aria-expanded": "false", "aria-label": "Ask Q", on: { click: () => toggle() } }, h("span", { class: "q-word" }, "Ask "), "Q"));
  };
  new MutationObserver(button).observe(document.body, { childList: true, subtree: true });
  button();
  addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "i") { e.preventDefault(); toggle(); }
    if (e.key === "Escape" && isOpen && panel.contains(document.activeElement)) toggle(false);
  });
  drawLevel();
}
// On a phone the sheet covers what is visible, even when the page under it is wider than the screen.
function fitSheet() {
  const v = visualViewport;
  if (!v || !panel) return;
  for (const [k, n] of [["--q-vl", v.offsetLeft], ["--q-vt", v.offsetTop], ["--q-vw", v.width], ["--q-vh", v.height]]) panel.style.setProperty(k, `${n}px`);
}
visualViewport?.addEventListener("resize", fitSheet);
visualViewport?.addEventListener("scroll", fitSheet);
// The page's own fixed parts (header, menus, veils) end where the panel begins, so the page narrows as one piece.
const shifted = new Map();
function shiftFixed(open) {
  const wide = matchMedia("(min-width: 761px)").matches;
  if (open && wide) {
    for (const el of document.body.querySelectorAll("*")) {
      if (el.closest("#q-panel") || shifted.has(el)) continue;
      const s = getComputedStyle(el);
      if (s.position !== "fixed" || s.right !== "0px") continue;
      shifted.set(el, el.style.right);
      el.classList.add("q-shifted");
      el.style.right = "var(--q-w)";
    }
  } else {
    for (const [el, right] of shifted) { el.style.right = right; setTimeout(() => el.classList.remove("q-shifted"), 400); }
    shifted.clear();
  }
}
// A browser's own side panel narrows the window, so the page's width rules switch with it. Q is inside the page,
// so while it is open the page's own width rules are judged against the width left beside the panel, not the window's.
const widthRules = new Map(); // rule -> its own media text
function eachMediaRule(list, fn) {
  for (const r of list) {
    if (r instanceof CSSMediaRule) { fn(r); eachMediaRule(r.cssRules, fn); }
    else if (r.cssRules) eachMediaRule(r.cssRules, fn);
  }
}
function pxOf(n, unit) { return unit === "px" ? n : n * (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16); }
function fitRules(open) {
  const wide = matchMedia("(min-width: 761px)").matches;
  const width = innerWidth - (parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--q-w")) || 420);
  for (const sheet of document.styleSheets) {
    if (sheet.ownerNode?.href?.includes("/q-hub/")) continue;
    let rules;
    try { rules = sheet.cssRules; } catch { continue; } // another origin's sheet: not readable, left as it is
    eachMediaRule(rules, (r) => {
      const own = widthRules.get(r) ?? r.media.mediaText;
      if (!/\b(min|max)-width\s*:/.test(own)) return;
      widthRules.set(r, own);
      const text = open && wide
        ? own.replace(/\((min|max)-width\s*:\s*([\d.]+)(px|rem|em)\)/g, (_, side, n, unit) => {
          const at = pxOf(Number(n), unit);
          return (side === "min" ? width >= at : width <= at) ? "(min-width: 0px)" : "(min-width: 100000px)";
        })
        : own;
      if (r.media.mediaText !== text) r.media.mediaText = text;
    });
  }
}
addEventListener("resize", () => { if (isOpen) fitRules(true); });

function grip() {
  const g = h("div", { class: "q-grip", "aria-hidden": "true" });
  g.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    g.setPointerCapture(e.pointerId);
    document.documentElement.classList.add("q-resizing");
    const move = (m) => { const w = Math.round(Math.min(Math.max(innerWidth - m.clientX, 340), Math.min(720, innerWidth * 0.6))); document.documentElement.style.setProperty("--q-w", `${w}px`); fitRules(true); };
    const up = () => { g.removeEventListener("pointermove", move); document.documentElement.classList.remove("q-resizing"); try { localStorage.setItem("q.width", getComputedStyle(document.documentElement).getPropertyValue("--q-w").trim()); } catch {} };
    g.addEventListener("pointermove", move);
    g.addEventListener("pointerup", up, { once: true });
  });
  return g;
}
try { const w = localStorage.getItem("q.width"); if (/^\d+px$/.test(w ?? "")) document.documentElement.style.setProperty("--q-w", w); } catch {}
function toggle(open = !isOpen) {
  isOpen = open;
  fitSheet();
  fitRules(open);
  shiftFixed(open);
  panel.toggleAttribute("inert", !open);
  panel.setAttribute("aria-hidden", String(!open));
  document.documentElement.classList.toggle("q-is-open", open);
  document.getElementById("q-open")?.setAttribute("aria-expanded", String(open));
  if (open) setTimeout(() => input.focus({ preventScroll: true }), 240);
}

// ---------------------------------------------------------------- agents
// An agent in this tab (a browser assistant, a test, a script the person runs) asks Q the same way a person does,
// at the level the person signed for agents. Its own "confirm" is never the person's yes.
Object.defineProperty(window, "q", { value: Object.freeze({
  ask: (words, { untrusted = false } = {}) => ask(words, { as: "agent", untrusted }),
  page: () => { const p = page(); return { kind: Object.keys(PAGES)[p.kind], id: p.id ?? null }; },
  level: async () => LEVELS[(await grantOf("agent")).level],
}) });

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
