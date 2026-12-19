// The board's replica, off the page's thread: every entry is checked and folded here, and the page is sent only what
// to draw (board.mjs snapshot), at most once per tick. The page has already checked where each post came from; this
// worker hears only its own page.
//
//   page -> worker  { type: "space", first | checkpoint, author, actor }  { type: "heard", label, bytes, said }
//                   { type: "write", op }  { type: "label" }
//   worker -> page  { type: "view", snap }  { type: "entry", label, bytes }  { type: "wants", labels }
//                   { type: "label", label, entries }
import { ready } from "../hash.mjs";
import { replica } from "./replica.mjs";
import { baseFrom } from "./checkpoint.mjs";
import { snapshot, wanted } from "./board.mjs";

const TICK = 50;
let space = null, who = null, due = 0;
// Entries refused only because too many were waiting: still wanted, so they are asked for again once some land.
const full = new Set();
const show = () => {
  if (due) return;
  due = setTimeout(() => {
    due = 0;
    postMessage({ type: "view", snap: snapshot(space) });
    const held = new Set(space.have());
    for (const l of full) if (held.has(l)) full.delete(l);
    const labels = [...new Set([...wanted(space), ...full])].slice(0, 256);
    // Asked after every change, the same list again included: an answer refused as full is still wanted.
    if (labels.length) postMessage({ type: "wants", labels });
  }, TICK);
};
const queue = [];
let started = false;
const take = (m) => {
  if (m.type === "space" && !space) {
    if (m.first) { const r = replica(); if (r.receive(m.first.bytes, m.first.label) !== "kept") return; space = r; }
    else { const base = baseFrom(m.checkpoint.mark, m.checkpoint.bytes); if (!base) return; space = replica({ base }); }
    who = { author: m.author, actor: m.actor };
    show();
    return;
  }
  if (!space) return;
  if (m.type === "heard") { const answer = space.receive(m.bytes, m.label, m.said); if (answer === "kept") show(); else if (answer === "full") full.add(m.label); return; }
  if (m.type === "write") { const id = space.write({ ...who, op: m.op }); postMessage({ type: "entry", label: id, bytes: space.give(id) }); show(); return; }
  if (m.type === "label") postMessage({ type: "label", label: space.label(), entries: space.have().length, waiting: space.waiting().length, full: full.size });
};
addEventListener("message", (event) => { if (started) take(event.data); else queue.push(event.data); });
ready.then(() => { started = true; for (const m of queue.splice(0)) take(m); });
