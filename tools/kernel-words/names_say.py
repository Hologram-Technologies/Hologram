"""Writes the names kernel's `say` word (HK-1022): every line the names page shows for an outcome, by its key.
The page (hosts/web/names-page.mjs) holds no text of its own for these: it asks `say <key>` and places the answer.

LINES below is the source. This renders it into model/network/names/app/src/HolospaceSay.lex.tex (the text) and
HolospaceSayProofs.lex.tex (one theorem a line: that line is text, never empty), and lists the word in
hosts/web/test/specs/say.json the way a hand-written word is listed, for names_kernel.py to route.

Why one theorem a line and not one for all: prism-code 0.11.14 proves `byteLength (sayText 7) =? 0 = false` for a
stated line by evaluation, and finds no proof of the same over `index : Nat` (kernel-lexlean-needs.md, 2026-12-07;
the shape is the LexLean session's advice). That a key leads to its own line is held by the acceptance vectors, one
a line, replayed by prism-code build and verify: it is tested, not proved, since it reaches equality of Bytes.
Usage: names_say.py <repo>"""
import json, pathlib, sys

LINES = [
 ("status-network", "Bound"),
 ("status-store", "Bound before: answered from this device"),
 ("status-refused", "Refused"),
 ("reason-fixed", "recomputed on this device: the bytes were hashed here, and the names kernel's bind word answered fixed."),
 ("reason-movable", "recomputed on this device: the bytes were hashed here, and the names kernel's bind word answered movable."),
 ("reason-label", "Already a label: the store holds these bytes and hashed them again on the way out."),
 ("warning-movable", "This name can change: it carries no digest, so it is bound as movable, to the bytes it led to at that time."),
 ("kept-nothing", "Nothing was kept and no binding was made."),
 ("ready-ready", "Ready to use"),
 ("ready-stale", "Stale: fetch it again before use"),
 ("ready-unauthentic", "Not authentic: the bytes are not what the binding names"),
 ("ready-unauthorized", "Not authorized: no grant, or the binding was revoked"),
 ("authentic-recomputed", "authentic (hashed again here)"),
 ("authentic-differs", "not authentic (the bytes differ)"),
 ("authentic-unchecked", "not checked"),
 ("current-fixed", "current (the name carries a digest)"),
 ("current-fresh", "current (fetched lately)"),
 ("current-stale", "not current (fetched over a day ago)"),
 ("current-unknown", "not current (no time stated)"),
 ("authorized-granted", "authorized (you asked)"),
 ("authorized-ungranted", "not authorized"),
 ("authorized-revoked", "revoked"),
 ("refused-form", "This is not a name the names kernel reads"),
 ("refused-host", "The name is on a host this page does not admit, and the host was not asked"),
 ("refused-mismatch", "The bytes are not the digest the name carries"),
 ("refused-absent", "No label was computed on this device for these bytes"),
 ("refused-integrity", "The name should carry a digest, and none was checked"),
 ("refused-ask", "Nobody granted this binding"),
 ("from-store", "this device's store"),
 ("from-network", "the network"),
]
UNKNOWN = "invalid"
MOD, HK = "HolospaceSay", "HK-1022"
STATEMENT = ("Every line the names page shows for an outcome is a line of this model and is never empty: the page places the "
             "text it is given for a key and writes none of its own, and a key the model does not have is answered invalid.")

hexb = lambda text: "0x" + text.encode("utf-8").hex()
HEAD = "\\begin{lexlean}{%s}\n\\useglossary{lexlean.std.bool@1.2.0}\n\\useglossary{lexlean.std.nat@1.2.0}\n\\useglossary{prism.arch@1.0.0}\n\\importmodule{Foundation.Bytes}\n%s\\title{Text application model}\n\\begin{semanticmodule}\n"
FOOT = "\\end{semanticmodule}\n\\end{lexlean}\n"

def theorem(i): return f"sayLine{i:02d}IsTextHolds"

def model():
    index, text = "0", hexb(UNKNOWN)
    for i, (key, line) in reversed(list(enumerate(LINES, 1))):
        index = f"(if (prim equal key {hexb(key)} : Bool) then {i} else {index})"
        text = f"(if (index =? {i}) then {hexb(line)} else {text})"
    return (HEAD % (MOD, "")
            + f"definition{{name: sayLines, parameters: [], result: Nat, body: {len(LINES)}}}\n\n"
            + f"definition{{\n  name: sayIndex,\n  parameters: [key : Bytes],\n  result: Nat,\n  body: {index}\n}}\n\n"
            + f"definition{{\n  name: sayText,\n  parameters: [index : Nat],\n  result: Bytes,\n  body: {text}\n}}\n\n"
            + "definition{\n  name: sayDispatch,\n  parameters: [value : Bytes],\n  result: Bytes,\n  body: (sayText (sayIndex value)),\n  axioms: [Quot.sound, propext]\n}\n"
            + FOOT)

def proofs():
    body = "\n".join(
        f"theorem{{\n  name: {theorem(i)},\n  parameters: [],\n  statement: (((Foundation.Bytes::byteLength ({MOD}::sayText {i})) =? 0) = false),\n  proof: decide{{}},\n  axioms: [Quot.sound, propext]\n}}\n"
        for i in range(1, len(LINES) + 1))
    return HEAD % (MOD + "Proofs", "\\importmodule{%s}\n" % MOD) + body + FOOT

def spec():
    return {
        "schema": "holospace/kernel-machine/1", "name": "holospace-say", "word": "say",
        "title": f"The lines the names page shows, by their keys ({HK})", "module": MOD,
        "written": "by tools/kernel-words/names_say.py from its LINES table: that file is the source of model/network/names/app/src/HolospaceSay.lex.tex and its proofs",
        "purpose": "answer a key with the line the names page shows for it, so the page places text and writes none",
        "statement": STATEMENT,
        "answers": {"<the line>": "the text for a key this model has", UNKNOWN: "the key is not one of this model's"},
        "theorems": [theorem(i) for i in range(1, len(LINES) + 1)],
        "vectors": [{"request": key, "response": line} for key, line in LINES] + [{"request": "no-such-line", "response": UNKNOWN}],
    }

if __name__ == "__main__":
    repo = pathlib.Path(sys.argv[1])
    assert len({k for k, _ in LINES}) == len(LINES) and all(line and line != UNKNOWN for _, line in LINES)
    src = repo / "model" / "network" / "names" / "app" / "src"
    (src / f"{MOD}.lex.tex").write_bytes(model().encode("utf-8"))
    (src / f"{MOD}Proofs.lex.tex").write_bytes(proofs().encode("utf-8"))
    with open(repo / "hosts" / "web" / "test" / "specs" / "say.json", "w", encoding="utf-8", newline="\n") as f:
        json.dump(spec(), f, ensure_ascii=False, indent=1)
    print("say", len(LINES), "lines")
