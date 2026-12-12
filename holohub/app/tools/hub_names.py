"""Where holohub's LexLean lives in Hologram's one hub project, and what its modules are called there.

holohub's model is the Hub concern of that project (hub/app/src/Hub, note 41), so each of its modules X is Hub.X and
lives at hub/app/src/Hub/<X with dots as folders>.lex.tex. The shared Foundation modules are the project's own and keep
their names. The generators write through `place` and `rename`, so the move is stated here once.
"""
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
# The one project's sources, from holohub/app/tools.
PROJECT_SRC = os.path.normpath(os.path.join(HERE, "..", "..", "..", "hub", "app", "src"))
HUB_SRC = os.path.join(PROJECT_SRC, "Hub")
# The one project's module prefix (hub/app/lexlean.toml); a holo's entry root is <PREFIX>.<module>.<name>.
PREFIX = "PrismHolospaceHubKernel"

_MODULE = re.compile(r"\\begin\{lexlean\}\{([A-Za-z0-9.]+)\}")


def is_hub(module):
    """Every holohub module but the shared Foundation ones."""
    return not module.startswith("Foundation.") and not module.startswith("Hub.")


def rename_all(text, modules):
    """`text` with each of `modules` written Hub.<name> where LexLean names a module: \\begin{lexlean}{M},
    \\importmodule{M} and M::name."""
    names = sorted((m for m in modules if is_hub(m)), key=len, reverse=True)
    if not names:
        return text
    alt = "|".join(re.escape(m) for m in names)
    text = re.sub(r"(\\(?:begin\{lexlean\}|importmodule)\{)(%s)\}" % alt, r"\1Hub.\2}", text)
    return re.sub(r"(?<![A-Za-z0-9_.])(%s)::" % alt, r"Hub.\1::", text)


def module_of(text):
    m = _MODULE.search(text)
    return m.group(1) if m else None


def path_of(module):
    """The file a Hub module lives in."""
    return os.path.join(PROJECT_SRC, *module.split(".")) + ".lex.tex"


def hub_modules():
    """The names, without Hub., of the modules already in hub/app/src/Hub."""
    out = set()
    for root, _, names in os.walk(HUB_SRC):
        for n in names:
            if n.endswith(".lex.tex"):
                with open(os.path.join(root, n), encoding="utf-8") as f:
                    out.add(module_of(f.read())[len("Hub."):])
    return out


def emit(text, siblings=()):
    """Write a generated module, named as holohub names it, to its Hub place under its Hub name."""
    modules = hub_modules() | {module_of(s) for s in siblings} | {module_of(text)}
    out = path_of("Hub." + module_of(text))
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with open(out, "w", encoding="utf-8", newline="\n") as f:
        f.write(rename_all(text, modules))
