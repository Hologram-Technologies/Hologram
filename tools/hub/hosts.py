"""The hub project's host ledger gate (owner: "make sure the entire implementation is 100% written in lexlean").

Hosts may only move bytes and carry out what the model returns; every place host code branches is a decision not yet
in LexLean. This counts those places in every host file in scope and holds them to hub/model/hosts.toml:
  - every host file in scope has a row, and every row names a file that exists (nothing skipped, nothing stale);
  - each row's `branches` is exactly what this counts now (the ledger is true);
  - with --base REF, no total rises above the ledger at REF (the share only falls).
Tests are checks, not implementation, and are listed but not counted. Exits 1 on any failure.
Usage: python tools/hub/hosts.py [--base REF] [--write]"""
import pathlib, re, subprocess, sys, tomllib

ROOT = pathlib.Path(__file__).resolve().parents[2]
LEDGER = ROOT / "hub" / "model" / "hosts.toml"
SCOPE = ("hub/", "payments/", "tools/hub/")
HOST = (".mjs", ".js", ".html", ".py", ".rs", ".ts")

def in_scope():
    out = subprocess.run(["git", "ls-files", *SCOPE], cwd=ROOT, capture_output=True, text=True, check=True).stdout
    return sorted(p for p in out.split() if p.endswith(HOST) and "/node_modules/" not in p and "/.prism/" not in p)

def is_test(path):
    return path.endswith((".test.mjs", ".test.js")) or "/test/" in path

def code_of(text, path):
    """The text with comments and string contents removed, so only code is counted."""
    if path.endswith(".html"):
        text = "\n".join(re.findall(r"<script[^>]*>(.*?)</script>", text, re.S) + re.findall(r'\son\w+="([^"]*)"', text))
    if path.endswith(".py"):
        text = re.sub(r'("""|\'\'\')(?:.|\n)*?\1', '""', text)
        text = re.sub(r"#[^\n]*", "", text)
        return re.sub(r'"(?:\\.|[^"\\\n])*"|\'(?:\\.|[^\'\\\n])*\'', '""', text)
    text = re.sub(r"/\*(?:.|\n)*?\*/", "", text)
    text = re.sub(r"(?<![:\\])//[^\n]*", "", text)
    text = re.sub(r"`(?:\\.|[^`\\])*`", "``", text)
    return re.sub(r'"(?:\\.|[^"\\\n])*"|\'(?:\\.|[^\'\\\n])*\'', '""', text)

# Each is one place the host decides: a conditional, a loop's test, a short-circuit, a default, a filter.
JS = [r"\bif\s*\(", r"\bwhile\s*\(", r"\bcase\b", r"\bcatch\b", r"&&", r"\|\|", r"\?\?", r"\?(?![.?:])", r"\.filter\(", r"\.find\(", r"\.some\(", r"\.every\("]
PY = [r"\bif\b", r"\belif\b", r"\bwhile\b", r"\bexcept\b", r"\band\b", r"\bor\b"]

def branches(path):
    code = code_of((ROOT / path).read_text(encoding="utf-8"), path)
    return sum(len(re.findall(p, code)) for p in (PY if path.endswith(".py") else JS))

def ledger(text):
    return {r["file"]: r for r in tomllib.loads(text).get("host", [])}

def main():
    files, rows, bad = in_scope(), ledger(LEDGER.read_text(encoding="utf-8")) if LEDGER.exists() else {}, 0
    counted = {f: (0 if is_test(f) else branches(f)) for f in files}
    if "--write" in sys.argv:
        print("\n".join(f"{counted[f]:5d} {f}" for f in files)); return 0
    for f in files:
        if f not in rows: print(f"MISSING  {f}: no row in hub/model/hosts.toml"); bad += 1
        elif rows[f].get("branches") != counted[f]: print(f"DIFFERS  {f}: ledger {rows[f].get('branches')}, counted {counted[f]}"); bad += 1
    for f in rows:
        if f not in counted: print(f"STALE    {f}: in the ledger, not in the project"); bad += 1
    if "--base" in sys.argv:
        ref = sys.argv[sys.argv.index("--base") + 1]
        base = subprocess.run(["git", "show", f"{ref}:hub/model/hosts.toml"], cwd=ROOT, capture_output=True, text=True)
        if base.returncode == 0:
            was, now = sum(r.get("branches", 0) for r in ledger(base.stdout).values()), sum(counted.values())
            if now > was: print(f"ROSE     host branches {was} at {ref}, {now} now: move the decision into LexLean"); bad += 1
            else: print(f"total    {now} host branches ({was} at {ref})")
    total = sum(counted.values())
    print(f"{'FAILED' if bad else 'ok'}     {len(files)} host files, {total} branches")
    return 1 if bad else 0

sys.exit(main())
