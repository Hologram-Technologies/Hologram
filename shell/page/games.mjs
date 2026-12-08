// games.mjs: the Games card of the home page, under the Music card and the same size.
// The games themselves are the games session's work, copied unchanged into ./games/ (its page, its worker, its
// pieces under ./games/kappa/, each named by the BLAKE3 address of its bytes and checked there before use). This file
// holds no rule of any game. It reads the shelf (./games/shelf.json), shows its first three rows, and keeps the games
// page ready in a frame of this page's own origin, out of sight. A row's picture is a piece the shelf names by address. A press shows the frame over the whole page and opens the game in it; the games page says
// when a game opens and closes (event 13 of the contract, argument 1 and 0).
import { kappa } from "./vendor/prism-code-0.11.14/src/blake3.mjs";
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

export async function mount(frame, anchorOf) {
  const lab = (window.lab ??= {}), stat = (lab.games = { rows: 0, shelfMs: null, readyMs: null, pictures: 0, opens: [], failed: null });
  const t0 = performance.now();
  const box = el("section"); box.id = "games"; box.setAttribute("role", "region"); box.setAttribute("aria-label", "Games");
  const open = el("button", "g-open"); open.type = "button"; open.setAttribute("aria-label", "All games");
  const what = el("div", "g-what"); what.append(el("div", "g-title", "Games"), el("div", "g-by", "Each one is a model. Press to play."));
  const list = el("div", "g-list"); list.setAttribute("aria-label", "Games");
  const all = el("button", "g-all", "See all"); all.type = "button"; all.setAttribute("aria-label", "See all games");
  box.append(open, what, all, list); frame.append(box);

  // placed as the Music card is: under its anchor, as wide as it, and never shorter than the Music card
  let placing = false, was = "", noShelf = false;
  const place = () => {
    placing = false; const a = anchorOf(); box.hidden = !a || noShelf; if (box.hidden) return;   // a shelf that could not be read leaves no empty card
    const r = a.getBoundingClientRect(), f = frame.getBoundingClientRect();
    box.style.left = `${r.left - f.left}px`; box.style.top = `${r.bottom - f.top + 16}px`; box.style.width = `${r.width}px`; box.style.minHeight = `${Math.round(r.height)}px`;
    const now = `${box.style.left}${box.style.top}${box.style.width}${box.offsetHeight}`; if (now !== was) { was = now; dispatchEvent(new Event("hologram:placed")); }
  };
  const placeSoon = () => { if (!placing) { placing = true; requestAnimationFrame(place); } };
  new ResizeObserver(placeSoon).observe(frame); new ResizeObserver(placeSoon).observe(box); addEventListener("resize", placeSoon); addEventListener("hologram:placed", placeSoon);
  new MutationObserver(placeSoon).observe(frame, { childList: true, subtree: true });
  placeSoon();

  let shelf;
  try { shelf = await (await fetch(new URL("./games/shelf.json", import.meta.url), { credentials: "omit" })).json(); } catch (error) { stat.failed = String(error.message); noShelf = true; box.hidden = true; return; }
  const games = (shelf.profile === "hologram/shelf/1" && Array.isArray(shelf.games) ? shelf.games : []).filter((g) => typeof g.title === "string" && /^blake3:[0-9a-f]{64}$/.test(g.address)), rows = games.slice(0, 3);
  stat.rows = rows.length; stat.shelfMs = Math.round(performance.now() - t0);
  const pics = new Map();
  list.replaceChildren(...rows.map((g, i) => {
    const r = el("button", "g-row"); r.type = "button"; r.setAttribute("aria-label", `Play ${g.title}`);
    const c = document.createElement("img"); c.className = "g-pic"; c.alt = ""; c.width = 64; c.height = 36; c.decoding = "async"; if (/^blake3:[0-9a-f]{64}$/.test(g.picture ?? "")) pics.set(g.picture, c);
    const w = el("span", "g-game"); w.append(el("b", "", g.title), el("i", "", g.about ?? ""));
    r.append(el("span", "g-rank", String(i + 1)), c, w); r.onclick = (e) => { e.stopPropagation(); play(g.address); };
    return r;
  }));

  // the games page, loaded once the home page is idle, kept out of sight until a press
  let stage = null, ready = null;
  const load = () => (ready ??= new Promise((done, fail) => {
    stage = document.createElement("iframe"); stage.id = "games-stage"; stage.title = "Games"; stage.setAttribute("allow", "fullscreen; gamepad"); stage.src = new URL("./games/index.html", import.meta.url).href;
    stage.addEventListener("load", () => { stat.readyMs = Math.round(performance.now() - t0); done(); }, { once: true });
    stage.addEventListener("error", () => fail(new Error("the games page did not load")), { once: true });
    document.body.append(stage);
  }));
  // A row's picture is a piece of its own, named in the shelf by the BLAKE3 address of its bytes (a PNG of the game's
  // first frame). The bytes are fetched, hashed here, and shown only when the hash is the address the shelf names.
  const pictureInto = (img, address) => fetch(new URL(`./games/kappa/${address.slice(7)}.wasm`, import.meta.url), { credentials: "omit" })
    .then((answer) => { if (!answer.ok) throw new Error(`status ${answer.status}`); return answer.arrayBuffer(); })
    .then((bytes) => { if (kappa(new Uint8Array(bytes)) !== address) throw new Error("a picture's bytes are not the ones the shelf names"); img.src = URL.createObjectURL(new Blob([bytes], { type: new Uint8Array(bytes)[0] === 0x52 ? "image/webp" : "image/png" })); stat.pictures++; })
    .catch((error) => { stat.pictureFailed = String(error.message); });
  for (const [address, img] of pics) pictureInto(img, address);
  const show = (on) => { stage.classList.toggle("open", on); if (on) stage.focus(); else if (stage.contains(document.activeElement) || document.activeElement === stage) box.querySelector(".g-row, .g-all")?.focus({ preventScroll: true }); };
  // The games page is told what to show by its address alone: #open=<address> opens one game, #shelf the whole shelf.
  // It answers with event 13: argument 1 when it has something open, argument 0 when it is done and the frame is put
  // away. This file does not press anything inside that page.
  async function play(address, words = null) {
    const t1 = performance.now();
    try {
      await load();
      if (address && !games.some((g) => g.address === address)) throw new Error("this game is not on the shelf");
      stage.contentWindow.location.hash = address ? `#open=${address}` : words ? `#find=${encodeURIComponent(words)}` : "#shelf";
      show(true); stat.failed = null; stat.opens.push({ address: address?.slice(0, 19) ?? "shelf", ms: Math.round(performance.now() - t1) });
    } catch (error) { stat.failed = String(error.message); show(false); }
  }
  const close = () => { if (!stage?.classList.contains("open")) return; try { stage.contentWindow.postMessage({ hologram: 1, event: 4, argument: 0, text: "" }, location.origin); } catch {} show(false); };
  open.onclick = all.onclick = (e) => { e.stopPropagation(); play(null); };
  box.addEventListener("click", (e) => { if (e.target === box || what.contains(e.target)) play(null); });
  addEventListener("message", (e) => { if (!stage || e.source !== stage.contentWindow || e.origin !== location.origin) return; const m = e.data; if (m && m.hologram === 1 && m.event === 13 && m.argument === 0) show(false); });
  addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
  (window.requestIdleCallback ?? ((f) => setTimeout(f, 1500)))(() => load().catch((error) => { stat.failed = String(error.message); }), { timeout: 4000 });
  lab.games.play = play; lab.games.close = close;

  // ---- Explore: a "Games" entry under the model's own list. The renderer redraws that list; the entry is put back.
  const page = document.getElementById("page");
  const entry = el("button", "tab games", "Games"); entry.type = "button"; entry.onclick = (e) => { e.stopPropagation(); play(null); };
  const seat = () => { const nav = page?.querySelector("nav.explore"); if (!nav) return; const mine = nav.querySelector(":scope > .k-mine"); if (mine ? entry.nextSibling !== mine : entry.parentNode !== nav) nav.insertBefore(entry, mine ?? null); };
  if (page) { new MutationObserver(seat).observe(page, { childList: true, subtree: true }); seat(); }

  // ---- the find field: games that match the words, listed under the field. Games ready to play come first with their
  // pictures; one last line counts the titles of the index and leads to the games page at those words. The matching
  // is the games session's (./games/lib/find.mjs); its index pieces are read on the first search of three letters.
  const found = el("div"); found.id = "games-found"; found.hidden = true; found.setAttribute("role", "group"); found.setAttribute("aria-label", "Games"); frame.append(found);
  let find = null, asked = 0, timer = 0, field = null;
  const put = () => { if (found.hidden || !field?.isConnected) return; const r = field.getBoundingClientRect(), f = frame.getBoundingClientRect(); found.style.left = `${r.left - f.left}px`; found.style.top = `${r.bottom - f.top + 8}px`; found.style.width = `${Math.min(r.width, 520)}px`; };
  const hide = () => { asked++; found.hidden = true; };
  const seek = (input) => { field = input; clearTimeout(timer); timer = setTimeout(async () => {
    const words = input.value.trim(), mine = ++asked, t1 = performance.now(); if (words.length < 2) { found.hidden = true; return; }
    try {
      find ??= (await import("./games/lib/find.mjs")).finder(shelf, new URL("./games/kappa/", import.meta.url).href);
      const r = await find(words, { limit: 3 }); if (mine !== asked) return;
      stat.find = { words, ready: r.ready.length, total: r.total, ms: Math.round(performance.now() - t1) };
      if (!r.ready.length && !r.total) { found.hidden = true; return; }
      const head = el("div", "gf-head", "Games"), items = r.ready.map((g) => {
        const b = el("button", "gf-row"); b.type = "button"; b.setAttribute("aria-label", `Play ${g.title}`);
        const img = document.createElement("img"); img.className = "g-pic"; img.alt = ""; img.width = 64; img.height = 36; if (/^blake3:[0-9a-f]{64}$/.test(g.picture ?? "")) pictureInto(img, g.picture);
        const w = el("span", "g-game"); w.append(el("b", "", g.title), el("i", "", g.console?.name ?? g.console ?? g.about ?? ""));
        b.append(img, w); b.onclick = () => { hide(); play(g.address); }; return b;
      });
      const more = r.total ? el("button", "gf-more", `${r.total.toLocaleString("en-GB")} ${r.total === 1 ? "title" : "titles"} in Games`) : null;
      if (more) { more.type = "button"; more.onclick = () => { hide(); play(null, words); }; }
      found.replaceChildren(head, ...items, ...(more ? [more] : [])); found.hidden = false; put();
    } catch (error) { stat.findFailed = String(error.message); found.hidden = true; }
  }, 140); };
  page?.addEventListener("input", (e) => { if (e.target.matches?.(".bar .field input")) seek(e.target); }, true);
  addEventListener("keydown", (e) => { if (e.key === "Escape") hide(); });
  addEventListener("pointerdown", (e) => { if (!found.hidden && !found.contains(e.target) && e.target !== field) hide(); });
  addEventListener("resize", put);
}
