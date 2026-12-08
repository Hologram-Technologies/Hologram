// light.mjs: node kind 16, a picture computed for every screen pixel by the device's graphics processor.
// The model sends a short stack program (PAINT_SHAPES in html.mjs) with whole numbers. This file turns the program's
// SHAPE (which steps, in which order, which colour tokens) into one fragment program and its NUMBERS into values handed
// to that program. The shape has an address (BLAKE3 of its canonical form); a program is built once per address and kept,
// so a frame whose numbers moved costs one upload and one draw, at the full resolution of the screen it is on.
// Nothing here chooses what is drawn: no position, size, colour or motion. Fixed here: how a step is evaluated, the
// fit of the picture to its box (it covers the box), the soft limit on brightness, and 1/255 of noise against banding.
import { INKS, PAINT_SHAPES } from "./html.mjs";
import { recordAddress } from "./kappa.mjs";

const [RINGS, GLOW, CURVE, JOIN, GAIN, EDGE, INK, POINT] = PAINT_SHAPES.keys();
const MAX_NUMBERS = 96, MAX_POINTS = 64;
const VERTEX = `#version 300 es
void main() { vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0); gl_Position = vec4(p, 0.0, 1.0); }`;
const HEAD = `#version 300 es
precision highp float;
uniform vec2 res; uniform vec2 box; uniform float u[${MAX_NUMBERS}]; uniform float s[${MAX_POINTS}]; uniform int sn; uniform vec3 ink[${INKS.length}];
out vec4 o;
float at(float x) {
  int i = int(floor(x)); float t = x - float(i);
  float a = s[clamp(i - 1, 0, sn - 1)], b = s[clamp(i, 0, sn - 1)], c = s[clamp(i + 1, 0, sn - 1)], d = s[clamp(i + 2, 0, sn - 1)];
  return 0.5 * (2.0 * b + (c - a) * t + (2.0 * a - 5.0 * b + 4.0 * c - d) * t * t + (3.0 * b - a - 3.0 * c + d) * t * t * t);
}
void main() {
  float k = max(res.x / box.x, res.y / box.y), px = 1.0 / k;
  vec2 p = (vec2(gl_FragCoord.x, res.y - gl_FragCoord.y) - 0.5 * res) / k + 0.5 * box;
  vec3 col = vec3(0.0);
`;
const TAIL = `  col = ink[${INKS.indexOf("paper")}] + (1.0 - exp(-col));
  col += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  o = vec4(col, 1.0);
}`;

/** The shape of a program (what is compiled) and its numbers (what is uploaded). Throws on a program that cannot run. */
function split(steps) {
  const shape = [], numbers = [], points = [], body = []; let depth = 0, names = 0;
  const num = (v) => { if (numbers.length >= MAX_NUMBERS) throw new Error("a light program has too many numbers"); numbers.push(v); return `u[${numbers.length - 1}]`; };
  const stack = [], push = (text) => { const v = `v${names++}`; body.push(`  float ${v} = ${text};`); stack.push(v); depth = Math.max(depth, stack.length); };
  const pop = () => { const v = stack.pop(); if (!v) throw new Error("a light program takes a value it never made"); return v; };
  for (const { c, f } of steps) {
    if (c === POINT) { if (points.length < MAX_POINTS) points.push(f[0]); continue; }
    switch (c) {
      case RINGS: { const x = num(f[0]), y = num(f[1]), pitch = num(f[2]), phase = num(f[3]); push(`0.5 + 0.5 * cos(6.2831853 * (distance(p, vec2(${x}, ${y})) / max(1.0, ${pitch}) - ${phase} / 1000.0))`); shape.push("rings"); break; }
      case GLOW: { const x = num(f[0]), y = num(f[1]), r = num(f[2]); push(`exp(-dot(p - vec2(${x}, ${y}), p - vec2(${x}, ${y})) / max(1.0, ${r} * ${r}))`); shape.push("glow"); break; }
      case CURVE: { const x0 = num(f[0]), x1 = num(f[1]), w = num(f[2]), v = `c${names++}`;
        body.push(`  float ${v} = 0.0; if (sn > 1) { float t = clamp((${x1} - p.x) / max(1.0, ${x1} - ${x0}), 0.0, 1.0) * float(sn - 1), y = at(t), slope = (at(t + 0.02) - at(t - 0.02)) / 0.04 * float(sn - 1) / max(1.0, ${x1} - ${x0});
    float d = abs(p.y - y) / sqrt(1.0 + slope * slope), hw = max(${w} * 0.5, px);
    ${v} = (1.0 - smoothstep(hw - px, hw + px, d)) + 0.30 * exp(-d / (${w} * 7.0)) + (p.y > y ? 0.07 * exp(-(p.y - y) / (${w} * 70.0)) : 0.0);
    float head = distance(p, vec2(${x1}, s[0])); ${v} += 1.4 * exp(-head * head / (${w} * ${w} * 30.0)); }`);
        stack.push(v); shape.push("curve"); break; }
      case JOIN: { const b = pop(), a = pop(); if (f[0] > 2) throw new Error("a light program joins in an unknown way"); push(f[0] === 0 ? `${a} * ${b}` : f[0] === 1 ? `${a} + ${b}` : `max(${a}, ${b})`); shape.push(`join${f[0]}`); break; }
      case GAIN: push(`${pop()} * ${num(f[0])} / 1000.0`); shape.push("gain"); break;
      case EDGE: { const lo = num(f[0]), hi = num(f[1]); push(`smoothstep(${lo} / 1000.0, max(${lo} + 1.0, ${hi}) / 1000.0, ${pop()})`); shape.push("edge"); break; }
      case INK: { if (!(f[0] < INKS.length)) throw new Error("a light program names a colour that is not a token"); body.push(`  col += ink[${f[0]}] * ${pop()} * ${num(f[1])} / 100.0;`); shape.push(`ink${f[0]}`); break; }
      default: throw new Error("a light program has a step that is not one of its kinds");
    }
  }
  return { shape, numbers, points, body: body.join("\n") };
}

const colourOf = (() => { let g = null; return (text) => { g ??= Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true }); g.clearRect(0, 0, 1, 1); g.fillStyle = "#000"; g.fillStyle = text || "#888"; g.fillRect(0, 0, 1, 1); const d = g.getImageData(0, 0, 1, 1).data; return [d[0] / 255, d[1] / 255, d[2] / 255]; }; })();

function begin(e) {
  const gl = e.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "high-performance", desynchronized: true });
  const lab = (globalThis.lab ??= {}), stat = (lab.light ??= { built: 0, reused: 0, draws: 0, pixels: [0, 0], address: null, failed: null, gpu: null });
  if (!gl) { stat.failed = "this device gives the page no graphics processor"; return (e._light = { gl: null }); }
  stat.gpu = gl.getParameter(gl.getExtension("WEBGL_debug_renderer_info")?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER);
  const L = (e._light = { gl, stat, programs: new Map(), last: null, inks: null, inksAt: 0 });
  // the canvas holds exactly one sample for each physical pixel of its box, whatever the screen's density or the zoom
  const size = (w, h) => { w = Math.max(1, Math.min(8192, Math.round(w))); h = Math.max(1, Math.min(8192, Math.round(h))); if (e.width !== w || e.height !== h) { e.width = w; e.height = h; } stat.pixels = [w, h]; if (L.last) draw(e, L.last); };
  const watch = new ResizeObserver((entries) => { const b = entries[0].devicePixelContentBoxSize?.[0]; if (b) size(b.inlineSize, b.blockSize); else { const r = e.getBoundingClientRect(); size(r.width * devicePixelRatio, r.height * devicePixelRatio); } });
  try { watch.observe(e, { box: "device-pixel-content-box" }); } catch { watch.observe(e); }
  e.addEventListener("webglcontextlost", (ev) => { ev.preventDefault(); L.programs.clear(); });
  return L;
}

function programFor(L, split) {
  const { gl, stat } = L, address = recordAddress(split.shape);
  let made = L.programs.get(address);
  if (made) { stat.reused++; return made; }
  const piece = (type, text) => { const sh = gl.createShader(type); gl.shaderSource(sh, text); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(`the light program did not build: ${String(gl.getShaderInfoLog(sh)).slice(0, 160)}`); return sh; };
  const program = gl.createProgram(); gl.attachShader(program, piece(gl.VERTEX_SHADER, VERTEX)); gl.attachShader(program, piece(gl.FRAGMENT_SHADER, HEAD + split.body + "\n" + TAIL)); gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error("the light program did not link");
  made = { program, address, at: Object.fromEntries(["res", "box", "u", "s", "sn", "ink"].map((n) => [n, gl.getUniformLocation(program, n)])) };
  L.programs.set(address, made); stat.built++; stat.address = address;
  return made;
}

function draw(e, n) {
  const L = e._light, { gl, stat } = L; if (!gl || gl.isContextLost()) return;
  const [wide, high, , steps] = n.f;
  try {
    const parts = split(steps), made = programFor(L, parts), now = performance.now();
    if (!L.inks || now - L.inksAt > 2000) { const css = getComputedStyle(e); L.inks = new Float32Array(INKS.flatMap((name) => colourOf(css.getPropertyValue(`--${name}`).trim()))); L.inksAt = now; }
    gl.viewport(0, 0, e.width, e.height); gl.useProgram(made.program);
    gl.uniform2f(made.at.res, e.width, e.height); gl.uniform2f(made.at.box, Math.max(1, wide), Math.max(1, high));
    const u = new Float32Array(MAX_NUMBERS); u.set(parts.numbers); gl.uniform1fv(made.at.u, u);
    const s = new Float32Array(MAX_POINTS); s.set(parts.points); gl.uniform1fv(made.at.s, s); gl.uniform1i(made.at.sn, parts.points.length);
    gl.uniform3fv(made.at.ink, L.inks);
    gl.drawArrays(gl.TRIANGLES, 0, 3); stat.draws++; stat.failed = null;
  } catch (error) { stat.failed = String(error.message); }
}

/** Shows a light node on its canvas. */
export function setLight(e, n) {
  const L = e._light ?? begin(e);
  e.setAttribute("role", "img"); e.setAttribute("aria-label", n.f[2]);
  L.last = n; draw(e, n);
}
