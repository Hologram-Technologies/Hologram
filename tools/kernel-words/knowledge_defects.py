"""Plants one defect in each knowledge word's table (HK-64 to HK-68; its rule dropped) and confirms the spec checker
refuses it before kgen.py renders anything. Lean's kernel refuses the same defects in the rendered models (see
docs/RAG-ANYTHING.md section 5). Usage: knowledge_defects.py <scratch dir>"""
import copy, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import agent_specs as A
DEFECT = {"ingest": "a parser that is not pinned never reads a document",
          "extract": "a private holospace never sends a chunk out to be extracted",
          "ground": "a name that is not in its chunk is not taken",
          "cite": "a citation to a chunk the model was not given is invented",
          "publish": "a private holospace's knowledge leaves only sealed"}
os.makedirs(os.path.join(sys.argv[1], "hosts", "web", "test", "specs"), exist_ok=True)
for d in A.SPECS:
    if d["word"] not in DEFECT: continue
    bad = copy.deepcopy(d)
    bad["rules"] = [r for r in bad["rules"] if r[2] != DEFECT[d["word"]]]
    bad["examples"] = []
    try:
        A.write(sys.argv[1], bad); print(d["word"], "DEFECT NOT CAUGHT"); sys.exit(1)
    except AssertionError as e:
        print(d["word"], "defect refused:", DEFECT[d["word"]], "->", e.args[0][1])
