// describe.mjs: what each widget of the home page that plays nothing says of itself to a frame that shows the page:
// its one key fact now, a second line, and its own picture. Each is read from what the widget itself shows, so the
// card a frame draws for it is never a second source of truth. Music and the film player speak for themselves.
import { widget } from "./dock.mjs";

const text = (root, pick) => (root?.querySelector(pick)?.textContent ?? "").replace(/\s+/g, " ").trim();
const src = (root, pick) => { const i = root?.querySelector(pick); return i?.src && i.naturalWidth ? i.src : null; };
/** A mark drawn here, 128 px square, as a picture's bytes; kept by what it shows. */
const drawn = new Map();
function mark(name, paint) {
  if (!drawn.has(name)) { const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d"); paint(g); drawn.set(name, c.toDataURL("image/png")); }
  return drawn.get(name);
}
const disc = (g, colour) => { g.fillStyle = colour; g.beginPath(); g.arc(64, 64, 60, 0, 7); g.fill(); };
const letters = (g, word, size, colour = "#fff") => { g.fillStyle = colour; g.font = `700 ${size}px system-ui, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(word, 64, 68); };
const cloud = (g, y, colour) => { g.fillStyle = colour; for (const [x, dy, r] of [[44, 8, 22], [70, -6, 28], [92, 10, 20]]) { g.beginPath(); g.arc(x, y + dy, r, 0, 7); g.fill(); } g.fillRect(44, y + 8, 48, 22); };
function sky(g, words) {
  const w = words.toLowerCase(); g.fillStyle = "#1b2430"; g.beginPath(); g.roundRect(0, 0, 128, 128, 28); g.fill();
  if (/clear|sun/.test(w)) { g.fillStyle = "#ffc93c"; g.beginPath(); g.arc(64, 64, 30, 0, 7); g.fill(); return; }
  if (/partly|mainly/.test(w)) { g.fillStyle = "#ffc93c"; g.beginPath(); g.arc(84, 44, 22, 0, 7); g.fill(); }
  cloud(g, /rain|drizzle|shower|snow|thunder/.test(w) ? 50 : 62, "#dfe5ee");
  if (/rain|drizzle|shower|thunder/.test(w)) { g.strokeStyle = "#6fb6ff"; g.lineWidth = 6; g.lineCap = "round"; for (const x of [46, 66, 86]) { g.beginPath(); g.moveTo(x, 92); g.lineTo(x - 6, 108); g.stroke(); } }
  if (/snow/.test(w)) { g.fillStyle = "#fff"; for (const x of [46, 66, 86]) { g.beginPath(); g.arc(x, 100, 5, 0, 7); g.fill(); } }
}

export function mount() {
  const $ = (s) => document.querySelector(s), row = (id) => $(`#${id} .g-row`);
  const still = (about) => (about && about.title ? { playing: false, at: 0, length: 0, next: false, prev: false, search: false, ...about } : null);
  const list = (id, by) => () => { const r = row(id); return still(r && { title: text(r, "b"), by: text(r, "i") || by, art: src(r, "img.g-pic") }); };
  widget("now", "Now", () => { const r = $("#now .n-row"); return still(r && { title: text(r, ".n-text"), by: [text(r, ".n-by b"), text(r, ".n-age")].filter(Boolean).join(" · "), art: src(r, "img.n-pic") ?? src(r, "img.n-logo") }); }, () => {});
  const card = list("video", "Films");   // a film playing in the video page is said as playing, and takes play, pause and seek
  widget("films", "Films", () => { const playing = window.lab?.videoCard?.now?.(); return playing ? { next: false, prev: false, search: false, ...playing } : card(); }, (what, m) => window.lab?.videoCard?.act?.(what, m));
  widget("games", "Games", list("games", "Games"), () => {});
  widget("github", "GitHub", list("github", "Open source apps"), () => {});
  widget("wallet", "Wallet", () => {
    const w = $("#wallet"), total = text(w, ".w-total"), rows = w?.querySelectorAll(".g-list .g-row").length ?? 0, m = w?.querySelector(".w-mark"), sample = /sample/i.test(text(w, ".g-by"));
    if (!total) return null;
    const colour = m ? getComputedStyle(m).backgroundColor : "#444", letter = (m?.textContent ?? "W").trim().slice(0, 1);
    return still({ title: total, by: `${rows} ${rows === 1 ? "asset" : "assets"}${sample ? " · sample data" : ""}`, art: mark(`coin ${colour} ${letter}`, (g) => { disc(g, colour); letters(g, letter, 64); }) });
  }, () => {});
  widget("markets", "Markets", () => {
    const t = $("#markets .k-tile"), name = text(t, ".k-name"), price = text(t, ".k-price"), move = text(t, ".k-move");
    if (!name || !price) return null;
    const up = !move.startsWith("-") && !move.startsWith("\u2212"), colour = up ? "#12a150" : "#d6453d";
    return still({ title: `${price} ${move}`.trim(), by: name, art: mark(`move ${up}`, (g) => { g.fillStyle = colour; g.beginPath(); g.roundRect(0, 0, 128, 128, 28); g.fill(); g.fillStyle = "#fff"; g.beginPath(); if (up) { g.moveTo(64, 34); g.lineTo(98, 90); g.lineTo(30, 90); } else { g.moveTo(64, 94); g.lineTo(98, 38); g.lineTo(30, 38); } g.fill(); }) });
  }, () => {});
  widget("weather", "Weather", () => {
    const a = $("#page aside.weather"), day = a?.querySelector(".day"), words = text(day, ".t.body"), now = text(day, ".t.brand");
    if (!now) return null;
    return still({ title: `${now} ${words}`.trim(), by: text(a, ".t.note").split(" · ")[0], art: mark(`sky ${words}`, (g) => sky(g, words)) });
  }, () => {});
}
