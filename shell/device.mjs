// What this device can do, found once at start, so every part of the desktop uses the best of it: the GPU (WebGPU,
// else WebGL 2), the processor's cores and memory, the screen's real pixels, its colour range (HDR, wide colour) and
// how often it refreshes. Nothing is assumed from the browser's name; each is asked of the device itself.
//
// Used by: the wallpaper (fetched at every physical pixel of this screen, up to what the photo service renders), Q's
// orb (WebGPU on a worker at the screen's own density, else WebGL 2), Q's voice (its place word picks the GPU where it
// answers right), and About this computer. The page's root carries the answers as data- attributes for styles.

/** The widest a photo is asked for: Unsplash renders up to 8K across. */
export const PHOTO_MAX = 7680;

/** Pixels to ask for a photo filling this screen, either way round: every physical pixel, never past PHOTO_MAX. */
export function photoWidth({ width, height, dpr }) {
  return Math.min(PHOTO_MAX, Math.round(Math.max(width, height * 16 / 10) * Math.max(1, dpr)));
}

/** The screen's refresh rate, from the time between painted frames: the median of `frames`, rounded to a usual rate. */
export function refreshOf(intervals) {
  const sorted = intervals.filter((t) => t > 2 && t < 100).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const hz = 1000 / sorted[Math.floor(sorted.length / 2)];
  return [30, 48, 60, 75, 90, 100, 120, 144, 165, 240, 360].reduce((best, r) => (Math.abs(r - hz) < Math.abs(best - hz) ? r : best), 60);
}

const query = (q) => (typeof matchMedia === "function" ? matchMedia(q).matches : false);

/** The GPU this page may use: "WebGPU" (with half precision where it has it), else "WebGL 2", else none. */
export async function gpuOf({ gpu = globalThis.navigator?.gpu, document: doc = globalThis.document } = {}) {
  try {
    const adapter = await gpu?.requestAdapter?.({ powerPreference: "high-performance" });
    if (adapter) return { api: "WebGPU", f16: adapter.features?.has?.("shader-f16") ?? false };
  } catch { /* no WebGPU here */ }
  try {
    const canvas = doc?.createElement?.("canvas");
    if (canvas?.getContext?.("webgl2")) return { api: "WebGL 2", f16: false };
  } catch { /* no WebGL 2 */ }
  return { api: "none", f16: false };
}

let found = null;
/** Everything at once, found once per page. */
export function device() {
  return (found ??= (async () => {
    const nav = globalThis.navigator ?? {};
    const [gpu, hz] = await Promise.all([gpuOf(), measureRefresh()]);
    const facts = {
      gpu: gpu.api,
      f16: gpu.f16,
      cores: nav.hardwareConcurrency || 1,
      memory: nav.deviceMemory ?? null,
      dpr: globalThis.devicePixelRatio || 1,
      pixels: [Math.round((globalThis.screen?.width ?? 0) * (globalThis.devicePixelRatio || 1)), Math.round((globalThis.screen?.height ?? 0) * (globalThis.devicePixelRatio || 1))],
      hdr: query("(dynamic-range: high)"),
      gamut: query("(color-gamut: rec2020)") ? "Rec. 2020" : query("(color-gamut: p3)") ? "Display P3" : "sRGB",
      hz,
      saveData: Boolean(nav.connection?.saveData),
      reducedMotion: query("(prefers-reduced-motion: reduce)"),
    };
    const root = globalThis.document?.documentElement;
    if (root) Object.assign(root.dataset, { gpu: facts.gpu === "WebGPU" ? "webgpu" : facts.gpu === "WebGL 2" ? "webgl" : "none", hdr: String(facts.hdr), gamut: facts.gamut === "sRGB" ? "srgb" : "wide", hz: String(hz ?? 60) });
    return facts;
  })());
}

/** A refresh rate measured over a dozen painted frames; null where nothing paints (a hidden tab). */
function measureRefresh() {
  if (typeof requestAnimationFrame !== "function") return Promise.resolve(null);
  return new Promise((resolve) => {
    const times = [];
    const done = setTimeout(() => resolve(refreshOf(times.slice(1).map((t, i) => t - times[i]))), 600);
    const tick = (t) => { times.push(t); if (times.length < 14) requestAnimationFrame(tick); else { clearTimeout(done); resolve(refreshOf(times.slice(1).map((x, i) => x - times[i]))); } };
    requestAnimationFrame(tick);
  });
}

/** The rows About this computer shows of it. */
export function deviceRows(facts) {
  if (!facts) return [];
  const display = [`${facts.pixels[0]} × ${facts.pixels[1]}`, facts.hz ? `${facts.hz} Hz` : null, facts.hdr ? "HDR" : null, facts.gamut !== "sRGB" ? facts.gamut : null].filter(Boolean).join(", ");
  return [["Graphics", facts.gpu === "none" ? "Software" : `${facts.gpu}${facts.f16 ? ", half precision" : ""}`, facts.gpu === "WebGPU" ? "ok" : ""], ["Display", display]];
}
