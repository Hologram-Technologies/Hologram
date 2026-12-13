// wallet.mjs: the Wallet card of the home page, under the Games card and the same size and shape.
// Written by the wallet session, 2026-12-08, on the pattern of video.mjs. SAMPLE DATA ONLY: it reads
// ./wallet/shelf.json (made-up balances, marked "sample") and shows the total and the top three holdings.
// It holds no key and signs nothing. The wallet page (./wallet/index.html) is kept ready in a frame of this
// page's own origin; a press shows it over the whole page. Event 13 (argument 0) from it closes; event 4 tells it to.
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const cents = (text) => { const [a, b = ""] = String(text).split("."); return BigInt(a || "0") * 100n + BigInt((b + "00").slice(0, 2)); };
const group = (digits) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
const money = (c) => `$${group(String(c / 100n))}.${String(c % 100n).padStart(2, "0")}`;
const amount = (units, a) => { const d = BigInt(a.decimals), whole = units / 10n ** d; let part = String(units % 10n ** d).padStart(a.decimals, "0").slice(0, 6).replace(/0+$/, ""); if (a.id === "usdt") part = (part + "00").slice(0, 2); return `${group(String(whole))}${part ? "." + part : ""} ${a.symbol}`; };
const ID = /^[a-z0-9-]{1,24}$/;

export async function mount(frame, anchorOf) {
  const lab = (window.lab ??= {}), stat = (lab.walletCard = { rows: 0, shelfMs: null, readyMs: null, sample: null, opens: [], failed: null });
  const t0 = performance.now();
  const box = el("section"); box.id = "wallet"; box.setAttribute("role", "region"); box.setAttribute("aria-label", "Wallet");
  const open = el("button", "g-open"); open.type = "button"; open.setAttribute("aria-label", "Open wallet");
  const by = el("div", "g-by", ""), what = el("div", "g-what"); what.append(el("div", "g-title", "Wallet"), by);
  const sum = el("div", "w-total", ""); sum.setAttribute("aria-label", "Total");
  const list = el("div", "g-list"); list.setAttribute("aria-label", "Holdings");
  box.append(open, what, sum, list); frame.append(box);

  // placed as the Video and Games cards are: under its anchor, as wide as it, never shorter than it
  let placing = false, was = "", noShelf = true;   // shown only once its shelf is read, so it never takes a seat and gives it back
  const place = () => {
    placing = false; const a = anchorOf(); box.hidden = !a || noShelf; if (box.hidden) return;
    const r = a.getBoundingClientRect(), f = frame.getBoundingClientRect();
    box.style.left = `${r.left - f.left}px`; box.style.top = `${r.bottom - f.top + 16}px`; box.style.width = `${r.width}px`; box.style.minHeight = `${Math.round(r.height)}px`;
    const now = `${box.style.left}${box.style.top}${box.style.width}${box.offsetHeight}`; if (now !== was) { was = now; dispatchEvent(new Event("hologram:placed")); }
  };
  const placeSoon = () => { if (!placing) { placing = true; requestAnimationFrame(place); } };
  new ResizeObserver(placeSoon).observe(frame); new ResizeObserver(placeSoon).observe(box); addEventListener("resize", placeSoon); addEventListener("hologram:placed", placeSoon);
  new MutationObserver(placeSoon).observe(frame, { childList: true, subtree: true });
  placeSoon();

  let shelf;
  try { const answer = await fetch(new URL("./wallet/shelf.json", import.meta.url), { credentials: "omit" }); if (!answer.ok) throw new Error(`the wallet's shelf answered ${answer.status}`); shelf = await answer.json(); }
  catch (error) { stat.failed = String(error.message); noShelf = true; box.hidden = true; dispatchEvent(new Event("hologram:placed")); return; }
  let rows = [];
  try {
    rows = (shelf.profile === "hologram/shelf/1" && Array.isArray(shelf.assets) ? shelf.assets : []).filter((a) => ID.test(a.id ?? "") && typeof a.name === "string" && Array.isArray(a.held))
      .map((a) => { const units = a.held.reduce((n, h) => n + BigInt(h.units), 0n); return { a, units, value: (units * cents(a.price)) / 10n ** BigInt(a.decimals) }; })
      .sort((x, y) => (y.value > x.value ? 1 : y.value < x.value ? -1 : 0));
  } catch (error) { stat.failed = String(error.message); }
  stat.rows = Math.min(rows.length, 3); stat.sample = shelf.sample === true; stat.shelfMs = Math.round(performance.now() - t0);
  if (!rows.length) { stat.failed ??= "the wallet's shelf names no asset"; noShelf = true; box.hidden = true; dispatchEvent(new Event("hologram:placed")); return; }

  noShelf = false; placeSoon();
  by.textContent = stat.sample ? "Sample data. Press to open." : "Send and receive. Press to open.";
  sum.textContent = money(rows.reduce((n, r) => n + r.value, 0n));
  list.replaceChildren(...rows.slice(0, 3).map((r) => {
    const b = el("button", "g-row"); b.type = "button"; b.setAttribute("aria-label", `${r.a.name}, ${money(r.value)}`);
    const mark = el("span", "w-mark", r.a.symbol.slice(0, 1)); mark.dataset.asset = r.a.id;
    const w = el("span", "g-game"); w.append(el("b", "", r.a.name), el("i", "", amount(r.units, r.a)));
    b.append(mark, w, el("span", "w-value", money(r.value))); b.onclick = (e) => { e.stopPropagation(); show(r.a.id); };
    return b;
  }));

  // the wallet page, loaded once the home page is idle, kept out of sight until a press
  let stage = null, ready = null;
  const load = () => (ready ??= new Promise((done, fail) => {
    stage = document.createElement("iframe"); stage.id = "wallet-stage"; stage.title = "Wallet"; stage.src = new URL("./wallet/index.html", import.meta.url).href + "#shelf";
    stage.addEventListener("load", () => { stat.readyMs = Math.round(performance.now() - t0); done(); }, { once: true });
    stage.addEventListener("error", () => fail(new Error("the wallet page did not load")), { once: true });
    document.body.append(stage);
  }));
  const reveal = (on) => { stage.classList.toggle("open", on); if (on) stage.focus(); else if (document.activeElement === stage) box.querySelector(".g-row, .g-open")?.focus({ preventScroll: true }); };
  async function show(id) {
    const t1 = performance.now();
    try {
      await load();
      if (id && !rows.some((r) => r.a.id === id)) throw new Error("this asset is not on the shelf");
      const want = id ? `#open=${id}` : "#shelf", w = stage.contentWindow;
      if (w.location.hash === want) w.dispatchEvent(new HashChangeEvent("hashchange")); else w.location.hash = want;
      reveal(true); stat.failed = null; stat.opens.push({ what: id ?? "shelf", ms: Math.round(performance.now() - t1) });
    } catch (error) { stat.failed = String(error.message); if (stage) reveal(false); }
  }
  const close = () => { if (!stage?.classList.contains("open")) return; try { stage.contentWindow.postMessage({ hologram: 1, event: 4, argument: 0, text: "" }, location.origin); } catch {} reveal(false); };
  open.onclick = (e) => { e.stopPropagation(); show(null); };
  box.addEventListener("click", (e) => { if (e.target === box || what.contains(e.target) || e.target === sum) show(null); });
  addEventListener("message", (e) => { if (!stage || e.source !== stage.contentWindow || e.origin !== location.origin) return; const m = e.data; if (m && m.hologram === 1 && m.event === 13 && m.argument === 0) reveal(false); });
  addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
  (window.requestIdleCallback ?? ((f) => setTimeout(f, 1500)))(() => load().catch((error) => { stat.failed = String(error.message); }), { timeout: 4000 });
  lab.walletCard.show = show; lab.walletCard.close = close;
}
