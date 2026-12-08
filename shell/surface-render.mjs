// The one renderer every surface is drawn by (docs/AGENTS-INSIDE.md section 8): a surface's elements (surface.mjs) as
// DOM, in Prism's design catalogue, so prism.css styles a surface exactly as it styles a hand-written Prism page.
//
// It draws again by element id: an element that stayed keeps its node (and with it focus, selection, scroll and the
// caret), one that changed only in text or variant is changed in place, one whose component changed is made again,
// and only what moved is moved. So a change to the model shows in the next frame without the page losing its state.
// Every node is made with createElement, text set as textContent: no markup is written, so Trusted Types have
// nothing to check, and a surface cannot run code. An action is a request line handed to `onAction` (an app gives it
// to its model: prism.invoke); a surface never carries a script.
//
// Step 3c (docs/TAURI-GPUI.md): what changed is found from the elements themselves, not from the DOM. The renderer
// keeps the six fields it last drew of each element; when a draw has the same elements in the same tree (ids,
// parents, components), only an element whose fields differ is touched, and nothing is placed again. And a list of
// more than LONG rows is drawn only where it is seen: the rows in view, OVERSCAN rows either side, the row holding
// the focus or the selection, and between them aria-hidden spacers of the rows' height. A drawn row is the node it
// would be in a whole list, with aria-setsize and aria-posinset saying where it stands in the whole.
import { CATALOG, checkFields, checkSurface } from "./surface.mjs";

/** A list with more rows than this is drawn only where it is seen. Every surface Hologram has today holds fewer. */
export const LONG = 1000;
const OVERSCAN = 20;
const FIRST = 100; // rows drawn while the list's place on the screen is not yet known
const F = 6; // fields kept per element: id, parent, slot, text, variant, action

const STATE = new WeakMap(); // container -> the draw it holds

/**
 * Draws `elements` into `container`. Gives { created, changed, moved, removed, kept }: what this draw did, so a test
 * (and a person watching the speed) can see that an edit touched only what it changed.
 */
export function renderSurface(container, elements, { onAction = () => {} } = {}) {
  let s = STATE.get(container);
  if (!s) STATE.set(container, (s = { drawn: new Map(), flat: null, at: null, kids: null, lists: new Map(), onAction, pending: 0, listening: null }));
  s.onAction = onAction;
  let count;
  // The same tree as the last draw, which was checked whole: only the elements that changed are checked and drawn.
  if (s.flat && Array.isArray(elements) && sameTree(s.flat, elements)) count = drawChanges(s, elements);
  else { checkSurface(elements); count = drawAll(container, s, elements, onAction); }
  watch(container, s);
  return count;
}

/** The element a node of a drawn surface belongs to, for a click, a drag or a "this one" said aloud. */
export const elementAt = (node) => node?.closest?.("[data-surface-id]")?.getAttribute("data-surface-id") ?? null;

/**
 * Draws again the long lists whose rows in view are not all drawn (after a scroll or a resize). The renderer calls it
 * itself in the frame after a scroll; it is exported so a bench can time it. Gives what it did, or null if nothing.
 */
export function redrawInView(container) {
  const s = STATE.get(container);
  if (!s || !s.flat || !container.isConnected) return null;
  let stale = false;
  for (const [id, list] of s.lists) {
    const node = s.drawn.get(id)?.node;
    if (!node) continue;
    if (!list.h) { stale = measure(list, s) || stale; continue; }
    const [a, b] = seen(list, node);
    if (a < list.from || b > list.to) stale = true;
  }
  if (!stale) return null;
  // One long list (the usual case) has only its rows drawn again; with more, the whole surface is.
  return s.lists.size === 1 ? drawWindow(container, s) : drawAll(container, s, elementsOf(s.flat), s.onAction);
}

// The same elements in the same tree as the last draw: same ids, parents and components, in the same order.
function sameTree(flat, elements) {
  if (flat.length !== elements.length * F) return false;
  for (let i = 0, k = 0; i < elements.length; i += 1, k += F) {
    const e = elements[i];
    if (flat[k] !== e?.id || flat[k + 1] !== e.parent || flat[k + 2] !== e.slot) return false;
  }
  return true;
}

// Only the elements whose text, variant or action changed are checked and touched; an element not drawn (out of
// view) is drawn from its kept fields when it comes into view.
function drawChanges(s, elements) {
  const count = { created: 0, changed: 0, moved: 0, removed: 0, kept: 0 };
  const { flat, drawn } = s;
  const changes = [];
  for (let i = 0, k = 0; i < elements.length; i += 1, k += F) {
    const e = elements[i];
    if (flat[k + 3] === e.text && flat[k + 4] === e.variant && flat[k + 5] === e.action) continue;
    checkFields(e, i);
    changes.push(i);
  }
  for (const i of changes) {
    const e = elements[i], k = i * F;
    flat[k + 3] = e.text; flat[k + 4] = e.variant; flat[k + 5] = e.action;
    const d = drawn.get(e.id);
    if (d && update(d, e, CATALOG[e.slot], () => inForm(s, e.parent))) count.changed += 1;
  }
  count.kept = drawn.size - count.changed;
  return count;
}

function inForm(s, parent) {
  for (let p = s.at.get(parent); p !== undefined; p = s.at.get(s.flat[p * F + 1])) if (s.flat[p * F + 2] === "form") return true;
  return false;
}

// Sets what an element shows on its node; says whether anything changed.
function update(d, e, c, formed) {
  let changed = false;
  if (d.label && d.label.data !== e.text) { d.label.data = e.text; changed = true; }
  if (c.placeholder && (d.node.getAttribute("placeholder") ?? "") !== e.text) { if (e.text) d.node.setAttribute("placeholder", e.text); else d.node.removeAttribute("placeholder"); changed = true; }
  if (c.value && d.node.value !== e.action) { d.node.value = e.action; changed = true; }
  // A button submits its form when it carries no action and sits in one; otherwise it is only a button.
  if (c.tag === "button") { const type = !e.action && formed() ? "submit" : "button"; if (d.node.getAttribute("type") !== type) { d.node.setAttribute("type", type); changed = true; } }
  if (c.attr) {
    const now = d.node.getAttribute(c.attr) ?? "";
    if (now !== e.variant) { if (e.variant) d.node.setAttribute(c.attr, e.variant); else d.node.removeAttribute(c.attr); changed = true; }
  }
  if (!c.value && d.action !== e.action) { d.action = e.action; changed = true; }
  return changed;
}

// A new node for an element, empty; update() gives it what it shows.
function make(s, doc, e, onAction) {
  const c = CATALOG[e.slot];
  const node = doc.createElement(c.tag);
  if (!c.plain) node.setAttribute("data-slot", e.slot);
  node.setAttribute("data-surface-id", e.id);
  if (c.dom) node.id = e.id;
  if (c.tag === "input") { node.setAttribute("autocomplete", "off"); node.spellcheck = false; }
  const label = c.text && !c.placeholder ? node.appendChild(doc.createTextNode("")) : null;
  const d = { node, slot: e.slot, label, action: "" };
  if (c.action && !c.value) node.addEventListener("click", () => { if (d.action) onAction(d.action, e.id); });
  s.drawn.set(e.id, d);
  return d;
}

// A row of a long list says where it stands in the whole list; a row of a short list says nothing more.
function rowAria(d, list, i) {
  if (list) {
    const size = String(list.ids.length), pos = String(i + 1);
    if (d.node.getAttribute("aria-setsize") !== size) d.node.setAttribute("aria-setsize", size);
    if (d.node.getAttribute("aria-posinset") !== pos) d.node.setAttribute("aria-posinset", pos);
  } else if (d.node.hasAttribute("aria-posinset")) { d.node.removeAttribute("aria-setsize"); d.node.removeAttribute("aria-posinset"); }
}

// The rows of a long list to draw, in order: the window, and the rows held by the focus or the selection.
const rowsOf = (list) => {
  const out = [];
  for (const p of list.pins) if (p < list.from) out.push(p);
  for (let i = list.from; i < list.to; i += 1) out.push(i);
  for (const p of list.pins) if (p >= list.to) out.push(p);
  return [...new Set(out)].sort((a, b) => a - b);
};

function drawAll(container, s, elements, onAction) {
  const doc = container.ownerDocument;
  const { drawn } = s;
  const count = { created: 0, changed: 0, moved: 0, removed: 0, kept: 0 };

  // Keep the fields drawn, so the next draw finds what changed without reading the DOM.
  const flat = new Array(elements.length * F);
  const at = new Map();
  const kids = new Map();
  for (let i = 0, k = 0; i < elements.length; i += 1, k += F) {
    const e = elements[i];
    flat[k] = e.id; flat[k + 1] = e.parent; flat[k + 2] = e.slot; flat[k + 3] = e.text; flat[k + 4] = e.variant; flat[k + 5] = e.action;
    at.set(e.id, i);
    if (i > 0) (kids.get(e.parent) ?? kids.set(e.parent, []).get(e.parent)).push(i);
  }
  Object.assign(s, { flat, at, kids });

  // The long lists: their rows, and which of them are drawn.
  const isLong = (id) => elements[at.get(id)]?.slot === "list" && kids.get(id)?.length > LONG;
  for (const [id, list] of s.lists) if (!isLong(id)) { for (const sp of list.spacers) sp.remove(); s.lists.delete(id); }
  for (const [id, rows] of kids) {
    if (rows.length <= LONG || !isLong(id)) continue;
    let list = s.lists.get(id);
    if (!list) s.lists.set(id, (list = { ids: null, index: null, from: 0, to: 0, h: 0, clips: null, spacers: [], pins: [], shown: [] }));
    list.ids = rows.map((i) => elements[i].id);
    list.index = new Map(list.ids.map((r, i) => [r, i]));
    const node = drawn.get(id)?.node;
    const n = list.ids.length;
    const [a, b] = node && list.h && node.isConnected ? seen(list, node) : [list.from, list.from + FIRST];
    if (a < list.from || b > list.to || list.to > n || list.to === 0) {
      list.from = Math.max(0, Math.min(a, n) - OVERSCAN);
      list.to = Math.min(n, Math.max(b, a + 1) + OVERSCAN);
    }
    // The row holding the person's focus or selection stays drawn wherever it is scrolled.
    list.pins = node ? held(doc, node, list) : [];
  }
  const shown = (e) => {
    const list = s.lists.get(e.parent);
    if (!list) return true;
    const i = list.index.get(e.id);
    return (i >= list.from && i < list.to) || list.pins.includes(i);
  };
  const show = new Set();
  for (const e of elements) if (e.parent === "" || (show.has(e.parent) && shown(e))) show.add(e.id);
  for (const [id, list] of s.lists) list.shown = show.has(id) ? rowsOf(list) : [];

  for (const [id, d] of drawn) if (!show.has(id)) { d.node.remove(); drawn.delete(id); count.removed += 1; }

  for (const e of elements) {
    if (!show.has(e.id)) continue;
    const c = CATALOG[e.slot];
    let d = drawn.get(e.id);
    if (d && d.slot !== e.slot) { d.node.remove(); d = null; count.removed += 1; } // another component: made again
    const made = !d;
    if (!d) { d = make(s, doc, e, onAction); count.created += 1; }
    const list = s.lists.get(e.parent);
    rowAria(d, list, list?.index.get(e.id));
    if (update(d, e, c, () => inForm(s, e.parent)) && !made) count.changed += 1;
  }

  // Place each element after its previous sibling (or first in its parent, after the parent's own text): a node
  // already in its place is not touched, so moving one element moves one node. In a long list, a spacer stands for
  // each run of rows not drawn.
  // A browser blurs a node that is taken out and put back: the person's focus is held across the moves and given back.
  const focused = container.contains(doc.activeElement) ? doc.activeElement : null;
  const root = drawn.get(elements[0].id).node;
  if (container.firstChild !== root || container.childNodes.length !== 1) container.replaceChildren(root);
  const last = new Map();
  const place = (parent, node) => {
    const before = last.get(parent);
    const ref = before ? before.nextSibling : (parent.label ? parent.label.nextSibling : parent.node.firstChild);
    if (ref !== node) { parent.node.insertBefore(node, ref); return true; }
    return false;
  };
  // The spacers are taken out first and put in where runs of rows are not drawn: so a row that stays is never moved
  // (a move would blur it and end an IME composition in it).
  for (const list of s.lists.values()) for (const sp of list.spacers) sp.remove();
  const gaps = new Map(); // list id -> [spacers used, index of the last row drawn]
  const gap = (list, id, upTo) => {
    const g = gaps.get(id) ?? gaps.set(id, [0, -1]).get(id);
    const rowsNot = upTo - g[1] - 1;
    if (rowsNot > 0) {
      const sp = list.spacers[g[0]] ?? (list.spacers[g[0]] = spacer(doc));
      sp.dataset.rows = String(rowsNot);
      sp.style.height = `${rowsNot * (list.h || 0)}px`;
      place(drawn.get(id), sp);
      last.set(drawn.get(id), sp);
      g[0] += 1;
    }
    g[1] = upTo;
  };
  for (let i = 1; i < elements.length; i += 1) {
    const e = elements[i];
    if (!show.has(e.id)) continue;
    const parent = drawn.get(e.parent);
    const list = s.lists.get(e.parent);
    if (list) gap(list, e.parent, list.index.get(e.id));
    if (place(parent, drawn.get(e.id).node)) count.moved += 1;
    last.set(parent, drawn.get(e.id).node);
  }
  for (const [id, list] of s.lists) {
    if (!show.has(id)) { list.spacers.length = 0; continue; }
    gap(list, id, list.ids.length);
    list.spacers.length = gaps.get(id)[0];
  }
  if (focused && focused.isConnected && doc.activeElement !== focused) focused.focus({ preventScroll: true });
  count.kept = drawn.size - count.created - count.changed;

  // A list whose rows' height is not yet known is measured once it is on the screen, and drawn again where it is seen.
  for (const list of s.lists.values()) if (!list.h && measure(list, s)) schedule(container, s);
  return count;
}

// After a scroll: the one long list's rows that left the view are taken out, the rows that came into it are made
// (with what they hold) from the kept fields, and the spacers are set again. No other element is visited, and a row
// that stays is not moved.
function drawWindow(container, s) {
  const doc = container.ownerDocument;
  const count = { created: 0, changed: 0, moved: 0, removed: 0, kept: 0 };
  const focused = container.contains(doc.activeElement) ? doc.activeElement : null;
  const { drawn, flat } = s;
  const drop = (id) => { drawn.delete(id); for (const k of s.kids.get(id) ?? []) if (drawn.has(flat[k * F])) drop(flat[k * F]); };
  const makeTree = (i) => {
    const k = i * F;
    const e = { id: flat[k], parent: flat[k + 1], slot: flat[k + 2], text: flat[k + 3], variant: flat[k + 4], action: flat[k + 5] };
    const d = make(s, doc, e, s.onAction);
    update(d, e, CATALOG[e.slot], () => inForm(s, e.parent));
    count.created += 1;
    for (const kid of s.kids.get(e.id) ?? []) d.node.appendChild(makeTree(kid).node);
    return d;
  };
  for (const [id, list] of s.lists) {
    const listD = drawn.get(id);
    if (!listD) continue;
    const n = list.ids.length;
    const [a, b] = list.h ? seen(list, listD.node) : [list.from, list.from + FIRST];
    list.from = Math.max(0, Math.min(a, n) - OVERSCAN);
    list.to = Math.min(n, Math.max(b, a + 1) + OVERSCAN);
    list.pins = held(doc, listD.node, list);
    const want = rowsOf(list);
    const wanted = new Set(want);
    for (const r of list.shown) if (!wanted.has(r)) { const d = drawn.get(list.ids[r]); if (d) { d.node.remove(); drop(list.ids[r]); count.removed += 1; } }
    for (const sp of list.spacers) sp.remove();
    let prev = -1, cursor = null, used = 0;
    const put = (node) => { const ref = cursor ? cursor.nextSibling : listD.node.firstChild; if (ref !== node) { listD.node.insertBefore(node, ref); return true; } return false; };
    const gap = (upTo) => {
      const rowsNot = upTo - prev - 1;
      if (rowsNot <= 0) return;
      const sp = list.spacers[used] ?? (list.spacers[used] = spacer(doc));
      sp.dataset.rows = String(rowsNot);
      sp.style.height = `${rowsNot * (list.h || 0)}px`;
      put(sp);
      cursor = sp;
      used += 1;
    };
    for (const r of want) {
      gap(r);
      let d = drawn.get(list.ids[r]);
      const made = !d;
      if (!d) { d = makeTree(s.at.get(list.ids[r])); rowAria(d, list, r); }
      if (put(d.node) && !made) count.moved += 1;
      cursor = d.node;
      prev = r;
    }
    gap(n);
    list.spacers.length = used;
    list.shown = want;
  }
  if (focused && focused.isConnected && doc.activeElement !== focused) focused.focus({ preventScroll: true });
  count.kept = drawn.size - count.created;
  return count;
}

function spacer(doc) {
  const sp = doc.createElement("li");
  sp.setAttribute("aria-hidden", "true");
  sp.setAttribute("data-surface-spacer", "");
  Object.assign(sp.style, { display: "block", margin: "0", padding: "0", border: "0", listStyle: "none" });
  return sp;
}

// A row's height, from the drawn rows in a run (the window), once the list is laid out. Says whether it changed.
function measure(list, s) {
  const first = s.drawn.get(list.ids[list.from])?.node, end = s.drawn.get(list.ids[list.to - 1])?.node;
  if (!first?.isConnected || !end) return false;
  const h = (end.getBoundingClientRect().bottom - first.getBoundingClientRect().top) / (list.to - list.from);
  if (!(h > 0)) return false;
  list.h = h;
  for (const sp of list.spacers) sp.style.height = `${Number(sp.dataset.rows) * h}px`;
  return true;
}

// The rows of a long list in view: the list's box cut by the window and by every ancestor that clips it.
function seen(list, node) {
  const view = node.ownerDocument.defaultView;
  if (!list.clips) { list.clips = []; for (let a = node.parentElement; a; a = a.parentElement) if (view.getComputedStyle(a).overflowY !== "visible") list.clips.push(a); }
  let top = 0, bottom = view.innerHeight;
  for (const a of list.clips) { const r = a.getBoundingClientRect(); top = Math.max(top, r.top); bottom = Math.min(bottom, r.bottom); }
  const r = node.getBoundingClientRect();
  const n = list.ids.length;
  const a = Math.min(n, Math.max(0, Math.floor((top - r.top) / list.h)));
  const b = Math.min(n, Math.max(a, Math.ceil((bottom - r.top) / list.h)));
  return [a, b];
}

// The rows of a list that hold the focus, or either end of the selection.
function held(doc, node, list) {
  const sel = doc.getSelection?.();
  const out = [];
  for (const n of [doc.activeElement, sel?.anchorNode, sel?.focusNode]) {
    let row = n;
    while (row && row.parentNode !== node) row = row.parentNode;
    const id = row?.getAttribute?.("data-surface-id");
    const i = id ? list.index.get(id) : undefined;
    if (i !== undefined && !out.includes(i)) out.push(i);
  }
  return out;
}

function elementsOf(flat) {
  const out = new Array(flat.length / F);
  for (let i = 0, k = 0; i < out.length; i += 1, k += F) out[i] = { id: flat[k], parent: flat[k + 1], slot: flat[k + 2], text: flat[k + 3], variant: flat[k + 4], action: flat[k + 5] };
  return out;
}

function schedule(container, s) {
  if (s.pending) return;
  const view = container.ownerDocument.defaultView;
  s.pending = view.requestAnimationFrame(() => { s.pending = 0; redrawInView(container); });
}

// While a container holds a long list, a scroll anywhere, a resize, or a change of the list's own size draws it
// again in the next frame where it is seen; with none, nothing listens.
function watch(container, s) {
  const doc = container.ownerDocument, view = doc.defaultView;
  if (s.lists.size && !s.listening) {
    const again = () => schedule(container, s);
    const resized = () => { for (const list of s.lists.values()) { list.clips = null; list.h = 0; } again(); };
    // Only a change of width changes how tall a row is; the list's height changes with every draw, and is not watched.
    const widths = new WeakMap();
    const ro = typeof view.ResizeObserver === "function" ? new view.ResizeObserver((entries) => {
      let wider = false;
      for (const { target, contentRect } of entries) if (widths.get(target) !== contentRect.width) { widths.set(target, contentRect.width); wider = true; }
      if (wider) resized();
    }) : null;
    doc.addEventListener("scroll", again, { capture: true, passive: true });
    view.addEventListener("resize", resized, { passive: true });
    s.listening = { again, resized, ro, observed: new Set() };
  }
  if (!s.lists.size && s.listening) {
    doc.removeEventListener("scroll", s.listening.again, { capture: true });
    view.removeEventListener("resize", s.listening.resized);
    s.listening.ro?.disconnect();
    s.listening = null;
  }
  if (s.listening?.ro) for (const id of s.lists.keys()) {
    const node = s.drawn.get(id)?.node;
    if (node && !s.listening.observed.has(node)) { s.listening.observed.add(node); s.listening.ro.observe(node); }
  }
}
