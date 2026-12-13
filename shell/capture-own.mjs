// capture-own.mjs: the receiving side of capture in the desktop app's own webview. The app pulls the page's records
// (mirror-capture.js take(), private: nothing typed) only in a tab the person switched on, and hands them here as
// { root, changed }. They are the page's own data and untrusted: a page can define its own __holoCapture and answer
// anything. So every record's shape is checked and its sizes bounded before it is kept; a bad answer is dropped whole.
// The kept records name the page bottom-up by BLAKE3 (a node's name covers its children's names), so the page as
// the person sees it has one κ name, the root Keep uses. Nothing here leaves the device.
import { labelOf } from "./store.mjs";

export const LIMITS = Object.freeze({ nodes: 200_000, text: 1_000_000, attrs: 512, attr: 100_000, kids: 100_000, rules: 2_000_000, tag: 64 });
const TAG = /^[a-z][a-z0-9._-]*(?::[a-z][a-z0-9._-]*)?$/i;
const isId = (x) => Number.isSafeInteger(x) && x > 0;
const isStr = (s, most) => typeof s === "string" && s.length <= most;
const ids = (a) => Array.isArray(a) && a.length <= LIMITS.kids && a.every(isId);

/** Whether one record has the shape mirror-capture.js writes, within the bounds. */
export function okRecord(r) {
  if (!Array.isArray(r)) return false;
  if (r[0] === "t") return r.length === 2 && isStr(r[1], LIMITS.text);
  if (r[0] !== "e" || (r.length !== 5 && r.length !== 6)) return false;
  if (!isStr(r[1], LIMITS.tag) || !TAG.test(r[1])) return false;
  if (!Array.isArray(r[2]) || r[2].length > LIMITS.attrs || !r[2].every((a) => Array.isArray(a) && a.length === 2 && isStr(a[0], 256) && isStr(a[1], LIMITS.attr))) return false;
  if (!ids(r[3])) return false;
  if (r[4] !== null && !(Array.isArray(r[4]) && r[4][0] === "s" && ids(r[4][1]) && Array.isArray(r[4][2]) && r[4][2].every((x) => isStr(x, LIMITS.rules)))) return false;
  if (r.length === 6 && !(r[1].toLowerCase() === "style" && isStr(r[5], LIMITS.rules))) return false;
  return true;
}

const enc = new TextEncoder();

/** One tab's kept capture. take() returns true when the answer was kept, false when it was dropped. */
export function captureKeeper() {
  const recs = new Map(), names = new Map(), up = new Map();
  let root = null, dropped = 0;
  const forget = (id) => { for (let i = id, n = 0; i !== undefined && names.has(i) && n < LIMITS.nodes; i = up.get(i), n++) names.delete(i); };
  function take(got) {
    const changed = got?.changed;
    if (!isId(got?.root) || !changed || typeof changed !== "object" || Array.isArray(changed)) { dropped++; return false; }
    const entries = Object.entries(changed);
    if (entries.length > LIMITS.nodes || !entries.every(([k, r]) => isId(Number(k)) && String(Number(k)) === k && okRecord(r))) { dropped++; return false; }
    if (recs.size + entries.length > LIMITS.nodes * 2) { recs.clear(); names.clear(); up.clear(); }
    for (const [k, r] of entries) {
      const id = Number(k);
      forget(id);
      recs.set(id, r);
      if (r[0] === "e") { for (const c of r[3]) up.set(c, id); if (r[4]) for (const c of r[4][1]) up.set(c, id); }
    }
    root = got.root;
    return true;
  }
  // A node's name: BLAKE3 of its record with each child number replaced by the child's name. Iterative, so a deep
  // page cannot overflow the stack; a cycle a page might fake is cut by the visit mark.
  function nameOf(id) {
    if (names.has(id)) return names.get(id);
    const stack = [id], seen = new Set();
    while (stack.length) {
      const at = stack[stack.length - 1], r = recs.get(at);
      if (!r) { names.set(at, null); stack.pop(); continue; }
      const kids = r[0] === "e" ? [...r[3], ...(r[4] ? r[4][1] : [])] : [];
      const wait = kids.filter((c) => !names.has(c) && !seen.has(c));
      if (wait.length && !seen.has(at)) { seen.add(at); stack.push(...wait); continue; }
      stack.pop();
      if (names.has(at)) continue;
      const kid = (c) => names.get(c) ?? null;
      const shaped = r[0] === "t" ? r : ["e", r[1], r[2], r[3].map(kid), r[4] ? ["s", r[4][1].map(kid), r[4][2]] : null, ...(r.length === 6 ? [r[5]] : [])];
      names.set(at, labelOf(enc.encode(JSON.stringify(shaped))));
    }
    return names.get(id) ?? null;
  }
  return { take, root: () => (root ? nameOf(root) : null), get size() { return recs.size; }, get dropped() { return dropped; } };
}
