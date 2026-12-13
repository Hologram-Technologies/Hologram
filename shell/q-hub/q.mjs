// Q on holohub.io: one "Ask Q" panel on every page, for people and for agents.
//
// This file is the thin shell around Q's kernel (agent/, Hologram's agent kernel, which answers the word "q"). It decides nothing and
// writes none of Q's words: what was asked, whether Q may do it, what Q says, the conversation's title, the steps
// shown, the panel's labels, suggestions and level all come from the kernel's words. It does what a kernel cannot:
//   1. reads the page's own model (the object holohub drew the page from) and the person's own records on this device;
//   2. turns them into the kernel's request: a line of numbers, a new line, the person's words;
//   3. puts the kernel's answer on screen, filling its {n} slots with page values as plain text;
//   4. signs what the kernel says is done with the person's Prism ID (a non-extractable key on this device) and keeps
//      it as a record named by the BLAKE3 of its bytes, so every change is listed and can be undone;
//   5. offers the same ask to an agent in the tab (window.q).
// Nothing here talks to a server. The kernel runs in this tab; the words never leave it.
import { loadArchive, parseArchiveAsync } from "../vendor/prism-code/src/index.mjs";
import { blake3Hex } from "../vendor/prism-code/src/blake3.mjs";
import { verifyAction } from "../frame/source/identity/prism-id.mjs";
import { Voice, hologramKernels } from "./q-voice.mjs";
import { factBook, factAbout } from "../q-source.mjs";
import { mountOrb } from "../q/orb.mjs";
import { runOffer, payRun, showIn, identity, sign, budget } from "./q-wallet.mjs";

const AUDIENCE = "holohub.io";
const LEVELS = ["Off", "Read", "Write", "Own"]; // only window.q's answer to an agent; the panel shows the kernel's own names
const PAGES = { home: 0, models: 1, model: 2, storage: 3, vault: 4, compute: 5, other: 6 };
const INTENT_ACT = { 2: 0, 3: 1, 4: 2 }; // kernel intent -> change record act (vault.new, model.run, vault.delete)
const YEAR = 365 * 864e5;
// The wallet's reason, said once: some of its reasons already say nothing was paid.
const notRun = (why) => { const w = String(why ?? "").trim().replace(/\.+$/, ""); return /nothing was paid/i.test(w) ? `Not run. ${w}.` : `Not run: ${w}. Nothing was paid.`; };
const dollars = (c) => (c % 100 ? (c / 100).toFixed(2) : String(c / 100));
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
// One Q: the same kernel the Hologram app opens. Hologram's pin file (shell/kernels/kernel.json) names it by its
// BLAKE3 κ, as the kernel that answers the word "q"; its bytes are opened only when they are exactly that κ.
let kernel = null;
const kernelReady = (async () => {
  const pins = new URL("../kernels/kernel.json", import.meta.url);
  const pinned = await (await fetch(pins)).json();
  const entry = [pinned, ...(pinned.onDemand ?? [])].find((k) => k.words?.includes("q"));
  if (!entry) throw new Error("no pinned kernel answers Q's word");
  const bytes = new Uint8Array(await (await fetch(new URL(`../${entry.holo}`, pins))).arrayBuffer());
  if (`blake3:${blake3Hex(bytes)}` !== entry.blake3) throw new Error("Q's kernel is not the one its pin names");
  const k = await loadArchive(await parseArchiveAsync(bytes), { capabilities: null, capabilitySet: undefined, allowUnverified: false });
  if (!k.identities.verified) throw new Error("Q's kernel failed its identity check");
  kernel = k;
  return k;
})();
// The kernel is a pure function of its request, so an answer once worked out is kept under the BLAKE3 of the request
// and given again without running the kernel: hologram-compute's KV-dispatch, for Q. Kept in this tab only.
const memo = new Map();
const MEMO_MOST = 512;
async function dispatch(text) {
  const k = await kernelReady;
  const t0 = performance.now();
  const bytes = enc.encode(`q ${text}`); // the word "q", then Q's own request
  const key = blake3Hex(bytes);
  let out = memo.get(key);
  const reused = out !== undefined;
  if (reused) { memo.delete(key); } else { out = dec.decode(await k.dispatch(bytes)); }
  memo.set(key, out);
  if (memo.size > MEMO_MOST) memo.delete(memo.keys().next().value);
  return { out, ms: performance.now() - t0, reused };
}
// The language the site is shown in, as the kernel's index: the panel's words are drawn in it, and Q answers in it
// when a question's own words show no language. The kernel names its languages in the view ("langs en es ..."), so
// this file keeps no list of them. A language the site shows that Q has no words in yet is drawn in English, never left
// in the language before; an empty choice changes nothing.
let lang = 0, langs = ["en"], wanted = null;
function langIndex(code) {
  const c = String(code ?? "").toLowerCase();
  const at = langs.indexOf(c);
  return at >= 0 ? at : langs.indexOf(c.split("-")[0]);
}
function chooseLang(code) {
  if (!code) return false;
  wanted = code;
  const at = Math.max(0, langIndex(code));
  if (at === lang) return false;
  lang = at;
  return true;
}
// A few of the panel's words in a given language (the answer's, which may not be the site's): the view word in it.
const wordsIn = new Map();
async function wordsOf(l) {
  if (!wordsIn.has(l)) {
    const { out } = await dispatch(`3 6 0 0 0 0 ${l}\n`);
    wordsIn.set(l, Object.fromEntries(out.split("\n").filter((x) => x.includes(" ")).map((x) => [x.slice(0, x.indexOf(" ")), x.slice(x.indexOf(" ") + 1)])));
  }
  return wordsIn.get(l);
}
// The panel's own words for the state it is in, from the kernel's view word.
async function view(started = false) {
  const p = page();
  const s = await prismId();
  const g = await grantOf("person");
  const { left } = await budget();
  const { out } = await dispatch(`3 ${p.kind} ${g.level} ${s && g.signed ? 1 : 0} ${left} ${started ? 1 : 0} ${lang}\n`);
  const v = { chips: [] };
  for (const line of out.split("\n")) {
    const at = line.indexOf(" ");
    if (at < 0) continue;
    const k = line.slice(0, at), t = line.slice(at + 1);
    if (k === "chip") v.chips.push(t); else v[k] = t;
  }
  if (v.langs) langs = v.langs.split(" ");
  // The first view names the languages; a choice made before it is read now.
  if (wanted != null) { const at = Math.max(0, langIndex(wanted)); wanted = null; if (at !== lang) { lang = at; return view(started); } }
  return v;
}

// ---------------------------------------------------------------- Prism ID: the one way in
// The device's one Prism ID lives in the wallet frame, on the accounts origin; Q keeps no key. The frame makes it on
// its first visit, so "signing in" is opening the frame. Where a site has no wallet, Q has no Prism ID to act for.
let session = null;
async function prismId() {
  session ??= await identity();
  return session;
}
async function signIn() {
  session = null;
  return prismId();
}
/** The person's standing grant for Q, read only if their Prism ID signed it. A page cannot set it: unsigned is Off. */
// One grant for the person and for every agent that works through Q: one level, one budget per day, and every spend,
// whoever asked, counts against that one budget. The kernel is still told who asks, so an agent's own words and
// limits (it acts alone only to spend within the budget) stay as proved.
async function grantOf() {
  const who = "person";
  const s = await prismId();
  if (!s) return { level: 0, limit: 0, signed: false };
  const envelope = await get(`grant.${who}`);
  // No grant yet, or one another key signed (a key from before the one Prism ID): Read, until the person signs one.
  const ok = envelope ? await verifyAction(s.prism, s.log, envelope, { audience: AUDIENCE, now: Date.now(), window: YEAR }) : null;
  if (!ok?.allowed || envelope.body.action !== `q.grant.${who}`) return { level: 1, signed: true, fresh: true };
  return { level: envelope.body.payload.level, signed: true };
}
/** Sign a new grant in the wallet frame, which shows the person the level and the wallet's daily limit and asks. */
async function setGrant(level) {
  const who = "person";
  const { perDay } = await budget();
  const r = await sign(`q.grant.${who}`, { level, limit: perDay });
  if (r.envelope) await put(`grant.${who}`, r.envelope);
  return r;
}

// ---------------------------------------------------------------- changes: signed, addressed, undoable
async function changes() { return (await get("changes")) ?? []; }
async function keepChange(act, subject, amount, note, receipt = null) {
  const { out } = await dispatch(`2 ${act} ${amount}\n${subject}`);
  if (out.startsWith("refused")) throw new Error(out);
  const kappa = `blake3:${blake3Hex(enc.encode(out))}`;
  const signed = await sign("q.change", { kappa, record: out });
  if (!signed.envelope) throw new Error(signed.refused);
  const envelope = signed.envelope;
  const list = await changes();
  list.unshift({ kappa, act, subject, amount, note, at: Date.now(), envelope, undone: false, receipt });
  await put("changes", list);
  return kappa;
}
function undo(kappa) { return oneAtATime(() => undoNow(kappa)); }
async function undoNow(kappa) {
  const list = await changes();
  const c = list.find((x) => x.kappa === kappa);
  // A paid run is not undone: the money has moved, and its receipt stays in the wallet.
  if (!c || c.undone || c.receipt) return;
  // An undo is a new signed record naming the one it reverses; nothing is erased.
  const signed = await sign("q.undo", { kappa });
  if (!signed.envelope) return;
  c.undone = signed.envelope;
  await put("changes", list);
}
async function myVaults() {
  const list = await changes();
  const gone = new Set(list.filter((c) => c.act === 2 && !c.undone).map((c) => c.subject));
  return list.filter((c) => c.act === 0 && !c.undone && !gone.has(c.subject)).map((c) => c.subject);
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
    // Facts as numbers any language reads (12M, 752M, 1.5 GB), since Q's answer around them may be in any of sixteen.
    const count = (n) => (n >= 1e6 ? `${+(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : String(n ?? 0));
    const gb = m.weightBytes ? `${(m.weightBytes / 1e9).toFixed(1)} GB` : null;
    const size = [m.params ? (m.params >= 1e9 ? `${+(m.params / 1e9).toFixed(1)}B` : `${Math.round(m.params / 1e6)}M`) : null, gb].filter(Boolean).join(" · ") || "?";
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
  // The one budget: what the wallet's own daily limit has left today, after what it spent and holds.
  const { left } = await budget();
  // A run's price is the seller's own offer, in cents rounded up; with no wallet or seller on this site, it is 0 and
  // the run is refused below, after the kernel's verdict, with nothing paid.
  const offer = await runOffer();
  const amount = offer?.cents ?? 0;
  const line = [1, p.kind, g.level, s && g.signed ? 1 : 0, as === "agent" ? 1 : 0, confirm ? 1 : 0, amount, left, untrusted ? 1 : 0, lang].join(" ");
  // The kernel takes at most 1,024 bytes in all: the words are cut at 900 bytes of UTF-8, never inside a character.
  let clean = "", bytes = 0;
  // Lower case in every script (the kernel lowers only A to Z), composed the one way, so its words in twelve languages match.
  for (const ch of String(words).slice(0, 1800).normalize("NFC").toLowerCase()) {
    const c = ch.codePointAt(0), n = c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4;
    if (bytes + n > 900) break;
    clean += (c <= 0x1f && c !== 0x0a) || c === 0x7f ? " " : ch; bytes += n;
  }
  const { out, ms, reused } = await dispatch(`${line}\n${clean}`);
  const [head, name, title, steps, ...rest] = out.split("\n");
  const [answer, intent, machine, said = 0] = head.split(" ").map(Number);
  const [own, choice] = await Promise.all([wordsOf(said), choiceWordsOf(said)]);
  let kappa = null, run = null, unsigned = null;
  const slots = [...p.slots];
  if (answer === 2 && intent === 3) {
    // The kernel said yes under the person's level and budget; the wallet now pays, under its own limits too, and may
    // ask the person itself. Only a paid run is kept as a change, with the wallet's receipt.
    run = offer ? await payRun(offer, clean) : { ok: false, why: "payments are not on this site yet" };
    run.cents = amount;
    if (run.ok) kappa = await keepChange(1, p.id, amount, `ran ${p.slots[0]} · paid $${dollars(amount)}`, run.receipt).catch(() => null);
  } else if (answer === 2) {
    const subject = intent === 2 ? name : p.id;
    // The change is made only once the device's Prism ID, in the wallet frame, has signed its record.
    try { kappa = await keepChange(INTENT_ACT[intent], subject, 0, intent === 2 ? `new vault ${name}` : `deleted ${p.slots[0]}`); }
    catch (error) { unsigned = String(error?.message ?? error); }
  }
  if (intent === 5) slots[8] = (await myVaults()).join(", ") || own.none;
  // `markup` is the kernel's text with its {n} slots still in it; the panel fills them as plain text after reading
  // the markup. `text` is the same filled in plainly, for agents.
  const markup = unsigned ? `Nothing was changed: your Prism ID did not sign it (${unsigned.replace(/[*\n]/g, " ")}).` : rest.join("\n");
  let text = markup.replace(/\{(\d)\}/g, (_, i) => slots[i] ?? "").replace(/\*\*/g, "");
  if (run) text += run.ok ? `\n\nReply: ${run.reply}\nReceipt: ${run.receipt}` : `\n\n${notRun(run.why)}`;
  // `machine` is 1 when the answer's language has not been read by a native speaker yet (the kernel says which).
  return { answer, intent, machine: machine === 1, machineNote: machine === 1 ? own.machine : null, choice, lang: langs[said] ?? "en", said, title, steps, markup, slots, text, ms, reused, kappa, run, level: g.level, name };
}

// ---------------------------------------------------------------- the panel
const h = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) if (k === "on") for (const [e, f] of Object.entries(v)) el.addEventListener(e, f); else if (v !== false && v != null) el.setAttribute(k, v);
  for (const k of kids.flat()) if (k != null) el.append(k);
  return el;
};
const svg = (d, size = 18) => { const t = document.createElement("template"); t.innerHTML = `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`; return t.content.firstChild; };
const ICON = {
  history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>',
  fresh: '<path d="M21 12a9 9 0 1 1-4.2-7.6"/><path d="M8 12h8"/><path d="M12 8v8"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  close: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  up: '<path d="M12 19V5"/><path d="m5 12 7-7 7 7"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
  again: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  right: '<path d="m9 18 6-6-6-6"/>',
  go: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
  act: '<path d="m5 5 7 7-7 7"/><path d="m12 5 7 7-7 7"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v3"/>',
};
const iconButton = (name, label, onclick, cls = "q-icon") => h("button", { type: "button", class: cls, "aria-label": label, title: label, on: { click: onclick } }, svg(ICON[name], cls === "q-icon" ? 18 : 15));

// Q's markup, drawn with text nodes only: a blank line between paragraphs, "- " list lines, **bold**. The page's own
// values fill the {n} slots after the markup is read, so a page's data can never add formatting or markup.
function inline(line, slots) {
  const out = [];
  line.split("**").forEach((part, i) => {
    const filled = part.replace(/\{(\d)\}/g, (_, n) => slots[n] ?? "");
    if (filled) out.push(i % 2 ? h("strong", {}, filled) : document.createTextNode(filled));
  });
  return out;
}
function drawMarkup(markup, slots) {
  // An answer in a right-to-left script (Arabic, Hebrew) reads right to left even when it opens with a Latin name.
  const box = h("div", { class: "q-prose", dir: /[\u0590-\u08ff]/.test(markup) ? "rtl" : "auto" });
  for (const block of markup.split("\n\n")) {
    const lines = block.split("\n");
    if (lines.every((l) => l.startsWith("- "))) box.append(h("ul", {}, lines.map((l) => h("li", {}, inline(l.slice(2), slots)))));
    else box.append(h("p", {}, lines.flatMap((l, i) => [i ? h("br") : null, ...inline(l, slots)])));
  }
  return box;
}

let panel, log, input, levelButton, sendButton, empty, chips, titleEl, isOpen = false, started = false, current = null;
async function copyText(text, button) {
  try { await navigator.clipboard.writeText(text); } catch { return; }
  button.replaceChildren(svg(ICON.check, 15));
  setTimeout(() => button.replaceChildren(svg(ICON.copy, 15)), 1200);
}
function scrollEnd() { requestAnimationFrame(() => { log.parentElement.scrollTo({ top: log.parentElement.scrollHeight, behavior: "smooth" }); }); }

function youSaid(words) {
  const row = h("div", { class: "q-turn q-you" }, h("div", { class: "q-bubble", dir: "auto" }, words),
    h("div", { class: "q-meta" },
      iconButton("edit", "Edit", () => { input.value = words; grow(); input.focus(); }, "q-mini"),
      iconButton("copy", "Copy", (e) => copyText(words, e.currentTarget), "q-mini")));
  log.append(row);
}
function qSaid(r, words) {
  // What Q checked is shown only when it drafted, acted or declined: a plain answer needs no account of itself.
  const steps = r.answer === 0 ? null : h("details", { class: "q-steps" },
    h("summary", {}, h("span", { class: "q-steps-text" }, r.steps), svg(ICON.right, 14)),
    h("ul", {}, h("li", {}, "Read what is on this page and what is yours on this device"),
      h("li", {}, `${r.reused ? "Gave the answer already worked out for exactly this question" : "Asked Q's kernel, in this tab"}, in ${r.ms < 1 ? "under 1" : Math.round(r.ms)} ms`),
      h("li", {}, "Sent nothing off this device")));
  const prose = drawMarkup(r.markup, r.slots);
  // Screen readers speak the answer in its own language.
  if (r.lang) prose.lang = r.lang;
  const actions = h("div", { class: "q-actions" });
  const tools = h("div", { class: "q-meta q-meta-q" },
    iconButton("copy", "Copy", (e) => copyText(prose.innerText, e.currentTarget), "q-mini"),
    iconButton("again", "Ask again", () => send(words), "q-mini"));
  // Always shown, not only on hover: a reader should know before trusting the words.
  const machine = r.machineNote ? h("p", { class: "q-machine", lang: r.lang }, r.machineNote) : null;
  // A decision is asked in one card, Q's words as its question: a draft or a run over the limit (1, 5) is confirmed or
  // not; something above what Q may do (4) is a change of what Q may do. Either way the person may say something else.
  const c = r.choice;
  const other = { name: c.other, hint: c.otherhint, send: (t) => send(t) };
  const asked = r.answer === 1 || r.answer === 5
    ? askCard(prose, [{ name: c.yes, note: c.yesnote, pick: () => send(words, true) }, { name: c.no, note: c.nonote, pick: () => {} }], other)
    : r.answer === 4
      ? askCard(prose, [{ name: c.levelup, note: c.levelupnote, pick: () => showCard("levels") }, { name: c.no, note: c.nonote, pick: () => {} }], other)
      : null;
  const row = h("div", { class: "q-turn q-q" }, steps, asked ?? prose, machine, actions, tools);
  if (r.answer === 3) actions.append(h("button", { type: "button", class: "q-primary", on: { click: async (e) => { e.target.disabled = true; await signIn(); await refresh(); note((await prismId()) ? "You're signed in with this device's Prism ID, kept by your wallet. Q is set to **Read**; change it from the level under the message box." : "This site has no wallet yet, so there is no Prism ID here for Q to act for."); } } }, "Sign in with Prism ID"));
  if (r.run) row.insertBefore(r.run.ok
    ? h("div", { class: "q-run" }, h("p", { dir: "auto" }, r.run.reply),
      h("p", { class: "q-run-meta" }, `Paid $${dollars(r.run.cents)} from your wallet${r.run.asked ? ", after your yes" : ""} · `,
        h("code", { title: r.run.receipt }, `receipt ${String(r.run.receipt).slice(7, 15)}`)))
    : h("p", { class: "q-run q-run-no" }, notRun(r.run.why)), actions);
  if (r.kappa && !r.run) actions.append(h("button", { type: "button", class: "q-quiet", on: { click: async (e) => { await undo(r.kappa); e.target.disabled = true; note("Undone. The change and its undo are both kept, signed."); await refresh(); } } }, "Undo"));
  if (!actions.childElementCount) actions.remove();
  log.append(row);
}
function note(markup) { empty.hidden = true; log.append(h("div", { class: "q-turn q-q" }, drawMarkup(markup, []))); scrollEnd(); }

// ---------------------------------------------------------------- facts from the person's files
// Kept only as Q's kernel judges (request 6, through q-source.mjs); a "why do you think X?" (request 7 says whether a
// question is one) shows the quote, the file and where in it; held facts are listed with their reason, to keep or discard.
let bookOpening = null;
function openBook() {
  bookOpening ??= (async () => {
    const [kernels, { openStore, bestBacking }] = await Promise.all([hologramKernels(), import("../store.mjs")]);
    return { kernels, book: factBook(openStore(await bestBacking(), kernels)) };
  })().catch((e) => { bookOpening = null; throw e; });
  return bookOpening;
}
const factWordsIn = new Map();
async function factWordsOf(l) {
  if (!factWordsIn.has(l)) {
    const { out } = await dispatch(`8 ${l}\n`);
    factWordsIn.set(l, Object.fromEntries(out.split("\n").filter((x) => x.includes(" ")).map((x) => [x.slice(0, x.indexOf(" ")), x.slice(x.indexOf(" ") + 1)])));
  }
  return factWordsIn.get(l);
}
// The question card's words in a language (request 9): what Q's answers to a decision are called.
const choiceWordsIn = new Map();
async function choiceWordsOf(l) {
  if (!choiceWordsIn.has(l)) {
    const { out } = await dispatch(`9 ${l}\n`);
    choiceWordsIn.set(l, Object.fromEntries(out.split("\n").filter((x) => x.includes(" ")).map((x) => [x.slice(0, x.indexOf(" ")), x.slice(x.indexOf(" ") + 1)])));
  }
  return choiceWordsIn.get(l);
}

// ---------------------------------------------------------------- a decision, as one card
// When Q needs the person's decision it asks in one card: the question, then each answer as a row with its letter, its
// name and one line on what follows, then a last row to tell Q something else instead. A letter key (or 1, 2...) picks
// a row and the arrows move between them; once one is picked the others go and the card keeps the answer. All its
// words are the kernel's.
function askCard(question, answers, other) {
  const card = h("div", { class: "q-ask", role: "group" }, h("div", { class: "q-ask-q", dir: "auto" }, question));
  const list = h("div", { class: "q-ask-list" });
  const rows = [];
  let done = false;
  const settle = async (row, then) => {
    if (done) return;
    done = true;
    row.setAttribute("aria-pressed", "true");
    card.dataset.chosen = "";
    for (const r of rows) { r.tabIndex = -1; if (r !== row) r.setAttribute("aria-hidden", "true"); }
    row.querySelector(".q-ask-key").replaceChildren(svg(ICON.check, 15));
    await then();
  };
  // A row: `then` runs once it is picked; `onPick`, when given, is the click instead (the last row opens a field).
  const row = (key, name, note, then, cls = "", onPick = null) => {
    const r = h("button", { type: "button", class: `q-ask-row${cls}`, "aria-keyshortcuts": key.length === 1 ? key : null },
      h("span", { class: "q-ask-key", "aria-hidden": "true" }, key.length === 1 ? key : svg(ICON.edit, 15)),
      h("span", { class: "q-ask-text" }, h("span", { class: "q-ask-name", dir: "auto" }, name), note ? h("span", { class: "q-ask-note", dir: "auto" }, note) : ""),
      h("span", { class: "q-ask-go", "aria-hidden": "true" }, svg(ICON.go, 16)));
    r.addEventListener("click", onPick ?? (() => settle(r, then)));
    rows.push(r);
    list.append(r);
    return r;
  };
  answers.forEach((a, i) => row(String.fromCharCode(65 + i), a.name, a.note, a.pick));
  if (other) {
    const open = () => {
      if (done) return;
      // In place of the row, a line to type on: Enter (or the arrow) tells Q, Escape puts the row back.
      const field = h("input", { type: "text", placeholder: other.hint, "aria-label": other.hint, enterkeyhint: "send", dir: "auto" });
      const go = h("button", { type: "button", class: "q-send", "aria-label": other.name, disabled: "" }, svg(ICON.up, 16));
      const line = h("div", { class: "q-ask-field" }, h("span", { class: "q-ask-key", "aria-hidden": "true" }, svg(ICON.edit, 15)), field, go);
      const tell = () => {
        const words = field.value.trim();
        if (!words) return;
        line.replaceWith(otherRow);
        otherRow.querySelector(".q-ask-name").textContent = words;
        settle(otherRow, () => other.send(words));
      };
      field.addEventListener("input", () => { go.disabled = !field.value.trim(); });
      field.addEventListener("keydown", (k) => {
        if (k.key === "Enter" && !k.isComposing) { k.preventDefault(); tell(); }
        if (k.key === "Escape") { k.preventDefault(); line.replaceWith(otherRow); otherRow.focus(); }
        k.stopPropagation();
      });
      go.addEventListener("click", tell);
      otherRow.replaceWith(line);
      field.focus();
    };
    const otherRow = row("", other.name, "", null, " q-ask-other", open);
  }
  card.addEventListener("keydown", (e) => {
    if (done || e.target.tagName === "INPUT" || e.altKey || e.ctrlKey || e.metaKey) return;
    const at = rows.indexOf(document.activeElement);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      rows[(Math.max(at, 0) + (e.key === "ArrowDown" ? 1 : rows.length - 1)) % rows.length].focus();
      return;
    }
    const k = e.key.toUpperCase();
    const i = /^[1-9]$/.test(k) ? Number(k) - 1 : k.length === 1 ? k.charCodeAt(0) - 65 : -1;
    if (i >= 0 && i < answers.length) { e.preventDefault(); rows[i].click(); }
  });
  card.append(list);
  return card;
}

async function heldList(fw, redraw) {
  const { book } = await openBook();
  const held = (await book.read()).held;
  if (!held.length) return [];
  return [h("div", { class: "q-card-title q-sub" }, fw.heldtitle), h("p", { class: "q-card-text" }, fw.heldnote),
    h("ul", { class: "q-held" }, held.map((f) => h("li", {},
      h("blockquote", { class: "q-quote" }, f.quote || "…"),
      h("p", { class: "q-card-note" }, `${f.name}: ${fw[f.reason] ?? f.reason}`),
      h("div", { class: "q-actions" },
        h("button", { type: "button", class: "q-quiet", on: { click: async () => { await book.discard(f.id); redraw(); } } }, fw.discard),
        h("button", { type: "button", class: "q-primary", on: { click: async () => { await book.keep(f.id); redraw(); } } }, fw.keep)))))];
}
async function whyCard(words) {
  const fw = await factWordsOf(lang);
  const body = h("div", { class: "q-card" });
  const draw = async () => {
    const { book } = await openBook();
    const f = factAbout(await book.read(), words);
    const found = f ? [h("div", { class: "q-card-title" }, fw.why), h("blockquote", { class: "q-quote" }, f.quote),
      h("p", { class: "q-card-text" }, drawMarkup(fw.where, [f.name, String(f.begin), String(f.stop)])),
      f.by === "kernel" ? h("span", { class: "q-found" }, svg(ICON.check, 12), fw.found) : ""] : [h("p", { class: "q-card-text" }, fw.nofact)];
    body.replaceChildren(...found, ...(await heldList(fw, draw)));
  };
  await draw();
  return body;
}

async function send(words, confirm = false) {
  if (!words.trim()) return;
  empty.hidden = true;
  if (!confirm) youSaid(words);
  // A "why do you think X?" is answered from the facts kept from the person's files, by the kernel's own reading.
  if (!confirm && (await dispatch(`7 ${lang}\n${words.toLowerCase()}`)).out.startsWith("1")) {
    try { log.append(h("div", { class: "q-turn q-q" }, await whyCard(words))); scrollEnd(); return { text: "" }; } catch {}
  }
  let r;
  try { r = await ask(words, { confirm }); } catch (error) { note(`Something went wrong on this device, and nothing changed: ${error?.message ?? error}`); return; }
  if (!started) { started = true; titleEl.textContent = r.title; }
  qSaid(r, words);
  scrollEnd();
  await refresh();
  // With the voice on for a language no engine here hears, a typed question's answer is still spoken.
  if (voice?.typed) voice.read({ text: r.text, lang: r.said });
  return r;
}

// ---------------------------------------------------------------- voice, inside the same panel
let voice = null, stage = null;
// Voice is a stage in the same panel: the conversation moves up, Hologram's orb takes the middle, what you say and
// what Q says are shown as they are said, and the conversation keeps every turn as text.
async function startVoice() {
  if (voice) return;
  const v = current ?? (await view(started));
  const canvas = h("canvas", { width: "480", height: "480", "aria-hidden": "true" });
  const orbBox = h("div", { class: "q-stage-orb" }, h("img", { class: "q-stage-still", src: new URL("../q/orb-512.webp", import.meta.url).href, alt: "" }), canvas);
  const state = h("div", { class: "q-stage-state" }, v.voiceloading);
  const you = h("div", { class: "q-stage-you" }, v.voicehint);
  const qline = h("div", { class: "q-stage-q" });
  const end = h("button", { type: "button", class: "q-end", "aria-label": v.voiceend, title: v.voiceend, on: { click: () => voice?.stop("ended") } }, svg(ICON.close, 22));
  const typeInstead = h("button", { type: "button", class: "q-type-instead", on: { click: () => voice?.stop("typed") } }, v.voicetype);
  stage = h("div", { class: "q-stage", "data-state": "loading" }, orbBox, state, you, qline,
    h("div", { class: "q-stage-dock" }, end, typeInstead, h("p", { class: "q-voice-note" }, v.voicelocal)));
  panel.classList.add("q-voicing");
  panel.querySelector(".q-body").after(stage);
  scrollEnd();
  let orb = null, mode = "idle", level = 0;
  try { orb = mountOrb(canvas, { debug: true }); orb.onLevel = () => orbBox.classList.add("q-drawn"); if (orb.mode === "webgl") setTimeout(() => orbBox.classList.add("q-drawn"), 400); } catch {}
  const signal = () => orb?.signal?.({ mode, ...(mode === "listening" || mode === "speaking" ? { level } : {}) });
  const label = { listening: v.listening, hearing: v.listening, heard: v.listening, thinking: v.heard, speaking: v.speaking, loading: v.voiceloading };
  voice = new Voice({
    // The words of a language (the site's when none is named): its family and its device-voice tags, from Q's kernel.
    wordsOf: (l) => wordsOf(l ?? lang),
    onLevel: (l) => { level = Number(l) || 0; signal(); },
    // The one-time download, on the person's yes: the size is the voice's own, the words the kernel's.
    onAsk: (mb) => new Promise((resolve) => {
      const yes = h("button", { type: "button", class: "q-primary", on: { click: () => { yes.disabled = no.disabled = true; resolve(true); } } }, v.voiceinstallyes);
      const no = h("button", { type: "button", class: "q-quiet", on: { click: () => { yes.disabled = no.disabled = true; resolve(false); } } }, v.voicenotnow);
      you.replaceChildren(drawMarkup(v.voiceinstall, [String(mb)]), h("div", { class: "q-actions q-stage-ask" }, yes, no));
    }),
    onState: (st, detail) => {
      if (!stage) return;
      if (st === "ended") return endVoice();
      if (st === "typed") { stage.dataset.state = "typed"; state.textContent = ""; you.textContent = v.voicetyped; mode = "idle"; signal(); input.focus({ preventScroll: true }); return; }
      if (st === "shown") { state.textContent = v.voiceshown; mode = "idle"; signal(); return; }
      if (st === "error") { qline.textContent = detail ?? ""; return; }
      stage.dataset.state = st;
      state.textContent = label[st] ?? "";
      mode = st === "hearing" || st === "heard" ? "listening" : st === "loading" ? "thinking" : st;
      signal();
      if (st === "loading" && detail) you.textContent = detail;
      if (st === "listening" && !you.dataset.said) you.textContent = v.voicehint;
      if (st === "heard" && detail) { you.textContent = detail; you.dataset.said = "1"; qline.textContent = ""; }
    },
    onTurn: async (words) => { const r = await send(words); if (r) qline.replaceChildren(drawMarkup(r.markup, r.slots)); return r ? { text: r.text, lang: r.said } : null; },
  });
  stage.stopOrb = () => orb?.stop?.();
  try { await voice.start(); } catch (error) { const vv = voice; await vv?.stop("failed"); note(`${v.novoice} (${String(error?.message ?? error).slice(0, 120)})`); }
}
function endVoice() {
  voice = null;
  if (!stage) return;
  stage.stopOrb?.();
  stage.remove();
  stage = null;
  panel.classList.remove("q-voicing");
  input.focus({ preventScroll: true });
}

// Everything the panel says about itself comes from the kernel's view word.
async function refresh() {
  const v = await view(started);
  current = v;
  input.placeholder = v.placeholder ?? "";
  empty.querySelector("h2").textContent = v.empty ?? "";
  empty.querySelector("p").textContent = v.emptytext ?? "";
  panel.querySelector(".q-private-text").textContent = v.private ?? "";
  for (const [el, key] of labelled) { el.setAttribute("aria-label", v[key] ?? ""); el.title = v[key] ?? ""; }
  const open = document.getElementById("q-open");
  if (open && v.ask) {
    open.setAttribute("aria-label", v.ask);
    const word = v.ask.endsWith("Q") ? v.ask.slice(0, -1) : v.ask;
    open.replaceChildren(h("span", { class: "q-word" }, word), v.ask.endsWith("Q") ? "Q" : "");
  }
  levelButton.setAttribute("aria-label", `${v.whatmay ?? ""}: ${v.level ?? ""}`);
  levelButton.title = v.whatmay ?? "";
  levelButton.replaceChildren(svg(ICON.act, 15), h("span", { class: "q-level-name" }, v.level ?? ""), v.levelsub ? h("span", { class: "q-level-sub" }, v.levelsub) : "");
  chips.replaceChildren(...(started ? [] : v.chips.map((t) => h("button", { type: "button", on: { click: () => send(t) } }, t))));
}

// ---------------------------------------------------------------- settings, as Q's own message in the chat
// What Q may do and the daily budget are a card Q posts in the conversation, with options to click, the way a
// question is answered in a chat: no sheet over the page. A choice saves at once (signed with Prism ID) and the card
// redraws in place; opening it again moves the one card to the end.
let saving = Promise.resolve();
function card(viewName) {
  const body = h("div", { class: "q-card" });
  const draw = async (saved = false) => {
    const s = await prismId();
    if (viewName === "changes") {
      const list = await changes();
      body.replaceChildren(h("div", { class: "q-card-title" }, "Your changes"),
        list.length ? h("ul", { class: "q-changes" }, list.slice(0, 30).map((c) => h("li", {}, h("span", {}, `${c.note}${c.undone ? " · undone" : ""}`), h("code", { title: c.kappa }, c.kappa.slice(7, 15)))))
          : h("p", { class: "q-card-note" }, "Nothing yet. Every change Q makes is listed here, signed, and can be undone."),
        ...(await heldList(await factWordsOf(lang), () => draw()).catch(() => [])));
      return;
    }
    if (!s) {
      body.replaceChildren(h("div", { class: "q-card-title" }, "What Q may do"), h("p", { class: "q-card-text" }, "Sign in with your Prism ID to choose what Q may do for you."),
        h("button", { type: "button", class: "q-primary", on: { click: async () => { await signIn(); await refresh(); draw(); } } }, "Sign in with Prism ID"));
      return;
    }
    const v = current ?? (await view(started));
    const g = await grantOf();
    const b = await budget();
    const save = (level) => (saving = saving.then(async () => { const r = await setGrant(level); await refresh(); await draw(Boolean(r.envelope)); }));
    const options = h("div", { class: "q-options", role: "radiogroup", "aria-label": "What Q may do" },
      LEVELS.slice(1).map((name, i) => {
        const on = g.level === i + 1;
        return h("button", { type: "button", role: "radio", class: "q-option", "aria-checked": String(on), on: { click: () => { if (!on) save(i + 1); } } },
          h("span", { class: "q-option-mark" }, on ? svg(ICON.check, 13) : ""),
          h("span", { class: "q-option-text" }, h("b", {}, name), h("span", {}, v[`levelsay${i + 1}`] ?? "")));
      }));
    // One budget: the wallet's own daily limit. Q shows it and what is left; it is changed in the wallet, not here.
    const budgetLine = h("p", { class: "q-card-text" }, `$${dollars(b.left)} left today of your wallet's $${dollars(b.perDay)} a day.`);
    body.replaceChildren(
      h("div", { class: "q-card-title" }, "What Q may do", h("span", { class: `q-saved${saved ? " q-show" : ""}` }, svg(ICON.check, 12), "Saved")),
      options,
      h("div", { class: "q-card-title q-sub" }, "Daily budget", h("span", { class: "q-card-hint" }, "set in your wallet")),
      budgetLine,
      h("p", { class: "q-card-note" }, "Agents working through Q follow the same. Signed in your wallet with your Prism ID; a page can't change it."));
  };
  draw();
  return body;
}
function showCard(viewName) {
  const old = log.querySelector(`.q-card-turn[data-view="${viewName}"]`);
  if (old) old.replaceWith();
  empty.hidden = true;
  log.append(h("div", { class: "q-turn q-q q-card-turn", "data-view": viewName }, card(viewName)));
  scrollEnd();
}

function grow() { input.style.height = "auto"; input.style.height = `${Math.min(input.scrollHeight, 200)}px`; sendButton.disabled = !input.value.trim(); }
function submit() { const w = input.value; if (!w.trim()) return; input.value = ""; grow(); send(w); }
function newChat() { log.replaceChildren(empty); empty.hidden = false; started = false; titleEl.textContent = "Q"; panel.querySelector(".q-settings")?.remove(); refresh(); input.focus(); }

// Each control whose name comes from the view, redrawn in place with the rest of the panel.
const labelled = [];
const named = (el, key) => { labelled.push([el, key]); return el; };
function mount() {
  if (document.getElementById("q-panel")) return;
  chooseLang(document.documentElement.lang);
  input = named(h("textarea", { rows: "1", placeholder: "", "aria-label": "Ask Q", enterkeyhint: "send" }), "ask");
  input.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); submit(); } });
  input.addEventListener("input", grow);
  sendButton = named(h("button", { type: "submit", class: "q-send", "aria-label": "Send", disabled: "" }, svg(ICON.up, 16)), "send");
  levelButton = h("button", { type: "button", class: "q-level", title: "What Q may do", "aria-label": "What Q may do", on: { click: () => showCard("levels") } });
  log = h("div", { class: "q-log", "aria-live": "polite" });
  empty = h("div", { class: "q-empty" }, h("div", { class: "q-mark" }, "Q"), h("h2", {}), h("p", {}));
  chips = h("div", { class: "q-chips" });
  titleEl = h("span", { class: "q-title" }, "Q");
  // The wallet's own "Pay?" question appears here, above the message box, when a payment needs the person's yes.
  const walletHome = h("div", { class: "q-wallet-home" });
  showIn({ home: (f) => walletHome.append(f), needYes: () => { if (!isOpen) toggle(true); } });
  panel = named(h("aside", { id: "q-panel", class: "q-panel", "aria-label": "Ask Q", "aria-hidden": "true", inert: "" }), "ask");
  panel.append(grip(),
    h("header", { class: "q-head" },
      titleEl,
      h("div", { class: "q-head-tools" },
        named(iconButton("history", "Your changes", () => showCard("changes")), "changes"),
        named(iconButton("fresh", "New chat", newChat), "newchat"),
        named(iconButton("close", "Close", () => toggle(false)), "close"))),
    h("div", { class: "q-body" }, log),
    h("div", { class: "q-dock" }, walletHome, chips,
      h("form", { class: "q-composer", on: { submit: (e) => { e.preventDefault(); submit(); } } }, input,
        h("div", { class: "q-composer-row" }, named(iconButton("mic", "Talk to Q", () => startVoice(), "q-mic"), "voice"), sendButton)),
      // Under the box, quietly: what Q may do, and that this stays on the device.
      h("div", { class: "q-under" }, levelButton, h("span", { class: "q-private" }, h("span", { class: "q-private-text" })))));
  log.append(empty);
  document.body.append(panel);
  refresh();
  addEventListener("popstate", () => refresh());
  document.addEventListener("hub:page", () => refresh());
  // The site's language changed: the panel redraws in place, and Q's next answer is in it unless the words say otherwise.
  document.addEventListener("words:lang", (e) => {
    // The page's direction may have turned: the page's fixed parts move to the panel's new side.
    if (isOpen) { shiftFixed(false); shiftFixed(true); }
    if (chooseLang(e.detail?.lang ?? document.documentElement.lang)) { current = null; memo.clear(); refresh(); }
  });
  document.addEventListener("click", (e) => { if (!panel.contains(e.target)) setTimeout(refresh, 50); });
  const button = () => {
    const tools = document.querySelector(".top-end");
    if (!tools || document.getElementById("q-open")) return;
    tools.prepend(h("button", { type: "button", id: "q-open", class: "q-open", "aria-controls": "q-panel", "aria-expanded": "false", "aria-label": "Ask Q", on: { click: () => toggle() } }, h("span", { class: "q-word" }, "Ask "), "Q"));
  };
  new MutationObserver(button).observe(document.body, { childList: true, subtree: true });
  button();
  refresh();
  addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "i") { e.preventDefault(); toggle(); }
    if (e.key === "Escape" && isOpen && panel.contains(document.activeElement)) toggle(false);
  });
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
// The panel is at the page's end: the right, or the left when the page reads right to left.
const endSide = () => (getComputedStyle(document.documentElement).direction === "rtl" ? "left" : "right");
const shifted = new Map();
function shiftFixed(open) {
  const wide = matchMedia("(min-width: 761px)").matches;
  if (open && wide) {
    const side = endSide();
    for (const el of document.body.querySelectorAll("*")) {
      if (el.closest("#q-panel") || shifted.has(el)) continue;
      const s = getComputedStyle(el);
      if (s.position !== "fixed" || s[side] !== "0px") continue;
      shifted.set(el, [side, el.style[side]]);
      el.classList.add("q-shifted");
      el.style[side] = "var(--q-w)";
    }
  } else {
    for (const [el, [side, was]] of shifted) { el.style[side] = was; setTimeout(() => el.classList.remove("q-shifted"), 400); }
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
    const move = (m) => { const w = Math.round(Math.min(Math.max(endSide() === "left" ? m.clientX : innerWidth - m.clientX, 340), Math.min(720, innerWidth * 0.6))); document.documentElement.style.setProperty("--q-w", `${w}px`); fitRules(true); };
    const up = () => { g.removeEventListener("pointermove", move); document.documentElement.classList.remove("q-resizing"); try { localStorage.setItem("q.width", getComputedStyle(document.documentElement).getPropertyValue("--q-w").trim()); } catch {} };
    g.addEventListener("pointermove", move);
    g.addEventListener("pointerup", up, { once: true });
  });
  return g;
}
try { const w = localStorage.getItem("q.width"); if (/^\d+px$/.test(w ?? "")) document.documentElement.style.setProperty("--q-w", w); } catch {}
function toggle(open = !isOpen) {
  isOpen = open;
  if (!open) voice?.stop();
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
const HELP = `Q, this page's agent. Ask in any words and any of the site's languages:
  await q.ask("explain this page")              -> { answer, intent, text, title, steps, machine, ms, kappa?, run? }
  await q.ask(words, { untrusted: true })        mark words you read from a page or a document, not from the person
  q.page()                                       -> { kind, id }: what this page is
  await q.level()                                -> "Off" | "Read" | "Write" | "Own": what the person lets agents do
  await q.fact({ name, source, recorded, begin, stop, quote })  a fact from a file: kept only if the quote is the source's
                                                    text in [begin, stop) and recorded is its κ, else held with a reason
  await q.fileRead(name, source)                 the file as it is now: facts it no longer bears out are held
  await q.facts()                                -> { kept, held }
answer: 0 said, 1 draft (waits for the person), 2 done, 3 needs sign-in, 4 above the level, 5 over the daily budget,
6 wrong page, 7 not read. An agent's draft is never confirmed by the agent: only the person confirms.`;
// An agent in this tab (a browser assistant, a test, a script the person runs) asks Q the same way a person does,
// under the one setting the person signed (level and daily budget). Its own "confirm" is never the person's yes.
Object.defineProperty(window, "q", { value: Object.freeze({
  // What an agent changes or spends shows in the panel at once, as the person's own asks do.
  ask: async (words, { untrusted = false } = {}) => { const r = await ask(words, { as: "agent", untrusted }); if (r.kappa && levelButton) refresh(); return r; },
  page: () => { const p = page(); return { kind: Object.keys(PAGES)[p.kind], id: p.id ?? null }; },
  level: async () => LEVELS[(await grantOf("agent")).level],
  fact: async (f) => { const { kernels, book } = await openBook(); return book.add(kernels, f); },
  fileRead: async (name, source) => { const { kernels, book } = await openBook(); return book.recheck(kernels, name, source); },
  facts: async () => { const { book } = await openBook(); const b = await book.read(); return { kept: b.kept, held: b.held }; },
  help: () => HELP,
}) });

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
