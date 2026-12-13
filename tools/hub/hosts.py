"""The hub project's host ledger gate (owner: "make sure the entire implementation is 100% written in lexlean").

Hosts may only move bytes and carry out what the model returns; every place host code branches is a decision not yet
in LexLean. This counts those places in every host file in scope and holds them to hub/model/hosts.toml:
  - every host file in scope has a row, and every row names a file that exists (nothing skipped, nothing stale);
  - each row's `branches` and `lines` are exactly what this counts now (the ledger is true);
  - each hand-written row names in `needs` the LexLean capabilities that would let it be generated, from [[capability]];
  - with --base REF, no total rises above the ledger at REF (the share only falls); the gate's own file is outside the total.
Tests are checks, not implementation, and are listed but not counted. Rust is a projection, never a source: a file
the LexLean Rust export wrote has a row with generated = true, its κ (checked here with prism-code's BLAKE3) and the
workflow that holds it byte-equal to a fresh projection (which must name the file); its branches are the model's and
are not counted. Hand-written Rust is counted like any host file. Exits 1 on any failure.
Usage: python tools/hub/hosts.py [--base REF] [--write]"""
import os, pathlib, re, subprocess, sys, tomllib

ROOT = pathlib.Path(__file__).resolve().parents[2]
LEDGER = ROOT / "hub" / "model" / "hosts.toml"
SCOPE = ("dashboard/", "hub/", "payments/", "skill/test/", "skill/web/", "tools/hub/")
SELF = "tools/hub/hosts.py"
HOST = (".mjs", ".js", ".html", ".py", ".rs", ".ts")

def in_scope():
    out = subprocess.run(["git", "ls-files", *SCOPE], cwd=ROOT, capture_output=True, text=True, check=True).stdout
    return sorted(p for p in out.split() if p.endswith(HOST) and "/node_modules/" not in p and "/.prism/" not in p)

def is_test(path):
    return path.endswith((".test.mjs", ".test.js")) or "/test/" in path

def templates(text):
    """Blank a template literal's text but keep each ${...} as code, since decisions are made inside them too."""
    out, i, n = [], 0, len(text)
    def literal(i):
        part = ["``"]
        i += 1
        while i < n and text[i] != "`":
            if text[i] == "\\": i += 2; continue
            if text.startswith("${", i):
                depth, j = 1, i + 2
                while j < n and depth:
                    if text[j] == "`": j = literal(j)[1]; continue
                    if text[j] in "\"'":
                        q, j = text[j], j + 1
                        while j < n and text[j] != q: j += 2 if text[j] == "\\" else 1
                    depth += (text[j] == "{") - (text[j] == "}") if j < n else 0
                    j += 1
                part.append(" (" + templates(text[i + 2:j - 1]) + ") ")
                i = j
                continue
            i += 1
        return "".join(part), i + 1
    while i < n:
        if text[i] == "`": s, i = literal(i); out.append(s); continue
        out.append(text[i]); i += 1
    return "".join(out)

def code_of(text, path):
    """The text with comments and string contents removed, so only code is counted."""
    if path.endswith(".html"):
        text = "\n".join(re.findall(r"<script[^>]*>(.*?)</script>", text, re.S) + re.findall(r'\son\w+="([^"]*)"', text))
    if path.endswith(".rs"):
        text = re.sub(r"/\*(?:.|\n)*?\*/", "", text); text = re.sub(r"//[^\n]*", "", text)
        text = re.sub(r'r(#*)"(?:.|\n)*?"\1', '""', text)
        return re.sub(r'"(?:\\.|[^"\\])*"|\'(?:\\.|[^\'\\])\'', '""', text)
    if path.endswith(".py"):
        text = re.sub(r'("""|\'\'\')(?:.|\n)*?\1', '""', text)
        text = re.sub(r"#[^\n]*", "", text)
        return re.sub(r'"(?:\\.|[^"\\\n])*"|\'(?:\\.|[^\'\\\n])*\'', '""', text)
    text = re.sub(r"/\*(?:.|\n)*?\*/", "", text)
    text = re.sub(r"(?<![:\\])//[^\n]*", "", text)
    text = templates(text)
    return re.sub(r'"(?:\\.|[^"\\\n])*"|\'(?:\\.|[^\'\\\n])*\'', '""', text)

# κ comes from prism-code's own BLAKE3 (PRISM_CODE_DIR: the installed package, pinned in shell/toolchain/listing.json),
# so the gate carries no second implementation of the hash.
def kappa(path):
    lib = pathlib.Path(os.environ["PRISM_CODE_DIR"]) / "src" / "blake3.mjs"
    js = "import(process.argv[1]).then(m => console.log(m.kappa(require('fs').readFileSync(process.argv[2]))))"
    return subprocess.run(["node", "-e", js, lib.as_uri(), str(ROOT / path)], capture_output=True, text=True, check=True).stdout.strip()

# Each is one place the host decides: a conditional, a loop's test, a short-circuit, a default, a filter.
JS = [r"\bif\s*\(", r"\bwhile\s*\(", r"\bcase\b", r"\bcatch\b", r"&&", r"\|\|", r"\?\?", r"(?<!\?)\?(?![.?:])", r"\.filter\(", r"\.find\(", r"\.some\(", r"\.every\("]
RS = [r"\bif\b", r"\bwhile\b", r"=>", r"&&", r"\|\|", r"\?(?=[;.)\s])", r"\.filter\(", r"\.find\(", r"\.unwrap_or"]
PY = [r"\bif\b", r"\belif\b", r"\bwhile\b", r"\bexcept\b", r"\band\b", r"\bor\b"]

def branches(path):
    code = code_of((ROOT / path).read_text(encoding="utf-8"), path)
    return sum(len(re.findall(p, code)) for p in (PY if path.endswith(".py") else RS if path.endswith(".rs") else JS))

def ledger(text):
    return {r["file"]: r for r in tomllib.loads(text).get("host", [])}

def main():
    files, rows, bad = in_scope(), ledger(LEDGER.read_text(encoding="utf-8")) if LEDGER.exists() else {}, 0
    generated = {f for f in files if rows.get(f, {}).get("generated")}
    counted = {f: (0 if is_test(f) or f in generated else branches(f)) for f in files}
    for f in sorted(generated):
        r, k = rows[f], kappa(f)
        check = ROOT / ".github" / "workflows" / str(r.get("checked_by", ""))
        if not f.endswith(".rs"): print(f"GENERATED {f}: only Rust is declared generated"); bad += 1
        if r.get("kappa") != k: print(f"KAPPA    {f}: ledger {r.get('kappa')}, bytes {k}"); bad += 1
        if not check.is_file() or (f not in check.read_text(encoding="utf-8") and f.rsplit("/", 1)[0] + "/" not in check.read_text(encoding="utf-8")):
            print(f"UNCHECKED {f}: checked_by must name a workflow that re-projects this file"); bad += 1
        if not r.get("from"): print(f"SOURCE   {f}: a generated file names the LexLean module it is projected from"); bad += 1
    if "--write" in sys.argv:
        print("\n".join(f"{counted[f]:5d} {f}" for f in files)); return 0
    for f in files:
        if f not in rows: print(f"MISSING  {f}: no row in hub/model/hosts.toml"); bad += 1
        elif rows[f].get("branches") != counted[f]: print(f"DIFFERS  {f}: ledger {rows[f].get('branches')}, counted {counted[f]}"); bad += 1
        elif rows[f].get("lines") != len((ROOT / f).read_text(encoding="utf-8").splitlines()): print(f"LINES    {f}: ledger {rows[f].get('lines')} lines, file {len((ROOT / f).read_text(encoding='utf-8').splitlines())}"); bad += 1
    for f in rows:
        if f not in counted: print(f"STALE    {f}: in the ledger, not in the project"); bad += 1
    declared = tomllib.loads(LEDGER.read_text(encoding="utf-8")).get("capability", [])
    caps = {c["id"] for c in declared}
    used = set()
    for f, r in rows.items():
        if is_test(f) or r.get("generated"): continue
        needs = r.get("needs") or []
        used |= set(needs)
        if not needs: print(f"NEEDS    {f}: name the LexLean capabilities that would let it be generated"); bad += 1
        for c in needs:
            if c not in caps: print(f"NEEDS    {f}: {c} is not a [[capability]] in the ledger"); bad += 1
    for c in sorted(caps - used - {d["id"] for d in declared if d.get("declared_for")}): print(f"UNUSED   capability {c}: no file needs it, and no session ledger is named in declared_for"); bad += 1
    if "--base" in sys.argv:
        ref = sys.argv[sys.argv.index("--base") + 1]
        base = subprocess.run(["git", "show", f"{ref}:hub/model/hosts.toml"], cwd=ROOT, capture_output=True, text=True)
        if base.returncode == 0:
            # The gate itself is listed and counted exactly, but kept out of the total: it must grow when the owner's
            # rules do, and every change to it is a change to the gate that review sees.
            was = sum(r.get("branches", 0) for f, r in ledger(base.stdout).items() if f != SELF)
            now = sum(n for f, n in counted.items() if f != SELF)
            if now > was: print(f"ROSE     host branches {was} at {ref}, {now} now: move the decision into LexLean"); bad += 1
            else: print(f"total    {now} host branches ({was} at {ref})")
    total = sum(counted.values())
    print(f"{'FAILED' if bad else 'ok'}     {len(files)} host files, {total} branches")
    return 1 if bad else 0

sys.exit(main())
