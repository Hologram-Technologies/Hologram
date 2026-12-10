// The board's drawing alone: plain data in, page elements out. It imports nothing, so the board's page loads no
// hashing, no fold and no WebAssembly; those run in the board's worker (board-worker.mjs). Text is set as text only.
export const el = (doc, tag, text, attrs = {}) => {
  const node = doc.createElement(tag);
  if (text !== undefined) node.textContent = String(text);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
};
export const short = (label) => (typeof label === "string" ? label.replace(/^blake3:/, "").slice(0, 8) : "");

/** Draws snapshots; never folds. `write(op)` is called for the person's own changes. */
export function drawBoard(element, { write }) {
  const doc = element.ownerDocument;
  const root = el(doc, "section", undefined, { class: "shared-board" });
  element.replaceChildren(root);
  let stopped = false, frame = 0, next = null;
  const paint = (snap) => {
    const head = el(doc, "header");
    head.append(el(doc, "span", `state ${short(snap.label)}`, { class: "state", title: snap.label }));
    head.append(el(doc, "span", ` ${snap.entries} entries`));
    if (snap.waiting) head.append(el(doc, "span", ` ${snap.waiting} waiting`, { class: "waiting" }));
    if (snap.refused) head.append(el(doc, "span", ` ${snap.refused} refused`, { class: "refused" }));
    const list = el(doc, "ol", undefined, { class: "tasks" });
    for (const task of snap.tasks) {
      const item = el(doc, "li");
      const input = el(doc, "input", undefined, { "aria-label": "title" });
      input.value = task.title?.value ?? "";
      input.addEventListener("change", () => write({ kind: "task.set", task: task.id, field: "title", value: input.value.slice(0, 1024), base: task.title?.by ?? null }));
      item.append(input);
      if (task.title?.party) item.append(el(doc, "small", ` ${task.title.party}`, { class: "by" }));
      if (task.title?.also) item.append(el(doc, "small", ` and ${task.title.also} other change${task.title.also > 1 ? "s" : ""} made at the same time`, { class: "also" }));
      list.append(item);
    }
    const add = el(doc, "button", "Add task", { type: "button" });
    add.addEventListener("click", () => write({ kind: "task.create", at: String(Date.now()).padStart(16, "0") }));
    const pins = el(doc, "ul", undefined, { class: "pins" });
    for (const pin of snap.pins) pins.append(el(doc, "li", `${pin.address} (${pin.by})`, { "data-entry": pin.id }));
    const forked = el(doc, "ul", undefined, { class: "forks" });
    for (const fork of snap.forks) forked.append(el(doc, "li", `${fork.record}: ${fork.versions} versions, not merged`));
    root.replaceChildren(head, list, add, pins, ...(snap.forks.length ? [forked] : []));
  };
  return {
    /** Draws at the next frame; snapshots that arrive in between replace each other. */
    show(snap) {
      if (stopped) return;
      next = snap;
      if (frame) return;
      const later = doc.defaultView?.requestAnimationFrame ?? ((f) => setTimeout(f, 0));
      frame = later(() => { frame = 0; if (!stopped && next) { const s = next; next = null; paint(s); } });
    },
    stop() { stopped = true; element.replaceChildren(); },
  };
}

