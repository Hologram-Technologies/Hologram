"""Puts Q into Hologram's agent kernel (agent/), so holohub.io and the Hologram app load one Q by one κ.

gen_qhub.py writes Q's three modules under qhub/app/src. This script carries them into agent/app/src as
HolospaceQ (the rules), HolospaceQProofs (the guarantees) and HolospaceQText (the words, the answers and the
twelve languages), and makes the agent kernel answer Q's word:

    q <Q's own request>        for example "q 1 2 1 1 0 0 0 100 0\\nexplain this model"

Every other word of the agent kernel is untouched and still refused above 112 bytes; only a request that starts
with "q " may be longer (Q's own dispatch holds it to its own limit). Q's acceptance vectors join the agent
kernel's, each request with "q " in front, and Q's register rows and scenarios join the agent project's.
Run it after gen_qhub.py; it starts from the agent kernel as git has it, so running it twice gives the same files.
"""
import pathlib
import re
import subprocess

REPO = pathlib.Path(__file__).resolve().parents[2]
QSRC = REPO / "qhub" / "app" / "src"
AGENT = REPO / "agent"
ASRC = AGENT / "app" / "src"


def original(path):
    """The file as the branch's last commit has it, before Q was put in (so the script can run again)."""
    rel = path.relative_to(REPO).as_posix()
    base = subprocess.run(["git", "-C", str(REPO), "merge-base", "HEAD", "origin/main"], capture_output=True, text=True, check=True).stdout.strip()
    return subprocess.run(["git", "-C", str(REPO), "show", f"{base}:{rel}"], capture_output=True, check=True).stdout.decode("utf-8")


def write(path, text):
    path.write_text(text, encoding="utf-8", newline="\n")


def defn_span(src, name):
    """Start and end of `definition{ name: <name>, ... }` in src (end after its closing line)."""
    i = src.index(f"definition{{\n  name: {name},")
    j = src.index("\n}\n", i) + 3
    return i, j


# 1. Q's modules, renamed into the agent project.
rules = (QSRC / "QHub.lex.tex").read_text(encoding="utf-8")
proofs = (QSRC / "QHubProofs.lex.tex").read_text(encoding="utf-8")
app = (QSRC / "App.lex.tex").read_text(encoding="utf-8")

rules = rules.replace("\\begin{lexlean}{QHub}", "\\begin{lexlean}{HolospaceQ}", 1)
proofs = (proofs.replace("\\begin{lexlean}{QHubProofs}", "\\begin{lexlean}{HolospaceQProofs}", 1)
          .replace("\\importmodule{QHub}", "\\importmodule{HolospaceQ}").replace("QHub::", "HolospaceQ::"))

# Q's vectors, read back from its own application before that definition is dropped.
a0, a1 = defn_span(app, "application")
pairs = re.findall(r"request := 0x([0-9a-f]*), response := 0x([0-9a-f]*)", app[a0:a1])
assert pairs, "no vectors in Q's application"
text = app[:a0] + app[a1:]
text = (text.replace("\\begin{lexlean}{App}", "\\begin{lexlean}{HolospaceQText}", 1)
        .replace("\\importmodule{QHub}", "\\importmodule{HolospaceQ}").replace("QHub::", "HolospaceQ::"))
d0, d1 = defn_span(text, "dispatch")
text = text[:d0] + text[d0:d1].replace("name: dispatch,", "name: qDispatch,", 1) + text[d1:]
# Whether a request is Q's: it starts with "q ". Only such a request may pass the agent kernel's 112-byte bound.
text = text.replace("\\end{semanticmodule}", """definition{
  name: qIsQ,
  parameters: [value : Bytes],
  result: Bool,
  body: (match (byteAt value 0)
    | Option.none => false
    | Option.some c => (if (c =? 113) then (match (byteAt value 1)
      | Option.none => false
      | Option.some d => (d =? 32)) else false)),
  axioms: [Quot.sound, propext]
}

\\end{semanticmodule}""", 1)

write(ASRC / "HolospaceQ.lex.tex", rules)
write(ASRC / "HolospaceQProofs.lex.tex", proofs)
write(ASRC / "HolospaceQText.lex.tex", text)

# 2. The agent kernel's router: the word q goes to Q; a Q request may be longer than the other words'.
agent = original(ASRC / "HolospaceAgent.lex.tex")
agent = agent.replace("\\importmodule{HolospaceArrive}\n", "\\importmodule{HolospaceArrive}\n\\importmodule{HolospaceQText}\n", 1)
r0, r1 = defn_span(agent, "route")
route = agent[r0:r1]
b = route.index("body: (") + len("body: ")
e = route.index(",\n  axioms")
route = route[:b] + "(if (prim equal word 0x71 : Bool) then (HolospaceQText::qDispatch rest) else " + route[b:e] + ")" + route[e:]
agent = agent[:r0] + route + agent[r1:]
old = "body: (if (112 <? (Foundation.Bytes::byteLength value)) then 0x696e76616c6964 else"
assert agent.count(old) == 1
agent = agent.replace(old, "body: (if ((112 <? (Foundation.Bytes::byteLength value)) && (if (HolospaceQText::qIsQ value) then false else true)) then 0x696e76616c6964 else", 1)
# Q's vectors first, then the agent kernel's own.
k = agent.index("acceptanceVectors := ") + len("acceptanceVectors := ")
qvec = "".join(f"(cons (record Foundation.View.Text.V1.Model::AcceptanceVector {{request := 0x7120{rq}, response := 0x{rs}}}) " for rq, rs in pairs)
close = ")" * len(pairs)
end = agent.index(", entryRoot", k)
agent = agent[:k] + qvec + agent[k:end] + close + agent[end:]
# Q answers are up to about 3 KiB and its requests up to 1,026 bytes with the word.
for field, least in (("requestMaximum", 2048), ("responseMaximum", 4096), ("guestAllocationMaximum", 4096)):
    m = re.search(field + r" := \((\d+) : UInt32\)", agent)
    if m and int(m.group(1)) < least:
        agent = agent[:m.start(1)] + str(least) + agent[m.end(1):]
write(ASRC / "HolospaceAgent.lex.tex", agent)

# 3. The project: Q's modules are entrypoints.
toml = original(AGENT / "app" / "lexlean.toml")
m = re.search(r'entrypoints = \[(.*?)\]', toml)
entries = sorted(set(re.findall(r'"([^"]+)"', m.group(1))) | {"src/HolospaceQ.lex.tex", "src/HolospaceQProofs.lex.tex", "src/HolospaceQText.lex.tex"})
toml = toml[:m.start(1)] + ", ".join(f'"{x}"' for x in entries) + toml[m.end(1):]
write(AGENT / "app" / "lexlean.toml", toml)

# 4. Q's register rows and scenarios.
ids = original(AGENT / "model" / "ids.toml")
qids = (REPO / "qhub" / "model" / "ids.toml").read_text(encoding="utf-8")
rows = qids[qids.index("[[id]]"):].replace("QHubProofs.", "HolospaceQProofs.").replace('suite = "app"', 'suite = "q"')
write(AGENT / "model" / "ids.toml", ids.rstrip("\n") + "\n\n# Q, Hologram's agent, the same on holohub.io and in the app (merged from qhub/).\n\n" + rows)
feature = (REPO / "qhub" / "features" / "suites" / "app.feature").read_text(encoding="utf-8")
write(AGENT / "features" / "suites" / "q.feature", feature)
print("merged", len(pairs), "Q vectors into the agent kernel")
