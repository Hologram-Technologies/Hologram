# For the 8-bit model (Quant.Cached) on a real file: reads a GGUF file's header, checks that it is the shape the
# model reads (8-bit blocks for matrices, 32-bit floats for norm gains), and writes where each tensor starts
# (same lines as qwen_layout.py's layout.txt). Offsets of matrices are in bytes, of gains in 4-byte elements,
# both from the start of the tensor data. No float arithmetic touches the weights here.
# Usage: python gguf_layout.py <file.gguf> <out layout.txt> <token ids, comma separated>
import json, math, struct, sys
path, out, ids = sys.argv[1], sys.argv[2], sys.argv[3]
f = open(path, "rb")
def u32(): return struct.unpack("<I", f.read(4))[0]
def u64(): return struct.unpack("<Q", f.read(8))[0]
def text(): return f.read(u64()).decode("utf-8", "replace")
SIZES = {0: "<B", 1: "<b", 2: "<H", 3: "<h", 4: "<I", 5: "<i", 6: "<f", 7: "<?", 10: "<Q", 11: "<q", 12: "<d"}
def value(kind):
    if kind == 8: return text()
    if kind == 9:
        inner, n = u32(), u64()
        if inner in SIZES:
            size = struct.calcsize(SIZES[inner]); f.seek(size * n, 1); return n
        return [value(inner) for _ in range(n)] and n
    return struct.unpack(SIZES[kind], f.read(struct.calcsize(SIZES[kind])))[0]
assert f.read(4) == b"GGUF"
version, tensors, pairs = u32(), u64(), u64()
meta = {}
for _ in range(pairs):
    key = text(); meta[key] = value(u32())
info = {}
for _ in range(tensors):
    name = text(); n = u32(); shape = [u64() for _ in range(n)]; kind = u32(); info[name] = (shape, kind, u64())
align = meta.get("general.alignment", 32)
start = (f.tell() + align - 1) // align * align
arch = meta["general.architecture"]
def m(k): return meta[f"{arch}.{k}"]
def matrix(name):
    shape, kind, at = info[name]
    assert kind == 8 and shape[0] % 32 == 0 and at % 2 == 0, (name, shape, kind)      # 8 is Q8_0 (7 is Q5_1)
    return at
def gains(name):
    shape, kind, at = info[name]
    assert kind == 0 and at % 4 == 0, (name, shape, kind)                               # 0 is F32
    return at // 4
layers = [[gains(f"blk.{i}.attn_norm.weight"), matrix(f"blk.{i}.attn_q.weight"), matrix(f"blk.{i}.attn_k.weight"), matrix(f"blk.{i}.attn_v.weight"),
           matrix(f"blk.{i}.attn_output.weight"), gains(f"blk.{i}.attn_q_norm.weight"), gains(f"blk.{i}.attn_k_norm.weight"), gains(f"blk.{i}.ffn_norm.weight"),
           matrix(f"blk.{i}.ffn_gate.weight"), matrix(f"blk.{i}.ffn_up.weight"), matrix(f"blk.{i}.ffn_down.weight")] for i in range(m("block_count"))]
width, heads, kv = m("embedding_length"), m("attention.head_count"), m("attention.head_count_kv")
head = meta.get(f"{arch}.attention.key_length") or width // heads
dims = [width, heads, kv, head, m("feed_forward_length"), info["token_embd.weight"][0][1]]
assert info["token_embd.weight"][0][0] == width
scale = round(65536 / math.sqrt(head))
spread = round(2 * math.log(meta.get(f"{arch}.rope.freq_base", 10000.0)) * 2 ** 30)
eps = round(m("attention.layer_norm_rms_epsilon") * 2 ** 24)
with open(out, "w") as o:
    o.write(f"{start}\n{matrix('token_embd.weight')} {gains('output_norm.weight')}\n")
    o.write(" ".join(map(str, dims)) + f"\n{scale} {spread} {eps}\n" + ids.replace(",", " ") + "\n")
    for l in layers: o.write(" ".join(map(str, l)) + "\n")
kinds = {}
for shape, kind, at in info.values(): kinds[kind] = kinds.get(kind, 0) + 1
print("gguf layout: " + json.dumps({"version": version, "architecture": arch, "dims": dims, "scale": scale, "spread": spread, "eps": eps, "layers": len(layers),
      "dataStart": start, "tensors": tensors, "tensorKinds": kinds, "ownOutputMatrix": "output.weight" in info}))
