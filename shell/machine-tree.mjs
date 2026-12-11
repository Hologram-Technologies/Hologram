// What is on a Linux machine's screen as structure: the guest's `holo-tree` (machine/ubuntu/holo-tree) prints every
// showing thing's role, name and place as one line of canonical JSON; here it is named by its κ (BLAKE3 of those
// bytes), so one label says "this screen, as structure", and two equal labels mean nothing an agent could aim at moved.
import { labelOf } from "./store.mjs";

export const TREE_SCHEMA = "hologram/screen-tree/1";
const enc = new TextEncoder();

/** The tree a `holo-tree` line spells, or null: { kappa, bytes, screen: [w, h], nodes: [{ ref, depth, role, name, x, y, w, h, focused, editable }] }. */
export function readTree(text) {
  try {
    const bytes = enc.encode(String(text).trim());
    const tree = JSON.parse(new TextDecoder().decode(bytes));
    if (tree?.schema !== TREE_SCHEMA || !Array.isArray(tree.nodes)) return null;
    const nodes = tree.nodes.map(([depth, role, name, x, y, w, h, flags], ref) => ({ ref, depth, role, name, x, y, w, h, focused: (flags & 1) === 1, editable: (flags & 2) === 2 }));
    return { kappa: labelOf(bytes), bytes, screen: Array.isArray(tree.screen) ? tree.screen : [0, 0], nodes };
  } catch { return null; }
}

/** The innermost showing thing at a place given as fractions of the screen (0..1 across and down), or null. */
export function nodeAt(tree, fx, fy) {
  const [sw, sh] = tree.screen;
  if (!(sw > 0 && sh > 0)) return null;
  const x = fx * sw, y = fy * sh;
  let best = null;
  for (const n of tree.nodes) {
    if (n.w <= 0 || n.h <= 0 || x < n.x || y < n.y || x >= n.x + n.w || y >= n.y + n.h) continue;
    if (!best || n.depth > best.depth || (n.depth === best.depth && n.w * n.h < best.w * best.h)) best = n;
  }
  return best;
}

/** The innermost thing that has the keyboard, or null. */
export const focusedOf = (tree) => tree.nodes.reduce((best, n) => (n.focused && (!best || n.depth >= best.depth) ? n : best), null);
