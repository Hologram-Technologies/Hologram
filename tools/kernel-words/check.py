"""Holds kgen.py to the modules it wrote: each rendered word, rendered again from its spec, must be the module in
app/src byte for byte, model and proofs. Exits 1 on any difference. Usage: python tools/kernel-words/check.py [--kernel runtime|agent|voice|fleet|names] (runtime by default)."""
import json, pathlib, sys
from kgen import K

here = pathlib.Path(__file__).resolve().parent
kernel = sys.argv[sys.argv.index("--kernel") + 1] if "--kernel" in sys.argv else "runtime"
FOLDER = {"runtime": "model/compute/runtime", "agent": "model/foundation/agent", "voice": "model/foundation/voice", "fleet": "model/network/fleet", "names": "model/network/names", "door": "model/foundation/door"}
src = here.parent.parent / FOLDER[kernel] / "app" / "src"
specs = here.parent.parent / "hosts" / "web" / "test" / "specs"
WORDS = {"names": ["bind", "kind", "ready", "same"], "runtime": ["blocking", "builtin", "resolve", "tree", "install", "substitute", "format", "appwindow", "appdialog", "appfile", "appfetch", "appexternal", "appipc", "appapi"],
         "fleet": ["profile", "outbound", "quota", "pull"], "door": ["launch"],
         "voice": ["voice", "turn", "relay", "place", "hear", "speak", "end", "manner"], "agent": ["egress", "secret", "model", "context", "tool", "bridge", "apply", "memo", "toolchain", "hunk", "ghost", "instruct", "exec", "taint", "roster", "repair"]}[kernel]
bad = 0
for word in WORDS:
    k = K(json.loads((specs / f"{word}.json").read_text(encoding="utf-8")))
    for name, text in [(f"{k.mod}.lex.tex", k.model()), (f"{k.mod}Proofs.lex.tex", k.proofs())]:
        same = (src / name).read_bytes() == text.encode("utf-8")
        bad += not same
        print(("same    " if same else "DIFFERS ") + name)
sys.exit(1 if bad else 0)
