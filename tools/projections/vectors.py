"""The differential gate's cases: every request of every projected word, from its rule table.

The seven app words (HK-984 to HK-990) are projected by LexLean to Rust (docs/prompts/TAURI-GPUI-PROMPT.md 6.3): each
judge to rust-core and rust-std, each dispatch to rust-std. The gate holds three answers equal on every request:

  the rule table (kgen.K.judge, the spec the model was rendered from),
  the certified crates (hosts/desktop/projections, run by `cargo test`),
  the pinned runtime kernel's WebAssembly guest (tools/projections/guest.mjs).

A case is a word, its labels as the model's codes (each value's index in its field, as kgen renders the constants), the
request line the guest and the dispatch take, and the answer as the reason's code and its name. The request space of
each word is small, so every combination is a case: the gate is exhaustive, not sampled.

Usage: vectors.py <repo> <out.json>
"""
import itertools, json, pathlib, sys

here = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(here.parent / "kernel-words"))
from kgen import K  # noqa: E402

WORDS = ["appwindow", "appdialog", "appfile", "appfetch", "appexternal", "appipc", "appapi"]


def cases(repo):
    out = []
    for word in WORDS:
        spec = json.loads((pathlib.Path(repo) / "hosts" / "web" / "test" / "specs" / f"{word}.json").read_text(encoding="utf-8"))
        k, reasons = K(spec), spec["reasons"]["codes"]
        fields = [f["name"] for f in k.fields]
        for combo in itertools.product(*[f["values"] for f in k.fields]):
            answer = k.judge(dict(zip(fields, combo)))
            out.append({
                "word": word,
                "labels": [f["values"].index(v) for f, v in zip(k.fields, combo)],
                "line": " ".join(combo),
                "answer": reasons.index(answer),
                "reason": answer,
            })
        # Lines no request is: empty, a value no field has, and one byte past the 112 the dispatch reads. Each is
        # answered `invalid` by the dispatch and has no labels, so the judge is not asked.
        first = " ".join(f["values"][0] for f in k.fields)
        for line in ["", "unknown " * len(fields), first + " " + "x" * (113 - len(first) - 1)]:
            out.append({"word": word, "labels": None, "line": line.strip() if line.strip() else line, "answer": None, "reason": "invalid"})
    return out


if __name__ == "__main__":
    repo, target = sys.argv[1], sys.argv[2]
    got = cases(repo)
    pathlib.Path(target).write_text(json.dumps({"schema": "holospace/projection-cases/1", "words": WORDS, "cases": got}, indent=1) + "\n", encoding="utf-8", newline="\n")
    # The same cases as lines the Rust gate reads with no dependency: word|labels|line|reason (labels "-" for none).
    lines = [f"{c['word']}|{','.join(map(str, c['labels'])) if c['labels'] is not None else '-'}|{c['line']}|{c['reason']}" for c in got]
    pathlib.Path(target).with_suffix(".txt").write_text("\n".join(lines) + "\n", encoding="utf-8", newline="\n")
    print(f"{len(got)} cases over {len(WORDS)} words")
