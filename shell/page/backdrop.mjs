// backdrop.mjs: the light behind the home page (on with ?light).
// Each frame the model's root `lit` is given the time in milliseconds and the window of candles the Markets card
// holds, and returns one light node (kind 16). The renderer hands it to the graphics processor (light.mjs). This file
// only keeps the clock: it chooses nothing that is drawn. A person who asked the system for less motion gets one
// still frame, drawn again only when the prices change. Nothing is drawn while the page is not in view.
import { table } from "./table.mjs";
import { createRenderer } from "./render.mjs";
import { RUNTIME } from "./ts-runtime.mjs";

export async function mount() {
  await table.ready;
  const lab = (window.lab ??= {}), stat = (lab.backdrop = { frames: 0, stopped: 0, viewMs: [], drawMs: [], gapMs: [], failed: null });
  if (!table.lit || !table.chart) { stat.failed = "the model has no lit root"; return; }
  const box = document.createElement("div"); box.id = "backdrop"; box.setAttribute("aria-hidden", "true"); document.body.prepend(box); document.body.classList.add("lit");
  const renderer = createRenderer(box, { hosts: [], media: null, onEvent() {}, scope: "b" });
  const still = matchMedia("(prefers-reduced-motion: reduce)"), empty = table.chart.start(0n), t0 = performance.now();
  const keep = (list, v) => { list.push(v); if (list.length > 600) list.shift(); };
  let last = 0, was = null;
  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden) return;
    const held = lab.pulseHeld?.() ?? empty;
    if (still.matches && held === was && stat.frames) return;
    was = held;
    const a = performance.now(), tree = table.lit(BigInt(still.matches ? 0 : Math.max(0, Math.round(now - t0))), held), b = performance.now();
    if (tree === RUNTIME.OVERFLOW) { stat.stopped++; return; }
    try { renderer.render(tree); } catch (error) { stat.failed = String(error.message); return; }
    keep(stat.viewMs, b - a); keep(stat.drawMs, performance.now() - b); if (last) keep(stat.gapMs, now - last); last = now; stat.frames++;
  }
  requestAnimationFrame(frame);
  const at = (l, q) => { const s = [...l].sort((x, y) => x - y); return s.length ? Math.round(s[Math.min(s.length - 1, Math.floor(s.length * q))] * 100) / 100 : null; };
  stat.summary = () => ({ frames: stat.frames, stopped: stat.stopped, view: [at(stat.viewMs, 0.5), at(stat.viewMs, 0.95)], draw: [at(stat.drawMs, 0.5), at(stat.drawMs, 0.95)], gap: [at(stat.gapMs, 0.5), at(stat.gapMs, 0.95), at(stat.gapMs, 1)], light: lab.light && { built: lab.light.built, reused: lab.light.reused, draws: lab.light.draws, pixels: lab.light.pixels, gpu: lab.light.gpu, failed: lab.light.failed, address: lab.light.address }, failed: stat.failed });
}
