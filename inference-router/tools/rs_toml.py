"""Writes hub/app/lexlean-rs.toml from hub/app/lexlean.toml, for the Rust export only.

lexlean.toml (lexlean/project/1, locked by prism-code 0.11.14) is the one source. LexLean 0.4.6, which
writes the router's Rust packages, reads only lexlean/project/2 and refuses comments, so this twin is
derived here and never edited by hand. It differs only in the schema, the lockfile name, the child
timeout and output limit, and the entrypoints: lexlean.toml's, less src/Accounts/. The timeout is the router's own former
30 minutes and 64 MiB: in a production build Lean takes more than lexlean.toml's 5 minutes on
Router.StreamProofs, and its extract writes more than 16 MiB (both LLS8002). Note 41.8 keeps Accounts in its own holo, and no Hub,
Router or Storage module imports it; LexLean 0.4.6 also observes fewer axioms in Accounts' proofs than
prism-code 0.11.14 declares (LLV7005), so the two toolchains cannot both check those files. Run it after any change to lexlean.toml, then `lexlean lock --project lexlean-rs.toml`.
"""
import os
APP = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "hub", "app"))
src = open(os.path.join(APP, "lexlean.toml"), encoding="utf-8").read()
assert src.startswith('spec = "lexlean/project/1"\n') and 'lockfile = "lexlean.lock"' in src
out = src.replace("lexlean/project/1", "lexlean/project/2", 1).replace('lockfile = "lexlean.lock"', 'lockfile = "lexlean-rs.lock"', 1)
out = out.replace("child_timeout_ms = 300000", "child_timeout_ms = 1800000", 1)
out = out.replace("max_child_output_bytes = 16777216", "max_child_output_bytes = 67108864", 1)
import re
m = re.search(r'entrypoints = \[(.*?)\]', out)
keep = [e for e in m.group(1).split(", ") if not e.startswith('"src/Accounts/')]
out = out[:m.start()] + "entrypoints = [" + ", ".join(keep) + "]" + out[m.end():]
open(os.path.join(APP, "lexlean-rs.toml"), "w", encoding="utf-8", newline="\n").write(out)
print("wrote", os.path.join(APP, "lexlean-rs.toml"))
