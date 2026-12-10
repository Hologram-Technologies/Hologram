// Draws a scene of solids with WebGL2 at the screen's own pixels. The tree holds whole numbers in world units; the
// camera's sines, the projection and the light are worked out here and decide nothing about the game.
// A group that is the same object as in the frame before (same address, so same content) has its boxes on the
// graphics card already: it costs one draw call and no upload. The stage, which no state changes, is uploaded once.
// Kinds, in the record's order: 0 group [..], 1 box x y z wide high deep paint, 2 orbit turn distance height tx ty tz angle
// (turn in 1/65536 of a circle, angle of view in degrees), 3 sun x y z paint (direction from 1000 1000 1000), 4 sky top bottom.
export const KINDS = [["group", "list"], ["box", "nat", "nat", "nat", "nat", "nat", "nat", "string"], ["orbit", "nat", "nat", "nat", "nat", "nat", "nat", "nat"], ["sun", "nat", "nat", "nat", "string"], ["sky", "string", "string"]];
const PAINT = /^#[0-9a-f]{6}$/;
const rgb = (p) => { if (!PAINT.test(p)) throw new Error("a paint is not a colour"); return [1, 3, 5].map((i) => (parseInt(p.slice(i, i + 2), 16) / 255) ** 2.2); };
const VS = `#version 300 es
layout(location=0) in vec3 corner; layout(location=1) in vec3 normal; layout(location=2) in vec3 at; layout(location=3) in vec3 size; layout(location=4) in vec3 paint;
uniform mat4 seen; out vec3 vNormal; out vec3 vPaint; out vec3 vPlace;
void main() { vec3 p = at + corner * size; vPlace = p; vNormal = normal; vPaint = paint; gl_Position = seen * vec4(p, 1.0); }`;
const FS = `#version 300 es
precision highp float; in vec3 vNormal; in vec3 vPaint; in vec3 vPlace; uniform vec3 sun; uniform vec3 light; uniform vec3 eye; uniform vec3 haze; uniform float far; out vec4 colour;
void main() { float lit = max(dot(vNormal, sun), 0.0); vec3 c = vPaint * (vec3(0.16, 0.19, 0.30) + light * lit * 0.95) + vPaint * 0.10 * smoothstep(0.0, 1200.0, vPlace.y);
  float d = distance(vPlace, eye); c = mix(c, haze, smoothstep(far * 0.35, far, d) * 0.85); colour = vec4(pow(c, vec3(1.0 / 2.2)), 1.0); }`;
const SKY_VS = `#version 300 es
out float up; void main() { vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0); up = p.y * 0.5 + 0.5; gl_Position = vec4(p, 1.0, 1.0); }`;
const SKY_FS = `#version 300 es
precision highp float; in float up; uniform vec3 top; uniform vec3 bottom; out vec4 colour; void main() { colour = vec4(pow(mix(bottom, top, smoothstep(0.25, 1.0, up)), vec3(1.0 / 2.2)), 1.0); }`;
// A unit cube as 36 corners with their face normals.
const CUBE = (() => { const out = [], faces = [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [0, 1, 0], [1, 0, 0]]];
  for (const [n, u, v] of faces) for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { const p = [0, 1, 2].map((i) => (n[i] > 0 ? 1 : 0) + u[i] * a + v[i] * b); out.push(...p, ...n); } return new Float32Array(out); })();

export function drawer(canvas, world, { keep = true } = {}) {
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: false, powerPreference: "high-performance" });
  if (!gl) throw new Error("this device gives no WebGL2");
  const make = (vs, fs) => { const p = gl.createProgram(); for (const [type, text] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(p, s); } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); return p; };
  const solid = make(VS, FS), sky = make(SKY_VS, SKY_FS), at = (p, n) => gl.getUniformLocation(p, n);
  const cube = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, cube); gl.bufferData(gl.ARRAY_BUFFER, CUBE, gl.STATIC_DRAW);
  const skyVao = gl.createVertexArray();
  let held = new Map(), last = new WeakSet();   // group object -> { vao, buffer, count }
  const stat = { boxes: 0, calls: 0, uploaded: 0, kept: 0, ms: 0, width: 0, height: 0 };
  const loose = { vao: null, buffer: null };

  const gather = (node, into) => { if (node.c === 0) for (const k of node.k) gather(k, into); else if (node.c === 1) { const f = node.f; into.push(f[0], f[1], f[2], f[3], f[4], f[5], ...rgb(f[6])); } };
  function bundle(data, reuse = null) {
    const vao = reuse?.vao ?? gl.createVertexArray(), buffer = reuse?.buffer ?? gl.createBuffer();
    gl.bindVertexArray(vao);
    if (!reuse?.vao) { gl.bindBuffer(gl.ARRAY_BUFFER, cube); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12); }
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, data, reuse ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
    if (!reuse?.vao) for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(2 + i); gl.vertexAttribPointer(2 + i, 3, gl.FLOAT, false, 36, 12 * i); gl.vertexAttribDivisor(2 + i, 1); }
    stat.uploaded += data.length / 9;
    return { vao, buffer, count: data.length / 9 };
  }
  const show = (b) => { if (!b.count) return; gl.bindVertexArray(b.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, b.count); stat.calls++; stat.boxes += b.count; };

  function mat(eye, target, angle, aspect, near, far) {
    const sub = (a, b) => a.map((x, i) => x - b[i]), norm = (a) => { const l = Math.hypot(...a); return a.map((x) => x / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const z = norm(sub(eye, target)), x = norm(cross([0, 1, 0], z)), y = cross(z, x), f = 1 / Math.tan((angle * Math.PI) / 360);
    const view = [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1];
    const proj = [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0], out = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) out[c * 4 + r] = proj[r] * view[c * 4] + proj[4 + r] * view[c * 4 + 1] + proj[8 + r] * view[c * 4 + 2] + proj[12 + r] * view[c * 4 + 3];
    return out;
  }

  return {
    stat,
    fit(width = Math.round(canvas.clientWidth * devicePixelRatio), height = Math.round(canvas.clientHeight * devicePixelRatio)) {
      if (canvas.width === width && canvas.height === height) return false;
      canvas.width = width; canvas.height = height; Object.assign(stat, { width, height }); return true;
    },
    /** Draws the stage (may be null) and one tree over it. */
    draw(tree, stage = null) {
      const t0 = performance.now(), seen = new WeakSet(), now = new Map(), odd = [];
      let orbit = null, sun = [0.4, 0.8, -0.4], light = [1, 1, 1], top = [0, 0, 0], bottom = [0, 0, 0];
      stat.boxes = 0; stat.calls = 0; stat.uploaded = 0; stat.kept = 0;
      const tops = [...(stage ? stage.k : []).map((n) => [n, true]), ...tree.k.map((n) => [n, false])], groups = [];
      for (const [n, fixed] of tops) {
        if (n.c === 2) orbit = n.f; else if (n.c === 3) { const d = [n.f[0] - 1000, n.f[1] - 1000, n.f[2] - 1000], l = Math.hypot(...d); sun = d.map((x) => x / l); light = rgb(n.f[3]); }
        else if (n.c === 4) { top = rgb(n.f[0]); bottom = rgb(n.f[1]); }
        else if (n.c === 1) gather(n, odd);
        else if (n.c === 0) { seen.add(n); let b = held.get(n); if (b) stat.kept++; else if (keep && (fixed || last.has(n))) { const data = []; gather(n, data); b = bundle(new Float32Array(data)); } if (b) { now.set(n, b); groups.push(b); } else gather(n, odd); }
      }
      for (const [n, b] of held) if (!now.has(n)) { gl.deleteBuffer(b.buffer); gl.deleteVertexArray(b.vao); }
      held = now; last = seen;
      if (!orbit) throw new Error("the scene names no camera");
      const turn = (orbit[0] / 65536) * 2 * Math.PI, target = [orbit[3], orbit[4], orbit[5]], eye = [target[0] + orbit[1] * Math.cos(turn), target[1] + orbit[2], target[2] + orbit[1] * Math.sin(turn)], far = orbit[1] * 4;
      gl.viewport(0, 0, canvas.width, canvas.height); gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
      gl.useProgram(sky); gl.uniform3fv(at(sky, "top"), top); gl.uniform3fv(at(sky, "bottom"), bottom); gl.bindVertexArray(skyVao); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.CULL_FACE);
      gl.useProgram(solid); gl.uniformMatrix4fv(at(solid, "seen"), false, mat(eye, target, orbit[6], canvas.width / canvas.height, orbit[1] / 200, far));
      gl.uniform3fv(at(solid, "sun"), sun); gl.uniform3fv(at(solid, "light"), light); gl.uniform3fv(at(solid, "eye"), eye); gl.uniform3fv(at(solid, "haze"), bottom); gl.uniform1f(at(solid, "far"), far);
      for (const b of groups) show(b);
      if (odd.length) { const b = bundle(new Float32Array(odd), loose.vao ? loose : { vao: null, buffer: null }); loose.vao = b.vao; loose.buffer = b.buffer; show(b); }
      stat.ms = performance.now() - t0;
      return [];
    },
    /** Waits for the graphics card to finish what was asked, so a timing covers the drawing itself. */
    settle() { const px = new Uint8Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; },
  };
}
