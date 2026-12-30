"""The hub project's host ledger gate (owner: "make sure the entire implementation is 100% written in lexlean").

Hosts may only move bytes and carry out what the model returns; every place host code branches is a decision not yet
in LexLean. This counts those places in every host file in scope and holds them to model/network/hub/model/hosts.toml:
  - every host file in scope has a row, and every row names a file that exists (nothing skipped, nothing stale);
  - each row's `branches` and `lines` are exactly what this counts now (the ledger is true);
  - each hand-written row names in `needs` the LexLean capabilities that would let it be generated, from [[capability]];
  - with --base REF, no total rises above the ledger at REF (the share only falls); the gate's own file is outside the total.
The target is 0 (owner: "all code must be a real time generation or projection from canonical model"), and every
report says how far there is to go. Two counts reach past the hub's scope, over all of Hologram's tracked source:
  - outside: host files and branches not yet in the ledger, so the whole repository is measured, not a part of it;
  - imported: outside code kept byte-for-byte is cited, not counted, only while its bytes have the SHA-256 recorded
    for its upstream revision: an [[imported]] row (file, source, rev, sha256), or a row naming a record a carrying
    project already keeps (record, parts). One edited byte and the file is hand-written again. A changed hash under an
    unchanged revision is refused, so a record cannot be rewritten around an edit. Imported files and branches are
    reported apart; outside code new since the base is refused.
  - allowance: a one-time [[allowance]] the owner named, listing files by path and BLAKE3. It names a [[source]]
    already in the base (a name and a git URL) and a pinned rev: when it lands, every listed file is fetched from that
    source at that rev (its path there is its path here less `prefix`) and must have the BLAKE3 the row claims, so a
    row cannot vouch for itself. `approved` records the owner's words; the gate cannot check a quotation, and the
    owner's review and merge of the change that adds the row is the approval. A source is never this repository: a copy
    within Hologram is not an import. Files the owner allows by name, which exist in no outside source, name
    source = "named" and are not fetched; their row is the whole claim, reviewed when it lands alone. No allowance may
    list a host file that is a byte copy of one already in the base, so nothing hand-written is duplicated uncounted. It lands alone first, in a change that
    adds none of its files, so the row is reviewed on its own and is in the base before it applies. Then, in the change that brings its files, every
    listed file not yet in the base must arrive (else MISSING), and each whose bytes match is left out of the head's
    counts; one that differs counts as hand-written. Its row may never change or go, so its name cannot be used again,
    and a file already in the base is counted like any other: the baseline it set may only fall. Only code from outside Hologram's own organisations
    (afflom, UOR-Foundation, Hologram-Technologies) is ever cited: our own carried code counts until it is generated. A generated row may name a file outside the scope too;
  - stored κ: κ literals written into shipped files by hand. Each is either derived from the model (and should be
    regenerated, never stored) or an imported pin of an outside artifact; neither count may rise above the base.
  - a regular expression's text is data, like a string's: two equal patterns count the same.
  - a kernel pin in hosts/web/kernels/kernel.json is not a typed hash where its entry's sha256 is the SHA-256 of the
    kernels/<name>.holo it names, computed here; the blake3 beside it is held to the same bytes by shell test
    (kernels.test.mjs, "each pinned kernel passes exactly as many of its own vectors as its pin records").
A rule with few small inputs ships as its complete list of answers, a *.answers file: the last number listed for each
input, a line end, one digit for each request. No such file ships without a row, of at most 1,024 answers. The gate reads
LexLean's own typed snapshot of the model, never its text, and proves the model itself on every run, so no other job's skip,
cache or label stands in. Lean proves two things: the file is the bytes one theorem states for a text of the model; and, for
every whole number, the rule answers from each number kept to the last listed. The gate reads what keeping is, and that kept
twice is kept once, so one past the last gets the answer of the last. prism-code's evaluator tests two more: every digit
is the rule's answer to its own request; and the text asks the rule, each request in its place (with the rule replaced by the
place of its request, the text must give the places). These are tests, not proofs: a text built to pass them and still type
its answers would pass, so a reviewer reads how a new list's text is made. A page file (.mjs or
.css) a model prints is generated only while this gate, on every run, prints it afresh and gets its bytes: its row names the
page (page) and its module (from), its first line is that module's address, and the one printer allowed is the module whose
BLAKE3 stands in PRINTER. That is generated, never proved: no proof reaches how a browser reads it. A page file that was
hand-written at the base is never relabelled, nor is a copy of one. It holds no decision of its own: one place that
chooses, seen by CHOICE, and it is refused. Any other JavaScript or style sheet is hand-written.
The reader of the lists is hand-written too, counted and reviewed. `node
tools/place.mjs` puts the models' shared files in place first (hub-hosts.yml).
Tests are checks, not implementation, and are listed but not counted. Rust is a projection, never a source: a file
the LexLean Rust export wrote has a row with generated = true, its κ (checked here with prism-code's BLAKE3) and the
workflow that holds it byte-equal to a fresh projection (which must name the file); its branches are the model's and
are not counted. Hand-written Rust is counted like any host file. Exits 1 on any failure.
Usage: python tools/hub/hosts.py [--base REF] [--write] [--repo]"""
import hashlib, itertools, json, os, pathlib, re, subprocess, sys, tomllib

ROOT = pathlib.Path(__file__).resolve().parents[2]
LEDGER = ROOT / "model" / "network" / "hub" / "model" / "hosts.toml"
# A folder that moves keeps its old path here beside its new one, so both sides of a comparison sort it alike.
SCOPE = ("dashboard/", "hosts/dashboard/", "services/dashboard/", "hosts/payments/", "services/payments/", "hub/", "model/network/hub/", "payments/", "tools/hub/")
# The ledger's path, then the path it had before the folders moved, so a base from before the move is still read.
LEDGERS = ("model/network/hub/model/hosts.toml", "hub/model/hosts.toml")
# The shell's kernel pins, written by tools/derive.mjs, and the only form of kernel file a pin may name.
PINS = "hosts/web/kernels/kernel.json"
HOLO = re.compile(r"kernels/[a-z0-9-]+\.holo")

def stored(text, path, holo_of):
    """κ literals typed by hand: a kernel pin whose sha256 is its holo's is left out, with the blake3 beside it."""
    found = STORED.findall(text)
    # The allowed printer's address is the owner's own line here; any other address in this file counts.
    if path == SELF: return sum(k != PRINTER["kappa"] for k in found)
    if path != PINS: return len(found)
    pins = json.loads(text)
    for e in [pins, *pins.get("onDemand", [])]:
        holo = e.get("holo")
        held = holo_of(f"hosts/web/{holo}") if isinstance(holo, str) and HOLO.fullmatch(holo) else None
        if held is not None and e.get("sha256") == "sha256:" + hashlib.sha256(held).hexdigest():
            for key in ("blake3", "sha256"):
                if e.get(key) in found: found.remove(e[key])
    return len(found)
SELF = "tools/hub/hosts.py"
HOST = (".mjs", ".js", ".cjs", ".html", ".py", ".rs", ".ts", ".sh", ".bash", ".pl", ".c", ".css", ".nsh", ".lean")
GATE_ANSWERS = "hosts/web/host-gate.answers"
GATE_SAY = {
    1: "MISSING BASE  give the pull request's base commit; a missing base is refused",
    2: "NEW FILE  new behaviour starts in a LexLean model; do not add a hand-written running-code file",
    3: "ROSE     hand-written files, lines or branches may only fall; translate a host, do not add to it",
    4: "BRANCH   a hand-written file gained a decision; move that decision into LexLean",
    5: "EVASION  do not hide hand-written code by reclassifying, renaming, minifying, a linguist override, or wrapping it in .tex",
    6: "CLAIM    a generated file names its LexLean source and matches it; vendored code matches its recorded source",
}
LIST, MOST = ".answers", 1024
# The one printer of page files: its module in a model's app, the function and the type of page for each kind, and the
# BLAKE3 of its file. While kappa is None no printer is allowed and every page row is refused. The owner sets it, and sets it again
# for every change of the printer: whoever can change the printer can make any text count as generated.
PRINTER = {"module": "PagePrinter", "prints": {".mjs": ("script", "Script"), ".css": ("sheet", "Sheet")}, "kappa": None}
PAGE = tuple(PRINTER["prints"])
# What a printed page may not hold beside what is counted below: a comparison, a question answered yes or no, an optional step,
# any loop but one step for every item, a search or a sort by a test; in a style sheet, what asks the screen or the person's
# wishes. A number, a place in a list and a look-up cost nothing, nor does a sheet that follows marks.
CHOICE = {".mjs": r"!|==|<|(?<!=)>|\?\.|\bfor\b(?!\s*\((?:const|let)\s[^;()=]*\sof\s)|\b(?:switch|in|instanceof)\b|\bObject\.is\(|"
                  r"\.(?:findIndex|findLast|findLastIndex|sort|toSorted|includes|startsWith|endsWith|has|test|isArray)\(",
          ".css": r"(?i)@(?:media|container|supports|when|else|import)\b|\b(?:if|light-dark)\("}
TARGET = 0
# Third-party code kept byte-for-byte is imported, not ours to rewrite: it is cited, never counted.
IMPORTED = ("/vendor/", "/node_modules/", "/.prism/", "/third_party/")
SHIPPED = HOST + (".json", ".toml")
STORED = re.compile(r"(?:blake3|sha256):[0-9a-f]{64}")

def in_scope():
    out = subprocess.run(["git", "ls-files", *SCOPE], cwd=ROOT, capture_output=True, text=True, check=True).stdout
    return sorted(p for p in out.split() if p.endswith(HOST) and "/node_modules/" not in p and "/.prism/" not in p)

def files_at(ref):
    """Tracked paths and a reader of their text, at a commit or (ref None) in the working tree."""
    if ref is None:
        names = subprocess.run(["git", "ls-files"], cwd=ROOT, capture_output=True, text=True, check=True).stdout.split()
        return names, lambda p: (ROOT / p).read_text(encoding="utf-8", errors="replace")
    names = subprocess.run(["git", "ls-tree", "-r", "--name-only", ref], cwd=ROOT, capture_output=True, text=True, check=True).stdout.split()
    return names, lambda p: raw_at(ref, p).decode("utf-8", "replace")

def raw_at(ref, p):
    """A file's bytes at ref (None: the working tree), or None when it is not there."""
    if ref is None:
        return (ROOT / p).read_bytes() if (ROOT / p).is_file() else None
    r = subprocess.run(["git", "show", f"{ref}:{p}"], cwd=ROOT, capture_output=True)
    return r.stdout if r.returncode == 0 else None

def ledger_at(ref):
    b = next((b for b in (raw_at(ref, p) for p in LEDGERS) if b is not None), None)
    return tomllib.loads(b.decode("utf-8") if b else "")

def recorded_at(ref):
    """Every imported file the ledger at ref names: {file: (source, rev, sha256)}, from its own rows and its records."""
    out = {}
    for r in ledger_at(ref).get("imported", []):
        if "file" in r:
            out[r["file"]] = (r.get("source"), r.get("rev"), r.get("sha256"))
            continue
        b = raw_at(ref, r.get("record", ""))
        if b is None: continue
        rec, base = json.loads(b), r["record"].rsplit("/", 1)[0] + "/"
        for part in r.get("parts", []):
            p = rec.get(part, {})
            for f, h in p.get("files", {}).items():
                out[base + f] = (p.get("repository") or p.get("package"), p.get("commit") or p.get("version"), h)
    return out

def imported_at(ref):
    """The recorded files whose bytes at ref have their recorded SHA-256, and those that do not."""
    ok, edited = {}, []
    for f, (source, rev, h) in recorded_at(ref).items():
        b = raw_at(ref, f)
        if b is not None and h and hashlib.sha256(b).hexdigest() == h: ok[f] = (rev, h)
        elif b is not None: edited.append(f)
    return ok, edited

def area(p):
    parts = p.split("/")
    return "/".join(parts[:2]) if parts[0] in ("shell", "agent", "model", "hosts", "services", "plugins") and len(parts) > 2 else parts[0]

def held_at(ref, imported):
    return {r["file"] for r in ledger_at(ref).get("host", []) if r.get("generated")} | set(imported)

def address(ref, row):
    """The first line a printed page file must have: the module it is printed from, and the BLAKE3 of that module at ref."""
    at = str(row.get("from", ""))
    return f"/* Printed from {at} {kappas_at(ref, [at])[at]}. Change the model, not this file. */\n".encode()

def pages_at(ref):
    return {r["file"]: r for r in ledger_at(ref).get("host", []) if r.get("generated") and r["file"].endswith(PAGE)}

def repo_counts(ref=None, areas=None, edited=None, held=None, allowed=frozenset()):
    """Over all of Hologram's tracked source, at ref: hand-written host files and branches outside the ledger's scope,
    and κ literals stored in shipped files. Counted live on both sides, so nothing here is stored to drift."""
    names, read = files_at(ref)
    mine = lambda p: not any(s in "/" + p for s in IMPORTED) and not is_test(p)
    imported, bad_bytes = imported_at(ref)
    if edited is not None: edited.extend(bad_bytes)
    if held is None: held = held_at(ref, imported)
    held = set(held) | set(allowed)
    outside = [p for p in names if p.endswith(HOST) and mine(p) and not p.startswith(SCOPE) and p not in held]
    cited = [p for p in imported if p.endswith(HOST) and mine(p)]
    # The ledger holds the κ the gate checks; it is not shipped.
    shipped = [p for p in names if p.endswith(SHIPPED) and mine(p) and not p.endswith(".lock") and p not in LEDGERS and p not in allowed]
    each = {p: count_text(read(p), p) for p in outside}
    # A printed page's own first line is computed here, not typed: that one κ is left out, any other in the file counts.
    addressed = sum((raw_at(ref, p) or b"").startswith(address(ref, r)) for p, r in pages_at(ref).items() if p in shipped)
    if areas is not None:
        for p, n in each.items(): areas[area(p)] = areas.get(area(p), 0) + n
    return {"outside_files": len(outside), "outside_branches": sum(each.values()),
            "stored_kappa": sum(stored(read(p), p, lambda q: raw_at(ref, q)) for p in shipped) - addressed,
            "imported_files": len(cited), "imported_branches": sum(count_text(read(p), p) for p in cited)}

def is_test(path):
    return path.endswith((".test.mjs", ".test.js")) or "/test/" in path

# JavaScript read in one pass, so each comment, string, template and regular expression ends where it does: a backtick or
# a // inside quotes opens nothing. A slash opens a regular expression only where a value may begin.
TOKEN = re.compile(r"/\*.*?\*/|//[^\n]*|\"(?:\\.|[^\"\\\n])*\"|'(?:\\.|[^'\\\n])*'|[`{}]|/(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\[\n])+/", re.S)
TEMPLATE = re.compile(r"(?:\\.|\$(?!\{)|[^`\\$])*(?:`|\$\{)?", re.S)
VALUE = re.compile(r"(?:^|[(,=:\[!&|?{};+\-*%<>~^]|\b(?:return|typeof|case|in|of|delete|void|throw|new|else|do|await|yield))$")

def script(text):
    """The code of a script: comments gone, strings and template text blanked, each ${...} kept, since decisions are made inside them too."""
    out, i, depth, holes = [], 0, 0, []
    while m := TOKEN.search(text, i):
        out.append(text[i:m.start()])
        t, i = m.group(), m.end()
        closes = t == "}" and holes[-1:] == [depth]
        if t[:2] in ("/*", "//"): continue
        if t[0] == "/" and not VALUE.search("".join(out[-9:])[-60:].rstrip()): t, i = "/", m.start() + 1
        depth += (t == "{") - (t == "}" and not closes)
        if closes: holes.pop()
        if t == "`" or closes:
            i = TEMPLATE.match(text, i).end()
            t = ") " if closes else "``"
            if text[i - 2:i] == "${": holes.append(depth); t += " ("
        out.append('""' if t[0] in "\"'" else "/r/" if t[0] == "/" and len(t) > 1 else t)
    return "".join(out) + text[i:]

def code_of(text, path):
    """The text with comments and string contents removed, so only code is counted."""
    if path.endswith(".html"):
        text = "\n".join(re.findall(r"<script[^>]*>(.*?)</script>", text, re.S) + re.findall(r'\son\w+="([^"]*)"', text))
    if path.endswith(".rs"):
        # One pass, so each comment and string ends where it does: an ordinary string that ends in r starts no raw string.
        one = r'/\*(?:.|\n)*?\*/|//[^\n]*|\b(?:b?r)(#*)"(?:.|\n)*?"\1|"(?:\\(?:.|\n)|[^"\\])*"|\'(?:\\.|[^\'\\])\''
        return re.sub(one, lambda m: '""' * (m.group(0)[0] != "/"), text)
    if path.endswith(".py"):
        text = re.sub(r'("""|\'\'\')(?:.|\n)*?\1', '""', text)
        text = re.sub(r"#[^\n]*", "", text)
        return re.sub(r'"(?:\\.|[^"\\\n])*"|\'(?:\\.|[^\'\\\n])*\'', '""', text)
    if path.endswith((".sh", ".bash", ".pl")):
        text = re.sub(r"#[^\n]*", "", text)
        return re.sub(r'"(?:\\.|[^"\\\n])*"|\'(?:\\.|[^\'\\\n])*\'', '""', text)
    if path.endswith(".css"):
        return re.sub(r"/\*(?:.|\n)*?\*/", "", text)
    if path.endswith((".c", ".lean")):
        text = re.sub(r"/\*(?:.|\n)*?\*/|//[^\n]*", "", text)
        return re.sub(r'"(?:\\.|[^"\\\n])*"', '""', text)
    return script(text)

# κ comes from prism-code's own BLAKE3 (PRISM_CODE_DIR: the installed package, pinned in hosts/web/toolchain/listing.json),
# so the gate carries no second implementation of the hash.
def kappas_at(ref, paths):
    """BLAKE3 κ of each path's bytes at ref (None: the working tree), in one node process; None where it is absent."""
    lib = pathlib.Path(os.environ["PRISM_CODE_DIR"]) / "src" / "blake3.mjs"
    blobs = {p: raw_at(ref, p) for p in paths}
    js = ("import(process.argv[1]).then(m => { const d = JSON.parse(require('fs').readFileSync(0, 'utf8'));"
          " console.log(JSON.stringify(Object.fromEntries(Object.entries(d).map(([p, b]) => [p, m.kappa(Buffer.from(b, 'base64'))])))); })")
    import base64
    payload = json.dumps({p: base64.b64encode(b).decode() for p, b in blobs.items() if b is not None})
    out = json.loads(subprocess.run(["node", "-e", js, lib.as_uri()], input=payload, capture_output=True, text=True, check=True).stdout)
    return {p: out.get(p) for p in paths}

def sources_at(ref):
    return {s["name"]: s.get("url") for s in ledger_at(ref).get("source", [])}

def same_repo(url):
    """Whether url names this repository (compared without scheme, credentials, case or a .git suffix)."""
    norm = lambda u: re.sub(r"\.git$", "", re.sub(r"^[a-z+]+://([^@/]*@)?", "", (u or "").strip().lower()).rstrip("/"))
    mine = subprocess.run(["git", "config", "--get", "remote.origin.url"], cwd=ROOT, capture_output=True, text=True).stdout
    return norm(url) in {norm(mine), "github.com/hologram-technologies/hologram"} or norm(url).endswith(":hologram-technologies/hologram")

def source_kappas(url, rev, paths):
    """BLAKE3 of each path as it is in url at rev, fetched now; None for the whole when it cannot be fetched."""
    r = subprocess.run(["git", "fetch", "-q", "--depth", "1", "--no-tags", url, rev], cwd=ROOT, capture_output=True)
    if r.returncode != 0: return None
    return kappas_at(rev, paths)

def allowances_at(ref):
    return {a["name"]: a for a in ledger_at(ref).get("allowance", [])}

def kappa(path):
    lib = pathlib.Path(os.environ["PRISM_CODE_DIR"]) / "src" / "blake3.mjs"
    js = "import(process.argv[1]).then(m => console.log(m.kappa(require('fs').readFileSync(process.argv[2]))))"
    return subprocess.run(["node", "-e", js, lib.as_uri(), str(ROOT / path)], capture_output=True, text=True, check=True).stdout.strip()

# Each is one place the host decides: a conditional, a loop's test, a short-circuit, a default, a filter.
JS = [r"\bif\s*\(", r"\bwhile\s*\(", r"\bcase\b", r"\bcatch\b", r"&&", r"\|\|", r"\?\?", r"(?<!\?)\?(?![.?:])", r"\.filter\(", r"\.find\(", r"\.some\(", r"\.every\("]
RS = [r"\bif\b", r"\bwhile\b", r"=>", r"&&", r"\|\|", r"\?(?=[;.)\s])", r"\.filter\(", r"\.find\(", r"\.unwrap_or"]
PY = [r"\bif\b", r"\belif\b", r"\bwhile\b", r"\bexcept\b", r"\band\b", r"\bor\b"]
SH = [r"\bif\b", r"\belif\b", r"\bwhile\b", r"\buntil\b", r"\bcase\b", r"&&", r"\|\|"]
C = [r"\bif\b", r"\bwhile\b", r"\bfor\b", r"\bswitch\b", r"&&", r"\|\|", r"\?"]

def count_text(text, path):
    code = code_of(text, path)
    pats = PY if path.endswith(".py") else RS if path.endswith(".rs") else SH if path.endswith((".sh", ".bash", ".pl")) else C if path.endswith((".c", ".lean")) else [r"@media\b"] if path.endswith(".css") else JS
    return sum(len(re.findall(p, code)) for p in pats)

def prism(module, js, given, *args):
    """What a line of node says of one of prism-code's own modules, given JSON; None where it fails."""
    lib = pathlib.Path(os.environ["PRISM_CODE_DIR"]) / module
    r = subprocess.run(["node", "-e", f"import(process.argv[1]).then({js}).then(v => console.log(JSON.stringify(v)))", lib.as_uri(), *args], input=json.dumps(given).encode(), capture_output=True)
    return json.loads(r.stdout.decode("utf-8")) if r.returncode == 0 else None

def proves(root):
    """Whether prism-code check, run now, proves every theorem of the model in root's app: of that folder, and by no kept build."""
    r = subprocess.run(["node", str(pathlib.Path(os.environ["PRISM_CODE_DIR"]) / "bin" / "prism-code.mjs"), "check", "--project", "app", "--json"], cwd=ROOT / root, capture_output=True, env={**os.environ, "PRISM_TELEMETRY": "0"})
    try: said = json.loads(r.stdout.decode("utf-8"))
    except ValueError: return False
    return r.returncode == 0 and said.get("ok") is True and "reused" not in said["summary"]

def placed(node, module):
    """A typed term, every function in it named with its module."""
    if isinstance(node, list): return [placed(part, module) for part in node]
    if not isinstance(node, dict): return node
    return {k: {"module": module, **v} if k == "function" else placed(v, module) for k, v in node.items()}

def valued(modules, term, swap=None):
    """The bytes a closed term has, run by prism-code's evaluator as the whole answer of the model's app, whose entry must be App.dispatch; swap gives one function another body."""
    s = json.loads(json.dumps(modules))
    for m in s["modules"]:
        for d in m["semantic"]["declarations"]:
            if (m["name"], d["name"]) == ("App", "dispatch"): d["body"] = term
            if swap and (m["name"], d["name"]) == swap[0]: d["body"] = swap[1]
    out = prism("src/journey/model-eval.mjs", "m => { const p = m.modelProgram(JSON.parse(require('fs').readFileSync(0, 'utf8'))); return [p.entry, Buffer.from(p.dispatch(new Uint8Array())).toString('hex')]; }", s)
    return bytes.fromhex(out[1]) if out and out[0] == "App::dispatch" else None

nat = lambda n: {"kind": "nat", "value": str(n)}
call = lambda at, args: {"kind": "call", "function": {"module": at[0], "name": at[1]}, "arguments": args}

count = lambda name, *args: {"kind": "primitive", "operation": name, "arguments": list(args), "result": {"kind": "nat"}}

def joined(parts):
    """The bytes of the parts in order, as one term no deeper than it must be."""
    if len(parts) == 1: return parts[0]
    half = len(parts) // 2
    return {"kind": "primitive", "operation": "append", "result": {"kind": "bytes"}, "arguments": [joined(parts[:half]), joined(parts[half:])]}

def unproved(f, row, checked={}):
    """What is missing before a list counts as its model's, or None."""
    root, _, inner = str(row.get("from", "")).partition("/app/src/")
    theorem, kept, rule = (tuple(str(row.get(k, "")).rpartition(".")[::2]) for k in ("theorem", "kept", "rule"))
    if not (root.startswith("model/") and (ROOT / root).resolve() == ROOT / root and inner.endswith(".lex.tex") and all((*theorem, *kept, *rule)) and inner[:-len(".lex.tex")].replace("/", ".") == theorem[0]): return "names its theorem and that theorem's module under model/ (from), the theorem of the numbers kept (kept) and its rule (rule)"
    shipped = raw_at(None, f) or b""
    form = re.fullmatch(rb"((?:0|[1-9][0-9]{0,3})(?: (?:0|[1-9][0-9]{0,3}))*)\n([0-9]+)", shipped)
    if not form: return "is not the last number listed for each input, a line end and one digit for each request"
    last, digits = [int(n) for n in form[1].split()], form[2].decode()
    asked = list(itertools.islice(itertools.product(*(range(n + 1) for n in last)), MOST + 1))
    if len(asked) > MOST: return f"lists more than {MOST} answers"
    if len(asked) != len(digits): return f"holds {len(digits)} answers for {len(asked)} requests"
    snapshot = prism("src/journey/lexlean-wasm.mjs", "m => m.wasmSnapshot(process.argv[2]).then(r => r.ok ? r.snapshot : null)", None, str(ROOT / root / "app"))
    if not snapshot: return f"LexLean does not accept the model {root}"
    held = {}
    for m in snapshot["modules"]:
        for d in placed(m["semantic"]["declarations"], m["name"]): held.setdefault((m["name"], d["name"]), []).append(d)
    for at, kind in ((theorem, "theorem"), (kept, "theorem"), (rule, "definition")):
        if [d["kind"] for d in held.get(at, [])] != [kind]: return f"the model {root} builds no one {kind} {'.'.join(at)}"
    said, past, judge = (held[at][0] for at in (theorem, kept, rule))
    if not set(said.get("axioms", []) + past.get("axioms", [])) <= {"propext", "Quot.sound", "Classical.choice"}: return "a theorem rests on an axiom beyond Lean's three"
    if [p["type"] for p in judge["parameters"]] != [{"kind": "nat"}] * len(last) or judge["result"] != {"kind": "nat"}: return f"{row['rule']} is not {len(last)} whole numbers to a whole number"
    text, stated = said["statement"].get("left", {}), said["statement"].get("right", {})
    if said["parameters"] or said["statement"]["kind"] != "eq" or text != call((theorem[0], text.get("function", {}).get("name")), []) or stated.get("kind") != "bytes": return f"{row['theorem']} does not say that a text of its module is exactly some bytes"
    if bytes.fromhex(stated["hex"]) != shipped: return f"its bytes are not the ones {row['theorem']} states"
    # The other theorem, whole: rule(x...) = table(atMost(last, x)...). Keeping a number twice is keeping it once, so whatever the table, a larger number gets the last one's answer.
    numbers = [{"kind": "var", "name": p["name"]} for p in past["parameters"]]
    table = past["statement"].get("right", {})
    clamps = table.get("arguments", [])
    whole = (len({n["name"] for n in numbers}) == len(numbers) == len(clamps) == len(last) and all(p["type"] == {"kind": "nat"} for p in past["parameters"])
             and past["statement"] == {"kind": "eq", "left": call(rule, numbers), "right": call(tuple(table.get("function", {}).values()), clamps)})
    if not whole: return f"{row['kept']} does not say that {row['rule']} answers from each number kept to the last listed"
    for i, (clamp, n) in enumerate(zip(clamps, last), 1):
        most = held.get(tuple(clamp.get("function", {}).values()), [{}])[0]
        a, b = ([{"kind": "var", "name": p["name"]} for p in most.get("parameters", [])] + [None] * 2)[:2]
        if most.get("body") != {"kind": "if", "condition": {"kind": "ble", "left": a, "right": b}, "then_value": a, "else_value": b} or a == b or clamp["arguments"][1:] != [numbers[i - 1]]: return f"{row['kept']} does not keep input {i} to a last number"
        stop = clamp["arguments"][0]
        stop = held.get(tuple(stop["function"].values()), [{}])[0].get("body") if stop["kind"] == "call" and not stop["arguments"] else stop
        if stop != nat(n): return f"{row['kept']} keeps input {i} to another last number than the {n} listed"
    if valued(snapshot, {"kind": "bytes", "hex": "31"}) != b"1": return f"prism-code cannot run the model {root} from App.dispatch, its app's entry"
    # The rule replaced by one decimal digit of its request's place, ones first: no digit is typed, and each request stands in its place.
    place = nat(0)
    for p, n in zip(judge["parameters"], last): place = {"kind": "add", "left": count("multiply", place, nat(n + 1)), "right": {"kind": "var", "name": p["name"]}}
    for ten in (10 ** k for k in range(len(str(len(asked) - 1)))):
        if valued(snapshot, text, (rule, count("remainder", count("quotient", place, nat(ten), nat(0)), nat(10), nat(0)))) != form[1] + b"\n" + "".join(str(i // ten % 10) for i in range(len(asked))).encode(): return f"holds an answer that does not come from {row['rule']}, asked for its own request"
    same = lambda given, d: {"kind": "if", "condition": {"kind": "beq", "left": call(rule, [nat(n) for n in given]), "right": nat(d)}, "then_value": {"kind": "bytes", "hex": "31"}, "else_value": {"kind": "bytes", "hex": "30"}}
    agree = valued(snapshot, joined([same(given, d) for given, d in zip(asked, digits)]))
    if agree is None or len(agree) != len(digits): return f"prism-code cannot run {row['rule']} on its requests"
    if agree != b"1" * len(digits): at = next(i for i, b in enumerate(agree) if b != ord("1")); return f"says {digits[at]} for {row['rule']}{asked[at]}, and the model does not"
    if root not in checked: checked[root] = proves(root)
    return None if checked[root] else f"prism-code check, run here, does not prove {root}"

def calls(node):
    """Every function a typed term names, as (module, name)."""
    if isinstance(node, list): return set().union(*map(calls, node))
    if not isinstance(node, dict): return set()
    own = {(node["function"].get("module"), node["function"]["name"])} if isinstance(node.get("function"), dict) else set()
    return own.union(*(calls(v) for v in node.values()))

def choices(text, path):
    """The places a page file chooses by itself: what is counted everywhere, and what only a printed page may not hold."""
    return count_text(text, path) + len(re.findall(CHOICE[path[path.rindex("."):]], code_of(text, path).replace("=>", "")))

def unprinted(f, row, checked={}):
    """What is missing before a page file counts as its model's print, or None. The print is made here, on every run."""
    if not PRINTER["kappa"]: return "no printer is allowed yet (PRINTER in tools/hub/hosts.py)"
    root, _, inner = str(row.get("from", "")).partition("/app/src/")
    page, (prints, form) = tuple(str(row.get("page", "")).rpartition(".")[::2]), PRINTER["prints"][f[f.rindex("."):]]
    if not (root.startswith("model/") and (ROOT / root).resolve() == ROOT / root and inner.endswith(".lex.tex") and all(page) and inner[:-len(".lex.tex")].replace("/", ".") == page[0]): return "names its page (page: Module.name) and that page's module under model/ (from)"
    printer = f"{root}/app/src/{PRINTER['module']}.lex.tex"
    if kappas_at(None, [printer])[printer] != PRINTER["kappa"]: return f"{printer} is not the printer the owner allowed"
    snapshot = prism("src/journey/lexlean-wasm.mjs", "m => m.wasmSnapshot(process.argv[2]).then(r => r.ok ? r.snapshot : null)", None, str(ROOT / root / "app"))
    if not snapshot: return f"LexLean does not accept the model {root}"
    held = {}
    for m in snapshot["modules"]:
        for d in placed(m["semantic"]["declarations"], m["name"]): held.setdefault((m["name"], d["name"]), []).append(d)
    at = (PRINTER["module"], prints)
    if [(d["kind"], len(d["parameters"])) for d in held.get(at, [])] != [("definition", 1)]: return f"the printer has no one function {prints} of one page"
    if [(d["kind"], len(d["parameters"])) for d in held.get(page, [])] != [("definition", 0)]: return f"the model {root} builds no one page {row['page']}"
    if held[page][0]["result"] != {"arguments": [], "kind": "named", "member": {"module": PRINTER["module"], "name": form}}: return f"{row['page']} is not a page of the printer's own type {form}: finished text is no page"
    if any(m != PRINTER["module"] for k, ds in held.items() if k[0] == PRINTER["module"] for m, _ in calls(ds)): return "the printer calls a function outside its own file, which its address does not hold"
    if valued(snapshot, {"kind": "bytes", "hex": "31"}) != b"1": return f"prism-code cannot run the model {root} from App.dispatch, its app's entry"
    fresh = valued(snapshot, call(at, [call(page, [])]))
    if not fresh: return f"prism-code cannot print {row['page']}"
    if raw_at(None, f) != address(None, row) + fresh: return f"its bytes are not {row['page']} printed afresh under its module's address"
    if choices(fresh.decode("utf-8", "replace"), f): return "it makes a choice of its own: every choice in a printed page is a look-up in a rule's list of answers"
    if root not in checked: checked[root] = proves(root)
    return None if checked[root] else f"prism-code check, run here, does not prove {root}"

def relabelled(ref):
    """Printed page files that were hand-written at ref, by their path or by their bytes."""
    pages, then = pages_at(None), held_at(ref, imported_at(ref)[0])
    if not pages: return []
    body = lambda b: b.partition(b"\n")[2]
    texts = {t for p in files_at(ref)[0] if p.endswith(HOST) and p not in then for b in [raw_at(ref, p)] for t in (b, body(b))} - {b""}
    return sorted(p for p in pages if (raw_at(ref, p) is not None and p not in then) or p not in then and {raw_at(None, p), body(raw_at(None, p) or b"")} & texts)

def branches(path):
    return count_text((ROOT / path).read_text(encoding="utf-8"), path)

def language_of(path, raw):
    """The programming language of a tracked file, or None."""
    name = path.rsplit("/", 1)[-1]
    for ext, lang in ((".mjs", "javascript"), (".js", "javascript"), (".cjs", "javascript"), (".ts", "typescript"),
                      (".py", "python"), (".rs", "rust"), (".html", "html"), (".sh", "shell"), (".bash", "shell"),
                      (".pl", "perl"), (".c", "c"), (".css", "css"), (".nsh", "nsis"), (".lean", "lean")):
        if path.endswith(ext): return lang
    if name in ("Dockerfile", "Caddyfile"): return "config-script"
    if raw and raw.startswith(b"#!"):
        line = raw.split(b"\n", 1)[0].decode("utf-8", "replace").lower()
        return "python" if "python" in line else "shell" if any(s in line for s in ("sh", "bash")) else "script"
    return None

def exception_of(path):
    """Today's allowed classes, listed as exceptions, not as LexLean. An interpreter is not one of them."""
    if any(s in "/" + path for s in IMPORTED) or path.startswith("vendor/"): return "third-party"
    if is_test(path) or "/fixtures/" in path or path.startswith("fixtures/"): return "test"
    if path.startswith(".github/") or path.startswith("deploy/"): return "ci"
    if path.startswith("docs/") or path.endswith(".md"): return "documentation"
    return None

def inventory_at(ref, held):
    """Debt and listed exceptions at ref: files, lines, branches, and the same by language and exception."""
    names, _ = files_at(ref)
    debt, excepted, langs = {}, {k: {"files": 0, "lines": 0, "branches": 0} for k in ("third-party", "test", "ci", "documentation")}, {}
    for p in names:
        raw = raw_at(ref, p)
        lang = language_of(p, raw)
        if not lang: continue
        text = (raw or b"").decode("utf-8", "replace")
        rec = {"lang": lang, "lines": len(text.splitlines()), "branches": count_text(text, p if "." in p.rsplit("/", 1)[-1] else p + ".sh"), "bytes": raw or b""}
        langs[lang] = langs.get(lang, 0) + 1
        klass = exception_of(p)
        if p in held or klass:
            bucket = excepted[klass or "third-party"]
            bucket["files"] += 1; bucket["lines"] += rec["lines"]; bucket["branches"] += rec["branches"]
            continue
        if p == SELF: continue
        debt[p] = rec
    totals = {"files": len(debt), "lines": sum(r["lines"] for r in debt.values()), "branches": sum(r["branches"] for r in debt.values())}
    return {"debt": debt, "excepted": excepted, "langs": langs, "totals": totals}

def g1_flags(ref):
    """Flags the LexLean rule judges, measured here. The measurement is tested; the decision is the model's."""
    flags = {"missing": 0, "new": 0, "count": 0, "branch": 0, "evasion": 0, "claim": 0}
    notes = []
    if not ref or subprocess.run(["git", "cat-file", "-e", f"{ref}^{{commit}}"], cwd=ROOT, capture_output=True).returncode:
        flags["missing"] = 1
        notes.append(GATE_SAY[1])
        return flags, notes, None, None
    held_now, held_then = held_at(None, imported_at(None)[0]), held_at(ref, imported_at(ref)[0])
    now, then = inventory_at(None, held_now), inventory_at(ref, held_then)
    gone = {p: r for p, r in then["debt"].items() if p not in now["debt"]}
    came = {p: r for p, r in now["debt"].items() if p not in then["debt"]}
    moved = set()
    for p, r in came.items():
        match = next((q for q, s in gone.items() if s["bytes"] == r["bytes"] and q not in moved), None)
        if match: moved.add(match)
        else:
            flags["new"] = 1
            notes.append(f"NEW FILE  {p}: {GATE_SAY[2].split('  ', 1)[1]}")
    for p, r in now["debt"].items():
        was = then["debt"].get(p)
        if was and r["branches"] > was["branches"]:
            flags["branch"] = 1
            notes.append(f"BRANCH   {p}: {was['branches']} at {ref}, {r['branches']} now: move the decision into LexLean")
    if any(now["totals"][k] > then["totals"][k] for k in ("files", "lines", "branches")):
        flags["count"] = 1
        notes.append(f"ROSE     files {then['totals']['files']}->{now['totals']['files']}, lines {then['totals']['lines']}->{now['totals']['lines']}, branches {then['totals']['branches']}->{now['totals']['branches']}: {GATE_SAY[3].split('  ', 1)[1]}")
    names_now, names_then = set(files_at(None)[0]), set(files_at(ref)[0])
    for p, r in gone.items():
        if p in moved: continue
        if p in names_now and p not in now["debt"]:
            flags["evasion"] = 1
            notes.append(f"EVASION  {p}: still here, no longer counted: {GATE_SAY[5].split('  ', 1)[1]}")
        elif p not in names_now:
            hidden = [q for q in names_now - names_then if (raw_at(None, q) or b"") == r["bytes"] or r["bytes"][:80] in (raw_at(None, q) or b"")]
            if hidden:
                flags["evasion"] = 1
                notes.append(f"EVASION  {p}: its bytes now sit in {hidden[0]}: {GATE_SAY[5].split('  ', 1)[1]}")
    if now["totals"]["lines"] < then["totals"]["lines"] and now["totals"]["branches"] >= then["totals"]["branches"] and not (set(gone) - moved):
        flags["evasion"] = 1
        notes.append(f"EVASION  lines fell and branches did not: {GATE_SAY[5].split('  ', 1)[1]}")
    for attr in (p for p in names_now if p.endswith(".gitattributes") or p == ".gitattributes"):
        text, before = (raw_at(None, attr) or b"").decode("utf-8", "replace"), (raw_at(ref, attr) or b"").decode("utf-8", "replace")
        added = [ln for ln in text.splitlines() if ln not in before.splitlines() and re.search(r"linguist-(generated|vendored|documentation|detectable)", ln)]
        if added:
            flags["evasion"] = 1
            notes.append(f"EVASION  {attr}: linguist override {added[0]!r}: count the file; do not hide it")
    for p in names_now:
        if not p.endswith(".tex"): continue
        text = (raw_at(None, p) or b"").decode("utf-8", "replace")
        before = (raw_at(ref, p) or b"").decode("utf-8", "replace")
        if text != before and (re.search(r"(?m)^(?:function |module\.exports|def |#!/)", text) or "if (" in text and "\\begin{lexlean}" not in text):
            flags["evasion"] = 1
            notes.append(f"EVASION  {p}: code wrapped as text: put the behaviour in a LexLean model")
    for p in names_now - names_then:
        if exception_of(p) == "third-party" and p not in imported_at(None)[0] and language_of(p, raw_at(None, p)):
            flags["claim"] = 1
            notes.append(f"CLAIM    {p}: marked third-party without a verified source: cite the upstream bytes or count it")
        if "/vendor/" in "/" + p and language_of(p, raw_at(None, p)) and p not in imported_at(None)[0]:
            flags["claim"] = 1
            notes.append(f"CLAIM    {p}: vendored without a recorded source: cite the upstream revision and hash")
    rows = ledger(LEDGER.read_text(encoding="utf-8")) if LEDGER.exists() else {}
    for p, r in rows.items():
        if r.get("generated") and p not in held_now and (ROOT / p).is_file():
            flags["claim"] = 1
            notes.append(f"CLAIM    {p}: generated is not verified: name the LexLean source and reproduce the file from it")
        if r.get("class") in ("interpreter", "host-interpreter", "runtime"):
            notes.append(f"COUNTED  {p}: a hand-written interpreter or host still counts; interpreting a model does not exempt it")
    return flags, notes, now, then

def gate_digit(flags):
    """The proved list's answer for these flags, or None when the list is not here."""
    raw = raw_at(None, GATE_ANSWERS)
    if raw is None: return None
    form = re.fullmatch(rb"((?:0|[1-9][0-9]{0,3})(?: (?:0|[1-9][0-9]{0,3}))*)\n([0-9]+)", raw)
    if not form: return None
    last, digits = [int(n) for n in form[1].split()], form[2]
    kept = [min(flags[k], last[i]) for i, k in enumerate(("missing", "new", "count", "branch", "evasion", "claim"))]
    idx = 0
    for n, m in zip(kept, last): idx = idx * (m + 1) + n
    return digits[idx] - 48 if idx < len(digits) else None

def report_g1(then, now):
    if not now: return
    t, n = (then or now)["totals"], now["totals"]
    print(f"report   hand-written files {t['files']} before, {n['files']} after, change {n['files'] - t['files']}, remaining {n['files']}")
    print(f"report   hand-written lines {t['lines']} before, {n['lines']} after, change {n['lines'] - t['lines']}, remaining {n['lines']}")
    print(f"report   hand-written branches {t['branches']} before, {n['branches']} after, change {n['branches'] - t['branches']}, remaining {n['branches']}")
    print("report   languages " + ", ".join(f"{k} {v}" for k, v in sorted(now["langs"].items())))
    for k, v in now["excepted"].items():
        print(f"report   exception {k}: {v['files']} files, {v['lines']} lines, {v['branches']} branches (listed, not LexLean)")
    print("report   proved: HostGate.judge theorems. tested: this checker. generated: host-gate.answers from the model.")

def ledger(text):
    return {r["file"]: r for r in tomllib.loads(text).get("host", [])}

def main():
    # The counter's own cases, run first: equal patterns count the same, and code beside a pattern still counts.
    for a, b in (("x = /(\\*\\.)?y/;", "x = /(\\*\\.|)y/;"), ("x = /a?b/;", 'x = "";'),
                 ("x = a / b ? c : d; // a/b", "x = a ? c : d;"), ("x = /\"/; y = a ? b : c;", 'x = ""; y = a ? b : c;')):
        if count_text(a, "t.mjs") != count_text(b, "t.mjs"): print(f"COUNTER  {a!r} and {b!r} count differently"); return 1
    # A pin leaves the stored count only beside the bytes it names, and only when it names a kernel file.
    x = "sha256:" + hashlib.sha256(b"x").hexdigest()
    pin = lambda holo: json.dumps({"holo": holo, "blake3": "blake3:" + "0" * 64, "sha256": x, "note": "sha256:" + "1" * 64})
    for holo, held, want in (("kernels/k.holo", b"x", 1), ("kernels/k.holo", b"y", 3), ("index.html", b"x", 3)):
        if stored(pin(holo), PINS, lambda p: held) != want: print(f"COUNTER  a pin naming {holo} beside {held!r} does not count {want}"); return 1
    files, rows, bad = in_scope(), ledger(LEDGER.read_text(encoding="utf-8")) if LEDGER.exists() else {}, 0
    generated = {f for f, r in rows.items() if r.get("generated")}
    for r in tomllib.loads(LEDGER.read_text(encoding="utf-8")).get("imported", []):
        if "record" in r and not (ROOT / r["record"]).is_file(): print(f"STALE    {r['record']}: imported record is not here"); bad += 1
        if "file" in r and not (ROOT / r["file"]).is_file(): print(f"STALE    {r['file']}: imported row names no file"); bad += 1
    for f, (source, rev, h) in recorded_at(None).items():
        if not (source and rev and h): print(f"SOURCE   {f}: an imported file names its source, revision and SHA-256"); bad += 1
        if f.startswith(SCOPE): print(f"IMPORTED {f}: inside the hub's scope every file is the model's or counted"); bad += 1
    counted = {f: (0 if is_test(f) or f in generated else branches(f)) for f in files}
    for f in sorted(generated):
        r, k = rows[f], kappa(f)
        check = ROOT / ".github" / "workflows" / str(r.get("checked_by", ""))
        answers, page = f.endswith(LIST), f.endswith(PAGE)
        if not (answers or page or f.endswith(".rs")): print(f"GENERATED {f}: only Rust, a rule's list of answers, and a page file this gate prints afresh, are declared generated"); bad += 1
        why = unproved(f, r) if answers else unprinted(f, r) if page else None
        if why: print(f"{'UNPRINTED' if page else 'UNPROVED'} {f}: {why}"); bad += 1
        elif page: print(f"PRINTED  {f}: 0 choices of its own, printed afresh from {r['from']}; generated, not proved")
        if r.get("kappa") != k: print(f"KAPPA    {f}: ledger {r.get('kappa')}, bytes {k}"); bad += 1
        if not (answers or page) and (not check.is_file() or f not in check.read_text(encoding="utf-8") and f.rsplit("/", 1)[0] + "/" not in check.read_text(encoding="utf-8")):
            print(f"UNCHECKED {f}: checked_by must name a workflow that re-projects this file"); bad += 1
        if not r.get("from"): print(f"SOURCE   {f}: a generated file names the LexLean module it is projected from"); bad += 1
    if "--write" in sys.argv:
        print("\n".join(f"{counted[f]:5d} {f}" for f in files)); return 0
    if "--repo" in sys.argv:
        areas = {}
        print("\n".join(f"{v:7d} {k}" for k, v in repo_counts(areas=areas).items()))
        print("\nhand-written branches by area, outside the ledger:")
        print("\n".join(f"{v:7d} {k}" for k, v in sorted(areas.items(), key=lambda kv: -kv[1]) if v))
        inv = inventory_at(None, held_at(None, imported_at(None)[0]))
        report_g1(inv, inv)
        return 0
    for f in files:
        if f not in rows: print(f"MISSING  {f}: no row in model/network/hub/model/hosts.toml"); bad += 1
        elif rows[f].get("branches") != counted[f]: print(f"DIFFERS  {f}: ledger {rows[f].get('branches')}, counted {counted[f]}"); bad += 1
        elif rows[f].get("lines") != len((ROOT / f).read_text(encoding="utf-8").splitlines()): print(f"LINES    {f}: ledger {rows[f].get('lines')} lines, file {len((ROOT / f).read_text(encoding='utf-8').splitlines())}"); bad += 1
    for f in files_at(None)[0]:
        if f.endswith(LIST) and f not in generated: print(f"MISSING  {f}: a list of answers ships only with a row that names its theorems"); bad += 1
    for f in rows:
        if f not in counted and not (f in generated and (ROOT / f).is_file()): print(f"STALE    {f}: in the ledger, not in the project"); bad += 1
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
    if "--require-base" in sys.argv and "--base" not in sys.argv:
        print(GATE_SAY[1]); return 1
    if "--base" in sys.argv:
        ref = sys.argv[sys.argv.index("--base") + 1]
        if not ref or subprocess.run(["git", "cat-file", "-e", f"{ref}^{{commit}}"], cwd=ROOT, capture_output=True).returncode:
            print(GATE_SAY[1]); return 1
        for path in LEDGERS:
            base = subprocess.run(["git", "show", f"{ref}:{path}"], cwd=ROOT, capture_output=True, text=True)
            if base.returncode == 0: break
        if base.returncode == 0:
            # The gate itself is listed and counted exactly, but kept out of the total: it must grow when the owner's
            # rules do, and every change to it is a change to the gate that review sees.
            # Both sides are classified by this change's ledger: a file it newly marks generated is left out of the base
            # too, so the reclassification moves nothing by itself and every branch added anywhere still shows.
            was = sum(r.get("branches", 0) for f, r in ledger(base.stdout).items() if f != SELF and f not in generated)
            now = sum(n for f, n in counted.items() if f != SELF)
            if now > was: print(f"ROSE     host branches {was} at {ref}, {now} now: move the decision into LexLean"); bad += 1
            else: print(f"total    {now} host branches ({was} at {ref}; target {TARGET}, {now - TARGET} to go)")
            allowed, was_a, is_a = set(), allowances_at(ref), allowances_at(None)
            for name, a in was_a.items():
                if is_a.get(name) != a: print(f"ALLOWANCE {name}: a landed allowance stays exactly as it was merged, so it is never used again"); bad += 1
            for name in sorted(set(is_a) - set(was_a)):
                a = is_a[name]; listed = {r["file"]: r.get("kappa") for r in a.get("file", [])}
                if not (a.get("source") and a.get("rev") and a.get("approved") and listed):
                    print(f"ALLOWANCE {name}: names its source, pinned rev, the owner's words (approved) and its files"); bad += 1
                print(f"ALLOWANCE {name}: new here, {len(listed)} files from {a.get('source')}@{a.get('rev')}; {a.get('approved')}; it applies once it is in the base")
                for f in sorted(f for f in listed if raw_at(None, f) is not None):
                    print(f"ALLOWANCE {f}: lands with its own allowance; the allowance lands alone first, so no change allows itself"); bad += 1
                names_at_base = files_at(ref)[0]
                base_hosts = [p for p in names_at_base if p.endswith(HOST) and not any(s in "/" + p for s in IMPORTED)]
                copies = set(kappas_at(ref, base_hosts).values())
                for f, k in sorted(listed.items()):
                    if f.endswith(HOST) and k in copies: print(f"COPY     {f}: its bytes are a hand-written file already in {ref}; a copy is never allowed"); bad += 1
                if a.get("source") == "named": continue
                url, prefix = sources_at(ref).get(a.get("source")), a.get("prefix", "")
                if url and same_repo(url): print(f"SOURCE   {name}: {a.get('source')} is this repository; a copy within Hologram is never an import"); bad += 1; continue
                if not url: print(f"SOURCE   {name}: {a.get('source')} is not a [[source]] in {ref}; a source is named before an allowance uses it"); bad += 1; continue
                if any(not f.startswith(prefix) for f in listed): print(f"SOURCE   {name}: every file sits under its prefix {prefix!r}"); bad += 1; continue
                there = source_kappas(url, str(a.get("rev")), [f[len(prefix):] for f in listed])
                if there is None: print(f"SOURCE   {name}: {a.get('rev')} could not be fetched from {url}; an allowance is proved against its source or refused"); bad += 1; continue
                for f, k in sorted(listed.items()):
                    if there[f[len(prefix):]] != k: print(f"SOURCE   {f}: {url}@{a.get('rev')} has {there[f[len(prefix):]]}, the row claims {k}"); bad += 1
            for name in sorted(set(is_a) & set(was_a)):
                listed = {r["file"]: r.get("kappa") for r in is_a[name].get("file", [])}
                due = [f for f in listed if raw_at(ref, f) is None]
                arriving = [f for f in due if raw_at(None, f) is not None]
                if not arriving: continue
                print(f"ALLOWANCE {name}: {len(arriving)} of its files arrive here")
                now_k = kappas_at(None, arriving)
                for f in sorted(due):
                    if f not in arriving: print(f"MISSING  {f}: listed in allowance {name}; its files arrive together"); bad += 1
                    elif now_k[f] != listed[f]: print(f"EDITED   {f}: not the bytes allowance {name} names, so it counts as hand-written")
                    else: allowed.add(f)
            edited, held = [], held_at(None, imported_at(None)[0])
            for f in sorted(held - held_at(ref, imported_at(ref)[0])):
                print(f"HELD     {f}: newly cited or generated here; left out on both sides, so it moves no count")
            # An edited import was cited at the base and is hand-written now: left out of the base, it shows whole.
            now_repo = repo_counts(edited=edited, held=held, allowed=allowed)
            # What the base's own ledger held is left out there too, under the path it had: a generated file that moves
            # changes no count, and one that turns hand-written shows whole.
            then = repo_counts(ref, held=held | set(edited) | held_at(ref, imported_at(ref)[0]))
            for f in edited: print(f"EDITED   {f}: its bytes are not the recorded upstream's, so it counts as hand-written")
            was_in, is_in = imported_at(ref)[0], imported_at(None)[0]
            for f, (rev, h) in is_in.items():
                if f in was_in and was_in[f][1] != h and was_in[f][0] == rev:
                    print(f"REIMPORT {f}: its hash changed but its upstream revision {rev} did not: an edit, not an import"); bad += 1
            # Citing a file already here is a reclassification; outside code new since the base is a rise in imports.
            # A file is moved, not new, when its bytes were at the base and no base path still holds them: a rename
            # passes, a second copy of the same outside code does not.
            held_then = lambda h: [p for p, (_, k) in was_in.items() if k == h]
            moved = lambda h: held_then(h) and not any((b := raw_at(None, p)) is not None and hashlib.sha256(b).hexdigest() == h for p in held_then(h))
            for f in sorted(f for f, (_, h) in is_in.items() if raw_at(ref, f) is None and not moved(h)):
                print(f"ROSE     imported {f}: outside code new since {ref}: bring the behavior in by its model"); bad += 1
            for k, v in now_repo.items():
                if k.startswith("imported"): print(f"repo     {k} {v} ({then[k]} at {ref})")
                elif v > then[k]: print(f"ROSE     {k} {then[k]} at {ref}, {v} now: generate it from the model"); bad += 1
                else: print(f"repo     {k} {v} ({then[k]} at {ref}; target {TARGET})")
        for f in relabelled(ref): print(f"RELABEL  {f}: hand-written at {ref}, by its path or its bytes: a printed page is a new file, and the old one goes"); bad += 1
        flags, notes, now_inv, then_inv = g1_flags(ref)
        report_g1(then_inv, now_inv)
        for line in notes: print(line)
        if (ROOT / GATE_ANSWERS).is_file():
            row = ledger(LEDGER.read_text(encoding="utf-8")).get(GATE_ANSWERS) if LEDGER.exists() else None
            why = unproved(GATE_ANSWERS, row or {})
            if why: print(f"UNPROVED {GATE_ANSWERS}: {why}"); bad += 1
            decided = gate_digit(flags)
            if decided is None: print(f"UNPROVED {GATE_ANSWERS}: the proved list does not answer"); bad += 1
            elif decided: print(GATE_SAY.get(decided, f"REFUSED  HostGate.judge answered {decided}")); bad += 1
            elif any(flags.values()): print("REFUSED  the checker and HostGate.judge disagree"); bad += 1
        elif any(flags.values()):
            bad += 1
    total = sum(counted.values())
    print(f"{'FAILED' if bad else 'ok'}     {len(files)} host files, {total} branches")
    return 1 if bad else 0

sys.exit(main())
