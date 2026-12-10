// How a window is divided, as the model holds it (scene/app/src/Panes.lex.tex, the layout word).
//
// The page keeps no layout of its own. The layout is a short list of splits, each { region, down, share }: the
// region it divides (by its place in the list of regions made so far, the window being region 0), across or down,
// and the first part's share in hundredths. The model answers the regions the splits give, which fill the window and
// never overlap (proved by Lean's kernel for the two parts of any split), and takes a change only when the result is
// sound: a refused change answers the layout as it was. A person's drag and Q's suggestion are the same change on
// the same path, and each layout has a name: BLAKE3 over its numbers.
import { labelOf } from "./store.mjs";

const enc = new TextEncoder();
export const REFUSED = "refused: ask layout with its sound numbers";
const refuse = (code, message) => Object.assign(new Error(message), { code });
const flat = (splits) => splits.flatMap((s) => [s.region, s.down ? 1 : 0, s.share]);

/** What the model answered, read: the splits after the change, the regions, and whether the change was taken. */
export function layoutRead(text) {
  if (text === REFUSED) throw refuse("layout.refused", "the model did not take this layout");
  const n = String(text).trim().split(/\s+/).map(Number);
  if (n.some((x) => !Number.isInteger(x) || x < 0) || n.length < 6) throw refuse("layout.answer", "the model's answer is not a layout");
  const [code, count] = n;
  if (n.length !== 2 + 3 * count + 4 * (count + 1)) throw refuse("layout.answer", "the model's answer is not whole");
  const splits = [], regions = [];
  for (let i = 0; i < count; i += 1) splits.push({ region: n[2 + 3 * i], down: n[3 + 3 * i] === 1, share: n[4 + 3 * i] });
  for (let i = 0, at = 2 + 3 * count; i <= count; i += 1, at += 4) regions.push({ left: n[at], top: n[at + 1], right: n[at + 2], bottom: n[at + 3] });
  return { taken: code === 0, splits, regions, kappa: labelOf(enc.encode(flat(splits).join(" "))) };
}

/**
 * A layout kept by the model. `ask` is the layout word (desk-kernel.mjs openLayout). `view(w, h)` gives the regions;
 * `share(w, h, split, share)` asks for one split's share to change and answers the layout after, `taken` false when
 * the model refused it and nothing changed; `back()` is the layout before the last change taken.
 */
export function layoutOf(ask, splits = []) {
  let now = splits.map((s) => ({ ...s })), before = [];
  const put = async (w, h, kind, at, share) => layoutRead(await ask([w, h, kind, at, share, ...flat(now)].join(" ")));
  return {
    splits: () => now.map((s) => ({ ...s })),
    view: (w, h) => put(w, h, 0, 0, 0),
    async share(w, h, split, share) {
      const got = await put(w, h, 1, split, Math.round(share));
      if (got.taken) { before.push(now); now = got.splits; }
      return got;
    },
    back() { if (before.length) now = before.pop(); return now.map((s) => ({ ...s })); },
  };
}
