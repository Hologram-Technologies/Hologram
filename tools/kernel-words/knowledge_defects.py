"""Usage: knowledge_defects.py tools/kernel-words <out>. Plant one defect per proposed word (drop the rule that keeps it) and confirm the spec checker refuses it."""
import copy, runpy, sys
sys.argv = [sys.argv[0], sys.argv[1], sys.argv[2]]
sys.path.insert(0, sys.argv[1])
import agent_specs as A
real_write = A.write
A.write = lambda repo, d: None  # collect only
runpy.run_path(sys.argv[0].replace("knowledge_defects.py", "knowledge_specs.py"), run_name="__main__")
specs = list(A.SPECS)
DEFECT = {"ingest": "a parser that is not pinned never reads a document",
          "extract": "a private holospace never sends a chunk out to be extracted",
          "ground": "a name that is not in its chunk is not taken",
          "cite": "a citation to a chunk the model was not given is invented"}
for d in specs:
    bad = copy.deepcopy(d)
    bad["rules"] = [r for r in bad["rules"] if r[2] != DEFECT[d["word"]]]
    bad["examples"] = []
    try:
        real_write(sys.argv[2], bad)
        print(d["word"], "DEFECT NOT CAUGHT")
    except AssertionError as e:
        print(d["word"], "defect refused:", DEFECT[d["word"]], "->", e.args[0][1])
