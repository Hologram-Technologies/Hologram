// The GitHub catalogue's pure part: the shelves read from its model (catalog.lex.tex), the question put to GitHub's repository search, and the rows read
// from its answer. No DOM and no network here; catalog-page.mjs asks and draws. The catalogue is GitHub's own search,
// asked from the person's device: Hologram keeps no index of its own and runs no server for it.
export const API = "https://api.github.com/search/repositories";
export const PER = 30;
/** GitHub's search gives at most this many results for one question. */
export const MOST = 1000;
/** The question asked when none is given. */
export const FIRST = "stars:>1000";
/** The shelves a surface holds: each button whose action is "shelf <question>", as [id, question]. Each shelf is one
 *  question, by topic; whether a repository runs is decided when it is opened, not by its shelf. */
export const shelvesOf = (elements) => (Array.isArray(elements) ? elements : []).filter((e) => e?.slot === "button" && /^shelf \S/.test(e.action ?? "")).map((e) => [e.id, e.action.slice(6).trim().slice(0, 200)]);
/** The filters a surface holds: each button whose action is "filter <key>:<value>", as [id, key, "key:value"]. */
export const filtersOf = (elements) => (Array.isArray(elements) ? elements : []).map((e) => [e?.id, /^filter ([a-z]{2,12}):(\S{1,40})$/.exec(e?.slot === "button" ? e.action ?? "" : "")]).filter(([, m]) => m).map(([id, m]) => [id, m[1], `${m[1]}:${m[2]}`]);
const without = (q, key) => String(q).replace(new RegExp(`(^|\\s)${key}:\\S+`, "g"), " ").replace(/\s+/g, " ").trim();
/** A question with filters put on it: a filter takes the place of the question's own word of the same key. */
export const withFilters = (q, filters = []) => filters.reduce((all, f) => { const key = /^([a-z]{2,12}):\S{1,40}$/.exec(String(f))?.[1]; return key ? `${without(all, key)} ${f}` : all; }, String(q ?? "").trim());
/** The same question for repositories with at most `most` stars, keeping its own lower bound. Answers come ranked by
 *  stars and GitHub gives the first 1000 of them; asked again from the last star count shown, the next 1000 follow. */
export function below(q, most) {
  const n = Math.max(Math.trunc(Number(most)) || 0, 0), m = /(?:^|\s)stars:(?:>(=?)(\d+)|(\d+)\.\.\d+)/.exec(String(q));
  const from = !m ? 0 : m[3] !== undefined ? Number(m[3]) : Number(m[2]) + (m[1] ? 0 : 1);
  return `${without(q, "stars")} stars:${Math.min(from, n)}..${n}`.trim();
}
const NAME = /^[A-Za-z0-9_.-]{1,100}$/;
const AVATAR = /^https:\/\/avatars\.githubusercontent\.com\//;
const cut = (v, n) => (typeof v === "string" ? v.slice(0, n) : "");

/** "owner/repo" from what was typed (owner/repo, or a github.com address of a repository), else null. */
export function addressOf(typed) {
  const m = /^(?:https?:\/\/(?:www\.)?github\.com\/)?([^/\s]+)\/([^/\s#?]+?)(?:\.git)?\/?$/i.exec(String(typed).trim());
  if (!m || !NAME.test(m[1]) || !NAME.test(m[2]) || m[1].startsWith(".") || m[2].startsWith(".")) return null;
  return `${m[1]}/${m[2]}`;
}
/** The words a person typed, as a search over names, descriptions and topics. */
export const wordsQuery = (typed) => `${String(typed).trim().slice(0, 120)} in:name,description,topics`;
/** The address of one page of answers. The page is held to 1..34, since 34 pages of 30 pass GitHub's 1000. */
export function questionOf({ q, page = 1 } = {}) {
  const query = String(q ?? "").trim().slice(0, 200) || FIRST, n = Math.min(Math.max(Math.trunc(Number(page)) || 1, 1), 34);
  return `${API}?q=${encodeURIComponent(query)}&sort=stars&order=desc&per_page=${PER}&page=${n}`;
}
/** The address of one repository's own record, for a card made from a pasted address. */
export const recordOf = (address) => (addressOf(address) === address ? `https://api.github.com/repos/${address}` : null);
/** A repository's cover: the picture GitHub makes for every repository. One fixed address, no API question. */
export const coverOf = (address) => (addressOf(address) === address ? `https://opengraph.githubassets.com/1/${address}` : "");
/** Where a repository is opened and run: the shell's own project page, which imports it, holds every file to its git id, and
 *  runs it. Only the running app is asked for: no editor and no address bar. The app's page is drawn at a preview
 *  zone (preview-host.mjs); the zones this page was given are handed on. It is asked for as an embedded page (embed=1):
 *  framed by this page, which is not cross-origin isolated, it cannot be isolated either (sw.js), and must not claim to be, and with none the project page uses its own. */
const ZONE = /^[a-z0-9]([a-z0-9.-]{0,251}[a-z0-9])?(:\d{1,5})?$/;
/** The preview zones a page was given (?zones=a,b), as names only: host or host:port, at most four. */
export const zonesOf = (given) => String(given ?? "").split(",").map((z) => z.trim().toLowerCase()).filter((z) => ZONE.test(z)).slice(0, 4);
/**
 * The shell's origin seen from this page's own. The catalogue shows strangers' text, so in the app it has an origin of its
 * own, page.<κ> under localhost (hologram://page.<κ>.localhost; http://hologram.page.<κ>.localhost on Windows and
 * Android; http://page.<κ>.localhost:<port> in a development build), and the shell is at that scheme's localhost.
 * Anywhere else the page is on the shell's own origin, and that origin is given back.
 */
export function shellOf(at) {
  const { protocol, hostname, port, origin } = new URL(String(at));
  const page = /^(hologram\.)?page\.[a-z2-7]{52}\.localhost$/.exec(hostname);
  if (!page) return origin;
  if (protocol === "hologram:") return "hologram://localhost";
  return page[1] ? "http://hologram.localhost" : `http://localhost${port ? `:${port}` : ""}`;
}
/** The address of the shell's project page for a repository, from the shell's origin (shellOf); a relative one when that is this page's. */
export const runOf = (address, zones = [], shell = null) => (addressOf(address) === address ? `${shell ? `${shell}/` : "./"}project.html?github=${encodeURIComponent(address)}&embed=1&view=preview&hideNavigation=1&zenMode=1${zonesOf(zones.join(",")).length ? `&zones=${encodeURIComponent(zonesOf(zones.join(",")).join(","))}` : ""}` : null);
/** The project page for a repository as a page of its own: preview only, with the page's bar (title, status, Start clean). */
export const pageOf = (address, zones = [], shell = null) => (addressOf(address) === address ? `${shell ? `${shell}/` : "./"}project.html?github=${encodeURIComponent(address)}&view=preview${zonesOf(zones.join(",")).length ? `&zones=${encodeURIComponent(zonesOf(zones.join(",")).join(","))}` : ""}` : null);
/** 1234 as "1.2k", 48211 as "48k". */
export const countOf = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}m` : n >= 1e3 ? `${(n / 1e3).toFixed(n >= 1e4 ? 0 : 1)}k` : String(Math.max(0, Math.trunc(n) || 0)));
/**
 * GitHub's answer as plain rows: { found, total, rows }. Nothing is taken as markup; every field is cut to text, a
 * row whose name is not a repository name is dropped, and a picture is kept only from GitHub's avatar host.
 */
export function rowsOf(body) {
  const found = Number(body?.total_count) || 0, rows = [];
  for (const r of Array.isArray(body?.items) ? body.items.slice(0, PER) : []) {
    const address = addressOf(cut(r?.full_name, 220)); if (!address || address !== r.full_name) continue;
    rows.push({ address, title: address.split("/")[1], owner: address.split("/")[0], about: cut(r.description, 220), stars: Math.max(0, Math.trunc(Number(r.stargazers_count)) || 0), language: cut(r.language, 24),
      licence: r.license?.spdx_id && r.license.spdx_id !== "NOASSERTION" ? cut(r.license.spdx_id, 24) : "", avatar: AVATAR.test(r.owner?.avatar_url ?? "") ? `${r.owner.avatar_url}${r.owner.avatar_url.includes("?") ? "&" : "?"}s=96` : "" });
  }
  return { found, total: Math.min(found, MOST), rows };
}
/** What is kept of an answer: only the fields rowsOf reads. */
export const slimOf = (body) => ({ total_count: Number(body?.total_count) || 0, items: (Array.isArray(body?.items) ? body.items : []).slice(0, PER).map((r) => ({ full_name: r?.full_name, description: r?.description, stargazers_count: r?.stargazers_count, language: r?.language, license: r?.license ? { spdx_id: r.license.spdx_id } : null, owner: { avatar_url: r?.owner?.avatar_url } })) });
