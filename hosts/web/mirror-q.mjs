// mirror-q.mjs: rules for Q on the open web, with no language model. Each takes plain text and gives a decision a test
// can check: which link or button a person's words name (matchLinks), what a consent banner's button does
// (buttonKind), and a page as parts and a brief made of each part's first sentence (outlineOf).
// pressConsent is not written here: LIST is the complete list of answers of MirrorConsent.lex.tex, and openAnswers
// reads it. LIST is the text of mirror-consent.answers, which Lean proves is the model's. A request the reader
// refuses is left, as it was. buttonKind classifies words and is left as it is.
import { openAnswers } from "./browser-act.mjs";

/** Words as compared: lower case, letters and digits only, single spaces. */
export const wordsOf = (s) => String(s ?? "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/**
 * The link or button the words name, among items { text, href }. Scores: the same words 3, starting with them 2,
 * holding all of them 1. Gives { pick, score } for one best; several with exactly the words give the first on screen
 * ({ pick, others }); several only partly matching give { several: [...] }; or { none: true }.
 */
export function matchLinks(words, items) {
  const want = wordsOf(words);
  if (!want) return { none: true };
  const parts = want.split(" ");
  const scored = items.map((it, i) => {
    const t = wordsOf(it.text);
    const score = !t ? 0 : t === want ? 3 : t.startsWith(`${want} `) ? 2 : parts.every((p) => ` ${t} `.includes(` ${p} `)) ? 1 : 0;
    return { i, score, it };
  }).filter((x) => x.score > 0);
  if (!scored.length) return { none: true };
  const best = Math.max(...scored.map((x) => x.score));
  const top = scored.filter((x) => x.score === best);
  const targets = new Set(top.map((x) => x.it.href || `#${wordsOf(x.it.text)}`));
  // Several links with exactly these words (a menu's "World" and a footer's): the first one on screen is pressed, as
  // a person would, and how many others there were is said.
  if (targets.size > 1 && best === 3) { const first = top.find((x) => x.it.inView) ?? top[0]; return { pick: first.i, score: best, text: first.it.text, href: first.it.href ?? null, others: top.length - 1 }; }
  if (targets.size > 1) return { several: top.slice(0, 8).map((x) => ({ index: x.i, text: x.it.text, href: x.it.href ?? null })) };
  return { pick: top[0].i, score: best, text: top[0].it.text, href: top[0].it.href ?? null };
}

// ---- consent banners
export const BUTTON = { decline: 0, accept: 1, settings: 2, other: 3 };
const DECLINE = /^(reject|decline|refuse|deny|disagree)( all| all cookies| cookies| optional cookies| non essential cookies| and close)?$|^(only|use only|accept only|allow only|accept|allow|use) (strictly )?(necessary|essential|required)( cookies)?( only)?$|^(necessary|essential|required)( cookies)? only$|^continue without accepting$|^no thanks$/;
const ACCEPT = /\b(accept|agree|allow|consent|got it|i understand)\b|^ok(ay)?$|^continue$|^yes\b/;
const SETTINGS = /\b(settings|preferences|manage|options|customi[sz]e|choices|more information|learn more|details)\b/;

/** What a consent banner's button does, by its words. Decline is tested first ("accept only necessary" declines). */
export function buttonKind(text) {
  const t = wordsOf(text);
  if (!t || t.length > 60) return BUTTON.other;
  if (DECLINE.test(t)) return BUTTON.decline;
  if (SETTINGS.test(t)) return BUTTON.settings;
  if (ACCEPT.test(t)) return BUTTON.accept;
  return BUTTON.other;
}

export const LIST = "3 2 2\n000010000000000000000000000000000000";
const pressListed = openAnswers(LIST);

/** The model's pressConsent: 1 press it, 0 leave it. */
export function pressConsent(kind, on, inBanner) {
  try { return pressListed(kind, on, inBanner); }
  catch { return 0; }
}

/** Whether an element's own names say it is a consent banner. */
export const BANNER = /consent|cookie|gdpr|privacy|cmp\b|cmp-|onetrust|didomi|truste|sp_message|qc-cmp|fc-consent|usercentrics|cookiebot/i;

// ---- a page as parts
const sentenceOf = (raw) => { const text = String(raw).replace(/\[(\d+|[a-z]|citation needed)\]/g, ""); const m = String(text).replace(/\s+/g, " ").trim().match(/^.{20,}?[.!?](?=\s|$)/); return (m ? m[0] : String(text).replace(/\s+/g, " ").trim()).slice(0, 240); };

/**
 * A page's text as parts, from blocks [{ heading: level 1..6 | 0, text }] in document order: each heading starts a
 * part; a part longer than `most` words is split. Gives { parts: [{ heading, level, words, first, text }], brief }.
 */
export function outlineOf(blocks, { most = 600 } = {}) {
  const parts = [];
  let cur = { heading: "", level: 0, text: [] };
  const close = () => { const text = cur.text.join("\n").trim(); if (text || cur.heading) parts.push({ heading: cur.heading, level: cur.level, text }); };
  for (const b of blocks) {
    if (b.heading) { close(); cur = { heading: String(b.text).trim().slice(0, 200), level: b.heading, text: [] }; }
    else if (String(b.text).trim()) cur.text.push(String(b.text).trim());
  }
  close();
  const out = [];
  for (const p of parts) {
    const words = p.text.split(/\s+/).filter(Boolean);
    if (words.length <= most) { out.push(p); continue; }
    for (let i = 0; i < words.length; i += most) out.push({ heading: i ? `${p.heading} (${i / most + 1})` : p.heading, level: p.level, text: words.slice(i, i + most).join(" ") });
  }
  const done = out.map((p) => ({ heading: p.heading, level: p.level, words: p.text.split(/\s+/).filter(Boolean).length, first: p.text ? sentenceOf(p.text) : "", text: p.text }));
  return { parts: done, brief: done.filter((p) => p.first).slice(0, 12).map((p) => (p.heading ? `${p.heading}: ${p.first}` : p.first)) };
}

// ---- a site that refuses an automated browser
const WALL = /^(pardon our interruption|just a moment|attention required|access denied|403 forbidden|forbidden|are you a robot|verify you are human|performing security verification|please verify you are a human|bot or not|robot check|security check|request blocked|you have been blocked)$/;
/** Whether the page is a site's refusal of an automated browser, by the answer's status, or a title that is only a refusal or a check. Such a
 * page is said plainly and opened in the person's own browser; it is never worked around. */
export function refusedHere({ status = 200, title = "" }) {
  if (status === 401 || status === 403 || status === 429) return true;
  // The check may carry the site's name beside it ("Bloomberg - Are you a robot?"): each part is tried alone.
  return String(title).split(/\s[-|–—:]\s/).some((part) => WALL.test(wordsOf(part)));
}

// A public read (mirror-host.mjs /mirror/public) reaches only public web addresses: not this machine, not the local
// network, and no user name or password in the address.
const LOCAL = /^(localhost|.*\.localhost|.*\.local|.*\.internal|0\.0\.0\.0|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|169\.254\.\d+\.\d+|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d+\.\d+|\[?::1?\]?|\[?f[cd][0-9a-f]*:.*|\[?fe80:.*)$/i;
export const publicOK = (address) => { try { const u = new URL(address); return (u.protocol === "https:" || u.protocol === "http:") && !LOCAL.test(u.hostname) && !u.username && !u.password; } catch { return false; } };
