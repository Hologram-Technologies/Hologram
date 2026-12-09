// window-frame-dock.mjs: the widgets the left column holds, so one goes on playing while the person works anywhere.
//
// A widget is a Hologram app's small view, named by its κ label. Its page tells the frame what it is doing in plain
// messages; the frame never reaches into the page. What the column holds is not decided here: the dock word of the
// ui model answers it (ui/app/src/QDock.lex.tex). A widget that plays is held though nobody anchored it, only one
// plays at a time, the one whose page is in view is never also held, and one that stops stays only if anchored.
// This file is the glue: it numbers the widgets, puts each change to the model, and keeps which are anchored.
//
// A page's message, to its parent frame, same origin only:
//   { hologramFrame: 1, type: "widget", key, name, state: "playing" | "paused" | "gone", title, by, art, at, length,
//     next, prev, search, found: { text, items: [{ id, title, by, art }] },
//     rect: [x, y, width, height] }   where its picture is, in the tab page's own view, in CSS pixels
// and the frame's, back to that page, when a control in the column is pressed:
//   { hologramFrame: 1, type: "widget", key, do: "play" | "pause" | "next" | "prev" }
//   { ..., do: "seek", at }      seconds
//   { ..., do: "search", text }  the page answers in a notice with `found` for that text
//   { ..., do: "pick", id }      one of the items it found

/** The most widgets a session numbers (the model's widgetsMost). */
export const DOCK_MOST = 8;
/** A κ label: its scheme, then 64 hex. */
export const KAPPA = /^[a-z0-9]{2,12}:[0-9a-f]{64}$/;
/** Where the anchored widgets are kept on this device. */
export const DOCK_KEPT = "holo.dock.1";
const OP = Object.freeze({ look: 0, anchor: 1, unanchor: 2, plays: 3, stops: 4, gone: 5 });
const STATES = ["playing", "paused", "gone"];
/** The most found items a card lists. */
export const FOUND_MOST = 6;
const DOES = ["play", "pause", "next", "prev", "seek", "search", "pick"];
const text = (value, most) => (typeof value === "string" ? value.slice(0, most) : "");
const seconds = (value) => (Number.isFinite(value) && value >= 0 ? Math.min(value, 360000) : 0);

/** A page's notice as the frame takes it, or null. Every text is cut to a length; art is a picture's own bytes or a path of this site. */
export function readNotice(data, { origin = globalThis.location?.origin ?? "" } = {}) {
  if (!data || data.hologramFrame !== 1 || data.type !== "widget" || typeof data.key !== "string" || !KAPPA.test(data.key) || !STATES.includes(data.state)) return null;
  const picture = (value) => {
    if (typeof value !== "string" || value.length > 400000) return "";
    if (/^data:image\/(png|jpeg|webp|avif);base64,[A-Za-z0-9+/=]+$/.test(value)) return value;
    try { const u = new URL(value, `${origin}/`); return origin && u.origin === origin ? u.href : ""; } catch { return ""; }
  };
  // What a search found: the text it was for, and a few items, each with an id the page gave and will take back.
  const f = data.found;
  const found = f && typeof f === "object" && Array.isArray(f.items)
    ? { text: text(f.text, 80), items: f.items.filter((i) => i && typeof i.id === "string" && i.id.length > 0 && i.id.length <= 120).slice(0, FOUND_MOST).map((i) => ({ id: i.id, title: text(i.title, 120), by: text(i.by, 120), art: picture(i.art) })) }
    : null;
  // Where the widget's picture is in its tab's page: the frame shows that rectangle of the page, and nothing else of it.
  const r = data.rect;
  const rect = Array.isArray(r) && r.length === 4 && r.every((v) => Number.isFinite(v) && v >= 0 && v <= 20000) && r[2] >= 40 && r[3] >= 40 ? r.map((v) => Math.round(v)) : null;
  // A source that only sounds (a voice, a machine's sound) says so: it is counted so one thing sounds at a time, and has no card.
  // How tall the widget is when shown alone at the width it has: the desktop sizes its tile to it, so there is no empty space.
  const tall = Number.isFinite(data.tall) && data.tall >= 40 && data.tall <= 2000 ? Math.round(data.tall) : 0;
  return { rect, tall, quiet: data.quiet === true, key: data.key, name: text(data.name, 40) || "Widget", state: data.state, title: text(data.title, 120), by: text(data.by, 120), art: picture(data.art), at: seconds(data.at), length: seconds(data.length), next: data.next === true, prev: data.prev === true, search: data.search === true, found };
}

/** Where the list of widgets a page offers is kept on this device. */
export const WIDGETS_KEPT = "holo.widgets.1";
/**
 * The widgets a page offers, as the frame takes them: { hologramFrame: 1, type: "widgets", items: [{ key, name, plays,
 * address }] }. An address is a path of this site under /page/, where the widget shows alone; any other is dropped.
 */
export function readWidgets(data, { origin = globalThis.location?.origin ?? "" } = {}) {
  if (!data || data.hologramFrame !== 1 || data.type !== "widgets" || !Array.isArray(data.items)) return null;
  const seen = new Set();
  return data.items.filter((w) => w && typeof w.key === "string" && KAPPA.test(w.key) && !seen.has(w.key) && seen.add(w.key)).slice(0, 24).map((w) => {
    let address = "";
    try { const u = new URL(String(w.address ?? ""), `${origin}/`); if (origin && u.origin === origin && u.pathname.startsWith("/page/")) address = u.pathname + u.search; } catch { /* no address: a card only */ }
    return { key: w.key, name: text(w.name, 40) || "Widget", plays: w.plays === true, address };
  });
}

/** Anchored widgets kept in `store` (a localStorage), as [{ key, name, page }]. */
export function keptAnchors(store, name = DOCK_KEPT) {
  return {
    read() {
      try {
        const list = JSON.parse(store?.getItem(name) ?? "[]");
        return Array.isArray(list) ? list.filter((w) => w && typeof w.key === "string" && KAPPA.test(w.key)).slice(0, DOCK_MOST).map((w) => ({ key: w.key, name: text(w.name, 40) || "Widget", page: text(w.page, 40) })) : [];
      } catch { return []; }
    },
    write(list) { try { store?.setItem(name, JSON.stringify(list)); } catch { /* this visit only */ } },
  };
}

/**
 * The dock. `ask` is the model's dock word; `kept` reads and writes the anchored widgets; `onChange` is called when
 * what the column holds, or what a held widget says, has changed.
 */
export function qDock({ ask, kept = null, onChange = () => {} }) {
  // list[i] is widget i + 1; table is the model's: pairs of widget and flag (1 anchored, 2 playing, 3 both).
  const list = (kept?.read() ?? []).map((w) => ({ ...w, state: "paused", title: "", by: "", art: "", at: 0, length: 0, next: false, prev: false, search: false, found: null, rect: null, to: null, loaded: false }));
  let table = list.flatMap((_, i) => [i + 1, 1]), shown = [], view = 0, viewing = "", chain = Promise.resolve();
  const counts = { asked: 0, refused: 0 };
  const flagOf = (w) => { for (let i = 0; i + 1 < table.length; i += 2) if (table[i] === w) return table[i + 1]; return 0; };
  // The order the person put their anchored widgets in: the kept list's own order. One never placed comes last.
  let order = list.map((w) => w.key);
  const rank = (key) => { const i = order.indexOf(key); return i < 0 ? order.length : i; };
  const save = () => {
    const anchored = list.filter((_, i) => flagOf(i + 1) % 2 === 1).sort((a, b) => rank(a.key) - rank(b.key));
    order = anchored.map((w) => w.key);
    kept?.write(anchored.map((w) => ({ key: w.key, name: w.name, page: w.page })));
  };
  const run = (op, w) => {
    chain = chain.then(async () => {
      counts.asked += 1;
      const answer = String(await ask([op, w, list.length, view, ...table].join(" ")));
      const n = answer.split(" ").map(Number);
      if (answer.startsWith("refused") || n.some((x) => !Number.isSafeInteger(x) || x < 0) || n.length < 1 + n[0]) { counts.refused += 1; return false; }
      shown = n.slice(1, 1 + n[0]);
      const was = list.map((_, i) => flagOf(i + 1));
      table = n.slice(1 + n[0]);
      // Only one plays: a widget the model had as playing and has now hushed is told to pause, and is taken as paused until it says otherwise.
      list.forEach((x, i) => { if (x.state === "playing" && was[i] >= 2 && flagOf(i + 1) < 2) { x.to?.({ hologramFrame: 1, type: "widget", key: x.key, do: "pause" }); x.state = "paused"; } });
      if (op === OP.anchor || op === OP.unanchor) save();
      onChange();
      return true;
    }).catch(() => false);
    return chain;
  };
  const at = (key) => list.findIndex((w) => w.key === key) + 1;
  // A new widget takes the next number, or the number of one the column no longer holds.
  const place = (key) => {
    if (list.length < DOCK_MOST) { list.push({ key }); return list.length; }
    const free = list.findIndex((_, i) => flagOf(i + 1) === 0);
    if (free < 0) return 0;
    list[free] = { key };
    return free + 1;
  };
  run(OP.look, 0);
  return {
    /** A page's notice, already read (readNotice); `page` names the tab page it came from and `to` posts back to it. */
    notice(n, { page = "", to = null, from = null } = {}) {
      let w = at(n.key);
      if (!w) { if (n.state === "gone") return chain; w = place(n.key); if (!w) return chain; }
      const was = list[w - 1], changed = !was.loaded || was.state !== n.state;
      // Two copies of one widget (on its page, and shown alone): while one plays it is the one heard. The other is
      // taken only when it begins to play, and then the first is told to pause; a copy whose frame is gone is not waited on.
      if (was.loaded && was.state === "playing" && was.from && from && was.from !== from && !was.from.closed) {
        if (n.state !== "playing") return chain;
        was.to?.({ hologramFrame: 1, type: "widget", key: n.key, do: "pause" });
        counts.hushed = (counts.hushed ?? 0) + 1;
      }
      // What a search found stays until the next search answers: a notice of the time says nothing of it.
      list[w - 1] = { ...n, found: n.found ?? was.found ?? null, rect: n.rect ?? was.rect ?? null, tall: n.tall || was.tall || 0, page: page || was.page || "", to, from, loaded: n.state !== "gone" };
      // A widget first heard from on the page in view is that page's own to show from the start.
      if (viewing && !view && list[w - 1].page === viewing && list[w - 1].loaded) view = w;
      if (n.state === "gone") return run(OP.gone, w);
      if (changed) return run(n.state === "playing" ? OP.plays : OP.stops, w);
      onChange();
      return chain;
    },
    /** Which page is in view ("" for none): its widget is the page's own to show, so the column lets it go. */
    inView(page) {
      viewing = page;
      const on = page ? list.findIndex((w, i) => w.page === page && w.loaded && flagOf(i + 1) >= 2) + 1 || list.findIndex((w) => w.page === page && w.loaded) + 1 : 0;
      if (on === view) return chain;
      view = on;
      return run(OP.look, 0);
    },
    anchor: (key) => (at(key) ? run(OP.anchor, at(key)) : chain),
    /** Keep a widget in the column though its page has not been heard from yet: it is numbered, then anchored. */
    hold({ key, name = "Widget", page = "" } = {}) {
      let w = at(key);
      if (!w) {
        if (!KAPPA.test(String(key))) return chain;
        w = place(key);
        if (!w) return chain;
        list[w - 1] = { key, name: text(name, 40) || "Widget", page, state: "paused", title: "", by: "", art: "", at: 0, length: 0, next: false, prev: false, search: false, found: null, rect: null, to: null, loaded: false };
      }
      return run(OP.anchor, w);
    },
    unanchor: (key) => (at(key) ? run(OP.unanchor, at(key)) : chain),
    /** Press a control of a held widget: the page does it and says so in its next notice. `value` is the seconds to seek to, the text to search, or the id picked. */
    press(key, what, value) {
      const w = list[at(key) - 1];
      if (!w?.to || !DOES.includes(what)) return false;
      const message = { hologramFrame: 1, type: "widget", key, do: what };
      if (what === "seek") { if (!Number.isFinite(value)) return false; message.at = seconds(value); }
      if (what === "search") { message.text = text(value, 80).trim(); if (!message.text) return false; }
      if (what === "pick") { message.id = text(value, 120); if (!message.id) return false; }
      w.to(message);
      return true;
    },
    /** Forget what a search found (the person closed it). */
    forget(key) { const w = list[at(key) - 1]; if (w) w.found = null; },
    /** What the column holds now, in the model's order. */
    // Every widget of the page in view is that page's own to show, not only the one the model was told of.
    cards: () => shown.flatMap((w) => (list[w - 1] && !list[w - 1].quiet && !(viewing && list[w - 1].loaded && list[w - 1].page === viewing) ? [{ ...list[w - 1], to: undefined, from: undefined, anchored: flagOf(w) % 2 === 1, playing: flagOf(w) >= 2 }] : [])).sort((a, b) => rank(a.key) - rank(b.key)),
    /** Put an anchored widget before another in the column (`before` empty: last). The order is kept with the anchors. */
    move(key, before = "") {
      const w = at(key);
      if (!w || flagOf(w) % 2 !== 1 || key === before) return false;
      const rest = order.filter((k) => k !== key), to = before ? rest.indexOf(before) : -1;
      rest.splice(to < 0 ? rest.length : to, 0, key);
      order = rest; save(); onChange();
      return true;
    },
    /** Every widget heard from this visit, held by the column or not. */
    known: () => list.flatMap((w, i) => (w.loaded && !w.quiet ? [{ ...w, to: undefined, from: undefined, anchored: flagOf(i + 1) % 2 === 1, playing: flagOf(i + 1) >= 2 }] : [])),
    settled: () => chain,
    table: () => [...table],
    counts,
  };
}
