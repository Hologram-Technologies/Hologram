// Renders the Hologram Plymouth theme's frames: plymouth/hologram/progress-0000.png to progress-NNNN.png, the H mark
// (favicon.svg's dots) assembling as the boot progresses, for Plymouth's two-step plugin, which shows the progress-
// frame that matches how far the boot has come. The same files serve the website's splash (plymouth.mjs) and plymouthd.
//
//   node plymouth/build.mjs                       the web's frames, SIZE pixels, into plymouth/hologram/
//   node plymouth/build.mjs --size 176 --out DIR  frames for a plymouthd screen (Holo Linux's root), into DIR
//   node plymouth/build.mjs --pulse               the pulsing H: the whole mark from the first frame, a wave of light
//                                                 passing outward through its dots, as throbber-NNNN frames that
//                                                 loop, PULSE_SIZE pixels, into plymouth/hologram_pulse/
//
// No dependencies: each pixel's coverage is computed from the circles exactly (with a soft glow on the H's dots), and
// the PNG is written with node:zlib, so the same sources always give the same bytes. Frames are SIZE pixels square: four
// times the 132 CSS pixels the website draws them at, so they stay sharp on any screen.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const SIZE = 528;
export const FRAMES = 60;
const GLOW = [214, 232, 255];

/** The mark's dots from favicon.svg: { x, y, r, big } in its -104..104 view box. */
export function dots(svg) {
  return [...svg.matchAll(/<circle cx="([-\d.]+)" cy="([-\d.]+)" r="([-\d.]+)"\/>/g)].map(([, x, y, r]) => ({ x: +x, y: +y, r: +r, big: +r > 5 }));
}

const clamp = (v) => Math.min(1, Math.max(0, v));
const smooth = (v) => { const t = clamp(v); return t * t * (3 - 2 * t); };

/** One dot at progress p (0..1): its scale, its opacity and the strength of its glow. At p = 1 every dot is whole. */
export function assemble(dot, p) {
  const q = Math.hypot(dot.x, dot.y) / 104;
  if (!dot.big) {
    const a = smooth((p - q * 0.45) / 0.18);
    return { scale: 0.2 + 0.8 * a, alpha: 0.4 * a, glow: 0 };
  }
  const a = clamp((p - (0.3 + q * 0.5)) / 0.2);
  const scale = a === 0 ? 0 : a < 0.55 ? 0.3 + (1.18 - 0.3) * smooth(a / 0.55) : 1.18 + (1 - 1.18) * smooth((a - 0.55) / 0.45);
  const glow = a < 0.55 ? smooth(a / 0.55) : 1 - 0.5 * smooth((a - 0.55) / 0.45);
  return { scale, alpha: smooth(a / 0.4), glow };
}

export const PULSE_SIZE = 1056;
export const PULSE_FRAMES = 24;
// One turn of the loop. The sketch's rule says 2.4 s; the owner found that too fast in the picker, so it is twice that.
export const PULSE_SECONDS = 4.8;
// CSS's ease-in-out, cubic-bezier(0.42, 0, 0.58, 1): the curve's height where its width is v.
const easeInOut = (v) => {
  const x = clamp(v), at = (u, a, b) => 3 * (1 - u) * (1 - u) * u * a + 3 * (1 - u) * u * u * b + u * u * u;
  let lo = 0, hi = 1;
  for (let k = 0; k < 40; k += 1) { const mid = (lo + hi) / 2; if (at(mid, 0.42, 0.58) < x) lo = mid; else hi = mid; }
  return at((lo + hi) / 2, 0, 1);
};
/**
 * One dot of the pulsing H at t (0..1, one turn of its loop of PULSE_SECONDS). It is the app's start mark, number
 * for number, as the app's frame sketch drew it:
 *   .mark g { fill: #f4f3ee }
 *   .mark circle { animation: pulse 2.4s ease-in-out infinite; animation-delay: calc(var(--d) * -1.2s) }
 *   @keyframes pulse { 0%, 100% { opacity: .62 } 50% { opacity: 1 } }
 * where --d is the dot's distance from the centre over 104. Every dot is whole and flat, with no glow; each goes
 * from 0.62 to 1 and back, the outer ones ahead of the inner by up to half a turn, so light moves through the mark.
 */
export function pulse(dot, t) {
  const d = Math.hypot(dot.x, dot.y) / 104;
  const u = (((t + d * 0.5) % 1) + 1) % 1;
  const lift = u < 0.5 ? easeInOut(u / 0.5) : 1 - easeInOut((u - 0.5) / 0.5);
  return { scale: 1, alpha: 0.62 + 0.38 * lift, glow: 0, rgb: [244, 243, 238] };
}

/** RGBA pixels of the mark at progress p, SIZE square, on transparent ground. `pose` says how each dot stands at p. */
export function render(marks, p, size = SIZE, pose = assemble) {
  const unit = size / 208;
  const px = new Float32Array(size * size * 4); // premultiplied
  for (const dot of marks) {
    const { scale, alpha, glow, rgb: ink = [255, 255, 255] } = pose(dot, p);
    if (alpha <= 0 || scale <= 0) continue;
    const cx = (dot.x + 104) * unit, cy = (dot.y + 104) * unit, r = dot.r * scale * unit;
    const sigma = 3.2 * unit, reach = r + (glow > 0 ? sigma * 3.5 : 1);
    const x0 = Math.max(0, Math.floor(cx - reach)), x1 = Math.min(size - 1, Math.ceil(cx + reach));
    const y0 = Math.max(0, Math.floor(cy - reach)), y1 = Math.min(size - 1, Math.ceil(cy + reach));
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        const body = clamp(r - d + 0.5) * alpha;
        const halo = glow > 0 && d > r - 0.5 ? glow * 0.55 * Math.exp(-((d - r) ** 2) / (2 * sigma * sigma)) * alpha : 0;
        if (body <= 0 && halo <= 0.002) continue;
        const i = (y * size + x) * 4;
        // The body over the halo, each over what is already there ("over" in premultiplied light).
        for (const [a, rgb] of [[halo, GLOW], [body, ink]]) {
          if (a <= 0) continue;
          const keep = 1 - a;
          px[i] = rgb[0] / 255 * a + px[i] * keep;
          px[i + 1] = rgb[1] / 255 * a + px[i + 1] * keep;
          px[i + 2] = rgb[2] / 255 * a + px[i + 2] * keep;
          px[i + 3] = a + px[i + 3] * keep;
        }
      }
    }
  }
  const out = new Uint8Array(size * size * 4);
  for (let i = 0; i < out.length; i += 4) {
    const a = px[i + 3];
    out[i + 3] = Math.round(a * 255);
    for (let c = 0; c < 3; c += 1) out[i + c] = a > 0 ? Math.round(Math.min(1, px[i + c] / a) * 255) : 0;
  }
  return out;
}

const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc32 = (bytes) => { let c = -1; for (const b of bytes) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ -1) >>> 0; };
function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, "ascii"), Buffer.from(data)]);
  const head = Buffer.alloc(4); head.writeUInt32BE(data.length);
  const tail = Buffer.alloc(4); tail.writeUInt32BE(crc32(body));
  return Buffer.concat([head, body, tail]);
}

/** A PNG of RGBA pixels, width = height = size. `filter` 4 is Paeth on every row; 0 (the H theme's, unchanged) is none. */
export function png(rgba, size, filter = 0) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y += 1) {
    const at = y * (size * 4 + 1);
    if (filter !== 4) { raw[at] = 0; Buffer.from(rgba.buffer, y * size * 4, size * 4).copy(raw, at + 1); continue; }
    // PNG's Paeth filter: each byte less its best neighbour, which packs the glow's smooth slopes far smaller.
    raw[at] = 4;
    for (let i = 0; i < size * 4; i += 1) {
      const a = i >= 4 ? rgba[y * size * 4 + i - 4] : 0, b = y ? rgba[(y - 1) * size * 4 + i] : 0, c = i >= 4 && y ? rgba[(y - 1) * size * 4 + i - 4] : 0;
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      raw[at + 1 + i] = (rgba[y * size * 4 + i] - (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 0xff;
    }
  }
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", new Uint8Array(0))]);
}

if (import.meta.url === `file:///${process.argv[1]?.replace(/\\/g, "/").replace(/^\//, "")}` || process.argv[1]?.endsWith("build.mjs")) {
  const flag = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : undefined; };
  const size = Number(flag("--size") ?? SIZE);
  if (!Number.isInteger(size) || size < 16 || size > 2048) throw new Error(`--size ${flag("--size")} is not a frame size in pixels`);
  const pulsing = process.argv.includes("--pulse");
  const side = flag("--size") ? size : pulsing ? PULSE_SIZE : size;
  const out = flag("--out") ? pathToFileURL(`${resolve(flag("--out"))}/`) : new URL(pulsing ? "./hologram_pulse/" : "./hologram/", import.meta.url);
  mkdirSync(out, { recursive: true });
  for (const name of readdirSync(out)) if (/^(progress|throbber)-\d+\.png$/.test(name)) rmSync(new URL(name, out));
  const marks = dots(readFileSync(new URL("../favicon.svg", import.meta.url), "utf8"));
  const count = pulsing ? PULSE_FRAMES : FRAMES;
  let bytes = 0;
  for (let f = 0; f < count; f += 1) {
    const file = pulsing ? png(render(marks, f / count, side, pulse), side, 4) : png(render(marks, f / (FRAMES - 1), side), side);
    bytes += file.length;
    writeFileSync(new URL(`${pulsing ? "throbber" : "progress"}-${String(f).padStart(4, "0")}.png`, out), file);
  }
  console.log(`${count} frames, ${side}px, ${(bytes / 1024).toFixed(0)} KiB`);
}

export { assemble as pose };
