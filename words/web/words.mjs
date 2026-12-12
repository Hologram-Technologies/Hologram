// holohub.io in the reader's language. This file decides nothing about a sentence: the words kernel (words/app)
// admitted every one in a table before it shipped. Here the page only
//   1. picks the language from what the browser says the reader prefers (navigator.languages), or from the
//      reader's own choice, kept on this device; nothing is sent anywhere and no address is looked up;
//   2. opens that language's table and checks its bytes against the address the index names;
//   3. swaps each English sentence for its admitted translation, found by the BLAKE3 of the English;
//   4. marks a sentence that has no translation yet: it stays English, with lang="en" and a dotted underline.
// Numbers, dates and money are formatted by the browser's own Intl for the reader's locale.

const KEY = "holohub.lang";
// U+2063, invisible: rides with an untranslated sentence through the page's own drawing, so the sentence can be
// marked where it lands, in text or in an attribute, whatever values were filled into it.
const MARK = "⁣";

// The order the words kernel and Q count languages in.
const ORDER = ["en", "es", "fr", "de", "pt", "it", "ru", "zh", "ja", "ko", "hi", "ar", "tlh", "haw", "uk", "ht", "id", "tr", "bn", "vi", "ur", "fa", "th", "ta", "te", "mr", "fil", "pl", "nl", "sv", "el", "cs", "ro", "hu", "sw", "ha", "am", "he", "zh-Hant"];

/** The language to show. The words kernel decides (chosenLanguage, proved: a stored choice wins, then the first
 *  preferred language that ships, then the machine's own language, then the device's time zone, else English;
 *  Traditional Chinese is never given Simplified). This only reports to it what the device says, and reads its answer. */
export async function negotiate(kernel, preferred, shipped, stored) {
  const at = (code) => { const i = ORDER.indexOf(code); return i < 0 ? 255 : i; };
  const tags = [];
  for (const tag of preferred ?? []) {
    try { const l = new Intl.Locale(tag).maximize(); tags.push(at(l.language), l.language === "zh" && l.script !== "Hans" ? 1 : 0); } catch {}
  }
  const ship = shipped.map(at).filter((i) => i < 255);
  // The machine's own language and its time zone, both read on the device and sent nowhere; the kernel weighs them
  // after the browser's list, and English when none of them names a table that ships.
  const system = [255, 0];
  let zone = new Uint8Array();
  try {
    const o = Intl.DateTimeFormat().resolvedOptions();
    const l = new Intl.Locale(o.locale).maximize();
    system[0] = at(l.language); system[1] = l.language === "zh" && l.script !== "Hans" ? 1 : 0;
    zone = new TextEncoder().encode(o.timeZone ?? "").slice(0, 64);
  } catch {}
  const req = new Uint8Array([78, stored ? at(stored) : 255, ship.length, ...ship, tags.length / 2, ...tags, ...system, zone.length, ...zone]);
  const answer = Number(new TextDecoder().decode(await kernel.dispatch(req)).trim());
  return ORDER[answer] ?? "en";
}

/** The region the browser's own locale names, if any. A hint only; never used to decide what a person may do. */
export function regionOf(preferred, lang) {
  // The region written with the language shown comes first (ar-EG over an earlier fr-CA), then any other.
  const tags = [...(preferred ?? [])];
  const own = tags.filter((t) => { try { return new Intl.Locale(t).language === lang; } catch { return false; } });
  for (const tag of [...own, ...tags]) {
    try { const r = new Intl.Locale(tag).maximize().region; if (r) return r; } catch {}
  }
  return null;
}

// The hub's English short count (web/count.mjs shortCount): 3,248,961 is 3.2M, never rounded up.
function shortEnglish(n = 0) {
  if (!Number.isInteger(n) || n < 1000) return String(n);
  const [unit, letter] = n >= 1e6 ? [1e6, "M"] : [1e3, "k"];
  const tenths = Math.floor((n * 10) / unit);
  if (tenths >= 1000) return `${Math.floor(tenths / 10)}${letter}`;
  return `${Math.floor(tenths / 10)}${tenths % 10 ? `.${tenths % 10}` : ""}${letter}`;
}

export async function start({ base, blake3Hex, load, languages = globalThis.navigator?.languages, storage = globalThis.localStorage }) {
  const enc = new TextEncoder();
  const index = await (await fetch(new URL("packs/index.json", base))).json();
  const shipped = Object.keys(index.languages);
  let stored = null;
  try { stored = storage?.getItem(KEY) ?? null; } catch {}
  // The words kernel, checked against the address the index names before it is asked anything.
  const holo = new URL("holohub-words.holo", base).href;
  const kernel = await load(holo);
  if (!kernel.identities?.verified) throw new Error("the words kernel failed its identity check");
  const names = new Set(index.names);
  const kappaOf = new Map();
  const kappa = (s) => { let k = kappaOf.get(s); if (!k) { k = `blake3:${blake3Hex(enc.encode(s))}`; kappaOf.set(s, k); } return k; };
  const OWN = { tlh: "tlhIngan Hol", haw: "ʻŌlelo Hawaiʻi", ht: "Kreyòl ayisyen" };
  const endonym = (code) => { if (OWN[code]) return OWN[code]; try { return new Intl.DisplayNames([code], { type: "language" }).of(code); } catch { return code; } };

  // The one language the page is in. Every sentence, figure and date below reads it when it is drawn, so a change
  // of language redraws everything at once (words kernel: a_choice_takes_effect_at_once, one_language_at_a_time).
  const now = { lang: "en", locale: "en", region: null, dir: "ltr", state: "", entries: {}, plurals: {}, refusedPack: null, here: "English" };
  const packs = new Map();
  async function open(lang) {
    const region = regionOf(languages, lang);
    let locale = lang;
    try { locale = new Intl.Locale(lang, region ? { region } : {}).toString(); } catch {}
    let entries = {}, plurals = {}, dir = "ltr", state = "", refusedPack = null;
    if (lang !== "en") {
      let pack = packs.get(lang);
      if (!pack) {
        const bytes = new Uint8Array(await (await fetch(new URL(`packs/${lang}.json`, base))).arrayBuffer());
        const want = index.languages[lang].kappa;
        pack = `blake3:${blake3Hex(bytes)}` === want ? JSON.parse(new TextDecoder().decode(bytes)) : { refused: want };
        packs.set(lang, pack);
      }
      if (pack.refused) refusedPack = pack.refused; // bytes do not match their address: shown in English, all marked
      else { entries = pack.entries; plurals = pack.plurals ?? {}; dir = pack.dir; state = pack.state; }
    }
    Object.assign(now, { lang, locale, region, dir, state, entries, plurals, refusedPack, here: endonym(lang) });
  }
  await open(await negotiate(kernel, languages, shipped, stored));
  let missing = 0;
  const listeners = new Set();
  // Plural forms: a translated sentence may carry one form per plural category of its language (Russian: one, few,
  // many, other), each admitted by the kernel on its own; the figure filled in picks the form.
  const formsOf = new Map();

  const words = {
    get lang() { return now.lang; }, get locale() { return now.locale; }, get region() { return now.region; },
    get dir() { return now.dir; }, get state() { return now.state; }, get here() { return now.here; },
    get refusedPack() { return now.refusedPack; },
    shipped: ["en", ...shipped],
    get missing() { return missing; },
    /** The sentence in the reader's language; untranslated English carries MARK so the page marks it. */
    say(en) {
      if (now.lang === "en" || typeof en !== "string" || !en) return en;
      const k = kappa(en);
      const t = now.entries[k];
      if (t !== undefined) { const forms = now.plurals[k]; if (forms) formsOf.set(t, forms); return t; }
      if (names.has(k)) return en;
      missing += 1;
      return MARK + en;
    },
    /** The same without the mark: for words that are sent on, such as a question Q is asked. */
    plain(en) { const s = words.say(en); return typeof s === "string" ? s.replaceAll(MARK, "") : s; },
    /** A screen record from the site kernel whose sentences read the current language each time they are drawn. */
    screen(tree) {
      const live = (v) => {
        if (Array.isArray(v)) { const a = []; v.forEach((x, i) => put(a, i, x)); return a; }
        if (v && typeof v === "object") { const o = {}; for (const [k, x] of Object.entries(v)) put(o, k, x); return o; }
        return v;
      };
      const put = (o, k, x) => {
        if (typeof x === "string" && isSentence(x)) Object.defineProperty(o, k, { get: () => words.say(x), enumerable: true, configurable: true });
        else o[k] = live(x);
      };
      return live(tree);
    },
    /** `{name}` slots filled; numbers written for the reader's locale; the plural form the first figure asks for. */
    fill(t, vars) {
      const nf = new Intl.NumberFormat(now.locale);
      let text = String(t);
      const forms = formsOf.get(text);
      if (forms) {
        const n = Object.values(vars ?? {}).find((v) => typeof v === "number");
        if (n !== undefined) text = forms[new Intl.PluralRules(now.locale).select(n)] ?? forms.other ?? text;
      }
      return text.replace(/\{(\w+)\}/g, (_, k) => { const v = vars?.[k]; return typeof v === "number" ? nf.format(v) : v ?? ""; });
    },
    /** A count in short, never more than the count itself (HK-105), in the reader's own way of writing it: 3.2M,
     *  3,2 млн, 320万, 3.2 मि॰. Rounded down, so a short figure never claims more than there is. */
    count(n = 0) {
      if (now.lang === "en") return shortEnglish(n); // the hub's own English rule, as before
      if (!Number.isInteger(n) || n < 1000) return new Intl.NumberFormat(now.locale).format(n);
      try { return new Intl.NumberFormat(now.locale, { notation: "compact", maximumFractionDigits: 1, roundingMode: "floor" }).format(n); }
      catch { return String(n); }
    },
    /** A decimal figure with its unit (GB, MB): the unit as written, the figure in the reader's locale. */
    figure(x, digits = 1) { return new Intl.NumberFormat(now.locale, { maximumFractionDigits: digits }).format(x); },
    date(d, options) { return d ? new Date(d).toLocaleDateString(now.locale, options) : ""; },
    /** How long ago, in the reader's words: "3 minutes ago", "il y a 3 minutes", "3 分钟前". */
    ago(d) {
      const s = (new Date(d).getTime() - Date.now()) / 1000;
      const rtf = new Intl.RelativeTimeFormat(now.locale, { numeric: "auto" });
      for (const [unit, size] of [["year", 31536000], ["month", 2592000], ["week", 604800], ["day", 86400], ["hour", 3600], ["minute", 60]]) {
        if (Math.abs(s) >= size) return rtf.format(Math.round(s / size), unit);
      }
      return rtf.format(0, "second");
    },
    /** A language's name in the reader's language: for a model's languages, a facet. */
    languageName(code) { try { return new Intl.DisplayNames([now.locale], { type: "language" }).of(code); } catch { return code; } },
    /** Money given as a whole number of base units (hologram.wallet/1: decimals 6 for USDC, shown as USD). */
    money(units, currency, decimals = 2) { return new Intl.NumberFormat(now.locale, { style: "currency", currency }).format(Number(units) / 10 ** decimals); },
    /** Choose a language: kept on this device, and the whole page, Q's panel with it, drawn again in it at once. */
    async choose(code) {
      // The kernel decides here too: an unknown choice changes nothing (an_unknown_choice_changes_nothing).
      if ((await negotiate(kernel, [], shipped, code)) !== code) return;
      await open(code);
      try { storage?.setItem(KEY, code); } catch {}
      missing = 0;
      for (const f of listeners) f(words);
    },
    onChange(f) { listeners.add(f); return () => listeners.delete(f); },
    endonym,
  };
  // Which strings of a screen are sentences: those the catalogue lists (by address), so a value that is data, a
  // key or a route is never touched.
  const listed = new Set(index.sentences ?? []);
  const isSentence = (s) => listed.has(kappa(s)) || names.has(kappa(s));
  return words;
}

/** Marks what is still English, sets the page's language and direction, and puts the picker in the header. */
export function project(words, { doc = document, pickerHost = ".top-tools" } = {}) {
  const html = doc.documentElement;
  const settle = () => { html.lang = words.lang; html.dir = words.dir; html.dataset.words = words.lang; };
  settle();
  const note = () => `${words.here}: not translated yet`;
  const markText = (node) => {
    if (!node.nodeValue.includes(MARK)) return;
    node.nodeValue = node.nodeValue.replaceAll(MARK, "");
    const el = node.parentElement;
    if (el && !el.closest("[data-words-english]")) { el.lang = "en"; el.dir = "ltr"; el.dataset.wordsEnglish = ""; if (!el.title) { el.title = note(); el.dataset.wordsNote = ""; } }
  };
  const markAttrs = (el) => {
    for (const a of ["placeholder", "aria-label", "title", "alt"]) {
      const v = el.getAttribute?.(a);
      if (v && v.includes(MARK)) { el.setAttribute(a, v.replaceAll(MARK, "")); el.dataset.wordsEnglishAttr = a; }
    }
  };
  const sweep = (root) => {
    if (root.nodeType === 3) return markText(root);
    if (root.nodeType !== 1) return;
    markAttrs(root);
    const walker = doc.createTreeWalker(root, 5);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) n.nodeType === 3 ? markText(n) : markAttrs(n);
  };
  const picker = () => {
    const host = doc.querySelector(pickerHost);
    if (!host || host.querySelector(".words-picker")) return;
    const wrap = doc.createElement("div");
    wrap.className = "words-picker";
    const button = doc.createElement("button");
    button.type = "button";
    button.className = "words-button";
    button.setAttribute("aria-haspopup", "menu");
    button.title = words.here;
    button.textContent = words.lang.toUpperCase();
    const menu = doc.createElement("div");
    menu.className = "menu words-menu";
    menu.setAttribute("role", "menu");
    menu.hidden = true;
    for (const code of words.shipped) {
      const item = doc.createElement("button");
      item.type = "button";
      item.setAttribute("role", "menuitemradio");
      item.setAttribute("aria-checked", String(code === words.lang));
      // Each language in its own name and script (isolated, so Arabic stays in line), with its name in the page's language beside it.
      const own = doc.createElement("span");
      own.className = "words-own";
      own.lang = code;
      own.dir = "auto";
      const name = words.endonym(code);
      own.textContent = code === "tlh" ? name : name.charAt(0).toLocaleUpperCase(code) + name.slice(1);
      item.append(own);
      let gloss = "";
      try { gloss = new Intl.DisplayNames([words.lang], { type: "language" }).of(code) || ""; } catch {}
      if (gloss && gloss !== code && gloss.toLocaleLowerCase() !== name.toLocaleLowerCase()) {
        const g = doc.createElement("span");
        g.className = "words-gloss";
        g.textContent = gloss;
        item.append(g);
      }
      item.addEventListener("click", () => words.choose(code));
      menu.append(item);
    }
    // Owner 2026-12-12: unreviewed machine drafts ship, marked as such on the page.
    if (words.lang !== "en" && /draft/.test(words.state || "")) {
      const note = doc.createElement("p");
      note.className = "words-draft";
      note.textContent = words.say("Machine translation, not yet reviewed.");
      menu.append(note);
      button.dataset.draft = "";
      button.title = `${words.here} · ${note.textContent.replace(/\u2063/g, "")}`;
    }
    button.addEventListener("click", (e) => {
      e.stopPropagation();
      menu.hidden = !menu.hidden;
      // Placed against the window, so a header that clips its overflow cannot hide it; mirrored in right to left.
      const r = button.getBoundingClientRect();
      menu.style.top = `${r.bottom + 6}px`;
      if (words.dir === "rtl") { menu.style.left = `${r.left}px`; menu.style.right = "auto"; }
      else { menu.style.right = `${doc.documentElement.clientWidth - r.right}px`; menu.style.left = "auto"; }
    });
    doc.addEventListener("click", () => { menu.hidden = true; });
    menu.addEventListener("keydown", (e) => { if (e.key === "Escape") { menu.hidden = true; button.focus(); } });
    wrap.append(button, menu);
    host.prepend(wrap);
  };
  // A new language: everything drawn again in it, in place, with no reload. Marks left from the last language go;
  // the hub and Q's panel draw themselves again from records whose sentences read the new language.
  const redraw = () => {
    settle();
    for (const el of doc.querySelectorAll("[data-words-english]")) {
      el.removeAttribute("data-words-english"); el.removeAttribute("lang"); el.removeAttribute("dir");
      if (el.hasAttribute("data-words-note")) { el.removeAttribute("title"); el.removeAttribute("data-words-note"); }
    }
    for (const p of doc.querySelectorAll(".words-picker")) p.remove();
    globalThis.holohubRedraw?.();
    sweep(doc.body);
    picker();
    doc.dispatchEvent(new CustomEvent("words:lang", { detail: { lang: words.lang, dir: words.dir, locale: words.locale } }));
  };
  words.onChange(redraw);
  sweep(doc.body);
  picker();
  new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === "characterData") markText(r.target);
      else if (r.type === "attributes") markAttrs(r.target);
      else for (const n of r.addedNodes) sweep(n);
    }
    picker();
  }).observe(doc.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["placeholder", "aria-label", "title", "alt"] });
  doc.dispatchEvent(new CustomEvent("words:lang", { detail: { lang: words.lang, dir: words.dir, locale: words.locale } }));
}
