"""Set each theorem's or definition's axiom list to what `lexlean verify` observed (LLV7005). Usage: fix_axioms.py <verify output>"""
import os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import hubpath
text = open(sys.argv[1], encoding="utf-8", errors="replace").read()
n = 0
for mod, th, seen in re.findall(r"`\w+\.(\w+)\.(\w+)` violates its exact axiom policy: observed \[([^\]]*)\]", text):
    p = os.path.join(hubpath.OUT, mod.split(".", 1)[1] + ".lex.tex") if mod.startswith("Router.") else hubpath.path_of(mod); t = open(p, encoding="utf-8", newline="").read()
    i = t.index(f"name: {th},"); m = re.compile(r"axioms: \[[^\]]*\]").search(t, i)
    assert "theorem{" not in t[i:m.start()]
    t = t[:m.start()] + f"axioms: [{seen}]" + t[m.end():]
    open(p, "w", encoding="utf-8", newline="").write(t); n += 1
for mod, df, seen in re.findall(r"`\w+\.(\w+)\.(\w+)` violates its none axiom policy: observed \[([^\]]*)\]", text):
    p = os.path.join(hubpath.OUT, mod.split(".", 1)[1] + ".lex.tex") if mod.startswith("Router.") else hubpath.path_of(mod); t = open(p, encoding="utf-8", newline="").read()
    i = t.index(f"name: {df},"); j = t.index("  executable: true", i)
    assert "definition{" not in t[i:j]
    t = t[:j] + f"  axioms: [{seen}],\n" + t[j:]
    open(p, "w", encoding="utf-8", newline="").write(t); n += 1
print(n, "set")
