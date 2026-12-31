"""Assembles the fleet kernel (fleet/, made by npx prism-code@latest init) from its words' rule tables: renders each word with kgen.py, writes the router
HolospaceFleet.lex.tex (route, dispatch, the application record with each word's covering acceptance vectors), the
modules in app/lexlean.toml, one row per word in model/ids.toml and its scenario in features/suites/holospace.feature.
Idempotent: run it again after a spec changes, then `npx prism-code@<the pinned version> build` in fleet/. A dev aid
trusted only for reproducing, byte for byte, what Lean's kernel then proves.
Usage: fleet_kernel.py <repo>"""
import json, pathlib, re, sys, types
from kgen import K, hexb
from cover_word import covering

WORDS = ["profile", "outbound", "quota", "pull", "workload", "share", "join", "scale", "sleep", "size", "attach", "cores", "container", "machine"]
# Words written in LexLean by hand: their modules in app/src are the source, never rendered; here are their claim and examples.
HAND = [{"p": "machine", "mod": "HolospaceMachine", "hk": "HK-1069", "statement": "What a machine is given is read from the device's own numbers: over 2 GiB only up to a quarter of the device's memory, over 2 processors only as many as the device has, over 4 only where the engine is measured to hold them, at least 2 GiB and 2 processors for a machine a person uses, never more memory for being short of it, and what was not read is taken as nothing.", "s": {"properties": ["size", "least", "short", "device", "two", "engine"]}, "vectors": [["machine 16 8 desktop false whp", "medium 4096 4"], ["machine 32 24 desktop false whp", "large 8192 12"], ["machine 32 23 desktop false whp", "large 8192 8"], ["machine 32 24 desktop false kvm", "large 8192 4"], ["machine 32 24 desktop true whp", "small 2048 12"], ["machine 31 16 both false whp", "medium 4096 8"], ["machine 15 16 desktop false whp", "small 2048 2"], ["machine 16 2 desktop false whp", "small 2048 2"], ["machine 16 7 desktop false whp", "medium 4096 2"], ["machine NaN NaN desktop false four", "small 2048 2"], ["machine 7 8 node false whp", "tiny 1024 1"], ["machine 8 8 node false whp", "small 2048 2"], ["machine 32 24 node true whp", "tiny 1024 2"], ["machine 1234567890 8 desktop false whp", "small 2048 2"], ["machine 16 8 sofa false whp", "invalid"], ["machine 16 8 desktop false", "invalid"], ["machine 16 8 desktop false whp more", "invalid"], ["machine ", "invalid"]]}]
PREFIX = "PrismHolospaceFleetKernel"
INVALID = "0x696e76616c6964"
TITLE = "Holospace fleet kernel"
DESC = ("decide what a holospace's machines and clusters may do: whether a machine of a requested type is admitted, where a "
        "machine's guest may connect, whether one more machine fits, where a container image is fetched from, whether a container is admitted, and "
        "whether a workload leaves for another holder, whether a machine joins a cluster, whether a pool of nodes grows or shrinks, whether a machine's running state is kept, what size a machine is given on this device, and whether a volume is given to a machine, one "
        "request and one answer each. The other kernels decide the rest.")

def router(ks):
    route = INVALID
    for k in reversed(ks):
        route = f"(if (prim equal word {hexb(k.p)} : Bool) then ({k.mod}::{k.p}Dispatch rest) else {route})"
    vec = [v for k in ks for v in k.vectors]
    assert len(vec) < 1024, f"{len(vec)} vectors nest deeper than LexLean reads"
    items = "".join(f"(cons (record Foundation.View.Text.V1.Model::AcceptanceVector {{request := 0x{q.encode().hex()}, response := {hexb(a)}}}) " for q, a in vec)
    vectors = items + "(nil Foundation.View.Text.V1.Model::AcceptanceVector)" + ")" * len(vec)
    imports = "".join(f"\\importmodule{{{k.mod}}}\n" for k in ks)
    L = "(Foundation.Bytes::byteLength value)"
    return (
        "\\begin{lexlean}{HolospaceFleet}\n\\useglossary{lexlean.std.bool@1.2.0}\n\\useglossary{lexlean.std.nat@1.2.0}\n"
        "\\useglossary{prism.arch@1.0.0}\n\\importmodule{Foundation.Bytes}\n\\importmodule{Foundation.View.Text.V1.Model}\n"
        f"{imports}\\title{{Text application model}}\n\\begin{{semanticmodule}}\n"
        f"definition{{\n  name: route,\n  parameters: [word : Bytes, rest : Bytes],\n  result: Bytes,\n  body: {route},\n  axioms: [Quot.sound, propext]\n}}\n\n"
        f"definition{{\n  name: dispatch,\n  parameters: [value : Bytes],\n  result: Bytes,\n  body: (if (112 <? {L}) then {INVALID} else "
        f"(let e : Nat := ({ks[0].mod}::{ks[0].p}FieldEnd value 0 {L}); (if (e <? {L}) then (route ({ks[0].mod}::{ks[0].p}SliceOf value 0 e) "
        f"({ks[0].mod}::{ks[0].p}SliceOf value (e + 1) (prim subtract (prim subtract {L} e : Nat) 1 : Nat))) else {INVALID}))),\n"
        "  axioms: [Quot.sound, propext]\n}\n\n"
        "definition{\n  name: application,\n  parameters: [],\n  result: Foundation.View.Text.V1.Model::TextApplication,\n"
        "  body: (record Foundation.View.Text.V1.Model::TextApplication {profile := \"prismpm/text-application/1\", "
        f"name := \"{TITLE}\", cargoName := \"prism-holospace-fleet-kernel\", cargoVersion := \"0.1.0\", "
        f"cargoDescription := \"{DESC}\", cargoRepository := \"https://github.com/Hologram-Technologies/holospace\", "
        "cargoHomepage := \"https://github.com/Hologram-Technologies/holospace\", "
        f"libraryRoots := (cons \"{PREFIX}.HolospaceFleet.dispatch\" (nil String)), acceptanceVectors := {vectors}, "
        f"entryRoot := \"{PREFIX}.HolospaceFleet.dispatch\", coreContract := \"hologram:guest/core-wasm@1\", "
        "requestMaximum := (112 : UInt32), responseMaximum := (64 : UInt32), guestAllocationMaximum := (512 : UInt32), "
        "capabilitiesEmpty := true, fatArchive := true, primaryLayer := (0 : UInt8), viewLayer := (1 : UInt8), "
        f"view := (record Foundation.View.Text.V1.Model::TextView {{title := \"{TITLE}\", heading := \"{TITLE}\", "
        "inputLabel := \"Request: kernel word, then its fields\", submitLabel := \"Decide\", outputLabel := \"Answer\", "
        "inputError := \"Invalid request\", responseError := \"Invalid response\"})})\n}\n"
        "\\end{semanticmodule}\n\\end{lexlean}\n"), ", ".join(k.p for k in ks), len(vec)

def main(repo):
    repo = pathlib.Path(repo)
    net = repo / "model" / "network" / "fleet"
    src = net / "app" / "src"
    ks = []
    for w in WORDS[:-len(HAND)]:
        spec = json.loads((repo / "hosts" / "web" / "test" / "specs" / f"{w}.json").read_text(encoding="utf-8"))
        k = K(spec); k.statement = spec["statement"]; k.hk = spec["title"].split("(")[-1].rstrip(")"); k.vectors = covering(k)
        (src / f"{k.mod}.lex.tex").write_bytes(k.model().encode("utf-8"))
        (src / f"{k.mod}Proofs.lex.tex").write_bytes(k.proofs().encode("utf-8"))
        ks.append(k)
    ks += [types.SimpleNamespace(**h) for h in HAND]
    text, words, count = router(ks)
    (src / "HolospaceFleet.lex.tex").write_bytes(text.encode("utf-8"))

    p = net / "app" / "lexlean.toml"
    s = p.read_text(encoding="utf-8")
    entries = sorted([f'"src/{k.mod}.lex.tex"' for k in ks] + [f'"src/{k.mod}Proofs.lex.tex"' for k in ks] + ['"src/HolospaceFleet.lex.tex"'])
    s = re.sub(r"entrypoints = \[.*?\]", "entrypoints = [" + ", ".join(entries) + "]", s)
    s = re.sub(r'^name = ".*"$', 'name = "prism-holospace-fleet-kernel"', s, flags=re.M)
    s = re.sub(r'^module_prefix = ".*"$', f'module_prefix = "{PREFIX}"', s, flags=re.M)
    p.write_bytes(s.encode("utf-8"))
    p = net / "app" / "prismpm.toml"
    p.write_bytes(re.sub(r'^project = ".*"$', f'project = "{PREFIX}"', p.read_text(encoding="utf-8"), flags=re.M).encode("utf-8"))
    p = net / "prism.toml"
    s = p.read_text(encoding="utf-8")
    s = re.sub(r'^name = ".*"$', 'name = "holospace-fleet-kernel"', s, count=1, flags=re.M)
    s = re.sub(r'^description = ".*"$', 'description = "The Holospace fleet kernel: what the machines and clusters of a holospace may do (the bounds of a machine, the connections of its guest, the budget for one more machine, where a container image comes from, what a container may ask of its node, who may hold a workload), loaded when a machine is first asked for."', s, count=1, flags=re.M)
    p.write_bytes(s.encode("utf-8"))
    for name in ["index.html", "app.js"]:
        p = net / "app" / "view" / name
        p.write_bytes(p.read_text(encoding="utf-8").replace("Holospace runtime kernel", TITLE).encode("utf-8"))

    p = net / "model" / "ids.toml"
    s = p.read_text(encoding="utf-8")
    s = s[: s.index("[[id]]")] if "[[id]]" in s else s.rstrip("\n") + "\n\n"
    rows = []
    for k in ks:
        n = len(k.s["properties"]); names = ", ".join(f'"{k.mod}Proofs.{k.p}Inv{i:03d}Holds"' for i in range(1, n + 1))
        rows.append(f'[[id]]\nid = "{k.hk}"\nlevel = "build"\nsuite = "holospace"\nstatement = "{k.statement}"\ntheorems = [{names}]\n')
    p.write_bytes((s + "\n".join(rows)).encode("utf-8"))

    feat = ("Feature: holospace\n\n"
            "  The Prism application in app/ of this folder: the Holospace fleet kernel, loaded only when a holospace first\n"
            "  asks one of its words. One request is a kernel word followed by that kernel's fields, and one LexLean module decides\n"
            "  each word. Each claim is every theorem of one module, named in model/ids.toml. The Holospace kernel, the work\n"
            "  kernel, the runtime kernel and the agent kernel decide the rest; this kernel answers their words invalid.\n")
    for k in ks:
        n = len(k.s["properties"])
        feat += (f"\n  @{k.hk} @build\n  Scenario: {k.statement}\n    Given the model in app/src/{k.mod}Proofs.lex.tex\n"
                 f"    When prism-code check proves its {n} theorems with Lean's kernel\n"
                 "    Then model/ids.toml names each of them for this claim, and none is unproved\n"
                 f"    And requests that begin with {k.p} are answered by the fleet kernel, by {k.mod}\n")
    (net / "features" / "suites" / "holospace.feature").write_bytes(feat.encode("utf-8"))
    print("fleet kernel:", words, "|", count, "vectors")

if __name__ == "__main__":
    main(sys.argv[1])
