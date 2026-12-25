"""A word's acceptance vectors in HolospaceRuntime.lex.tex as a covering set: for each rule, the first request (in field
order) whose first matching rule it is; every example in the spec; and four malformed requests. The kernel's theorems
cover every request, and the shell's tests hold the built kernel to the spec on every combination, so the vectors need
only reach every rule. A list of vectors nests one level per vector, and LexLean reads at most 1024 levels, so a full
table per word no longer fits. Usage: cover_word.py <repo> <word> (replaces that word's vectors in place)."""
import itertools, json, re, sys
from kgen import K, hexb

ITEM = re.compile(r"\(cons \(record Foundation\.View\.Text\.V1\.Model::AcceptanceVector \{request := 0x([0-9a-f]*), response := 0x[0-9a-f]*\}\) ")
NIL = "(nil Foundation.View.Text.V1.Model::AcceptanceVector)"

def covering(k):
    names = [f["name"] for f in k.fields]
    def first_rule(values):
        for i, r in enumerate(k.s["rules"]):
            if all(values[w["field"]] == w["value"] for w in r["when"]): return i
        return None
    chosen, seen = [], set()
    # A word whose spec asks for "vectors": "all" carries every request of its domain, so the dispatch that runs is
    # replayed against the judge that is proved on the whole domain, not only on one request per rule.
    every = k.s.get("vectors") == "all"
    for combo in itertools.product(*[f["values"] for f in k.fields]):
        rule = first_rule(dict(zip(names, combo)))
        if rule not in seen or every:
            seen.add(rule); chosen.append(" ".join(combo))
    missing = [i + 1 for i in range(len(k.s["rules"])) if i not in seen]
    assert not missing, f"no request reaches these rules first: {missing}"
    for example in k.s.get("examples", []):
        assert k.judge(dict(zip(names, example["request"].split(" ")))) == example["response"], example
        if example["request"] not in chosen: chosen.append(example["request"])
    vec = [(f"{k.p} {q}", k.judge(dict(zip(names, q.split(" "))))) for q in chosen]
    first = [f["values"][0] for f in k.fields]
    vec += [(f"{k.p} " + " ".join(first[:-1]), "invalid"), (f"{k.p} " + " ".join(first + first[:1]), "invalid"), (f"{k.p} maybe " + " ".join(first[1:]), "invalid"), (k.p, "invalid")]
    assert max(len(q) for q, _ in vec) <= 112
    # A spec may list further malformed requests under "refusals" (the text after the word), each answered invalid. One
    # may be longer than the reader's bound: that it is refused is what it shows, so these are added after the check above.
    vec += [(f"{k.p} {q}", "invalid") for q in k.s.get("refusals", [])]
    return vec

def replace_vectors(s, k, vec):
    head = "acceptanceVectors := "
    i = s.index(head) + len(head); j = s.index(", entryRoot", i)
    region = s[i:j]
    prefix = (k.p + " ").encode().hex()
    kept, at = [], 0
    for m in ITEM.finditer(region):
        if not (m.group(1).startswith(prefix) or m.group(1) == k.p.encode().hex()): kept.append(m.group(0))
        at = m.end()
    tail = region[at:]
    assert tail.startswith(NIL) and set(tail[len(NIL):]) <= {")"}, tail[:80]
    items = [f"(cons (record Foundation.View.Text.V1.Model::AcceptanceVector {{request := 0x{q.encode().hex()}, response := {hexb(a)}}}) " for q, a in vec] + kept
    assert len(items) < 1024, f"{len(items)} vectors nest deeper than LexLean reads"
    return s[:i] + "".join(items) + NIL + ")" * len(items) + s[j:]

if __name__ == "__main__":
    repo, word = sys.argv[1:3]
    k = K(json.load(open(f"{repo}/hosts/web/test/specs/{word}.json", encoding="utf-8")))
    p = f"{repo}/model/compute/runtime/app/src/HolospaceRuntime.lex.tex"
    s = open(p, encoding="utf-8").read()
    t = replace_vectors(s, k, covering(k))
    open(p, "w", encoding="utf-8", newline="\n").write(t)
    print(f"{k.p}: covered; the router is {'unchanged' if s == t else 'changed'}")
