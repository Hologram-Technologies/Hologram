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
async function undo(kappa) {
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
async function ask(words, { as = "person", confirm = false, untrusted = false } = {}) {
  const p = page();
  const s = await prismId();
  const g = await grantOf(as);
  const left = Math.max(0, g.limit - (await spentToday()));
  const amount = RUN_PRICE;
  const line = [1, p.kind, g.level, s && g.signed ? 1 : 0, as === "agent" ? 1 : 0, confirm ? 1 : 0, amount, left, untrusted ? 1 : 0].join(" ");
  const clean = String(words).replace(/[\u0000-\u0009\u000b-\u001f]/g, " ").slice(0, 900);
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
let panel, log, input, levelChip;
const say = (who, text, extra) => { const row = h("div", { class: `q-msg q-${who}` }, h("p", {}, text), extra); log.append(row); log.scrollTop = log.scrollHeight; return row; };
const SUGGEST = { 0: ["What is HoloHub?"], 1: ["Explain this page"], 2: ["Explain this model", "Run it"], 3: ["Make a new vault called research-notes", "What is in my vaults?"], 4: ["Explain this vault", "Delete this vault"], 5: ["Explain this page"], 6: ["Explain this page"] };

async function send(words, confirm = false) {
  if (!words.trim()) return;
  if (!confirm) say("you", words);
  const r = await ask(words, { confirm });
  const foot = h("small", { class: "q-foot" }, `Answered on this device in ${r.ms < 1 ? "under 1" : Math.round(r.ms)} ms. Nothing was sent.`);
  const row = say("q", r.text, foot);
  if (r.answer === 1 || r.answer === 5) {
    const yes = h("button", { type: "button", class: "q-primary", on: { click: async () => { yes.disabled = no.disabled = true; await send(words, true); } } }, "Confirm");
    const no = h("button", { type: "button", class: "q-quiet", on: { click: () => { yes.disabled = no.disabled = true; say("q", "Cancelled. Nothing changed."); } } }, "Cancel");
    row.append(h("div", { class: "q-actions" }, yes, no));
  }
  if (r.answer === 3) row.append(h("div", { class: "q-actions" }, h("button", { type: "button", class: "q-primary", on: { click: async () => { await signIn(); await drawLevel(); say("q", "You're signed in with a Prism ID made on this device. Its key can't be copied out of this browser. Q is set to Read; change it in settings."); } } }, "Sign in with Prism ID")));
  if (r.kappa) row.append(h("div", { class: "q-actions" }, h("button", { type: "button", class: "q-quiet", on: { click: async (e) => { await undo(r.kappa); e.target.disabled = true; say("q", "Undone. The change and its undo are both kept, signed."); } } }, "Undo")));
}

async function drawLevel() {
  const g = await grantOf("person");
  const s = await prismId();
  levelChip.textContent = s ? `${LEVELS[g.level]}${g.level === 3 ? ` · ${money(g.limit)}/day` : ""}` : "Not signed in";
}

let saving = Promise.resolve();
function settings() {
  const sheet = h("div", { class: "q-settings" });
  (async () => {
    const s = await prismId();
    if (!s) { sheet.append(h("p", {}, "Sign in with your Prism ID to choose what Q may do."), h("button", { type: "button", class: "q-primary", on: { click: async () => { await signIn(); sheet.replaceWith(settings()); await drawLevel(); } } }, "Sign in with Prism ID")); return; }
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
        h("label", { class: "q-limit" }, "Spend without asking, per day ", limit));
    }
    sheet.append(h("p", { class: "q-dim" }, "Each choice is signed with your Prism ID on this device. A page cannot change it."),
      h("h4", {}, "AI model"), h("p", { class: "q-dim" }, "Off. Q answers from this page and your own records, on this device, with no AI model. Turning one on will show exactly what is sent first."));
    const list = await changes();
    sheet.append(h("h4", {}, "Your changes"), list.length ? h("ul", { class: "q-changes" }, list.slice(0, 8).map((c) => h("li", {}, `${c.note}${c.undone ? " (undone)" : ""}`, h("code", { title: c.kappa }, c.kappa.slice(7, 15))))) : h("p", { class: "q-dim" }, "None yet."));
  })();
  return sheet;
}

function mount() {
  if (document.getElementById("q-panel")) return;
  input = h("textarea", { rows: "1", placeholder: "Ask Q anything", "aria-label": "Ask Q" });
  input.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); const w = input.value; input.value = ""; send(w); } });
  log = h("div", { class: "q-log", "aria-live": "polite" });
  levelChip = h("button", { type: "button", class: "q-level", on: { click: () => { const open = panel.querySelector(".q-settings"); if (open) open.remove(); else log.before(settings()); } } }, "…");
  const chips = h("div", { class: "q-chips" });
  const fillChips = () => { chips.replaceChildren(...(SUGGEST[page().kind] ?? []).map((t) => h("button", { type: "button", on: { click: () => send(t) } }, t))); };
  panel = h("aside", { id: "q-panel", class: "q-panel", "aria-label": "Ask Q", hidden: "" },
    h("header", { class: "q-head" }, h("strong", {}, "Ask Q"), levelChip, h("button", { type: "button", class: "q-close", "aria-label": "Close", on: { click: () => toggle(false) } }, "×")),
    log, chips, h("form", { class: "q-ask", on: { submit: (e) => { e.preventDefault(); const w = input.value; input.value = ""; send(w); } } }, input, h("button", { type: "submit", class: "q-primary" }, "Ask")),
    h("p", { class: "q-note" }, "Q runs in this tab. What you ask stays on this device."));
  document.body.append(panel);
  say("q", "Hi, I'm Q. I know what's on this page and what's yours on this device. Ask me anything, or ask me to do something.");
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
  addEventListener("keydown", (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "i") { e.preventDefault(); toggle(); } });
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
function toggle(open = panel.hidden) {
  fitSheet();
  panel.hidden = !open;
  document.documentElement.classList.toggle("q-is-open", open);
  document.getElementById("q-open")?.setAttribute("aria-expanded", String(open));
  if (open) input.focus();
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
