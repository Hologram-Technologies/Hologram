"""Puts the exact fast product into a copy of LexLean's generated forward pass.

Usage: python patch.py <generated crate dir> <path to host/src/exact.rs> [--device]
The generated crate is the CI artifact "uor-forward" of the AI engine's branch (not kept in this repository).
Only one function changes: the one generated from Model.Forward::rowsAt. It is renamed <name>_generated and
kept; a new function of the old name asks the fast product first and falls back to it. Function numbers differ
between crates, so both functions are found by their signatures.
"""
import re, sys, pathlib
crate, exact = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2]).resolve().as_posix()
lib = crate / "src" / "lib.rs"
t = lib.read_text(encoding="utf-8")
assert "_generated" not in t, "already patched"
rows = re.findall(r"pub fn (f\d+)\(v0: Bytes, v1: u64, v2: List<i64>, v3: u64, v4: u64\) -> R<List<i64>> \{", t)
assert len(rows) == 1, rows
rows = rows[0]
body = t[t.index(f"pub fn {rows}("):]; body = body[:body.index("\n}\n") + 3]
assert "1048576i64" in body and "20u64" in body, "not the product function"
weight = re.findall(r"pub fn (f\d+)\(v0: Bytes, v1: u64, v2: u64\) -> R<i64> \{", t)
assert len(weight) == 1, weight
t = t.replace(body, body.replace(f"{rows}(", f"{rows}_generated("), 1)
add = (pathlib.Path(__file__).parent / "bridge.rs").read_text(encoding="utf-8")
add = add.replace("ROWS", rows).replace("WEIGHT", weight[0]).replace("EXACT", exact)
lib.write_text(t + add, encoding="utf-8", newline="\n")
c = crate / "Cargo.toml"
c.write_text(c.read_text().replace('warnings = "deny"', 'warnings = "allow"').replace('all = { level = "deny", priority = -1 }', 'all = { level = "allow", priority = -1 }').replace('unsafe_code = "forbid"', 'unsafe_code = "forbid"'), newline="\n")
# With --device (the cached generate crate only): also add the loopback device and its page.
if "--device" in sys.argv:
    step = re.findall(r"pub fn (f\d+)\(v0: Bytes, v1: u64, v2: u64, v3: List<List<u64>>, v4: List<u64>, v5: i64, v6: i64, v7: i64, v8: u64, v9: i64, v10: List<List<List<i64>>>\) -> R<\(u64, List<List<List<i64>>>\)> \{", t)
    assert len(step) == 1, step
    here = pathlib.Path(__file__).parent
    dev = (here / "device.rs").read_text(encoding="utf-8").replace("TOKENSTEP", step[0]).replace("PAGE", (here / "device.html").resolve().as_posix())
    lib.write_text(lib.read_text(encoding="utf-8") + dev, encoding="utf-8", newline="\n")
    (crate / "src" / "bin").mkdir(exist_ok=True)
    (crate / "src" / "bin" / "device.rs").write_text('fn main() { let a: Vec<String> = std::env::args().collect(); ' + crate.name + '::device::main(a[1].clone(), a[2].parse().unwrap()); }\n', newline="\n")
    print(f"device: step {step[0]}")
print(f"patched {crate.name}: product {rows}, weight {weight[0]}")
