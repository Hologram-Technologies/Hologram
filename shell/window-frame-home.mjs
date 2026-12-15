// window-frame-home.mjs: the person's desktop, three views of it, and the widgets placed on each.
//
// Which view is shown and which widgets are on it is not decided here: the home word of the ui model answers it
// (ui/app/src/QHome.lex.tex). There are three views, a widget is on one view at a time, a view holds six at most.
// This file is the glue: it numbers the widgets, puts each change to the model, and keeps the answer.
//
// What is kept is one text in the page's own storage, on this device only.

/** Where the desktop is kept in the page's own storage. */
export const HOME_LOCAL = "holo.home.1";
/** The model's bounds. */
export const HOME_VIEWS = 3, HOME_WIDGETS = 12;
const KAPPA = /^[a-z0-9]{2,12}:[0-9a-f]{64}$/;
const OP = Object.freeze({ look: 0, go: 1, place: 2, remove: 3 });
const text = (value, most) => (typeof value === "string" ? value.slice(0, most) : "");

/** A kept desktop as this file takes it: the view, and the places, each a widget's label, name, page and view. */
/** Where a widget sits on its view and how large: [left, top, width, height] in whole pixels of the desktop; height 0 is "as tall as what it holds". */
export const shapeOf = (at) => (Array.isArray(at) && at.length === 4 && at.every((v) => Number.isInteger(v) && v >= 0 && v <= 10000) ? [...at] : null);

export function readHome(value) {
  const now = Number.isInteger(value?.now) && value.now >= 1 && value.now <= HOME_VIEWS ? value.now : 1;
  const seen = new Set();
  const places = (Array.isArray(value?.places) ? value.places : []).filter((p) => p && typeof p.key === "string" && KAPPA.test(p.key) && Number.isInteger(p.view) && p.view >= 1 && p.view <= HOME_VIEWS && !seen.has(p.key) && seen.add(p.key))
    .slice(0, HOME_WIDGETS).map((p) => ({ key: p.key, name: text(p.name, 40) || "Widget", page: text(p.page, 40), view: p.view, ...(shapeOf(p.at) ? { at: shapeOf(p.at) } : {}) }));
  return { now, places };
}

/** The text a desktop is kept as: keys in order, places in the order they were placed. */
export const homeText = (state) => JSON.stringify({ now: state.now, places: state.places.map((p) => ({ ...(p.at ? { at: p.at } : {}), key: p.key, name: p.name, page: p.page, view: p.view })) });

/** Where the desktop is kept: `local` is a localStorage, or null for this visit only. */
export function keptHome({ local = null } = {}) {
  return {
    read() { try { return readHome(JSON.parse(local?.getItem(HOME_LOCAL) ?? "null")); } catch { return readHome(null); } },
    write(state) { try { local?.setItem(HOME_LOCAL, homeText(state)); } catch { /* this visit only */ } },
  };
}

/** The desktop. `ask` is the model's home word; `kept` is keptHome's; `onChange` is called when the view or its widgets change. */
export function qHome({ ask, kept = null, onChange = () => {} }) {
  let list = [], table = [], now = 1, shown = [], chain = Promise.resolve();
  const counts = { asked: 0, refused: 0 };
  const take = (state) => { list = state.places.map((p) => ({ key: p.key, name: p.name, page: p.page, ...(p.at ? { at: p.at } : {}) })); table = state.places.flatMap((p, i) => [i + 1, p.view]); now = state.now; };
  const viewOf = (w) => { for (let i = 0; i + 1 < table.length; i += 2) if (table[i] === w) return table[i + 1]; return 0; };
  const state = () => ({ now, places: list.flatMap((w, i) => (viewOf(i + 1) ? [{ ...w, view: viewOf(i + 1) }] : [])) });
  const run = (op, view, w, keep = true) => {
    chain = chain.then(async () => {
      counts.asked += 1;
      const answer = String(await ask([op, view, w, list.length, now, ...table].join(" ")));
      const n = answer.split(" ").map(Number);
      if (answer.startsWith("refused") || n.some((x) => !Number.isSafeInteger(x) || x < 0) || n.length < 2 + n[1]) { counts.refused += 1; return false; }
      now = n[0]; shown = n.slice(2, 2 + n[1]); table = n.slice(2 + n[1]);
      if (keep) kept?.write(state());
      onChange();
      return true;
    }).catch(() => false);
    return chain;
  };
  const at = (key) => list.findIndex((w) => w.key === key) + 1;
  take(kept?.read() ?? readHome(null));
  run(OP.look, 0, 0, false);
  return {
    /** Show view 1, 2 or 3. */
    go: (view) => run(OP.go, view, 0),
    /** Place a widget, { key, name, page }, on a view (the one shown when none is named). */
    place(widget, view = now) {
      if (!widget || typeof widget.key !== "string" || !KAPPA.test(widget.key)) return chain;
      let w = at(widget.key);
      if (!w) {
        if (list.length < HOME_WIDGETS) { list.push(null); w = list.length; } else { w = list.findIndex((_, i) => viewOf(i + 1) === 0) + 1; if (!w) return chain; }
      }
      list[w - 1] = { key: widget.key, name: text(widget.name, 40) || "Widget", page: text(widget.page, 40) };
      return run(OP.place, view, w);
    },
    /** Take a widget off the desktop. */
    remove: (key) => (at(key) ? run(OP.remove, 0, at(key)) : chain),
    /** The view shown, and the widgets on it in the order they were placed. */
    view: () => ({ now, widgets: shown.flatMap((w) => (list[w - 1] ? [{ ...list[w - 1] }] : [])) }),
    /** The view a widget is on, or 0. */
    where: (key) => viewOf(at(key)),
    /** The person moved or sized a widget on its view: kept with the desktop. The model is not asked; it decides which view, not where on it. */
    shape(key, shape) {
      const w = list[at(key) - 1], next = shapeOf(shape);
      if (!w || !next || !viewOf(at(key))) return false;
      w.at = next;
      kept?.write(state());
      return true;
    },
    state,
    settled: () => chain,
    counts,
  };
}
