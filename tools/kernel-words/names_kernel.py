"""Assembles the names kernel (names/, made by npx prism-code@latest init) from its words' rule tables: renders each word with kgen.py, writes the router
HolospaceNames.lex.tex (route, dispatch, the application record with each word's covering acceptance vectors), the
modules in app/lexlean.toml, one row per word and per registered refusal in model/ids.toml and their scenarios in features/suites/holospace.feature.
Idempotent: run it again after a spec changes, then `npx prism-code@<the pinned version> build` in names/. A dev aid
trusted only for reproducing, byte for byte, what Lean's kernel then proves.
Usage: names_kernel.py <repo>"""
import json, pathlib, re, sys
from kgen import K, hexb
from cover_word import covering

WORDS = ["bind", "kind", "name", "ready", "same", "say"]
# `name` is written by hand (model/network/names/app/src/HolospaceName.lex.tex): it scans a pasted name's bytes into the facts of
# `kind`, has `kind`'s proved judge decide, and cuts the parts out. hosts/web/test/specs/name.json lists its theorems,
# its refusal and its examples, as the agent kernel's hand-written words are listed (README.md).
HAND = ["name", "say"]  # say is rendered by names_say.py from its table of lines, and listed as name is
REQUEST, RESPONSE = 1100, 2112  # a name of up to 1,024 bytes after its word; a URL answered with its host and itself
PREFIX = "PrismHolospaceNamesKernel"
INVALID = "0x696e76616c6964"
TITLE = "Holospace names kernel"
DESC = ("decide what an external name is bound to: whether a package and version, a URL with a digest, a bare URL or a label is "
        "bound to the label of the bytes it led to, as fixed, as movable, after asking, or refused by name, one request and one "
        "answer each. The other kernels decide the rest.")

class Hand:
    """A hand-written word, as the router, the ledgers and the scenarios need it."""
    def __init__(self, spec):
        self.s = spec; self.p = spec["word"]; self.mod = spec["module"]
        self.statement = spec["statement"]; self.hk = spec["title"].split("(")[-1].rstrip(")")
    def theorems(self): return [f"{self.mod}Proofs.{t}" for t in self.s["theorems"]]
    def vectors(self):
        vec = [(self.p + (" " + v["request"] if v["request"] else ""), v["response"]) for v in self.s["vectors"]]
        assert max(len(q) for q, _ in vec) <= REQUEST and max(len(a.encode()) for _, a in vec) <= RESPONSE
        return vec

def theorems_of(k):
    if isinstance(k, Hand): return k.theorems()
    return [f"{k.mod}Proofs.{k.p}Inv{i:03d}Holds" for i in range(1, len(k.s["properties"]) + 1)]

def router(ks):
    route = INVALID
    for k in reversed(ks):
        route = f"(if (prim equal word {hexb(k.p)} : Bool) then ({k.mod}::{k.p}Dispatch rest) else {route})"
    vec = []
    for k in ks:
        own = k.vectors() if isinstance(k, Hand) else covering(k)
        # R5: every registered refusal answers at least one vector with exactly its text.
        for f in k.s.get("failures", []):
            assert any(a == f["answer"] for _, a in own), f"{k.p}: no vector is answered {f['answer']!r}"
        vec += own
    assert len(vec) < 1024, f"{len(vec)} vectors nest deeper than LexLean reads"
    items = "".join(f"(cons (record Foundation.View.Text.V1.Model::AcceptanceVector {{request := 0x{q.encode().hex()}, response := {hexb(a)}}}) " for q, a in vec)
    vectors = items + "(nil Foundation.View.Text.V1.Model::AcceptanceVector)" + ")" * len(vec)
    imports = "".join(f"\\importmodule{{{k.mod}}}\n" for k in ks)
    first = next(k for k in ks if not isinstance(k, Hand))
    L = "(Foundation.Bytes::byteLength value)"
    return (
        "\\begin{lexlean}{HolospaceNames}\n\\useglossary{lexlean.std.bool@1.2.0}\n\\useglossary{lexlean.std.nat@1.2.0}\n"
        "\\useglossary{prism.arch@1.0.0}\n\\importmodule{Foundation.Bytes}\n\\importmodule{Foundation.View.Text.V1.Model}\n"
        f"{imports}\\title{{Text application model}}\n\\begin{{semanticmodule}}\n"
        f"definition{{\n  name: route,\n  parameters: [word : Bytes, rest : Bytes],\n  result: Bytes,\n  body: {route},\n  axioms: [Quot.sound, propext]\n}}\n\n"
        f"definition{{\n  name: dispatch,\n  parameters: [value : Bytes],\n  result: Bytes,\n  body: (if ({REQUEST} <? {L}) then {INVALID} else "
        f"(let e : Nat := ({first.mod}::{first.p}FieldEnd value 0 {L}); (if (e <? {L}) then (route ({first.mod}::{first.p}SliceOf value 0 e) "
        f"({first.mod}::{first.p}SliceOf value (e + 1) (prim subtract (prim subtract {L} e : Nat) 1 : Nat))) else {INVALID}))),\n"
        "  axioms: [Quot.sound, propext]\n}\n\n"
        "definition{\n  name: application,\n  parameters: [],\n  result: Foundation.View.Text.V1.Model::TextApplication,\n"
        "  body: (record Foundation.View.Text.V1.Model::TextApplication {profile := \"prismpm/text-application/1\", "
        f"name := \"{TITLE}\", cargoName := \"prism-holospace-names-kernel\", cargoVersion := \"0.1.0\", "
        f"cargoDescription := \"{DESC}\", cargoRepository := \"https://github.com/Hologram-Technologies/holospace\", "
        "cargoHomepage := \"https://github.com/Hologram-Technologies/holospace\", "
        f"libraryRoots := (cons \"{PREFIX}.HolospaceNames.dispatch\" (nil String)), acceptanceVectors := {vectors}, "
        f"entryRoot := \"{PREFIX}.HolospaceNames.dispatch\", coreContract := \"hologram:guest/core-wasm@1\", "
        f"requestMaximum := ({REQUEST} : UInt32), responseMaximum := ({RESPONSE} : UInt32), guestAllocationMaximum := (4096 : UInt32), "
        "capabilitiesEmpty := true, fatArchive := true, primaryLayer := (0 : UInt8), viewLayer := (1 : UInt8), "
        f"view := (record Foundation.View.Text.V1.Model::TextView {{title := \"{TITLE}\", heading := \"{TITLE}\", "
        "inputLabel := \"Request: kernel word, then its fields\", submitLabel := \"Decide\", outputLabel := \"Answer\", "
        "inputError := \"Invalid request\", responseError := \"Invalid response\"})})\n}\n"
        "\\end{semanticmodule}\n\\end{lexlean}\n"), ", ".join(k.p for k in ks), len(vec)

def main(repo):
    repo = pathlib.Path(repo)
    net = repo / "model" / "network" / "names"
    src = net / "app" / "src"
    ks = []
    for w in WORDS:
        spec = json.loads((repo / "hosts" / "web" / "test" / "specs" / f"{w}.json").read_text(encoding="utf-8"))
        if w in HAND: ks.append(Hand(spec)); continue
        k = K(spec); k.statement = spec["statement"]; k.hk = spec["title"].split("(")[-1].rstrip(")")
        (src / f"{k.mod}.lex.tex").write_bytes(k.model().encode("utf-8"))
        (src / f"{k.mod}Proofs.lex.tex").write_bytes(k.proofs().encode("utf-8"))
        ks.append(k)
    text, words, count = router(ks)
    (src / "HolospaceNames.lex.tex").write_bytes(text.encode("utf-8"))

    p = net / "app" / "lexlean.toml"
    s = p.read_text(encoding="utf-8")
    entries = sorted([f'"src/{k.mod}.lex.tex"' for k in ks] + [f'"src/{k.mod}Proofs.lex.tex"' for k in ks] + ['"src/HolospaceNames.lex.tex"'])
    s = re.sub(r"entrypoints = \[.*?\]", "entrypoints = [" + ", ".join(entries) + "]", s)
    s = re.sub(r'^name = ".*"$', 'name = "prism-holospace-names-kernel"', s, flags=re.M)
    s = re.sub(r'^module_prefix = ".*"$', f'module_prefix = "{PREFIX}"', s, flags=re.M)
    p.write_bytes(s.encode("utf-8"))
    p = net / "app" / "prismpm.toml"
    p.write_bytes(re.sub(r'^project = ".*"$', f'project = "{PREFIX}"', p.read_text(encoding="utf-8"), flags=re.M).encode("utf-8"))
    p = net / "prism.toml"
    s = p.read_text(encoding="utf-8")
    s = re.sub(r'^name = ".*"$', 'name = "holospace-names-kernel"', s, count=1, flags=re.M)
    s = re.sub(r'^description = ".*"$', 'description = "The Holospace names kernel: whether an external name (a package, a URL, a label) is bound to the label of the bytes it led to, loaded when a name is first bound."', s, count=1, flags=re.M)
    p.write_bytes(s.encode("utf-8"))
    for name in ["index.html", "app.js"]:
        p = net / "app" / "view" / name
        p.write_bytes(p.read_text(encoding="utf-8").replace("Prism app", TITLE).encode("utf-8"))

    p = net / "model" / "ids.toml"
    s = p.read_text(encoding="utf-8")
    s = s[: s.index("[[id]]")] if "[[id]]" in s else s.rstrip("\n") + "\n\n"
    rows = []
    for k in ks:
        names = ", ".join(f'"{t}"' for t in theorems_of(k))
        rows.append(f'[[id]]\nid = "{k.hk}"\nlevel = "build"\nsuite = "holospace"\nstatement = "{k.statement}"\ntheorems = [{names}]\n')
        for f in k.s.get("failures", []):
            rows.append(f'[[id]]\nid = "{f["id"]}"\nlevel = "build"\nsuite = "holospace"\nstatement = "{f["statement"]}"\ntheorems = [{names}]\nfailure = "{f["answer"]}"\nnegative = "{k.hk}"\n')
    p.write_bytes((s + "\n".join(rows)).encode("utf-8"))

    feat = ("Feature: holospace\n\n"
            "  The Prism application in app/ of this folder: the Holospace names kernel, loaded only when a holospace first\n"
            "  asks one of its words. One request is a kernel word followed by that kernel's fields, and one LexLean module decides\n"
            "  each word. Each claim is every theorem of one module, named in model/ids.toml. The Holospace kernel, the work\n"
            "  kernel, the runtime kernel, the agent kernel and the net kernel decide the rest; this kernel answers their words invalid.\n")
    for k in ks:
        n = len(theorems_of(k))
        feat += (f"\n  @{k.hk} @build\n  Scenario: {k.statement}\n    Given the model in app/src/{k.mod}Proofs.lex.tex\n"
                 f"    When prism-code check proves its {n} theorem{'' if n == 1 else 's'} with Lean's kernel\n"
                 "    Then model/ids.toml names each of them for this claim, and none is unproved\n"
                 f"    And requests that begin with {k.p} are answered by the names kernel, by {k.mod}\n")
        for f in k.s.get("failures", []):
            feat += (f"\n  @{f['id']} @build @rejects\n  Scenario: {f['statement']}\n    Given the model in app/src/{k.mod}.lex.tex\n"
                     f"    When a {k.p} request meets the rule that answers {f['answer']}\n"
                     f"    Then the answer is exactly: {f['answer']}\n"
                     "    And prism-code build replays an acceptance vector answered with that text\n")
    (net / "features" / "suites" / "holospace.feature").write_bytes(feat.encode("utf-8"))
    print("names kernel:", words, "|", count, "vectors")

if __name__ == "__main__":
    main(sys.argv[1])
