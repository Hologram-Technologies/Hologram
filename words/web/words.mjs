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
export const SHIPPED_ORDER = ["en", "es", "fr", "de", "pt", "it", "ru", "zh", "ja", "ko", "hi", "ar"];

/** The language to show: the reader's stored choice, else the first of the browser's languages the hub ships. */
export function negotiate(preferred, shipped, stored) {
  if (stored && (stored === "en" || shipped.includes(stored))) return stored;
  for (const tag of preferred ?? []) {
    let loc;
    try { loc = new Intl.Locale(tag).maximize(); } catch { continue; }
    if (loc.language === "en") return "en";
    // Chinese tables are Simplified: a reader who reads Traditional is not given them.
    if (loc.language === "zh" && loc.script !== "Hans") continue;
    if (shipped.includes(loc.language)) return loc.language;
  }
  return "en";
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

export async function start({ base, blake3Hex, languages = globalThis.navigator?.languages, storage = globalThis.localStorage }) {
  const enc = new TextEncoder();
  const index = await (await fetch(new URL("packs/index.json", base))).json();
  const shipped = Object.keys(index.languages);
  let stored = null;
  try { stored = storage?.getItem(KEY) ?? null; } catch {}
  const lang = negotiate(languages, shipped, stored);
  const region = regionOf(languages, lang);
  // The locale numbers and dates are written in: the language shown, with the reader's own region.
  let locale = lang;
  try { locale = new Intl.Locale(lang, region ? { region } : {}).toString(); } catch {}
  const names = new Set(index.names);
  const kappaOf = new Map();
  const kappa = (s) => { let k = kappaOf.get(s); if (!k) { k = `blake3:${blake3Hex(enc.encode(s))}`; kappaOf.set(s, k); } return k; };
  let entries = {}, dir = "ltr", state = "", refusedPack = null;
  if (lang !== "en") {
    const bytes = new Uint8Array(await (await fetch(new URL(`packs/${lang}.json`, base))).arrayBuffer());
    const want = index.languages[lang].kappa;
    if (`blake3:${blake3Hex(bytes)}` === want) {
      const pack = JSON.parse(new TextDecoder().decode(bytes));
      entries = pack.entries; dir = pack.dir; state = pack.state;
    } else {
      refusedPack = want; // bytes do not match their address: shown in English, all of it marked
    }
  }
  const OWN = { tlh: "tlhIngan Hol", haw: "ʻŌlelo Hawaiʻi" };
  const endonym = (code) => { if (OWN[code]) return OWN[code]; try { return new Intl.DisplayNames([code], { type: "language" }).of(code); } catch { return code; } };
  const here = endonym(lang);
  let missing = 0;

  const words = {
    lang, locale, region, dir, state, shipped: ["en", ...shipped], refusedPack, here,
    get missing() { return missing; },
    /** The sentence in the reader's language; untranslated English carries MARK so the page marks it. */
    say(en) {
      if (lang === "en" || typeof en !== "string" || !en) return en;
      const k = kappa(en);
      const t = entries[k];
      if (t !== undefined) return t;
      if (names.has(k)) return en;
      missing += 1;
      return MARK + en;
    },
    /** The same without the mark: for words that are sent on, such as a question Q is asked. */
    plain(en) { const s = words.say(en); return typeof s === "string" ? s.replaceAll(MARK, "") : s; },
    /** A screen record from the site kernel, with each sentence the catalogue lists in the reader's language. */
    screen(tree) {
      if (lang === "en") return tree;
      const walk = (v) => {
        if (typeof v === "string") return isSentence(v) ? words.say(v) : v;
        if (Array.isArray(v)) return v.map(walk);
        if (v && typeof v === "object") { const o = {}; for (const [k, x] of Object.entries(v)) o[k] = walk(x); return o; }
        return v;
      };
      return walk(tree);
    },
    /** `{name}` slots filled, numbers written for the reader's locale. */
    fill(t, vars) {
      const nf = new Intl.NumberFormat(locale);
      return String(t).replace(/\{(\w+)\}/g, (_, k) => { const v = vars?.[k]; return typeof v === "number" ? nf.format(v) : v ?? ""; });
    },
    date(d, options) { return d ? new Date(d).toLocaleDateString(locale, options) : ""; },
    /** Money given as a whole number of base units (hologram.wallet/1: decimals 6 for USDC, shown as USD). */
    money(units, currency, decimals = 2) { return new Intl.NumberFormat(locale, { style: "currency", currency }).format(Number(units) / 10 ** decimals); },
    /** Choose a language: kept on this device, then the page is drawn again in it. */
    choose(code) { try { storage?.setItem(KEY, code); } catch {} globalThis.location?.reload(); },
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
  html.lang = words.lang;
  html.dir = words.dir;
  html.dataset.words = words.lang;
  const note = `${words.here}: not translated yet`;
  const markText = (node) => {
    if (!node.nodeValue.includes(MARK)) return;
    node.nodeValue = node.nodeValue.replaceAll(MARK, "");
    const el = node.parentElement;
    if (el && !el.closest("[data-words-english]")) { el.lang = "en"; el.dir = "ltr"; el.dataset.wordsEnglish = ""; el.title ||= note; }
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
    wrap.append(button, menu);
    host.prepend(wrap);
  };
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
