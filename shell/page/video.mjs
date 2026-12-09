// video.mjs: the Video card of the home page, under the Music card and the same size.
// The video page is the video session's work, copied unchanged into ./video/ (its page, its pieces under
// ./video/kappa/, each named by the BLAKE3 address of its bytes). This file holds no rule of the player. It reads the
// shelf (./video/shelf.json), shows its first three rows, and keeps the video page ready in a frame of this page's own
// origin, out of sight. A press shows the frame over the whole page and opens the title in it; the video page says
// when something opens and closes (event 13 of the contract, argument 1 and 0), and is told to close with event 4.
import { kappa } from "./vendor/prism-code-0.11.14/src/blake3.mjs";
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const ADDRESS = /^blake3:[0-9a-f]{64}$/;

export async function mount(frame, anchorOf) {
  const lab = (window.lab ??= {}), stat = (lab.videoCard = { rows: 0, shelfMs: null, readyMs: null, pictures: 0, opens: [], failed: null });
  const t0 = performance.now();
  const box = el("section"); box.id = "video"; box.setAttribute("role", "region"); box.setAttribute("aria-label", "Video");
  const open = el("button", "g-open"); open.type = "button"; open.setAttribute("aria-label", "All video");
  const what = el("div", "g-what"); what.append(el("div", "g-title", "Video"), el("div", "g-by", "Films and series. Press to watch."));
  const list = el("div", "g-list"); list.setAttribute("aria-label", "Video");
  const all = el("button", "g-all", "See all"); all.type = "button"; all.setAttribute("aria-label", "See all video");
  box.append(open, what, all, list); frame.append(box);

  // placed as the Games card is: under its anchor, as wide as it, and never shorter than the Music card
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
  try { const answer = await fetch(new URL("./video/shelf.json", import.meta.url), { credentials: "omit" }); if (!answer.ok) throw new Error(`the video shelf answered ${answer.status}`); shelf = await answer.json(); }
  catch (error) { stat.failed = String(error.message); noShelf = true; box.hidden = true; dispatchEvent(new Event("hologram:placed")); return; }
  const videos = (shelf.profile === "hologram/shelf/1" && Array.isArray(shelf.videos) ? shelf.videos : []).filter((v) => typeof v.title === "string" && ADDRESS.test(v.address)), rows = videos.slice(0, 3);
  stat.rows = rows.length; stat.shelfMs = Math.round(performance.now() - t0);
  if (!rows.length) { stat.failed = "the video shelf names no title"; noShelf = true; box.hidden = true; dispatchEvent(new Event("hologram:placed")); return; }

  // A row's picture is a piece of its own, named in the shelf by the BLAKE3 address of its bytes. The bytes are fetched,
  // hashed here, and shown only when the hash is the address the shelf names.
  const pictureInto = (img, address) => fetch(new URL(`./video/kappa/${address.slice(7)}.wasm`, import.meta.url), { credentials: "omit" })
    .then((answer) => { if (!answer.ok) throw new Error(`status ${answer.status}`); return answer.arrayBuffer(); })
    .then((bytes) => { const b = new Uint8Array(bytes); if (kappa(b) !== address) throw new Error("a picture's bytes are not the ones the shelf names"); img.src = URL.createObjectURL(new Blob([bytes], { type: b[0] === 0xff ? "image/jpeg" : b[0] === 0x52 ? "image/webp" : "image/png" })); stat.pictures++; })
    .catch((error) => { stat.pictureFailed = String(error.message); });
  list.replaceChildren(...rows.map((v, i) => {
    const r = el("button", "g-row"); r.type = "button"; r.setAttribute("aria-label", `Watch ${v.title}`);
    const c = document.createElement("img"); c.className = "g-pic"; c.alt = ""; c.width = 64; c.height = 36; c.decoding = "async"; if (ADDRESS.test(v.picture ?? "")) pictureInto(c, v.picture);
    const w = el("span", "g-game"); w.append(el("b", "", v.title), el("i", "", v.about ?? ""));
    r.append(el("span", "g-rank", String(i + 1)), c, w); r.onclick = (e) => { e.stopPropagation(); watch(v.address); };
    return r;
  }));

  // the video page, loaded once the home page is idle, kept out of sight until a press
  let stage = null, ready = null, opened = null;
  const load = () => (ready ??= new Promise((done, fail) => {
    stage = document.createElement("iframe"); stage.id = "video-stage"; stage.title = "Video"; stage.setAttribute("allow", "fullscreen; picture-in-picture; autoplay; encrypted-media"); stage.src = new URL("./video/index.html", import.meta.url).href + "#shelf";
    stage.addEventListener("load", () => { stat.readyMs = Math.round(performance.now() - t0); done(); }, { once: true });
    stage.addEventListener("error", () => fail(new Error("the video page did not load")), { once: true });
    document.body.append(stage);
  }));
  const show = (on) => { stage.classList.toggle("open", on); if (on) stage.focus(); else if (document.activeElement === stage) box.querySelector(".g-row, .g-all")?.focus({ preventScroll: true }); };
  // The video page is told what to show by its address alone: #open=<address> opens one title, #shelf the whole view.
  async function watch(address) {
    const t1 = performance.now();
    try {
      await load();
      if (address && !videos.some((v) => v.address === address)) throw new Error("this title is not on the shelf");
      stage.contentWindow.location.hash = address ? `#open=${address}` : "#shelf"; if (address) opened = address;
      show(true); stat.failed = null; stat.opens.push({ address: address?.slice(0, 19) ?? "shelf", ms: Math.round(performance.now() - t1) });
    } catch (error) { stat.failed = String(error.message); if (stage) show(false); }
  }
  const close = () => { if (!stage?.classList.contains("open")) return; try { stage.contentWindow.postMessage({ hologram: 1, event: 4, argument: 0, text: "" }, location.origin); } catch {} show(false); };
  open.onclick = all.onclick = (e) => { e.stopPropagation(); watch(null); };
  box.addEventListener("click", (e) => { if (e.target === box || what.contains(e.target)) watch(null); });
  addEventListener("message", (e) => { if (!stage || e.source !== stage.contentWindow || e.origin !== location.origin) return; const m = e.data; if (m && m.hologram === 1 && m.event === 13 && m.argument === 0) show(false); });
  addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
  (window.requestIdleCallback ?? ((f) => setTimeout(f, 1500)))(() => load().catch((error) => { stat.failed = String(error.message); }), { timeout: 4000 });
  lab.videoCard.watch = watch; lab.videoCard.close = close;
  // What plays in the video page, for the frame's one-sound-at-a-time rule. The video page is of this page's own
  // origin, so its player element is read here (playing or not, where it is, how long) and stopped or started here;
  // nothing of the video page is changed. describe.mjs says it to the frame under the Films widget's address.
  const media = () => { try { const all = [...stage.contentDocument.querySelectorAll("video")].filter((v) => v.currentSrc || v.src || v.srcObject); return all.find((v) => !v.paused) ?? all[0] ?? null; } catch { return null; } };
  lab.videoCard.now = () => {
    const v = stage && media(), shown = !!stage?.classList.contains("open"); if (!v || (v.paused && !shown) || !(v.currentTime > 0 || !v.paused)) return null;
    const title = videos.find((x) => x.address === opened)?.title ?? "Film", s = stage.getBoundingClientRect(), r = v.getBoundingClientRect();
    return { playing: !v.paused, title, by: "Films", video: v, at: v.currentTime, length: Number.isFinite(v.duration) ? v.duration : 0, ...(shown && r.width > 0 ? { rect: [s.left + r.left, s.top + r.top, r.width, r.height] } : {}) };
  };
  lab.videoCard.act = (what, m) => { const v = stage && media(); if (!v) return; if (what === "play") return v.play().catch(() => {}); if (what === "pause") v.pause(); else if (what === "seek") v.currentTime = m.at; };

  // ---- Explore: a "Films" entry (the model's own list already has a "Video" category of news clips) under the model's own list, before Games. The renderer redraws that list; the entry is put back.
  const page = document.getElementById("page");
  const entry = el("button", "tab video", "Films"); entry.type = "button"; entry.onclick = (e) => { e.stopPropagation(); watch(null); };
  const seat = () => { const nav = page?.querySelector("nav.explore"); if (!nav) return; const before = nav.querySelector(":scope > .tab.games") ?? nav.querySelector(":scope > .k-mine"); if (before ? entry.nextSibling !== before : entry.parentNode !== nav) nav.insertBefore(entry, before ?? null); };
  if (page) { new MutationObserver(seat).observe(page, { childList: true, subtree: true }); seat(); }
}
