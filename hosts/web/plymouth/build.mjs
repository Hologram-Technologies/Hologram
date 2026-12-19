// Renders the Hologram Plymouth theme's frames: plymouth/hologram/progress-0000.png to progress-NNNN.png, the H mark
// (favicon.svg's dots) assembling as the boot progresses, for Plymouth's two-step plugin, which shows the progress-
// frame that matches how far the boot has come. The same files serve the website's splash (plymouth.mjs) and plymouthd.
//
//   node plymouth/build.mjs                       the web's frames, SIZE pixels, into plymouth/hologram/
//   node plymouth/build.mjs --size 176 --out DIR  frames for a plymouthd screen (Holo Linux's root), into DIR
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
export function pose(dot, p) {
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

/** RGBA pixels of the mark at progress p, SIZE square, on transparent ground. */
export function render(marks, p, size = SIZE) {
  const unit = size / 208;
  const px = new Float32Array(size * size * 4); // premultiplied
  for (const dot of marks) {
    const { scale, alpha, glow } = pose(dot, p);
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
        for (const [a, rgb] of [[halo, GLOW], [body, [255, 255, 255]]]) {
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

/** A PNG of RGBA pixels, width = height = size. */
export function png(rgba, size) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y += 1) {
    raw[y * (size * 4 + 1)] = 0;
    Buffer.from(rgba.buffer, y * size * 4, size * 4).copy(raw, y * (size * 4 + 1) + 1);
  }
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", new Uint8Array(0))]);
}

if (import.meta.url === `file:///${process.argv[1]?.replace(/\\/g, "/").replace(/^\//, "")}` || process.argv[1]?.endsWith("build.mjs")) {
  const flag = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : undefined; };
  const size = Number(flag("--size") ?? SIZE);
  if (!Number.isInteger(size) || size < 16 || size > 2048) throw new Error(`--size ${flag("--size")} is not a frame size in pixels`);
  const out = flag("--out") ? pathToFileURL(`${resolve(flag("--out"))}/`) : new URL("./hologram/", import.meta.url);
  mkdirSync(out, { recursive: true });
  for (const name of readdirSync(out)) if (/^progress-\d+\.png$/.test(name)) rmSync(new URL(name, out));
  const marks = dots(readFileSync(new URL("../favicon.svg", import.meta.url), "utf8"));
  let bytes = 0;
  for (let f = 0; f < FRAMES; f += 1) {
    const file = png(render(marks, f / (FRAMES - 1), size), size);
    bytes += file.length;
    writeFileSync(new URL(`progress-${String(f).padStart(4, "0")}.png`, out), file);
  }
  console.log(`${FRAMES} frames, ${size}px, ${(bytes / 1024).toFixed(0)} KiB`);
}
