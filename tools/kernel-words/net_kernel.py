"""Assembles the net kernel (net/) from its words' rule tables: renders each word with kgen.py, writes the router
HolospaceNet.lex.tex (route, dispatch, the application record with each word's covering acceptance vectors), the
modules in app/lexlean.toml, one row per word in model/ids.toml and its scenario in features/suites/holospace.feature.
Idempotent: run it again after a spec changes, then `npx prism-code@<the pinned version> build` in net/. A dev aid
trusted only for reproducing, byte for byte, what Lean's kernel then proves.
Usage: net_kernel.py <repo>"""
import json, pathlib, re, sys
from kgen import K, hexb
from cover_word import covering

WORDS = ["peer", "carry", "serve", "flow", "reach", "engine", "visit"]
PREFIX = "PrismHolospaceNetKernel"
INVALID = "0x696e76616c6964"
TITLE = "Holospace net kernel"
DESC = ("decide what crosses between two tabs of a holospace: whether a session with another tab is opened, by which path a "
        "frame travels (direct, through a relay labelled relayed, or nowhere), what a request over a session is given, "
        "whether an arriving frame of a self-verifying stream is used, where a connection from a guest or a container goes, and which engine runs the Linux machine, which form of it a device is given and what a visit opens on, one request and one answer each. The other kernels "
        "decide the rest.")

def router(ks):
    route = INVALID
    for k in reversed(ks):
        route = f"(if (prim equal word {hexb(k.p)} : Bool) then ({k.mod}::{k.p}Dispatch rest) else {route})"
    first = ks[0]
    vec = []
    for k in ks:
        own = covering(k)
        # R5: every registered refusal answers at least one vector with exactly its text.
        for f in k.s.get("failures", []):
            assert any(a == f["answer"] for _, a in own), f"{k.p}: no vector is answered {f['answer']!r}"
        vec += own
    assert len(vec) < 1024, f"{len(vec)} vectors nest deeper than LexLean reads"
    items = "".join(f"(cons (record Foundation.View.Text.V1.Model::AcceptanceVector {{request := 0x{q.encode().hex()}, response := {hexb(a)}}}) " for q, a in vec)
    vectors = items + "(nil Foundation.View.Text.V1.Model::AcceptanceVector)" + ")" * len(vec)
    imports = "".join(f"\\importmodule{{{k.mod}}}\n" for k in ks)
    L = "(Foundation.Bytes::byteLength value)"
    return (
        "\\begin{lexlean}{HolospaceNet}\n\\useglossary{lexlean.std.bool@1.2.0}\n\\useglossary{lexlean.std.nat@1.2.0}\n"
        "\\useglossary{prism.arch@1.0.0}\n\\importmodule{Foundation.Bytes}\n\\importmodule{Foundation.View.Text.V1.Model}\n"
        f"{imports}\\title{{Text application model}}\n\\begin{{semanticmodule}}\n"
        f"definition{{\n  name: route,\n  parameters: [word : Bytes, rest : Bytes],\n  result: Bytes,\n  body: {route},\n  axioms: [Quot.sound, propext]\n}}\n\n"
        f"definition{{\n  name: dispatch,\n  parameters: [value : Bytes],\n  result: Bytes,\n  body: (if (112 <? {L}) then {INVALID} else "
        f"(let e : Nat := ({first.mod}::{first.p}FieldEnd value 0 {L}); (if (e <? {L}) then (route ({first.mod}::{first.p}SliceOf value 0 e) "
        f"({first.mod}::{first.p}SliceOf value (e + 1) (prim subtract (prim subtract {L} e : Nat) 1 : Nat))) else {INVALID}))),\n"
        "  axioms: [Quot.sound, propext]\n}\n\n"
        "definition{\n  name: application,\n  parameters: [],\n  result: Foundation.View.Text.V1.Model::TextApplication,\n"
        "  body: (record Foundation.View.Text.V1.Model::TextApplication {profile := \"prismpm/text-application/1\", "
        f"name := \"{TITLE}\", cargoName := \"prism-holospace-net-kernel\", cargoVersion := \"0.1.0\", "
        f"cargoDescription := \"{DESC}\", cargoRepository := \"https://github.com/Hologram-Technologies/holospace\", "
        "cargoHomepage := \"https://github.com/Hologram-Technologies/holospace\", "
        f"libraryRoots := (cons \"{PREFIX}.HolospaceNet.dispatch\" (nil String)), acceptanceVectors := {vectors}, "
        f"entryRoot := \"{PREFIX}.HolospaceNet.dispatch\", coreContract := \"hologram:guest/core-wasm@1\", "
        "requestMaximum := (112 : UInt32), responseMaximum := (64 : UInt32), guestAllocationMaximum := (512 : UInt32), "
        "capabilitiesEmpty := true, fatArchive := true, primaryLayer := (0 : UInt8), viewLayer := (1 : UInt8), "
        f"view := (record Foundation.View.Text.V1.Model::TextView {{title := \"{TITLE}\", heading := \"{TITLE}\", "
        "inputLabel := \"Request: kernel word, then its fields\", submitLabel := \"Decide\", outputLabel := \"Answer\", "
        "inputError := \"Invalid request\", responseError := \"Invalid response\"})})\n}\n"
        "\\end{semanticmodule}\n\\end{lexlean}\n"), ", ".join(k.p for k in ks), len(vec)

def main(repo):
    repo = pathlib.Path(repo)
    net = repo / "net"
    src = net / "app" / "src"
    ks = []
    for w in WORDS:
        spec = json.loads((repo / "shell" / "test" / "specs" / f"{w}.json").read_text(encoding="utf-8"))
        k = K(spec); k.statement = spec["statement"]; k.hk = spec["title"].split("(")[-1].rstrip(")")
        (src / f"{k.mod}.lex.tex").write_bytes(k.model().encode("utf-8"))
        (src / f"{k.mod}Proofs.lex.tex").write_bytes(k.proofs().encode("utf-8"))
        ks.append(k)
    text, words, count = router(ks)
    (src / "HolospaceNet.lex.tex").write_bytes(text.encode("utf-8"))

    p = net / "app" / "lexlean.toml"
    s = p.read_text(encoding="utf-8")
    entries = sorted([f'"src/{k.mod}.lex.tex"' for k in ks] + [f'"src/{k.mod}Proofs.lex.tex"' for k in ks] + ['"src/HolospaceNet.lex.tex"'])
    s = re.sub(r"entrypoints = \[.*?\]", "entrypoints = [" + ", ".join(entries) + "]", s)
    s = re.sub(r'^name = ".*"$', 'name = "prism-holospace-net-kernel"', s, flags=re.M)
    s = re.sub(r'^module_prefix = ".*"$', f'module_prefix = "{PREFIX}"', s, flags=re.M)
    p.write_bytes(s.encode("utf-8"))
    p = net / "app" / "prismpm.toml"
    p.write_bytes(re.sub(r'^project = ".*"$', f'project = "{PREFIX}"', p.read_text(encoding="utf-8"), flags=re.M).encode("utf-8"))
    p = net / "prism.toml"
    s = p.read_text(encoding="utf-8")
    s = re.sub(r'^name = ".*"$', 'name = "holospace-net-kernel"', s, count=1, flags=re.M)
    s = re.sub(r'^description = ".*"$', 'description = "The Holospace net kernel: the decisions about what crosses between two tabs (sessions, paths, answers, the frames of a stream) and about the Linux machine a visit gets (its engine, its form, whether it runs), loaded when first asked."', s, count=1, flags=re.M)
    p.write_bytes(s.encode("utf-8"))
    for name in ["index.html", "app.js"]:
        p = net / "app" / "view" / name
        p.write_bytes(p.read_text(encoding="utf-8").replace("Holospace runtime kernel", TITLE).encode("utf-8"))

    p = net / "model" / "ids.toml"
    s = p.read_text(encoding="utf-8")
    s = s[: s.index("[[id]]")] if "[[id]]" in s else s.rstrip("\n") + "\n\n"
    rows = []
    for k in ks:
        n = len(k.s["properties"])
        names = ", ".join(f'"{k.mod}Proofs.{k.p}Inv{i:03d}Holds"' for i in range(1, n + 1))
        rows.append(f'[[id]]\nid = "{k.hk}"\nlevel = "build"\nsuite = "holospace"\nstatement = "{k.statement}"\ntheorems = [{names}]\n')
        for f in k.s.get("failures", []):
            rows.append(f'[[id]]\nid = "{f["id"]}"\nlevel = "build"\nsuite = "holospace"\nstatement = "{f["statement"]}"\ntheorems = [{names}]\nfailure = "{f["answer"]}"\nnegative = "{k.hk}"\n')
    p.write_bytes((s + "\n".join(rows)).encode("utf-8"))

    feat = ("Feature: holospace\n\n"
            "  The Prism application in app/ of this folder: the Holospace net kernel, loaded only when a holospace first\n"
            "  asks one of its words. One request is a kernel word followed by that kernel's fields, and one LexLean module decides\n"
            "  each word. Each claim is every theorem of one module, named in model/ids.toml. The Holospace kernel, the work\n"
            "  kernel, the runtime kernel and the agent kernel decide the rest; this kernel answers their words invalid.\n")
    for k in ks:
        n = len(k.s["properties"])
        feat += (f"\n  @{k.hk} @build\n  Scenario: {k.statement}\n    Given the model in app/src/{k.mod}Proofs.lex.tex\n"
                 f"    When prism-code check proves its {n} theorems with Lean's kernel\n"
                 "    Then model/ids.toml names each of them for this claim, and none is unproved\n"
                 f"    And requests that begin with {k.p} are answered by the net kernel, by {k.mod}\n")
        for f in k.s.get("failures", []):
            feat += (f"\n  @{f['id']} @build @rejects\n  Scenario: {f['statement']}\n    Given the model in app/src/{k.mod}.lex.tex\n"
                     f"    When a {k.p} request meets the rule that answers {f['answer']}\n    Then the answer is exactly: {f['answer']}\n"
                     "    And prism-code build replays an acceptance vector answered with that text\n")
    (net / "features" / "suites" / "holospace.feature").write_bytes(feat.encode("utf-8"))
    print("net kernel:", words, "|", count, "vectors")

if __name__ == "__main__":
    main(sys.argv[1])
