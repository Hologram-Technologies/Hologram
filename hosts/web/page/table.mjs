// table.mjs: the model's tables and the one fixed way to turn a row into an address.
// The model's `hosts` root gives the granted hosts, `sources` the music source rows, `asks` the named requests and `form`
// the rule for how a thing is played. Nothing here holds a host name: an address is a scheme + a granted host chosen by
// the row's index + the row's path with named words replaced. A new source or request is a row in the model.
export const table = { rows: new Map(), asks: new Map(), hosts: [], form: null, label: null, ready: null, set: null };
table.ready = new Promise((done) => { table.set = done; });
const walk = (list) => { const out = []; for (let l = list; l; l = l.t) out.push(l.h); return out; };
export function useModel(fns, label) {
  table.hosts = walk(fns.hosts()); table.rows = new Map(); table.form = (allows) => Number(fns.form(BigInt(allows))); table.label = label; table.labelled = fns.labelled ? (kind) => Number(fns.labelled(BigInt(kind))) : null; table.ticket = fns.ticket ? (...n) => Number(fns.ticket(...n.map((x) => BigInt(Math.max(0, Math.round(x)))))) : null; table.taller = fns.taller ? (best, next, want) => Number(fns.taller(BigInt(best), BigInt(next), BigInt(want))) : null; table.roomy = fns.roomy ? (want, shown) => Number(fns.roomy(BigInt(want), BigInt(shown))) : null; table.finest = fns.finest ? (top, lines) => Number(fns.finest(BigInt(top), BigInt(lines))) : null; table.chart = fns.chart && fns.charted && fns.ticked ? { start: fns.charted, step: fns.ticked, view: fns.chart } : null; table.calm = fns.calm ? (kind) => Number(fns.calm(BigInt(kind))) : null; table.heat = fns.heat ? (moved) => Number(fns.heat(BigInt(moved))) : null; table.span = fns.span ? (rank) => Number(fns.span(BigInt(rank))) : null; table.pictured = fns.pictured ? (own, named) => Number(fns.pictured(BigInt(own), BigInt(named))) : null;
  for (const r of walk(fns.sources())) {
    const host = table.hosts[Number(r.f1)];
    if (!host) continue;                  // a row naming no granted host is not read (the model's claim says there is none)
    table.rows.set(r.f0, { name: r.f0, host, kind: Number(r.f2), scale: Number(r.f3), search: r.f4, trending: r.f5, list: r.f6, title: r.f7, artist: r.f8, album: r.f9, seconds: r.f10, id: r.f11, art: r.f12, play: r.f13 });
  }
  table.asks = new Map();
  for (const r of walk(fns.asks())) { const host = table.hosts[Number(r.f1)]; if (host) table.asks.set(r.f0, { name: r.f0, host, path: r.f2 }); }
  table.set(table);
}
/** https:// + a granted host + the path, with each named word replaced by its value. The path's own text is encoded as
 *  an address, a value as one component, and the value of NAME segment by segment (it may hold slashes). */
const piece = (v) => String(v).split("/").map(encodeURIComponent).join("/");
export function fill(host, path, words = {}, scheme = "https") {
  const keys = Object.keys(words);
  if (!keys.length) return `${scheme}://${host}${encodeURI(path)}`;
  return `${scheme}://${host}${path.split(new RegExp(`\\b(${keys.join("|")})\\b`)).map((part, i) => (i % 2 ? (part === "NAME" ? piece(words[part]) : encodeURIComponent(words[part])) : encodeURI(part))).join("")}`;
}
/** The address of one named request of the model's `asks` table. */
export function where(name, words, scheme) {
  const r = table.asks.get(name);
  if (!r) throw new Error(`the model has no request named ${name}`);
  return fill(r.host, r.path, words, scheme);
}
/** The host of one named request, or "" before the model is in. */
export const hostOf = (name) => table.asks.get(name)?.host ?? "";
