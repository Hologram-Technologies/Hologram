"""Places the router's LexLean modules in the one hub project, hub/app/src/Router/ (note 41.8).

Generators (wire.py, token_record.py, kgen.py) still name modules as they did: Wire, Keys, HolospaceHubKey, ...
This file is the one place those names become PrismHolospaceHubKernel.Router.<name>:
the HolospaceHub prefix is dropped, Router itself becomes Router.Core, and HolospaceHubKey becomes Router.KeyRule.

Use: place(name, text) from a generator, or `python tools/hubpath.py <file.lex.tex>...` for kgen's output.
"""
import os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, "..", "..", "hub", "app", "src", "Router"))

OLD = ["HolospaceHubCompute", "HolospaceHubKey", "HolospaceHubLocal", "HolospaceHubOrder", "HolospaceHubProvider",
       "HolospaceHubReply", "HolospaceHubStream", "Judge", "Keys", "LocalTools", "Page", "Round", "Router", "StandIn",
       "Surface", "TokenRecord", "Wire"]


def new_name(old):
    base = old[:-len("Proofs")] if old.endswith("Proofs") else old
    tail = "Proofs" if old.endswith("Proofs") else ""
    if base == "Router":
        base = "Core"
    elif base == "HolospaceHubKey":
        base = "KeyRule"  # `Key` is a namespace Lean's generated code writes qualified
    elif base.startswith("HolospaceHub"):
        base = base[len("HolospaceHub"):]
    return "Router." + base + tail


NAMES = sorted({o + p for o in OLD for p in ("", "Proofs")}, key=len, reverse=True)
PAT = re.compile(r"(\\begin\{lexlean\}\{|\\importmodule\{)(%s)\}|(?<![\w.])(%s)::" % ("|".join(NAMES), "|".join(NAMES)))


def rename(text):
    def sub(m):
        if m.group(1):
            return m.group(1) + new_name(m.group(2)) + "}"
        return new_name(m.group(3)) + "::"
    return PAT.sub(sub, text)


def path_of(old):
    return os.path.join(OUT, new_name(old).split(".", 1)[1] + ".lex.tex")


def place(old, text):
    os.makedirs(OUT, exist_ok=True)
    with open(path_of(old), "w", encoding="utf-8", newline="\n") as f:
        f.write(rename(text))
    return path_of(old)


if __name__ == "__main__":
    for p in sys.argv[1:]:
        old = os.path.basename(p)[:-len(".lex.tex")]
        print(place(old, open(p, encoding="utf-8").read()))
