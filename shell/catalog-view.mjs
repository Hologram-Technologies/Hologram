// The GitHub catalogue's pure part: the shelves, the question put to GitHub's repository search, and the rows read
// from its answer. No DOM and no network here; catalog-page.mjs asks and draws. The catalogue is GitHub's own search,
// asked from the person's device: Hologram keeps no index of its own and runs no server for it.
export const API = "https://api.github.com/search/repositories";
export const PER = 30;
/** GitHub's search gives at most this many results for one question. */
export const MOST = 1000;
/** Each shelf is one question, by topic. Whether a repository runs is decided when it is opened, not by its shelf. */
export const SHELVES = Object.freeze([
  ["Popular", "topic:self-hosted stars:>2000"], ["Games", "topic:game language:JavaScript stars:>100"], ["Browser games", "topic:browser-game stars:>30"],
  ["Web apps", "topic:web-app stars:>100"], ["Tools", "topic:tools language:JavaScript stars:>100"], ["Editors", "topic:editor language:JavaScript stars:>200"],
  ["Dashboards", "topic:dashboard language:JavaScript stars:>200"], ["Notes", "topic:notes stars:>100"], ["Music", "topic:music language:JavaScript stars:>100"],
  ["Learning", "topic:education language:JavaScript stars:>100"], ["Websites", "topic:website language:HTML stars:>100"],
].map(Object.freeze));
const SORTS = new Set(["stars", "updated"]);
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
export function questionOf({ q, sort = "stars", page = 1 } = {}) {
  const query = String(q ?? "").trim().slice(0, 200) || SHELVES[0][1], n = Math.min(Math.max(Math.trunc(Number(page)) || 1, 1), 34), by = SORTS.has(sort) ? sort : "stars";
  return `${API}?q=${encodeURIComponent(query)}&sort=${by}&order=desc&per_page=${PER}&page=${n}`;
}
/** A repository's cover: the picture GitHub makes for every repository. One fixed address, no API question. */
export const coverOf = (address) => (addressOf(address) === address ? `https://opengraph.githubassets.com/1/${address}` : "");
/** Where a repository is opened and run: the shell's own project page, which imports it, holds every file to its git id, and
 *  runs it. Only the running app is asked for: no editor and no address bar. The app's page is drawn at a preview
 *  zone (preview-host.mjs); the zones this page was given are handed on. It is asked for as an embedded page (embed=1):
 *  framed by this page, which is not cross-origin isolated, it cannot be isolated either (sw.js), and must not claim to be, and with none the project page uses its own. */
const ZONE = /^[a-z0-9]([a-z0-9.-]{0,251}[a-z0-9])?(:\d{1,5})?$/;
/** The preview zones a page was given (?zones=a,b), as names only: host or host:port, at most four. */
export const zonesOf = (given) => String(given ?? "").split(",").map((z) => z.trim().toLowerCase()).filter((z) => ZONE.test(z)).slice(0, 4);
export const runOf = (address, zones = []) => (addressOf(address) === address ? `./project.html?github=${encodeURIComponent(address)}&embed=1&view=preview&hideNavigation=1${zonesOf(zones.join(",")).length ? `&zones=${encodeURIComponent(zonesOf(zones.join(",")).join(","))}` : ""}` : null);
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
