"""Puts the exact fast 8-bit product into a copy of LexLean's generated code for Quant.Cached.

Usage: python patch_q8.py <generated crate dir>
Only one function changes: the one generated from Kernel.BlockDot::rows. It is renamed <name>_generated and
kept; a new function of the old name asks the fast product first and falls back to it.
"""
import re, sys, pathlib
crate = pathlib.Path(sys.argv[1])
lib = crate / "src" / "lib.rs"
t = lib.read_text(encoding="utf-8")
assert "_generated" not in t, "already patched"
found = []
for name in re.findall(r"pub fn (f\d+)\(v0: Bytes, v1: u64, v2: List<i64>, v3: u64, v4: u64\) -> R<List<i64>> \{", t):
    body = t[t.index(f"pub fn {name}("):]; body = body[:body.index("\n}\n") + 3]
    if "16777216i64" in body: found.append((name, body))
assert len(found) == 1, [n for n, _ in found]
rows, body = found[0]
t = t.replace(body, body.replace(f"{rows}(", f"{rows}_generated("), 1)
add = (pathlib.Path(__file__).parent / "q8.rs").read_text(encoding="utf-8").replace("ROWS", rows)
# The fast product uses processor intrinsics, so the crate-wide ban on unsafe code is lifted for this copy only.
t = t.replace("#![forbid(unsafe_code)]\n", "", 1)
lib.write_text(t + add, encoding="utf-8", newline="\n")
c = crate / "Cargo.toml"
c.write_text(c.read_text().replace('warnings = "deny"', 'warnings = "allow"').replace('all = { level = "deny", priority = -1 }', 'all = { level = "allow", priority = -1 }').replace('unsafe_code = "forbid"', 'unsafe_code = "allow"'), newline="\n")
t = c.read_text()
if "rayon" not in t:
    t += '\n[target.\'cfg(not(target_arch = "wasm32"))\'.dependencies]\nrayon = "1"\n'
    c.write_text(t, newline="\n")
print(f"patched {crate.name}: 8-bit product {rows}")
