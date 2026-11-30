"""Holds kgen.py to the modules it wrote: each rendered word, rendered again from its spec, must be the module in
app/src byte for byte, model and proofs. Exits 1 on any difference. Usage: python tools/kernel-words/check.py."""
import json, pathlib, sys
from kgen import K

here = pathlib.Path(__file__).resolve().parent
src = here.parent.parent / "runtime" / "app" / "src"
specs = here.parent.parent / "shell" / "test" / "specs"
WORDS = ["blocking", "builtin", "resolve", "tree", "install"]
bad = 0
for word in WORDS:
    k = K(json.loads((specs / f"{word}.json").read_text(encoding="utf-8")))
    for name, text in [(f"{k.mod}.lex.tex", k.model()), (f"{k.mod}Proofs.lex.tex", k.proofs())]:
        same = (src / name).read_bytes() == text.encode("utf-8")
        bad += not same
        print(("same    " if same else "DIFFERS ") + name)
sys.exit(1 if bad else 0)
