// mirror-pace.js: injected only when the engine runs without its 60 frames a second limit, to match a faster screen.
// Without it a page's animation would run as fast as the processor allows (thousands of frames a second); with it the
// page is asked to draw at the person's own screen rate, as their browser would. __HOLO_HZ is set by mirror-host.mjs.
(() => {
  const hz = Number(globalThis.__HOLO_HZ) || 60;
  const step = 1000 / hz;
  const real = globalThis.requestAnimationFrame.bind(globalThis);
  const cancelReal = globalThis.cancelAnimationFrame.bind(globalThis);
  let next = 1;
  const waiting = new Map();
  let last = 0;
  let ticking = false;
  const tick = (now) => {
    if (now - last < step - 0.5) { real(tick); return; }
    last = now;
    ticking = false;
    const due = [...waiting];
    waiting.clear();
    for (const [, fn] of due) { try { fn(now); } catch (error) { setTimeout(() => { throw error; }); } }
  };
  globalThis.requestAnimationFrame = (fn) => { const id = next++; waiting.set(id, fn); if (!ticking) { ticking = true; real(tick); } return id; };
  globalThis.cancelAnimationFrame = (id) => { if (!waiting.delete(id)) cancelReal(id); };
})();
