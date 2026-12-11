// mirror-draw-gl.mjs: the mirror's WebGL2 tile drawer. Like kappa-scene.mjs's glDrawer, the picture is one texture and
// each verified tile is written into it at its place; unlike it, the canvas is the size the screen shows (CSS pixels
// times the device's pixel ratio), so a picture sent at less detail than the screen (a moving region, read at 1x) is
// enlarged by this pass and sharpened as it is: the centre pixel is pushed away from the mean of its four neighbours
// and clamped to their range, so edges gain contrast without halos. The strength follows how much the picture is
// enlarged (none at full detail). After the contrast-adaptive sharpening in afflom/verdant-engine's
// site/scene-hd-renderer.mjs (MIT OR Apache-2.0); the shader here is written for this drawer.
import { TILE, gridOf } from "./kappa-scene.mjs";

const VERTEX = "#version 300 es\nout vec2 at; void main(){ vec2 p = vec2(float(gl_VertexID & 1) * 4.0 - 1.0, float(gl_VertexID >> 1) * 4.0 - 1.0); at = vec2(p.x, -p.y) * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }";
const FRAGMENT = `#version 300 es
precision highp float;
in vec2 at; uniform sampler2D screen; uniform vec2 part; uniform vec2 texel; uniform float strength; out vec4 color;
void main() {
  vec2 uv = at * part;
  vec3 c = texture(screen, uv).rgb;
  if (strength <= 0.0) { color = vec4(c, 1.0); return; }
  vec3 n = texture(screen, uv - vec2(0.0, texel.y)).rgb, s = texture(screen, uv + vec2(0.0, texel.y)).rgb;
  vec3 w = texture(screen, uv - vec2(texel.x, 0.0)).rgb, e = texture(screen, uv + vec2(texel.x, 0.0)).rgb;
  vec3 lo = min(c, min(min(n, s), min(w, e))), hi = max(c, max(max(n, s), max(w, e)));
  color = vec4(clamp(c + (c - (n + s + w + e) * 0.25) * strength, lo, hi), 1.0);
}`;

/** How strongly to sharpen a picture shown `enlarged` times its own size: none below 1.02, at most 0.75. */
export const strengthFor = (enlarged) => (enlarged < 1.02 ? 0 : Math.min(0.75, Math.max(0.14, 0.14 + (enlarged - 1) * 0.61)));

/**
 * A drawer for a picture of width x height pixels shown on a canvas of outW x outH device pixels. Gives the drawer
 * shape the view uses ({ kind, draw(index, tile), present(), stop() }), or null without WebGL2.
 */
export function sharpDrawer(canvas, width, height, outW, outH, { cols, rows } = gridOf(width, height)) {
  canvas.width = Math.max(width, outW); canvas.height = Math.max(height, outH);
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, desynchronized: true, powerPreference: "high-performance" });
  if (!gl) return null;
  const shader = (type, source) => { const s = gl.createShader(type); gl.shaderSource(s, source); gl.compileShader(s); return s; };
  const program = gl.createProgram();
  gl.attachShader(program, shader(gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER, FRAGMENT));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, cols * TILE, rows * TILE);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.useProgram(program);
  gl.uniform2f(gl.getUniformLocation(program, "part"), width / (cols * TILE), height / (rows * TILE));
  gl.uniform2f(gl.getUniformLocation(program, "texel"), 1 / (cols * TILE), 1 / (rows * TILE));
  const enlarged = canvas.width / width;
  gl.uniform1f(gl.getUniformLocation(program, "strength"), strengthFor(enlarged));
  const drawer = {
    kind: enlarged >= 1.02 ? "webgl2, sharpened" : "webgl2", uploads: 0, copies: 0, enlarged,
    draw(index, tile) { gl.texSubImage2D(gl.TEXTURE_2D, 0, (index % cols) * TILE, Math.floor(index / cols) * TILE, TILE, TILE, gl.RGBA, gl.UNSIGNED_BYTE, tile.pixels); drawer.uploads += 1; },
    drop() {},
    present() { gl.viewport(0, 0, canvas.width, canvas.height); gl.drawArrays(gl.TRIANGLES, 0, 3); },
    stop() { gl.deleteTexture(texture); gl.deleteProgram(program); },
  };
  return drawer;
}
