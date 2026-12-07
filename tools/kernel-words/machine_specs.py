"""Writes the rule tables of the two words that decide the Linux machine a visit to the site gets (engine, visit; holospace/kernel-spec/1) into shell/test/specs/, after checking on every request that each stated guarantee
holds and each example answers as stated. They are words of the net kernel (net_kernel.py assembles it). A dev aid: the
kernel decides; this only writes the tables kgen.py renders and Lean's kernel then proves. Usage: machine_specs.py <repo>

The labels are the host's. Each field is a label shell/machine-home.mjs gives a device (deviceLabels there), in
JavaScript, unproved: what is proved is the answer for every combination of labels, not that a label is true of a device.
"""
import json, sys
from agent_specs import SPECS, write

del SPECS[:]  # agent_specs fills the list when imported; this file writes only these two words

def spec(word, hk, title, purpose, fields, outcomes, rules, otherwise, owhy, props, examples, statement, failures=()):
    SPECS.append(dict(word=word, hk=hk, title=title, purpose=purpose, fields=fields, outcomes=outcomes, rules=rules,
                      otherwise=otherwise, owhy=owhy, props=props, examples=examples, statement=statement, failures=failures))

REFUSED_ENGINE = "machine.engine"

# HK-1011 engine
spec("engine", "HK-1011", "Which engine runs the Linux machine",
 "decide, before any part of a machine is fetched, which engine runs it in this browser: the tab's emulator, or none",
 [("wasm", ["yes", "no"], "whether this browser compiles WebAssembly (the emulator is a WebAssembly module)"),
  ("worker", ["yes", "no"], "whether this browser starts module workers (the machine runs in one, never on the page's thread)"),
  ("unpack", ["yes", "no"], "whether this browser has DecompressionStream for gzip (the emulator and the hot pack are published gzipped)")],
 ["tab", REFUSED_ENGINE],
 [([("wasm", "yes"), ("worker", "yes"), ("unpack", "yes")], "tab", "the emulator runs where it can be compiled, unpacked and given a worker of its own")],
 REFUSED_ENGINE, "with any of the three missing there is no engine, and the refusal is said by name; nothing is tried in its place",
 [("never", [("wasm", "no")], "tab", "no machine without WebAssembly"),
  ("never", [("worker", "no")], "tab", "no machine on the page's own thread"),
  ("never", [("unpack", "no")], "tab", "no machine whose parts cannot be unpacked"),
  ("always", [("wasm", "yes"), ("worker", "yes"), ("unpack", "yes")], "tab", "a browser with all three always gets the tab's engine"),
  ("always", [("wasm", "no")], REFUSED_ENGINE, "without WebAssembly the answer is always the named refusal")],
 [("yes yes yes", "tab"), ("no yes yes", REFUSED_ENGINE), ("yes no yes", REFUSED_ENGINE), ("yes yes no", REFUSED_ENGINE)],
 "The Linux machine runs on the tab's emulator only in a browser that compiles WebAssembly, starts module workers and unpacks gzip; in any other the answer is machine.engine and nothing is fetched or run in its place",
 [("HK-10111", REFUSED_ENGINE, "A browser with no engine for the machine is refused by name: machine.engine")])

# HK-1012 visit
spec("visit", "HK-1012", "What a visit opens on",
 "decide, when the site is opened, when the person opens the machine, and whenever the tab is hidden or shown, whether the machine runs, waits asleep, or is not there",
 [("engine", ["tab", "none"], "the engine word's answer: the tab's emulator, or the named refusal"),
  ("visible", ["yes", "no"], "whether the tab is the one shown"),
  ("asked", ["no", "yes"], "whether the person opened the machine in this visit (its console, its files or its desktop)")],
 ["awake", "asleep", "none"],
 [([("engine", "none")], "none", "no engine, no machine"),
  ([("asked", "no")], "asleep", "which devices are given the machine unasked is the profile word's to say (the Compute work's); until it is there, nothing of a machine is fetched or run before the person opens it"),
  ([("visible", "no")], "asleep", "a hidden tab's machine does not run")],
 "awake", "the person opened it, in a browser with an engine, in the tab that is shown",
 [("never", [("engine", "none")], "awake", "nothing runs without an engine"),
  ("never", [("engine", "none")], "asleep", "nor waits"),
  ("never", [("asked", "no")], "awake", "the machine is never started unasked"),
  ("never", [("visible", "no")], "awake", "the machine never runs in a hidden tab"),
  ("always", [("engine", "tab"), ("visible", "yes"), ("asked", "yes")], "awake", "a machine the person opened, in a shown tab, always runs"),
  ("always", [("engine", "tab"), ("asked", "no")], "asleep", "with an engine, a visit opens on the machine asleep")],
 [("tab yes no", "asleep"), ("tab yes yes", "awake"), ("tab no yes", "asleep"), ("tab no no", "asleep"), ("none yes yes", "none"), ("none no no", "none")],
 "A visit opens on the machine asleep, with nothing of it fetched; it runs only once the person opens it, with an engine, in a shown tab; a hidden tab's machine never runs, and without an engine there is none")

if __name__ == "__main__":
    for d in SPECS:
        write(sys.argv[1], d)
        # Every request of each word's small domain is carried as an acceptance vector (cover_word.py), and each
        # registered refusal is a row of its own (R5), answered by exactly its text.
        p = f"{sys.argv[1]}/shell/test/specs/{d['word']}.json"
        s = json.load(open(p, encoding="utf-8"))
        s["vectors"] = "all"
        if d["failures"]: s["failures"] = [{"id": i, "answer": a, "statement": t} for i, a, t in d["failures"]]
        with open(p, "w", encoding="utf-8", newline="\n") as f: json.dump(s, f, ensure_ascii=False, separators=(",", ":"))
