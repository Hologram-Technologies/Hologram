// pulse.mjs: the live chart at the head of the Markets card.
// The candles are held and computed by the model, not here. Three roots of the home model do the work:
//   charted(seed)                 an empty window of candles
//   ticked(held, event, argument) event 1: a price into the newest candle; event 2: close it and open the next (52 kept)
//   chart(label, unit, held)      the whole strip as a tree: a figure, its name, the last price as text, and a scene
//                                 (node kind 15) whose display list holds every wick, body, grid line and price label
// This file sends prices in and hands each tree to the renderer. It computes no scale, no colour and no number shown.
// A price goes in as a whole number of 1/unit; the model writes it back as text with that unit's decimals.
import { table } from "../table.mjs";
import { createRenderer } from "../render.mjs";
import { RUNTIME } from "../ts-runtime.mjs";

const STEP_MS = 60000, RANGE = ["live", "1m", 1, 52, STEP_MS, "past hour"];
const unitOf = (price) => (price >= 100 ? 100 : price >= 1 ? 10000 : 1000000);

/** host: where the strip goes. candles(spec, range): the past candles of one thing, oldest first. */
export function mount(host, candles) {
  const model = table.chart; if (!model) return null;
  const lab = (window.lab ??= {}), stat = (lab.pulse = { name: null, unit: null, seeded: 0, ticks: 0, frames: 0, stopped: 0, seedMs: null, last: null, viewMs: 0, renderMs: 0, failed: null });
  const box = document.createElement("div"); box.className = "k-pulse"; box.hidden = true; host.append(box);
  const renderer = createRenderer(box, { hosts: [], media: null, onEvent() {}, scope: "k" });
  let cur = null, held = null, unit = 100, ready = false, dirty = false, queued = false, turn = 0, closer = 0;
  const into = (event, argument) => { const next = model.step(held, BigInt(event), BigInt(argument)); if (next === RUNTIME.OVERFLOW) { stat.stopped++; return; } held = next; dirty = true; };
  const whole = (price) => Math.max(0, Math.round(price * unit));
  function draw() {
    queued = false; if (!dirty || !cur || document.hidden) return; dirty = false;
    const t0 = performance.now(), tree = model.view(cur.label ?? cur.name, BigInt(unit), held), t1 = performance.now();
    if (tree === RUNTIME.OVERFLOW) { stat.stopped++; return; }
    try { stat.last = renderer.render(tree); } catch (error) { stat.failed = String(error.message); box.hidden = true; return; }
    box.hidden = false; stat.frames++; stat.viewMs = Math.round((t1 - t0) * 100) / 100; stat.renderMs = Math.round((performance.now() - t1) * 100) / 100;
  }
  const soon = () => { if (!queued) { queued = true; requestAnimationFrame(draw); } };
  document.addEventListener("visibilitychange", () => { if (!document.hidden && dirty) soon(); });
  // a candle closes on the minute, the step the past candles were read at
  const closing = (mine) => { closer = setTimeout(() => { if (mine !== turn) return; if (ready) { into(2, 0); soon(); } closing(mine); }, STEP_MS - (Date.now() % STEP_MS) + 20); };

  return {
    box, stat,
    /** Shows this thing. The past hour is read once and sent through the model candle by candle; then live prices. */
    async show(spec, price) {
      if (cur?.name === spec.name && cur.kind === spec.kind) return;
      const mine = ++turn, t0 = performance.now(); clearTimeout(closer);
      cur = spec; unit = unitOf(price); held = model.start(0n); ready = false; stat.name = spec.name; stat.unit = unit; stat.seeded = 0; stat.ticks = 0;
      let past = [];
      try { past = await candles(spec, RANGE); } catch (error) { stat.failed = `no past candles: ${String(error.message).slice(0, 60)}`; }
      if (mine !== turn) return;
      past = past.slice(-52);
      past.forEach((k, i) => { for (const p of k[4] >= k[1] ? [k[1], k[3], k[2], k[4]] : [k[1], k[2], k[3], k[4]]) into(1, whole(p)); if (i < past.length - 1) into(2, 0); });
      stat.seeded = past.length; stat.seedMs = Math.round(performance.now() - t0); ready = true; closing(mine);
      if (!past.length) into(1, whole(price));
      soon();
    },
    /** One live price of the thing shown. */
    tick(name, price) { if (!ready || cur?.name !== name || !(price > 0)) return; into(1, whole(price)); stat.ticks++; soon(); },
    spec: () => cur, held: () => (ready ? held : null),
  };
}
