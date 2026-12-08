// arrange.mjs: the home page's side cards as blocks a person can move, remove and put back.
// The ten blocks: Now, Popular now, Explore, Weather, Music, Video, Games, Wallet, GitHub, Markets. An arrangement is a record
//   { profile: "hologram/home-arrangement/1", left: [ids], right: [ids], off: [ids] }
// with every block named exactly once. It is kept on this device under the BLAKE3 address of its bytes and checked
// against that address when read; a record that fails the check, or names a block twice or not at all, is replaced by
// the default. Nothing here changes what a block shows.
// How a block is moved: three of them are elements the renderer made from the model's tree (they are shifted with a
// transform, so the renderer's own elements stay where it put them), and six are cards this page places itself
// (Now, Music, Video, Games, Wallet, GitHub, Markets: each asks `anchor(id)` where to sit). The arrangement is not yet part of the model: the
// model still decides what each block holds, this file decides only the order of the two side columns.
import { recordAddress } from "./kappa.mjs";

const KEY = "hologram.home.arrangement", GAP = 16;
const BLOCKS = { now: "Now", popular: "Popular now", explore: "Explore", weather: "Weather", music: "Music", video: "Video", games: "Games", wallet: "Wallet", github: "GitHub", markets: "Markets" };
const DEFAULT = { profile: "hologram/home-arrangement/1", left: ["popular", "explore", "wallet", "markets"], right: ["now", "weather", "music", "video", "games", "github"], off: [] };
// Earlier defaults. A kept record equal to one of these was never arranged by the person, so it follows the default of today.
const FORMER = [{ left: ["popular", "explore", "markets"], right: ["now", "weather", "music", "video", "games", "wallet", "github"], off: [] },{ left: ["popular", "explore", "markets"], right: ["weather", "music", "video", "games", "wallet", "github"], off: [] }, { left: ["popular", "explore"], right: ["weather", "music", "video", "games", "markets"], off: [] }, { left: ["popular", "explore", "markets"], right: ["weather", "music", "video", "games"], off: [] }];
// (blocks added since that default are left out of the comparison)
const same = (a, b) => { const known = new Set([...a.left, ...a.right, ...a.off]); return ["left", "right", "off"].every((k) => a[k].join() === b[k].filter((id) => known.has(id)).join()); };
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const sound = (r) => { if (!r || r.profile !== DEFAULT.profile) return false; const all = [r.left, r.right, r.off].flatMap((l) => (Array.isArray(l) ? l : [null])); return all.length === Object.keys(BLOCKS).length && Object.keys(BLOCKS).every((id) => all.filter((x) => x === id).length === 1); };
const copy = (r) => ({ profile: r.profile, left: [...r.left], right: [...r.right], off: [...r.off] });
// A record kept before a block existed names every other block once. The new block is given its default seat (straight
// after the block it follows in the default, else the foot of the right column), so a person's own order is not lost.
const grown = (r) => {
  if (!r || r.profile !== DEFAULT.profile || ![r.left, r.right, r.off].every(Array.isArray)) return null;
  const out = copy(r), has = (id) => [out.left, out.right, out.off].some((l) => l.includes(id));
  for (const id of Object.keys(BLOCKS)) { if (has(id)) continue; const before = DEFAULT.right[DEFAULT.right.indexOf(id) - 1], side = ["left", "right"].find((s) => out[s].includes(before)); if (side) out[side].splice(out[side].indexOf(before) + 1, 0, id); else if (DEFAULT.right[0] === id) out.right.unshift(id); else out.right.push(id); }
  return sound(out) ? out : null;
};

export function createArrange(frame) {
  const lab = (window.lab ??= {}), stat = (lab.arrange = { active: false, layouts: 0, layoutMs: 0, moves: 0, address: null, fromDevice: false, refused: null });
  let record = copy(DEFAULT);
  try { const kept = JSON.parse(localStorage.getItem(KEY) ?? "null"); if (kept) { const whole = recordAddress(kept.record) === kept.address ? (sound(kept.record) ? kept.record : grown(kept.record)) : null; if (whole && FORMER.some((f) => same(f, whole))) stat.followed = true; else if (whole) { record = copy(whole); stat.fromDevice = true; stat.grown = whole !== kept.record; } else stat.refused = "the kept arrangement is not what its address names"; } } catch { stat.refused = "the kept arrangement could not be read"; }
  stat.address = recordAddress(record);
  const keep = () => { stat.address = recordAddress(record); try { localStorage.setItem(KEY, JSON.stringify({ address: stat.address, record })); } catch {} };

  const model = { popular: () => document.querySelector("#page .grid > .stack:first-child > aside.side"), explore: () => document.querySelector("#page .grid > .stack:first-child > nav.explore"), weather: () => document.querySelector("#page .grid > aside.weather") };
  const card = { now: () => document.getElementById("now"), music: () => document.getElementById("player"), video: () => document.getElementById("video"), games: () => document.getElementById("games"), wallet: () => document.getElementById("wallet"), github: () => document.getElementById("github"), markets: () => document.getElementById("markets") };
  const elementOf = (id) => (model[id] ?? card[id])();
  const shifted = new Map();   // model element -> the shift this file applied to it, so its own place can be worked out
  const seats = new Map();     // id -> { x, y, w, h } in the frame's own coordinates
  let editing = false, drag = null, laying = false, was = "", quiet = false;

  function layout() {
    laying = false; const t0 = performance.now();
    const grid = document.querySelector("#page .grid"), left = grid?.children[0], f = frame.getBoundingClientRect();
    const g = grid?.getBoundingClientRect(), lw = left?.getBoundingClientRect().width ?? 0;
    const active = !!grid && grid.children.length === 3 && lw > 0 && lw < frame.clientWidth * 0.6 && g.width - 2 * lw > 200;
    if (!active) { for (const [e] of shifted) { e.style.transform = ""; e.style.display = ""; } shifted.clear(); seats.clear(); if (stat.active) { stat.active = false; tell(); } stat.active = false; paintEdit(); return; }
    stat.active = true;
    const x = { left: g.left - f.left, right: g.right - f.left - lw }, top = g.top - f.top;
    seats.clear();
    for (const side of ["left", "right"]) {
      let y = top;
      for (const id of record[side]) {
        const e = elementOf(id); if (!e) continue;
        if (model[id]) e.style.display = "";
        const h = e.offsetHeight; if (!h && card[id]) { seats.set(id, { x: x[side], y, w: lw, h: 0 }); continue; }
        const seat = drag?.id === id ? { x: drag.x, y: drag.y, w: lw, h } : { x: x[side], y, w: lw, h };
        seats.set(id, seat); y += h + GAP;
      }
    }
    for (const id of Object.keys(model)) {
      const e = model[id](); if (!e) continue;
      const seat = seats.get(id);
      if (!seat) { e.style.display = "none"; continue; }
      const old = shifted.get(e) ?? [0, 0], r = e.getBoundingClientRect(), dx = Math.round(seat.x - (r.left - f.left - old[0])), dy = Math.round(seat.y - (r.top - f.top - old[1]));
      shifted.set(e, [dx, dy]); e.style.transform = dx || dy ? `translate(${dx}px, ${dy}px)` : "";
      e.classList.toggle("arr-held", drag?.id === id); e.classList.add("arr-block");
    }
    for (const id of Object.keys(card)) { const e = card[id](); if (e) { e.classList.toggle("arr-off", !seats.has(id)); e.classList.toggle("arr-held", drag?.id === id); e.classList.add("arr-block"); } }
    const now = [...seats].map(([id, s]) => `${id}${Math.round(s.x)},${Math.round(s.y)},${Math.round(s.w)},${s.h}`).join("|");
    if (now !== was) { was = now; tell(); }
    paintEdit();
    stat.layouts++; stat.layoutMs = +(stat.layoutMs + performance.now() - t0).toFixed(1);
  }
  const soon = () => { if (!laying) { laying = true; requestAnimationFrame(layout); } };
  // the six cards place themselves when the window says it changed size; that is how they are told a seat moved
  const tell = () => { quiet = true; dispatchEvent(new Event("resize")); quiet = false; };
  addEventListener("resize", () => { if (!quiet) soon(); });
  addEventListener("hologram:placed", soon);
  new MutationObserver(soon).observe(frame, { childList: true, subtree: true });
  new ResizeObserver(soon).observe(frame);
  const watched = new Set(); const sizes = new ResizeObserver(soon);
  setInterval(() => { for (const id of Object.keys(BLOCKS)) { const e = elementOf(id); if (e && !watched.has(e)) { watched.add(e); sizes.observe(e); soon(); } } }, 500);

  /** Where a card this page places itself should sit: an object with the element's own measuring call, or the
   *  card's earlier anchor when the page has no side columns (a narrow window, a story being read). */
  function anchor(id, earlier) {
    if (!stat.active) return earlier();
    const s = seats.get(id); if (!s) return null;
    const f = frame.getBoundingClientRect(), top = f.top + s.y - GAP, h = (card.music()?.classList.contains("arr-off") ? 0 : card.music()?.offsetHeight) || 238;
    return { getBoundingClientRect: () => ({ left: f.left + s.x, right: f.left + s.x + s.w, top: top - h, bottom: top, width: s.w, height: h }) };
  }

  // ---- changing the arrangement ----
  const sideOf = (id) => (record.left.includes(id) ? "left" : record.right.includes(id) ? "right" : "off");
  function put(id, side, at) {
    for (const s of ["left", "right", "off"]) record[s] = record[s].filter((x) => x !== id);
    const list = record[side]; list.splice(Math.max(0, Math.min(at ?? list.length, list.length)), 0, id);
    if (!sound(record)) record = copy(DEFAULT);
    stat.moves++; keep(); soon();
  }
  const reset = () => { record = copy(DEFAULT); stat.moves++; keep(); soon(); };

  // ---- the edit mode: one grip over each block, a tray for blocks put away ----
  const grips = new Map(), layer = el("div"); layer.id = "arrange-layer"; layer.hidden = true; frame.append(layer);
  const tray = el("div"); tray.id = "arrange-tray"; tray.hidden = true; tray.setAttribute("role", "toolbar"); tray.setAttribute("aria-label", "Arrange the page"); document.body.append(tray);
  const opener = el("button"); opener.id = "arrange-open"; opener.type = "button"; opener.setAttribute("aria-label", "Customise this page: move, remove or add its cards"); document.body.append(opener);
  const says = el("div"); says.id = "arrange-says"; says.setAttribute("role", "status"); says.setAttribute("aria-live", "polite"); document.body.append(says);
  const say = (text) => { says.textContent = text; };
  queueMicrotask(() => opener.append(icon("M2.5 4.5h5M11.5 4.5h2M2.5 11.5h2M8.5 11.5h5M9.5 2.75v3.5M6.5 9.75v3.5"), el("span", "", "Customise")));

  // an icon: one stroked path on a 16 by 16 grid, drawn by the browser at any size without blur
  const icon = (d, cls) => {
    const NS = "http://www.w3.org/2000/svg", v = document.createElementNS(NS, "svg"), path = document.createElementNS(NS, "path");
    v.setAttribute("viewBox", "0 0 16 16"); v.setAttribute("aria-hidden", "true"); if (cls) v.setAttribute("class", cls); path.setAttribute("d", d); v.append(path); return v;
  };
  function gripFor(id) {
    let g = grips.get(id); if (g) return g;
    g = el("div", "arr-grip"); g.tabIndex = 0; g.setAttribute("role", "button"); g.setAttribute("aria-label", `${BLOCKS[id]}: drag to move, arrow keys to move, Delete to remove`);
    // the controls sit inside the block's own top right corner: a handle, a hairline, a cross (the block shows its own name)
    const bar = el("span", "arr-bar"), handle = icon("M5 3.5h.01M11 3.5h.01M5 8h.01M11 8h.01M5 12.5h.01M11 12.5h.01", "arr-handle");
    const off = el("button", "arr-x"); off.type = "button"; off.setAttribute("aria-label", `Remove ${BLOCKS[id]}`); off.append(icon("M4.5 4.5l7 7M11.5 4.5l-7 7"));
    bar.append(handle, el("span", "arr-rule"), off); g.append(bar); layer.append(g); grips.set(id, g);
    off.addEventListener("pointerdown", (e) => e.stopPropagation());
    off.onclick = (e) => { e.stopPropagation(); put(id, "off"); say(`${BLOCKS[id]} removed. It is in the tray below.`); };
    g.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return; const s = seats.get(id); if (!s) return;
      const f = frame.getBoundingClientRect(); drag = { id, dx: e.clientX - f.left - s.x, dy: e.clientY - f.top - s.y, x: s.x, y: s.y }; g.setPointerCapture(e.pointerId); document.body.classList.add("arr-dragging"); e.preventDefault(); soon();
    });
    g.addEventListener("pointermove", (e) => {
      if (drag?.id !== id) return;
      const f = frame.getBoundingClientRect(), s = seats.get(id); drag.x = e.clientX - f.left - drag.dx; drag.y = e.clientY - f.top - drag.dy;
      // the column is the nearer one; the place in it is before the first block whose middle is below the held block's middle
      const grid = document.querySelector("#page .grid").getBoundingClientRect(), mid = drag.x + (s?.w ?? 300) / 2, side = mid < (grid.left - f.left + grid.width / 2) ? "left" : "right", my = drag.y + (s?.h ?? 100) / 2;
      const others = record[side].filter((x) => x !== id); let at = others.length;
      for (let i = 0; i < others.length; i++) { const o = seats.get(others[i]); if (o && my < o.y + o.h / 2) { at = i; break; } }
      if (sideOf(id) !== side || record[side].indexOf(id) !== at) { for (const k of ["left", "right", "off"]) record[k] = record[k].filter((x) => x !== id); record[side].splice(at, 0, id); }
      soon();
    });
    const drop = () => { if (drag?.id !== id) return; drag = null; document.body.classList.remove("arr-dragging"); stat.moves++; keep(); soon(); say(`${BLOCKS[id]} placed in the ${sideOf(id)} column, position ${record[sideOf(id)].indexOf(id) + 1}.`); };
    g.addEventListener("pointerup", drop); g.addEventListener("pointercancel", drop);
    g.addEventListener("keydown", (e) => {
      const side = sideOf(id), at = record[side].indexOf(id);
      if (e.key === "ArrowUp") put(id, side, at - 1); else if (e.key === "ArrowDown") put(id, side, at + 1);
      else if (e.key === "ArrowLeft") put(id, "left", at); else if (e.key === "ArrowRight") put(id, "right", at);
      else if (e.key === "Delete" || e.key === "Backspace") { put(id, "off"); say(`${BLOCKS[id]} removed.`); requestAnimationFrame(() => tray.querySelector("button")?.focus()); e.preventDefault(); return; }
      else return;
      e.preventDefault(); say(`${BLOCKS[id]}: ${sideOf(id)} column, position ${record[sideOf(id)].indexOf(id) + 1}.`); requestAnimationFrame(() => g.focus());
    });
    return g;
  }
  function paintEdit() {
    opener.hidden = !stat.active || editing; layer.hidden = !(editing && stat.active); tray.hidden = !(editing && stat.active);
    document.body.classList.toggle("arranging", editing && stat.active);
    if (layer.hidden) return;
    for (const id of Object.keys(BLOCKS)) {
      const s = seats.get(id), g = gripFor(id); g.hidden = !s || !s.h; if (g.hidden) continue;
      g.style.left = `${s.x}px`; g.style.top = `${s.y}px`; g.style.width = `${s.w}px`; g.style.height = `${s.h}px`; g.classList.toggle("held", drag?.id === id);
    }
    const sig = record.off.join();
    if (tray.dataset.sig !== sig) {
      tray.dataset.sig = sig;
      const adds = record.off.map((id) => { const b = el("button", "arr-add", BLOCKS[id]); b.type = "button"; b.setAttribute("aria-label", `Add ${BLOCKS[id]}`); b.onclick = () => { put(id, "right"); say(`${BLOCKS[id]} added at the foot of the right column.`); }; return b; });
      const again = el("button", "arr-reset", "Reset"); again.type = "button"; again.onclick = () => { reset(); say("The page is as it first was."); };
      const done = el("button", "arr-done", "Done"); done.type = "button"; done.onclick = () => edit(false);
      tray.replaceChildren(el("span", "arr-hint", adds.length ? "Add:" : "Drag a card to move it. Press its cross to remove it."), ...adds, again, done);
    }
  }
  function edit(on) { editing = !!on; delete tray.dataset.sig; if (!editing) { drag = null; say(""); } soon(); if (!editing) requestAnimationFrame(() => opener.focus()); }
  opener.onclick = () => edit(true);
  addEventListener("keydown", (e) => { if (e.key === "Escape" && editing && !drag) edit(false); });

  lab.arrange.record = () => copy(record); lab.arrange.put = put; lab.arrange.reset = reset; lab.arrange.edit = edit; lab.arrange.seats = () => Object.fromEntries(seats);
  soon();
  return { anchor, edit, put, reset };
}
