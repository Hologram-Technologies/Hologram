"""Adds a rendered word to the runtime kernel in place: its import and route in HolospaceRuntime.lex.tex (before the
hand-written semver), its acceptance vectors (a covering set: cover_word.py), its two modules in lexlean.toml (kept
sorted, as LexLean requires), its row in model/ids.toml and its scenario in the feature suite. Run kgen.py first.
Usage: add_word.py <repo> <word> <after-module> "<statement>"
Then `npx prism-code build` in model/compute/runtime/ re-locks the project (LexLean judges the lock) and writes CONFORMANCE.md."""
import json, re, sys
from kgen import K, hexb
from cover_word import covering, replace_vectors

repo, word, after, stmt = sys.argv[1:5]
k = K(json.load(open(f"{repo}/hosts/web/test/specs/{word}.json", encoding="utf-8")))
p = f"{repo}/model/compute/runtime/app/src/HolospaceRuntime.lex.tex"
s = open(p, encoding="utf-8").read()
imp = f"\\importmodule{{{after}}}\n"
assert imp in s and f"\\importmodule{{{k.mod}}}" not in s
s = s.replace(imp, imp + f"\\importmodule{{{k.mod}}}\n", 1)
anchor = "(if (prim equal word 0x73656d766572 : Bool)"
assert s.count(anchor) == 1
s = s.replace(anchor, f"(if (prim equal word {hexb(k.p)} : Bool) then ({k.mod}::{k.p}Dispatch rest) else {anchor}", 1)
start = s.index("name: route,"); end = s.index("axioms:", start)
body = s[start:end]
assert body.rstrip().endswith("),")
s = s[:start] + body.rstrip()[:-2] + ")),\n  " + s[end:]
s = replace_vectors(s, k, covering(k))
open(p, "w", encoding="utf-8", newline="\n").write(s)

p = f"{repo}/model/compute/runtime/app/lexlean.toml"
s = open(p, encoding="utf-8").read()
m = re.search(r"entrypoints = \[(.*?)\]", s)
items = sorted(set([x.strip() for x in m.group(1).split(",")] + [f'"src/{k.mod}.lex.tex"', f'"src/{k.mod}Proofs.lex.tex"']))
s = s.replace(m.group(0), "entrypoints = [" + ", ".join(items) + "]")
open(p, "w", encoding="utf-8", newline="\n").write(s)

n = len(k.s["properties"])
names = ", ".join([f'"{k.mod}Proofs.{k.p}Inv{i:03d}Holds"' for i in range(1, n + 1)] + ([f'"{k.mod}Proofs.{k.p}Agrees{o[0].upper() + o[1:]}Holds"' for o in k.s["outcomes"]] if k.s.get("reasons") else []))
hk = k.s["title"].split("(")[-1].rstrip(")")
p = f"{repo}/model/compute/runtime/model/ids.toml"
s = open(p, encoding="utf-8").read().rstrip("\n")
open(p, "w", encoding="utf-8", newline="\n").write(s + f'\n\n[[id]]\nid = "{hk}"\nlevel = "build"\nsuite = "holospace"\nstatement = "{stmt}"\ntheorems = [{names}]\n')
p = f"{repo}/model/compute/runtime/features/suites/holospace.feature"
s = open(p, encoding="utf-8").read().rstrip("\n")
open(p, "w", encoding="utf-8", newline="\n").write(s + f"\n\n  @{hk} @build\n  Scenario: {stmt}\n    Given the model in app/src/{k.mod}Proofs.lex.tex\n    When prism-code check proves its {n} theorems with Lean's kernel\n    Then model/ids.toml names each of them for this claim, and none is unproved\n    And requests that begin with {k.p} are answered by the runtime kernel, by {k.mod}\n")
print(k.mod, "added")
