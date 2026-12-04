// The one renderer every surface is drawn by (docs/AGENTS-INSIDE.md section 8): a surface's elements (surface.mjs) as
// DOM, in Prism's design catalogue, so prism.css styles a surface exactly as it styles a hand-written Prism page.
//
// It draws again by element id: an element that stayed keeps its node (and with it focus, selection, scroll and the
// caret), one that changed only in text or variant is changed in place, one whose component changed is made again,
// and only what moved is moved. So a change to the model shows in the next frame without the page losing its state.
// Every node is made with createElement, text set as textContent: no markup is written, so Trusted Types have
// nothing to check, and a surface cannot run code. An action is a request line handed to `onAction` (an app gives it
// to its model: prism.invoke); a surface never carries a script.
import { CATALOG, checkSurface } from "./surface.mjs";

const DRAWN = new WeakMap(); // container -> Map(id -> { node, slot, label, action })

/**
 * Draws `elements` into `container`. Gives { created, changed, moved, removed, kept }: what this draw did, so a test
 * (and a person watching the speed) can see that an edit touched only what it changed.
 */
export function renderSurface(container, elements, { onAction = () => {} } = {}) {
  checkSurface(elements);
  const doc = container.ownerDocument;
  const drawn = DRAWN.get(container) ?? new Map();
  DRAWN.set(container, drawn);
  const count = { created: 0, changed: 0, moved: 0, removed: 0, kept: 0 };
  const wanted = new Set(elements.map((e) => e.id));
  for (const [id, d] of drawn) if (!wanted.has(id)) { d.node.remove(); drawn.delete(id); count.removed += 1; }

  const byId = new Map(elements.map((e) => [e.id, e]));
  const inForm = (e) => { for (let p = byId.get(e.parent); p; p = byId.get(p.parent)) if (p.slot === "form") return true; return false; };
  for (const e of elements) {
    const c = CATALOG[e.slot];
    let d = drawn.get(e.id);
    if (d && d.slot !== e.slot) { d.node.remove(); d = null; count.removed += 1; } // another component: made again
    const made = !d;
    if (!d) {
      const node = doc.createElement(c.tag);
      if (!c.plain) node.setAttribute("data-slot", e.slot);
      node.setAttribute("data-surface-id", e.id);
      if (c.dom) node.id = e.id;
      if (c.tag === "input") { node.setAttribute("autocomplete", "off"); node.spellcheck = false; }
      const label = c.text && !c.placeholder ? node.appendChild(doc.createTextNode("")) : null;
      d = { node, slot: e.slot, label, action: "" };
      if (c.action && !c.value) node.addEventListener("click", () => { if (d.action) onAction(d.action, e.id); });
      drawn.set(e.id, d);
      count.created += 1;
    }
    let changed = false;
    if (d.label && d.label.data !== e.text) { d.label.data = e.text; changed = true; }
    if (c.placeholder && (d.node.getAttribute("placeholder") ?? "") !== e.text) { if (e.text) d.node.setAttribute("placeholder", e.text); else d.node.removeAttribute("placeholder"); changed = true; }
    if (c.value && d.node.value !== e.action) { d.node.value = e.action; changed = true; }
    // A button submits its form when it carries no action and sits in one; otherwise it is only a button.
    if (c.tag === "button") { const type = !e.action && inForm(e) ? "submit" : "button"; if (d.node.getAttribute("type") !== type) { d.node.setAttribute("type", type); changed = true; } }
    if (c.attr) {
      const now = d.node.getAttribute(c.attr) ?? "";
      if (now !== e.variant) { if (e.variant) d.node.setAttribute(c.attr, e.variant); else d.node.removeAttribute(c.attr); changed = true; }
    }
    if (!c.value && d.action !== e.action) { d.action = e.action; changed = true; }
    if (changed && !made) count.changed += 1;
  }

  // Place each element after its previous sibling (or first in its parent, after the parent's own text): a node
  // already in its place is not touched, so moving one element moves one node.
  // A browser blurs a node that is taken out and put back: the person's focus is held across the moves and given back.
  const focused = container.contains(doc.activeElement) ? doc.activeElement : null;
  const root = drawn.get(elements[0].id).node;
  if (container.firstChild !== root || container.childNodes.length !== 1) container.replaceChildren(root);
  const last = new Map();
  for (const e of elements.slice(1)) {
    const parent = drawn.get(e.parent);
    const node = drawn.get(e.id).node;
    const before = last.get(e.parent);
    const ref = before ? before.nextSibling : (parent.label ? parent.label.nextSibling : parent.node.firstChild);
    if (ref !== node) {
      parent.node.insertBefore(node, ref);
      count.moved += 1;
    }
    last.set(e.parent, node);
  }
  if (focused && focused.isConnected && doc.activeElement !== focused) focused.focus({ preventScroll: true });
  count.kept = elements.length - count.created - count.changed;
  return count;
}

/** The element a node of a drawn surface belongs to, for a click, a drag or a "this one" said aloud. */
export const elementAt = (node) => node?.closest?.("[data-surface-id]")?.getAttribute("data-surface-id") ?? null;
