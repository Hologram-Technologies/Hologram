"""Puts the exact fast 8-bit product and the checked fast kernels into a copy of LexLean's generated code for
Quant.Cached (and the crates that share its definitions: save, resume).

Usage: python patch_q8.py <generated crate dir> [--rows-only]
Each replaced function is renamed <name>_generated and kept; a new function of the old name asks the fast kernel
first and falls back to it. Functions are found by their signature and a fingerprint of their generated body, and
each must be found exactly once, so a change in the LexLean source stops the patch instead of patching the wrong code.
"""
import re, sys, pathlib
crate = pathlib.Path(sys.argv[1])
rows_only = "--rows-only" in sys.argv[2:]
here = pathlib.Path(__file__).parent
lib = crate / "src" / "lib.rs"
t = lib.read_text(encoding="utf-8")
assert "_generated" not in t, "already patched"


def body(name):
    at = t.index(f"pub fn {name}(")
    return t[at:t.index("\n}\n", at) + 3]


skipped = []


def find(signature, test, required=False):
    """The one generated function with this signature (types only) whose body passes test(name, body). An optional
    kernel whose function is not found exactly once is left out (the generated code keeps answering); a core kernel
    not found exactly once stops the patch (see below)."""
    pattern = r"pub fn (f\d+)\(" + ", ".join(r"\w+: " + re.escape(p) for p in signature[0]) + r"\) -> " + re.escape(signature[1]) + r" \{"
    hits = [n for n in re.findall(pattern, t) if test(n, body(n))]
    assert len(hits) == 1 or not required, (signature, hits)
    if len(hits) != 1:
        skipped.append(f"{signature}: {hits}")
        return None
    return hits[0]


def calls(b):
    return re.findall(r"\b(f\d+)\(", b)


def rename(name):
    global t
    b = body(name)
    t = t.replace(b, re.sub(rf"\b{name}\(", f"{name}_generated(", b), 1)


L, LL = "List<i64>", "List<List<i64>>"
rows = find(((["Bytes", "u64", L, "u64", "u64"]), f"R<{L}>"), lambda n, b: "16777216i64" in b, required=True)
found = {"ROWS": rows}
# Quant.Forward::mapLinear, in the crates that read several positions at once (Quant.Batch): optional.
maplinear = find((["Bytes", "u64", "u64", "u64", f"List<{L}>"], f"R<List<{L}>>"), lambda n, b: "List::cons(" in b and f"{n}(" in b.split("{", 1)[1])
if not rows_only:
    found["TOINT"] = find((["u64", "u64"], "R<i64>"), lambda n, b: "nat_rem(" in b and "2i64" in b and f"{n}(" in b.split("{", 1)[1])
    found["ADDV"] = find(([L, L], f"R<{L}>"), lambda n, b: "Ok(v1)" in b and "Ok(List::cons(v2, v3))" in b)
    found["MULV"] = find(([L, L], f"R<{L}>"), lambda n, b: "int_mul(" in b and re.search(rf"65536i64\)\?, {n}\(v3, v5\)\?", b) is not None)
    found["SILUV"] = find(([L], f"R<{L}>"), lambda n, b: (m := re.search(rf"Ok\(List::cons\((f\d+)\(v1\)\?, {n}\(v2\)\?\)\)", b)) is not None
                          and "65536i64" in body(m.group(1)) and any("4294967296i64" in body(c) for c in calls(body(m.group(1))) if c != m.group(1)))
    found["JOINED"] = find(([L, L], L), lambda n, b: re.search(rf"List::cons\(v2, {n}\(v3, v1\)\)", b) is not None)
    found["ATTEND"] = find(([L, LL, LL, "i64"], f"R<{L}>"), lambda n, b: True)
    found["NORMED"] = find(([L, L, "i64"], f"R<{L}>"), lambda n, b: any("4096i64" in body(c) for c in calls(b) if c != n))
    found["ROPE"] = find(([L, L, "i64", "i64", "i64"], f"R<{L}>"), lambda n, b: "0i64, v3, v4)?" in b and b.count("0i64, v3, v4)?") == 2)
    found["FLOATS"] = find((["Bytes", "u64", "u64"], f"R<{L}>"), lambda n, b: "List::<i64>::nil()" in b and f"{n}(" not in b.split("{", 1)[1])
    missing = [k for k, v in found.items() if not v]
    # Optional kernels: their blocks in fast.rs are cut out where the function is not found exactly once.
    found["PREP"] = find(([L, "u64", "u64", L, "i64", "i64", "i64", "i64"], f"R<{L}>"), lambda n, b: f"{n}(" in b.split("{", 1)[1] and "List::<i64>::nil()" in b)
    found["HEADSC"] = find(([LL, LL, LL, "u64", "u64", "u64", "i64", f"List<{LL}>", f"List<{LL}>"], f"R<{LL}>"), lambda n, b: f"{n}(" in b.split("{", 1)[1])
    found = {k: v for k, v in found.items() if v}
    assert len(set(found.values())) == len(found), found
    if missing:
        # fast.rs is all or nothing, and it is never left out quietly: a core kernel whose function is not found
        # exactly once stops the patch, so a change in the LexLean source cannot drop the fast kernels unseen.
        print(f"patch_q8: core kernel not found exactly once: {', '.join(missing)}; {skipped}", file=sys.stderr)
        sys.exit(1)
if maplinear:
    found["MAPLINEAR"] = maplinear
for name in found.values():
    rename(name)
q8 = (here / "q8.rs").read_text(encoding="utf-8")
if not maplinear:
    q8 = q8[:q8.index("/// Quant.Forward::mapLinear")] + q8[q8.index("mod q8 {"):]
fast = (here / "fast.rs").read_text(encoding="utf-8")
for key, block in (("PREP", "prepHeads"), ("HEADSC", "headsOutC")):
    if key not in found:
        fast = fast[:fast.index(f"// ---- {block} begins")] + fast[fast.index(f"// ---- {block} ends"):]
add = q8 + ("" if rows_only else fast)
# Longest placeholder first, so ROWS is not taken out of a longer word.
for key in sorted(found, key=len, reverse=True):
    add = re.sub(rf"\b{key}(_generated)?\b", lambda m: found[key] + (m.group(1) or ""), add)
# Stable names for the device (the Inference router's edges): each is the generated function of one LexLean
# definition, found by its signature alone, which must occur exactly once in this crate; a name whose function is
# not in the crate is left out. The device calls these instead of the generated numbers, which change per build.
LLL, ST = "List<List<List<i64>>>", "(List<i64>, List<List<List<i64>>>)"
MODEL = ["Bytes", "u64", "u64", "List<List<u64>>", "List<u64>", "i64", "i64", "i64"]
device = [
    ("state_accepted", "State.Saved::accepted", ["Bytes", "List<u64>", "u64", "u64", "u64"], "R<bool>"),
    ("state_decode", "State.Saved::decode", ["Bytes"], f"R<{LLL}>"),
    ("state_start", "Quant.Resume::startedFrom", [LLL], ST),
    ("state_bytes", "Quant.Resume::stateBytes", ["List<u64>", "u64", "List<u64>", ST], "R<List<u64>>"),
    ("feed", "Quant.Cached::fed", MODEL + ["List<u64>", "i64", ST], f"R<{ST}>"),
    ("pick", "Quant.Cached::picked", ["Bytes", "u64", "u64", "List<u64>", "i64", ST], f"R<(u64, {LLL})>"),
    ("step", "Quant.Cached::tokenStep", MODEL + ["u64", "i64", LLL], f"R<(u64, {LLL})>"),
]
named = []
for alias, what, params, result in device:
    pattern = r"pub fn (f\d+)\(" + ", ".join(r"\w+: " + re.escape(q) for q in params) + r"\) -> " + re.escape(result) + r" \{"
    hits = re.findall(pattern, t)
    if len(hits) != 1:
        continue
    args = ", ".join(f"a{i}: {q}" for i, q in enumerate(params))
    add += f"\n/// {what}, under a name that does not change between builds.\npub fn {alias}({args}) -> {result} {{ {hits[0]}({', '.join(f'a{i}' for i in range(len(params)))}) }}\n"
    named.append(f"{alias} {hits[0]}")
# The fast product uses processor intrinsics, so the crate-wide ban on unsafe code is lifted for this copy only.
t = t.replace("#![forbid(unsafe_code)]\n", "", 1)
lib.write_text(t + add, encoding="utf-8", newline="\n")
c = crate / "Cargo.toml"
c.write_text(c.read_text().replace('warnings = "deny"', 'warnings = "allow"').replace('all = { level = "deny", priority = -1 }', 'all = { level = "allow", priority = -1 }').replace('unsafe_code = "forbid"', 'unsafe_code = "allow"'), newline="\n")
ct = c.read_text()
# `threads` is our own setting, given as --cfg threads in RUSTFLAGS: stable Rust does not show a program whether its
# WebAssembly target has threads (target_feature = "atomics" is unstable), so asking that left rayon out in silence.
if "rayon" not in ct:
    ct += '\n[target.\'cfg(any(not(target_arch = "wasm32"), threads))\'.dependencies]\nrayon = "1"\n'
    c.write_text(ct, newline="\n")
print(f"patched {crate.name}: " + ", ".join(f"{k.lower()} {v}" for k, v in found.items()) + ("; device names: " + ", ".join(named) if named else ""))
