// What Q sees of any screen, in the one language agents already read: Playwright's ARIA snapshot (a YAML list of the
// accessibility tree, `- role "name" [attribute=value]`), with each element's ref beside it to act on.
//
// For Hologram's own screens it is not scraped from a DOM: it is computed from the surface itself (surface.mjs), so
// it is exact, the same in every engine, and the refs are the model's own element ids, which stay the same across
// loads and edits. A web page in the Browser tab is a surface too (web-page.mjs), so it is read the same way.
//
// Every snapshot is named by the κ-label of its text. An action names the snapshot it was read from; one read from a
// screen that has changed since is refused (`snapshot.stale`) rather than landing on the wrong element. Each action is
// a step (before κ, action, after κ), so what Q did is a chain of labels that replays and diffs.
import { labelOf } from "./store.mjs";

const enc = new TextEncoder();

// A surface's components as ARIA roles. A plain container is not drawn (its children take its place, as Playwright's
// snapshot leaves out generic elements); a host region holds what the page draws there, not the model.
const ROLE = {
  page: "main", toolbar: "toolbar", card: "region", "card-title": "heading", "card-description": "paragraph",
  list: "list", "list-item": "listitem", button: "button", form: "form", label: "text", input: "textbox",
  select: "combobox", option: "option", badge: "text", "stat-label": "text", "stat-value": "text", alert: "alert",
  "alert-title": "text", "alert-description": "text", empty: "text", separator: "separator", heading: "heading",
  subheading: "heading", text: "paragraph",
};
const LEVEL = { heading: 2, subheading: 3, "card-title": 3 };
// What each role can be told to do.
const ACTS = { button: ["click"], link: ["click"], textbox: ["type"], searchbox: ["type"], combobox: ["select"], option: ["click"] };

const quote = (s) => JSON.stringify(String(s).replace(/\s+/g, " ").trim().slice(0, 300));

/** An element's role: a link-variant button is a link, a search input a searchbox; null for what is not drawn. */
export function roleOf(e) {
  if (e.slot === "button" && e.variant === "link") return "link";
  if (e.slot === "input" && e.variant === "search") return "searchbox";
  return ROLE[e.slot] ?? null;
}

/**
 * The snapshot of a surface's elements: { yaml, label, refs }. `refs` maps each ref (element id) to { role, slot,
 * acts }. `values` (element id -> text) are what the person or Q typed into a field since it was drawn.
 */
export function snapshotOf(elements, { values = {} } = {}) {
  const depth = new Map([["", -1]]);
  const lines = [];
  const refs = {};
  for (const e of elements) {
    const role = roleOf(e);
    const parentDepth = depth.get(e.parent) ?? -1;
    if (!role) { depth.set(e.id, parentDepth); continue; } // left out; its children are drawn at its own depth
    const d = parentDepth + 1;
    depth.set(e.id, d);
    const attrs = [];
    if (LEVEL[e.slot]) attrs.push(`[level=${LEVEL[e.slot]}]`);
    if (role === "link" && e.action.startsWith("web open ")) attrs.push(`[url=${e.action.slice("web open ".length)}]`);
    const typed = values[e.id];
    // An input's text in the model is its placeholder: the field's name. What was typed is its value.
    const name = e.text;
    let line = `${"  ".repeat(d)}- ${role}${name ? ` ${quote(name)}` : ""}${attrs.length ? ` ${attrs.join(" ")}` : ""} [ref=${e.id}]`;
    if (typed !== undefined && typed !== "") line += `: ${quote(typed)}`;
    lines.push(line);
    refs[e.id] = { role, slot: e.slot, acts: ACTS[role] ?? [] };
  }
  const yaml = lines.join("\n");
  return { yaml, label: labelOf(enc.encode(yaml)), refs };
}

/**
 * What an action asks, checked against the snapshot it names: { ok: true, element, act } or a refusal with its code.
 * `current` is the snapshot of the screen as it is now.
 */
export function checkAct(current, elements, { snapshot, ref, act, value }) {
  const refuse = (code, message) => ({ ok: false, code, message });
  if (snapshot !== current.label) return refuse("snapshot.stale", "the screen changed since that snapshot: take browser_snapshot again and act on what it shows");
  const known = current.refs[ref];
  if (!known) return refuse("snapshot.ref", `no element ${ref} on this screen`);
  if (!known.acts.includes(act)) return refuse("snapshot.act", `a ${known.role} cannot be told to ${act}${known.acts.length ? `; it can ${known.acts.join(", ")}` : ""}`);
  if (act === "type" && typeof value !== "string") return refuse("snapshot.value", "type needs the text to put in the field");
  return { ok: true, element: elements.find((e) => e.id === ref), act, value };
}

/** A step of what Q did, as labels: the trace's head names the whole chain before it. */
export function step(trace, before, action, after) {
  const prev = trace.at(-1)?.label ?? null;
  const body = { prev, before, action, after };
  return [...trace, { ...body, label: labelOf(enc.encode(JSON.stringify(body))) }];
}
