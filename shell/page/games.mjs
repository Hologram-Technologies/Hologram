// games.mjs: the Games card of the home page, under the Music card and the same size.
// The games themselves are the games session's work, copied unchanged into ./games/ (its page, its worker, its
// pieces under ./games/kappa/, each named by the BLAKE3 address of its bytes and checked there before use). This file
// holds no rule of any game. It reads the shelf (./games/shelf.json), shows its first three rows, and keeps the games
// page ready in a frame of this page's own origin, out of sight. A row's picture is the game's own first frame, copied
// from that page's canvas. A press shows the frame over the whole page and opens the game in it; the games page says
// when a game opens and closes (event 13 of the contract, argument 1 and 0).
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

export async function mount(frame, anchorOf) {
  const lab = (window.lab ??= {}), stat = (lab.games = { rows: 0, shelfMs: null, readyMs: null, pictures: 0, opens: [], failed: null });
  const t0 = performance.now();
  const box = el("section"); box.id = "games"; box.setAttribute("role", "region"); box.setAttribute("aria-label", "Games");
  const open = el("button", "g-open"); open.type = "button"; open.setAttribute("aria-label", "All games");
  const what = el("div", "g-what"); what.append(el("div", "g-title", "Games"), el("div", "g-by", "Each one is a model. Press to play."));
  const list = el("div", "g-list"); list.setAttribute("aria-label", "Games");
  box.append(open, what, list); frame.append(box);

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
  const rows = (shelf.profile === "hologram/shelf/1" && Array.isArray(shelf.games) ? shelf.games : []).filter((g) => typeof g.title === "string" && /^blake3:[0-9a-f]{64}$/.test(g.address)).slice(0, 3);
  stat.rows = rows.length; stat.shelfMs = Math.round(performance.now() - t0);
  const pics = new Map();
  list.replaceChildren(...rows.map((g, i) => {
    const r = el("button", "g-row"); r.type = "button"; r.setAttribute("aria-label", `Play ${g.title}`);
    const c = document.createElement("canvas"); c.className = "g-pic"; c.width = 80; c.height = 80; pics.set(g.address, c);
    const w = el("span", "g-game"); w.append(el("b", "", g.title), el("i", "", g.about ?? ""));
    r.append(el("span", "g-rank", String(i + 1)), c, w); r.onclick = (e) => { e.stopPropagation(); play(g.address); };
    return r;
  }));

  // the games page, loaded once the home page is idle, kept out of sight until a press
  let stage = null, ready = null;
  const inner = () => stage.contentDocument;
  const cardOf = (address) => [...inner().querySelectorAll(".game")].find((b) => b.querySelector("code")?.textContent === address) ?? null;
  const load = () => (ready ??= new Promise((done, fail) => {
    stage = document.createElement("iframe"); stage.id = "games-stage"; stage.title = "Games"; stage.setAttribute("allow", "fullscreen; gamepad"); stage.src = new URL("./games/index.html", import.meta.url).href;
    stage.addEventListener("load", () => { stat.readyMs = Math.round(performance.now() - t0); done(); picture(0); }, { once: true });
    stage.addEventListener("error", () => fail(new Error("the games page did not load")), { once: true });
    document.body.append(stage);
  }));
  // a row's picture: the game's first frame, copied from the games page's own card once it has drawn one
  const picture = (round) => {
    let missing = 0;
    for (const [address, c] of pics) {
      if (c.dataset.done) continue;
      const from = cardOf(address)?.querySelector("canvas");
      if (!from || from.width < 2 || from.height < 2) { missing++; continue; }
      const g = c.getContext("2d"), side = Math.min(from.width, from.height);
      try { g.drawImage(from, (from.width - side) / 2, (from.height - side) / 2, side, side, 0, 0, c.width, c.height); } catch { missing++; continue; }
      const px = g.getImageData(0, 0, c.width, c.height).data; let lit = 0; for (let i = 0; i < px.length; i += 16) if (px[i] + px[i + 1] + px[i + 2] > 24) lit++;
      if (lit > 20) { c.dataset.done = "1"; stat.pictures++; } else missing++;
    }
    if (missing && round < 40) setTimeout(() => picture(round + 1), 250);
  };
  const show = (on) => { stage.classList.toggle("open", on); if (on) stage.focus(); };
  async function play(address) {
    const t1 = performance.now();
    try { await load(); const card = address ? cardOf(address) : null; if (address && !card) throw new Error("this game is not on the shelf"); show(true); card?.click(); stat.opens.push({ address: address?.slice(0, 19) ?? "shelf", ms: Math.round(performance.now() - t1) }); }
    catch (error) { stat.failed = String(error.message); show(false); }
  }
  open.onclick = (e) => { e.stopPropagation(); play(null); };
  box.addEventListener("click", (e) => { if (e.target === box || what.contains(e.target)) play(null); });
  addEventListener("message", (e) => { if (!stage || e.source !== stage.contentWindow || e.origin !== location.origin) return; const m = e.data; if (m && m.hologram === 1 && m.event === 13 && m.argument === 0 && stage.classList.contains("open") && !shelfOpen) show(false); });
  // the shelf itself (all games) stays open until Escape or its own Back; a single game closes back to the home page
  let shelfOpen = false;
  const playWas = play; open.onclick = (e) => { e.stopPropagation(); shelfOpen = true; playWas(null); };
  addEventListener("keydown", (e) => { if (e.key === "Escape" && stage?.classList.contains("open")) { shelfOpen = false; show(false); } });
  list.addEventListener("click", () => { shelfOpen = false; }, true);
  (window.requestIdleCallback ?? ((f) => setTimeout(f, 1500)))(() => load().catch((error) => { stat.failed = String(error.message); }), { timeout: 4000 });
  lab.games.play = play; lab.games.close = () => { shelfOpen = false; if (stage) show(false); };
}
