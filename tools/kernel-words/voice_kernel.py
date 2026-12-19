"""Assembles the voice kernel (model/foundation/voice/, made by npx prism-code init) from its words' rule tables: renders each word with kgen.py, writes the router
HolospaceVoiceKernel.lex.tex (route, dispatch, the application record with each word's covering acceptance vectors), the
modules in app/lexlean.toml, one row per word in model/ids.toml and its scenario in features/suites/holospace.feature.
Idempotent: run it again after a spec changes, then `npx prism-code@<the pinned version> build` in model/foundation/voice/. A dev aid trusted only
for reproducing, byte for byte, what Lean's kernel then proves (check.py --kernel voice).
Usage: voice_kernel.py <repo>"""
import json, pathlib, re, sys
from kgen import K, hexb
from cover_word import covering

WORDS = ["voice", "turn", "relay", "place", "hear", "speak", "end", "manner", "tongue", "utter"]
PREFIX = "PrismHolospaceVoiceKernel"
# The gap table's rows (docs/SPEECH-TO-SPEECH.md section 5) at the level each has: open, measured and reported, never
# asserted. Each names the tests that measure it (hosts/web/test/) and, where there is one, the number, with its engine.
# What a word of this kernel proves is its own build row; a row here says only what was run and seen.
# The voice loop's measured rows (docs/SPEECH-TO-SPEECH.md), open, measured and reported, never asserted.
OPEN = []
INVALID = "0x696e76616c6964"

def router(ks):
    route = INVALID
    for k in reversed(ks):
        route = f"(if (prim equal word {hexb(k.p)} : Bool) then ({k.mod}::{k.p}Dispatch rest) else {route})"
    first = ks[0]
    vec = []
    for k in ks: vec += covering(k)
    assert len(vec) < 1024, f"{len(vec)} vectors nest deeper than LexLean reads"
    items = "".join(f"(cons (record Foundation.View.Text.V1.Model::AcceptanceVector {{request := 0x{q.encode().hex()}, response := {hexb(a)}}}) " for q, a in vec)
    vectors = items + "(nil Foundation.View.Text.V1.Model::AcceptanceVector)" + ")" * len(vec)
    imports = "".join(f"\\importmodule{{{k.mod}}}\n" for k in ks)
    words = ", ".join(k.p for k in ks)
    desc = ("decide what the voice loop of a holospace may do and where it goes next: whether the microphone opens, whether "
            "speech is transcribed or spoken in the tab or by a remote engine, whether a recording is kept, and the loop's next "
            "state after each event, so the assistant never speaks over the person. The other kernels decide the rest.")
    L = "(Foundation.Bytes::byteLength value)"
    return (
        "\\begin{lexlean}{HolospaceVoiceKernel}\n\\useglossary{lexlean.std.bool@1.2.0}\n\\useglossary{lexlean.std.nat@1.2.0}\n"
        "\\useglossary{prism.arch@1.0.0}\n\\importmodule{Foundation.Bytes}\n\\importmodule{Foundation.View.Text.V1.Model}\n"
        f"{imports}\\title{{Text application model}}\n\\begin{{semanticmodule}}\n"
        f"definition{{\n  name: route,\n  parameters: [word : Bytes, rest : Bytes],\n  result: Bytes,\n  body: {route},\n  axioms: [Quot.sound, propext]\n}}\n\n"
        f"definition{{\n  name: dispatch,\n  parameters: [value : Bytes],\n  result: Bytes,\n  body: (if (112 <? {L}) then {INVALID} else "
        f"(let e : Nat := ({first.mod}::{first.p}FieldEnd value 0 {L}); (if (e <? {L}) then (route ({first.mod}::{first.p}SliceOf value 0 e) "
        f"({first.mod}::{first.p}SliceOf value (e + 1) (prim subtract (prim subtract {L} e : Nat) 1 : Nat))) else {INVALID}))),\n"
        "  axioms: [Quot.sound, propext]\n}\n\n"
        "definition{\n  name: application,\n  parameters: [],\n  result: Foundation.View.Text.V1.Model::TextApplication,\n"
        "  body: (record Foundation.View.Text.V1.Model::TextApplication {profile := \"prismpm/text-application/1\", "
        "name := \"Holospace voice kernel\", cargoName := \"prism-holospace-voice-kernel\", cargoVersion := \"0.1.0\", "
        f"cargoDescription := \"{desc}\", cargoRepository := \"https://github.com/Hologram-Technologies/holospace\", "
        "cargoHomepage := \"https://github.com/Hologram-Technologies/holospace\", "
        f"libraryRoots := (cons \"{PREFIX}.HolospaceVoiceKernel.dispatch\" (nil String)), acceptanceVectors := {vectors}, "
        f"entryRoot := \"{PREFIX}.HolospaceVoiceKernel.dispatch\", coreContract := \"hologram:guest/core-wasm@1\", "
        "requestMaximum := (112 : UInt32), responseMaximum := (64 : UInt32), guestAllocationMaximum := (512 : UInt32), "
        "capabilitiesEmpty := true, fatArchive := true, primaryLayer := (0 : UInt8), viewLayer := (1 : UInt8), "
        "view := (record Foundation.View.Text.V1.Model::TextView {title := \"Holospace voice kernel\", heading := \"Holospace voice kernel\", "
        "inputLabel := \"Request: kernel word, then its fields\", submitLabel := \"Decide\", outputLabel := \"Answer\", "
        "inputError := \"Invalid request\", responseError := \"Invalid response\"})})\n}\n"
        "\\end{semanticmodule}\n\\end{lexlean}\n"), words


def main(repo):
    repo = pathlib.Path(repo)
    agent = repo / "voice"
    src = agent / "app" / "src"
    ks = []
    for w in WORDS:
        spec = json.loads((repo / "shell" / "test" / "specs" / f"{w}.json").read_text(encoding="utf-8"))
        k = K(spec); k.statement = spec["statement"]; k.hk = spec["title"].split("(")[-1].rstrip(")")
        (src / f"{k.mod}.lex.tex").write_bytes(k.model().encode("utf-8"))
        (src / f"{k.mod}Proofs.lex.tex").write_bytes(k.proofs().encode("utf-8"))
        ks.append(k)
    text, words = router(ks)
    (src / "HolospaceVoiceKernel.lex.tex").write_bytes(text.encode("utf-8"))
    old = src / "App.lex.tex"
    if old.exists(): old.unlink()

    p = agent / "app" / "lexlean.toml"
    s = p.read_text(encoding="utf-8")
    entries = sorted([f'"src/{k.mod}.lex.tex"' for k in ks] + [f'"src/{k.mod}Proofs.lex.tex"' for k in ks] + ['"src/HolospaceVoiceKernel.lex.tex"'])
    s = re.sub(r"entrypoints = \[.*?\]", "entrypoints = [" + ", ".join(entries) + "]", s)
    s = re.sub(r'^name = ".*"$', 'name = "prism-holospace-voice-kernel"', s, flags=re.M)
    s = re.sub(r'^module_prefix = ".*"$', f'module_prefix = "{PREFIX}"', s, flags=re.M)
    p.write_bytes(s.encode("utf-8"))
    p = agent / "app" / "prismpm.toml"
    p.write_bytes(re.sub(r'^project = ".*"$', f'project = "{PREFIX}"', p.read_text(encoding="utf-8"), flags=re.M).encode("utf-8"))
    p = agent / "prism.toml"
    s = p.read_text(encoding="utf-8")
    s = re.sub(r'^name = ".*"$', 'name = "holospace-voice-kernel"', s, count=1, flags=re.M)
    s = re.sub(r'^description = ".*"$', 'description = "The Holospace voice kernel: what the voice loop may do (microphone, transcription, speech, recordings) and its turn-taking, loaded when the person first presses the microphone."', s, count=1, flags=re.M)
    p.write_bytes(s.encode("utf-8"))

    p = agent / "model" / "ids.toml"
    s = p.read_text(encoding="utf-8")
    s = s[: s.index("[[id]]")] if "[[id]]" in s else s.rstrip("\n") + "\n\n"
    rows = []
    for k in ks:
        n = len(k.s["properties"])
        names = ", ".join(f'"{k.mod}Proofs.{k.p}Inv{i:03d}Holds"' for i in range(1, n + 1))
        rows.append(f'[[id]]\nid = "{k.hk}"\nlevel = "build"\nsuite = "holospace"\nstatement = "{k.statement}"\ntheorems = [{names}]\n')
    for oid, statement, tests in OPEN:
        rows.append(f'[[id]]\nid = "{oid}"\nlevel = "open"\nsuite = "holospace"\nstatement = "{statement}"\n')
    p.write_bytes((s + "\n".join(rows)).encode("utf-8"))

    feat = ("Feature: holospace\n\n"
            "  The Prism application in app/ of this folder: the Holospace voice kernel, loaded only when a holospace first\n"
            "  asks one of its words. One request is a kernel word followed by that kernel's fields, and one LexLean module decides\n"
            "  each word. Each claim is every theorem of one module, named in model/ids.toml. The Holospace kernel, the work\n"
            "  kernel and the runtime kernel decide the rest; this kernel answers their words invalid.\n")
    for k in ks:
        n = len(k.s["properties"])
        feat += (f"\n  @{k.hk} @build\n  Scenario: {k.statement}\n    Given the model in app/src/{k.mod}Proofs.lex.tex\n"
                 f"    When prism-code check proves its {n} theorems with Lean's kernel\n"
                 "    Then model/ids.toml names each of them for this claim, and none is unproved\n"
                 f"    And requests that begin with {k.p} are answered by the voice kernel, by {k.mod}\n")
    for oid, statement, tests in OPEN:
        feat += (f"\n  @{oid} @open\n  Scenario: {statement}\n    Given the Holospace shell's tests {tests}\n"
                 "    When they are run in the engines they name\n"
                 "    Then what they measure is reported in docs/SPEECH-TO-SPEECH.md, and nothing more is asserted\n")
    (agent / "features" / "suites" / "holospace.feature").write_bytes(feat.encode("utf-8"))
    print("voice kernel:", words)

if __name__ == "__main__":
    main(sys.argv[1])
