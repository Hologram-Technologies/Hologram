// A phone's feel: motion between the screens the model decides, and the gestures each phone's people already know.
// The model (FrameShell) decides every state; nothing here decides anything. It animates from the screen that was to
// the screen that is, and turns a gesture into the model's own events: an edge swipe is back, a sheet pulled down is
// close. Each motion is the system's own: iOS pushes from the right on its spring curve and raises sheets from the
// bottom; Android (Material 3) moves along the shared axis with a fade and its emphasized curves. Only transforms and
// opacity move, so the compositor does the work and the main thread stays free. Nothing runs wider than a phone, and
// a person who asks for reduced motion gets none.

const MOTION = {
  ios: {
    push: { frames: [{ transform: "translateX(100%)" }, { transform: "none" }], ms: 380, easing: "cubic-bezier(0.32, 0.72, 0, 1)" },
    pop: { frames: [{ transform: "translateX(-28%)", opacity: 0.85 }, { transform: "none", opacity: 1 }], ms: 380, easing: "cubic-bezier(0.32, 0.72, 0, 1)" },
    swap: { frames: [{ opacity: 0 }, { opacity: 1 }], ms: 180, easing: "ease-out" },
    sheet: { frames: [{ transform: "translateY(100%)" }, { transform: "none" }], ms: 420, easing: "cubic-bezier(0.32, 0.72, 0, 1)" },
    screen: { frames: [{ transform: "translateY(100%)" }, { transform: "none" }], ms: 460, easing: "cubic-bezier(0.32, 0.72, 0, 1)" },
  },
  android: {
    push: { frames: [{ transform: "translateX(12%)", opacity: 0 }, { transform: "none", opacity: 1 }], ms: 300, easing: "cubic-bezier(0.2, 0, 0, 1)" },
    pop: { frames: [{ transform: "translateX(-12%)", opacity: 0 }, { transform: "none", opacity: 1 }], ms: 300, easing: "cubic-bezier(0.2, 0, 0, 1)" },
    swap: { frames: [{ opacity: 0, transform: "scale(0.98)" }, { opacity: 1, transform: "none" }], ms: 210, easing: "cubic-bezier(0.05, 0.7, 0.1, 1)" },
    sheet: { frames: [{ transform: "translateY(100%)" }, { transform: "none" }], ms: 350, easing: "cubic-bezier(0.05, 0.7, 0.1, 1)" },
    screen: { frames: [{ transform: "translateY(8%)", opacity: 0 }, { transform: "none", opacity: 1 }], ms: 300, easing: "cubic-bezier(0.05, 0.7, 0.1, 1)" },
  },
};

const still = () => globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
const platformNow = () => (document.documentElement.dataset.platform === "android" ? "android" : "ios");

/**
 * The phone's feel for one frame. `drawn(at)` is called after every draw with where the frame now is:
 * `{ compact, screen, sheet, full }`: compact (the model's size class), screen (a name for the region filling the
 * screen: "list", or the screen chosen), sheet (the open sheet's element, or null), full (a screen-sized layer such as
 * settings, or null). `back()` and `close()` send the model's events; `canBack()` says whether back would change
 * anything.
 */
export function phoneFeel({ root, list, main, back, close, canBack }) {
  let was = { compact: false, screen: "", sheet: null, full: null };
  const play = (el, kind) => {
    if (!el || still()) return;
    const m = MOTION[platformNow()][kind];
    el.animate(m.frames, { duration: m.ms, easing: m.easing });
  };

  function drawn(at) {
    if (at.compact && was.compact) {
      if (at.screen !== was.screen) {
        if (at.screen === "list") play(list, "pop");
        else if (was.screen === "list") play(main, "push");
        else play(main, "swap");
      }
      if (at.sheet && at.sheet !== was.sheet) play(at.sheet, "sheet");
      if (at.full && at.full !== was.full) play(at.full, "screen");
    }
    was = at;
  }

  // Back from the left edge, as on an iPhone: the screen follows the finger, and back is sent if it is let go far
  // enough or fast enough; otherwise it settles where it was. Android's own back gesture arrives as history (popstate).
  let edge = null;
  root.addEventListener("touchstart", (e) => {
    const t = e.touches[0];
    if (!was.compact || was.sheet || platformNow() !== "ios" || e.touches.length !== 1 || t.clientX > 24 || !canBack()) return;
    edge = { x: t.clientX, y: t.clientY, at: performance.now(), dx: 0, el: was.full ?? main, live: false };
  }, { passive: true });
  root.addEventListener("touchmove", (e) => {
    if (!edge) return;
    const t = e.touches[0];
    edge.dx = Math.max(0, t.clientX - edge.x);
    if (!edge.live && Math.abs(t.clientY - edge.y) > edge.dx) { edge = null; return; }
    edge.live = edge.live || edge.dx > 8;
    if (edge.live) edge.el.style.transform = `translateX(${edge.dx}px)`;
  }, { passive: true });
  root.addEventListener("touchend", () => {
    if (!edge) return;
    const { el, dx, at, live } = edge; edge = null;
    if (!live) return;
    const fast = dx / Math.max(1, performance.now() - at) > 0.5;
    const width = root.clientWidth || innerWidth;
    if (dx > width / 3 || fast) {
      el.animate([{ transform: `translateX(${dx}px)` }, { transform: `translateX(${width}px)` }], { duration: 220, easing: "cubic-bezier(0.32, 0.72, 0, 1)" })
        .finished.finally(() => { el.style.transform = ""; back(); });
    } else {
      el.animate([{ transform: `translateX(${dx}px)` }, { transform: "none" }], { duration: 260, easing: "cubic-bezier(0.32, 0.72, 0, 1)" });
      el.style.transform = "";
    }
  });
  root.addEventListener("touchcancel", () => { if (edge) { edge.el.style.transform = ""; edge = null; } });

  // A sheet pulled down by its top (or anywhere, once its list is scrolled to the top) closes, on either phone.
  let pull = null;
  root.addEventListener("touchstart", (e) => {
    const sheet = was.sheet;
    if (!was.compact || !sheet || e.touches.length !== 1 || !sheet.contains(e.target)) return;
    const t = e.touches[0], top = sheet.getBoundingClientRect().top;
    if (t.clientY - top > 48 && sheet.scrollTop > 0) return;
    pull = { y: t.clientY, at: performance.now(), dy: 0, sheet, live: false };
  }, { passive: true });
  root.addEventListener("touchmove", (e) => {
    if (!pull) return;
    pull.dy = Math.max(0, e.touches[0].clientY - pull.y);
    pull.live = pull.live || pull.dy > 6;
    if (pull.live) pull.sheet.style.transform = `translateY(${pull.dy}px)`;
  }, { passive: true });
  root.addEventListener("touchend", () => {
    if (!pull) return;
    const { sheet, dy, at, live, tile: wasTile } = pull; pull = null;
    if (!live) return;
    const fast = dy / Math.max(1, performance.now() - at) > 0.5;
    if (dy > 90 || fast) {
      sheet.animate([{ transform: `translateY(${dy}px)` }, { transform: "translateY(100%)" }], { duration: 200, easing: "ease-in" })
        .finished.finally(() => { sheet.style.transform = ""; if (wasTile) lower(); else close(); });
    } else {
      sheet.animate([{ transform: `translateY(${dy}px)` }, { transform: "none" }], { duration: 240, easing: "cubic-bezier(0.32, 0.72, 0, 1)" });
      sheet.style.transform = "";
    }
  });

  // A widget taller than the phone's strip: the strip shows its top, marked with a chevron at its foot (data-cut), and a
  // tap there raises the same tile, still loaded, as a sheet at its own height (data-open), scrolled if it is taller
  // than the screen. A tap outside it, a pull down from its top, or Escape lowers it. This is the host's, not the model's:
  // which tile is open is not a state of the frame, as Home's docked widget (#wpop) is not.
  let open = null;
  const ownHeight = (tile) => parseFloat(tile.style.height) || 0;
  const markCut = () => {
    // The room above the strip is measured, not guessed: Home's rows are the clock and greeting, then the chat box's
    // row (150px, window-frame.mjs), so the strip begins below that row.
    const home = root.querySelector("#home"), top = home?.querySelector(".top");
    if (home && top && was.compact) {
      const above = Math.round(top.getBoundingClientRect().bottom - home.getBoundingClientRect().top + 150 + 8);
      if (above > 150) home.style.setProperty("--above-tiles", `${above}px`);
    } else home?.style.removeProperty("--above-tiles");
    for (const tile of root.querySelectorAll("#home .tiles .wtile")) {
      if (tile === open) continue;
      const cut = was.compact && !tile.hidden && ownHeight(tile) > tile.clientHeight + 2;
      tile.toggleAttribute("data-cut", cut);
    }
  };
  const lower = () => {
    if (!open) return;
    const tile = open; open = null;
    const done = () => { tile.removeAttribute("data-open"); tile.style.removeProperty("--own"); markCut(); };
    if (still()) done(); else tile.animate([{ transform: "none" }, { transform: "translateY(100%)" }], { duration: 220, easing: "ease-in" }).finished.finally(done);
  };
  const raise = (tile) => {
    lower();
    open = tile;
    tile.style.setProperty("--own", `${ownHeight(tile)}px`);
    tile.removeAttribute("data-cut");
    tile.setAttribute("data-open", "");
    tile.scrollTop = 0;
    play(tile, "sheet");
  };
  new MutationObserver(() => requestAnimationFrame(markCut)).observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ["style", "hidden", "data-some"] });
  addEventListener("resize", () => requestAnimationFrame(markCut));
  const sized = new ResizeObserver(() => markCut());
  new MutationObserver(() => { for (const tile of root.querySelectorAll("#home .tiles .wtile")) sized.observe(tile); }).observe(root, { subtree: true, childList: true });
  root.addEventListener("click", (e) => {
    const tile = e.target.closest?.(".wtile[data-cut]");
    if (tile && e.target === tile && was.compact) { e.stopPropagation(); raise(tile); }
  }, true);
  addEventListener("pointerdown", (e) => { if (open && !open.contains(e.target)) { e.stopPropagation(); lower(); } }, true);
  addEventListener("keydown", (e) => { if (e.key === "Escape" && open) { e.preventDefault(); lower(); } });
  root.addEventListener("touchstart", (e) => {
    if (!open || e.touches.length !== 1 || !open.contains(e.target) || open.scrollTop > 0) return;
    pull = { y: e.touches[0].clientY, at: performance.now(), dy: 0, sheet: open, live: false, tile: true };
  }, { passive: true });

  // The keyboard. Where the system shrinks the page for it (Android's WebView, a browser that resizes content) the
  // layout already ends above it. Where it only shrinks what is seen (iOS), the page would slide up under the frame's
  // top; instead the part it covers is measured and given to the CSS as --kb, the app ends above it, and the slide is
  // undone, so the chat's box rides on the keyboard and the header stays put.
  const vv = globalThis.visualViewport;
  if (vv) {
    const html = document.documentElement;
    let kbWas = -1;
    const keyboard = () => {
      const kb = was.compact ? Math.max(0, Math.round(innerHeight - vv.height)) : 0;
      const up = kb > 80;
      if (up && (scrollY || document.scrollingElement?.scrollTop)) scrollTo(0, 0);
      const k = up ? kb : 0;
      if (k === kbWas) return;
      kbWas = k;
      if (k) { html.style.setProperty("--kb", `${k}px`); html.setAttribute("data-kb", ""); }
      else { html.style.removeProperty("--kb"); html.removeAttribute("data-kb"); }
    };
    vv.addEventListener("resize", keyboard);
    vv.addEventListener("scroll", keyboard);
  }

  function drawnAll(at) { drawn(at); if (!at.compact) lower(); requestAnimationFrame(markCut); }
  return { drawn: drawnAll };
}
