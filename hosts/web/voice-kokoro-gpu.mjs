// Kokoro 82M made right for WebGPU, derived in the browser from the pinned fp32 model (docs/SPEECH-TO-SPEECH.md).
//
// On onnxruntime-web's WebGPU path the published model speaks noise (measured on an AMD RDNA 3, 2026-12-02; the CPU
// is right). Bisected tensor by tensor against the CPU, two causes:
//   1. The generator's upsampling ConvTranspose (ups.1: kernel 12, stride 6) returned 95% error from inputs right to
//      1e-6. It is rewritten as zero insertion (Unsqueeze, Pad, Reshape), edge padding and an ordinary Conv with the
//      kernel transposed and flipped: the same arithmetic, which the GPU computes right.
//   2. The harmonic source takes the sine of a phase that reaches thousands of radians, and a GPU's sine instruction is
//      approximate (6.8e-3 relative error). The phase is rebuilt in cycles through the same interpolation, its exact
//      fractional part taken (c - round(c) is exact in float32), and the sine computed as an odd polynomial of
//      multiplies and adds (Taylor to x^17: error below 4e-7 on [-pi, pi]).
// The fp16 export gives NaN on WebGPU with or without these fixes, so the GPU voice is fp32. The derivation is pure and
// deterministic: the same pinned bytes in give the same bytes out. A canary still checks the result on each machine.
//
// The ONNX file is a protocol buffer; only what the rewrite touches is decoded (the graph's nodes and the initializers
// it reads), and every other field is carried over as its bytes.

// ---- protocol buffer: just enough to read and write fields --------------------------------------------------------
function varint(b, at) { let v = 0n, s = 0n; for (;;) { const x = b[at++]; v |= BigInt(x & 0x7f) << s; if (x < 0x80) return [v, at]; s += 7n; } }
function fields(b) {
  const out = [];
  let at = 0;
  while (at < b.length) {
    const start = at;
    let key; [key, at] = varint(b, at);
    const no = Number(key >> 3n), wire = Number(key & 7n);
    let value;
    if (wire === 0) [value, at] = varint(b, at);
    else if (wire === 2) { let n; [n, at] = varint(b, at); value = b.subarray(at, at + Number(n)); at += Number(n); }
    else if (wire === 5) { value = b.subarray(at, at + 4); at += 4; }
    else if (wire === 1) { value = b.subarray(at, at + 8); at += 8; }
    else throw new Error(`protobuf wire type ${wire}`);
    out.push({ no, wire, value, raw: b.subarray(start, at) });
  }
  return out;
}
function putVarint(v, out) { v = BigInt.asUintN(64, BigInt(v)); while (v >= 0x80n) { out.push(Number(v & 0x7fn) | 0x80); v >>= 7n; } out.push(Number(v)); }
const enc = new TextEncoder(), dec = new TextDecoder();
/** One field as bytes: a varint (number or bigint), or length-delimited (a string or bytes). */
function field(no, value) {
  const head = [];
  if (typeof value === "number" || typeof value === "bigint") { putVarint((BigInt(no) << 3n) | 0n, head); putVarint(value, head); return Uint8Array.from(head); }
  const bytes = typeof value === "string" ? enc.encode(value) : value;
  putVarint((BigInt(no) << 3n) | 2n, head); putVarint(bytes.length, head);
  const out = new Uint8Array(head.length + bytes.length); out.set(head); out.set(bytes, head.length);
  return out;
}
function concat(parts) { let n = 0; for (const p of parts) n += p.length; const out = new Uint8Array(n); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out; }

// ---- ONNX messages ----------------------------------------------------------------------------------------------
// NodeProto: input 1, output 2, name 3, op_type 4, attribute 5. AttributeProto: name 1, i 3, ints 8, type 20.
// TensorProto: dims 1, data_type 2, name 8, raw_data 9. GraphProto: node 1, initializer 5. ModelProto: graph 7.
const FLOAT = 1, INT64 = 7, FLOAT16 = 10;
function readNode(bytes) {
  const n = { input: [], output: [], name: "", op: "", attrs: [], rest: [] };
  for (const f of fields(bytes)) {
    if (f.no === 1) n.input.push(dec.decode(f.value));
    else if (f.no === 2) n.output.push(dec.decode(f.value));
    else if (f.no === 3) n.name = dec.decode(f.value);
    else if (f.no === 4) n.op = dec.decode(f.value);
    else if (f.no === 5) n.attrs.push(f.value);
    else n.rest.push(f.raw);
  }
  return n;
}
const writeNode = (n) => concat([...n.input.map((x) => field(1, x)), ...n.output.map((x) => field(2, x)), field(3, n.name), field(4, n.op), ...n.attrs.map((a) => field(5, a)), ...n.rest]);
function attrOf(bytes) {
  const a = { name: "", i: null, ints: [] };
  for (const f of fields(bytes)) {
    if (f.no === 1) a.name = dec.decode(f.value);
    else if (f.no === 3) a.i = BigInt.asIntN(64, f.value);
    else if (f.no === 8) {
      if (f.wire === 0) a.ints.push(BigInt.asIntN(64, f.value));
      else { let at = 0; while (at < f.value.length) { let v; [v, at] = varint(f.value, at); a.ints.push(BigInt.asIntN(64, v)); } }
    }
  }
  return a;
}
const intsAttr = (name, ints) => concat([field(1, name), ...ints.map((v) => field(8, BigInt.asUintN(64, BigInt(v)))), field(20, 7)]);
function readTensor(bytes) {
  const t = { dims: [], type: 0, name: "", raw: null };
  for (const f of fields(bytes)) {
    if (f.no === 1) {
      if (f.wire === 0) t.dims.push(Number(f.value));
      else { let at = 0; while (at < f.value.length) { let v; [v, at] = varint(f.value, at); t.dims.push(Number(v)); } }
    } else if (f.no === 2) t.type = Number(f.value);
    else if (f.no === 8) t.name = dec.decode(f.value);
    else if (f.no === 9) t.raw = f.value;
  }
  return t;
}
const tensor = (name, type, dims, raw) => concat([...dims.map((d) => field(1, d)), field(2, type), field(8, name), field(9, raw)]);
const f32 = (name, values, dims = []) => tensor(name, FLOAT, dims, new Uint8Array(Float32Array.from(values).buffer));
const i64 = (name, values) => tensor(name, INT64, [values.length], new Uint8Array(BigInt64Array.from(values.map(BigInt)).buffer));
const node = (op, input, output, name, attrs = []) => ({ input, output: [output], name, op, attrs, rest: [] });

/** The GPU-right model from the fp32 model's bytes. */
export function kokoroForGpu(modelBytes) {
  const top = fields(modelBytes);
  const g = top.find((f) => f.no === 7);
  if (!g) throw new Error("not an ONNX model: no graph");
  const graph = fields(g.value);
  const nodes = graph.filter((f) => f.no === 1).map((f) => readNode(f.value));
  const inits = new Map(graph.filter((f) => f.no === 5).map((f) => { const t = readTensor(f.value); return [t.name, t]; }));
  const added = [];
  const byOut = new Map(nodes.map((n) => [n.output[0], n]));

  // 1. The harmonic source's sine, of the phase's fractional cycle, as a polynomial.
  const P = "/decoder/decoder/generator/m_source/l_sin_gen/";
  const sin = nodes.find((n) => n.name === `${P}Sin`);
  const t3 = byOut.get(sin?.input[0]), res1 = byOut.get(t3?.input[0]), mul4 = byOut.get(res1?.input[0]), t2 = byOut.get(mul4?.input[0]);
  const mul3 = byOut.get(t2?.input[0]), mul2 = byOut.get(mul3?.input[0]);
  if (!sin || !t3 || !res1 || !mul4 || !t2 || !mul3 || !mul2 || byOut.get(mul2.input[0])?.op !== "CumSum") throw new Error("not the Kokoro graph this rewrite knows");
  const q = "hs_cycles/";
  const clone = (n, first, name) => ({ ...n, input: [first, ...n.input.slice(1)], output: [q + name], name: q + name, rest: [] });
  const sine = [
    clone(t2, mul2.input[0], "t2"), clone(mul4, `${q}t2`, "mul4"), clone(res1, `${q}mul4`, "res1"), clone(t3, `${q}res1`, "t3"),
    node("Round", [`${q}t3`], `${q}round`, `${q}round`),
    node("Sub", [`${q}t3`, `${q}round`], `${q}frac`, `${q}frac`),
    node("Mul", [`${q}frac`, "hs_two_pi"], `${q}phase`, `${q}phase`),
    node("Mul", [`${q}phase`, `${q}phase`], `${q}x2`, `${q}x2`),
  ];
  added.push(f32("hs_two_pi", [2 * Math.PI]));
  let fact = 1;
  const coeffs = [];
  for (let k = 0; k < 9; k += 1) { if (k > 0) fact *= (2 * k) * (2 * k + 1); coeffs.push((k % 2 ? -1 : 1) / fact); }
  coeffs.forEach((c, k) => added.push(f32(`hs_sin_c${k}`, [c])));
  let acc = "hs_sin_c8";
  for (let k = 7; k >= 0; k -= 1) {
    const t = `${q}h${k}`;
    sine.push(node("Mul", [acc, `${q}x2`], `${t}_m`, `${t}_m`), node("Add", [`${t}_m`, `hs_sin_c${k}`], t, t));
    acc = t;
  }
  sine.push(node("Mul", [acc, `${q}phase`], `${q}sin`, `${q}sin`));

  // 2. The upsampling ConvTranspose as zero insertion and a Conv.
  const out = [];
  for (const n of nodes) {
    if (n === sin) { out.push(...sine); continue; }
    if (n.op === "ConvTranspose" && n.name.includes("/generator/ups.")) {
      const at = Object.fromEntries(n.attrs.map(attrOf).map((a) => [a.name, a]));
      const k = Number(at.kernel_shape.ints[0]), s = Number(at.strides.ints[0]), [p0, p1] = at.pads.ints.map(Number);
      if ((at.group?.i ?? 1n) !== 1n || (at.output_padding?.ints.length ?? 0) > 0) throw new Error(`${n.name}: a ConvTranspose this rewrite does not know`);
      const w = inits.get(n.input[1]);
      if (!w?.raw || ![FLOAT, FLOAT16].includes(w.type)) throw new Error(`${n.name}: weights not as raw float data`);
      const [cin, cout] = w.dims, size = w.type === FLOAT ? 4 : 2;
      const src = w.raw, flipped = new Uint8Array(src.length);
      for (let i = 0; i < cin; i += 1) for (let o = 0; o < cout; o += 1) for (let j = 0; j < k; j += 1) {
        const from = ((i * cout + o) * k + j) * size, to = ((o * cin + i) * k + (k - 1 - j)) * size;
        flipped.set(src.subarray(from, from + size), to);
      }
      const r = `hs_up/${n.name.split("/").at(-2)}/`;
      const left = k - 1 - p0, right = k - 1 - p1 - (s - 1);
      if (right < 0) throw new Error(`${n.name}: padding this rewrite does not know`);
      added.push(tensor(`${r}w`, w.type, [cout, cin, k], flipped), i64(`${r}axis3`, [3]), i64(`${r}zeros`, [0, 0, 0, 0, 0, 0, 0, s - 1]), i64(`${r}flat`, [0, 0, -1]), i64(`${r}edges`, [0, 0, left, 0, 0, right]));
      out.push(
        node("Unsqueeze", [n.input[0], `${r}axis3`], `${r}u`, `${r}u`),
        node("Pad", [`${r}u`, `${r}zeros`], `${r}z`, `${r}z`),
        node("Reshape", [`${r}z`, `${r}flat`], `${r}i`, `${r}i`),
        node("Pad", [`${r}i`, `${r}edges`], `${r}e`, `${r}e`),
        { input: [`${r}e`, `${r}w`, ...n.input.slice(2, 3)], output: n.output, name: n.name, op: "Conv", attrs: [intsAttr("kernel_shape", [k])], rest: [] },
      );
      continue;
    }
    out.push(n);
  }
  for (const n of out) n.input = n.input.map((x) => (x === sin.output[0] ? `${q}sin` : x));

  // The graph again: nodes first, then its other fields as they were, then the new initializers.
  const graphBytes = concat([...out.map((n) => field(1, writeNode(n))), ...graph.filter((f) => f.no !== 1).map((f) => f.raw), ...added.map((t) => field(5, t))]);
  return concat(top.map((f) => (f.no === 7 ? field(7, graphBytes) : f.raw)));
}
