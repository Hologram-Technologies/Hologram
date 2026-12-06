#!/usr/bin/env python3
"""Medians and ranges of run.sh's JSON lines, per engine and measure."""
import json, statistics, sys
from collections import defaultdict

rows = defaultdict(lambda: defaultdict(list))
engine = None
for line in open(sys.argv[1]):
    line = line.strip()
    if not line.startswith("{"):
        continue
    d = json.loads(line)
    if "engine" in d:
        engine = d["engine"]
    elif "measure" in d and engine:
        rows[engine][d["measure"]].append(float(d["value"]))
    else:
        print(json.dumps(d))
for e, ms in rows.items():
    print(f"== {e}")
    for m, v in ms.items():
        print(f"  {m:30} median {statistics.median(v):10.3f}   min {min(v):10.3f}   max {max(v):10.3f}   n={len(v)}")
