"""A prompt near 4,000 tokens, for comparing the 8-bit engine's tokens with llama.cpp's where positions are large.
The answer stands near the start of the prompt and is asked for at its end, so it depends on the whole distance.
  long_prompt.py make TOKENIZER LAYOUT OUT         writes OUT/prompt.txt and OUT/layout.txt (LAYOUT with these ids)
  long_prompt.py compare TOKENIZER OUT LLAMA NAME=FILE...   LLAMA is llama-simple's output, FILE a forward_generate run
A gate on the first NAME: it must give every token llama.cpp gives here (at least MIN of them), or this fails and says where
they first differ. The other NAMEs are for reading. llama.cpp's floats can give other tokens on another processor: a
difference is looked into, not waved through."""
import re
import sys
from pathlib import Path
from tokenizers import Tokenizer

SHAPES = "round square flat tall narrow heavy light hollow folded broken".split()
COLOURS = "green red blue yellow white black brown silver purple orange".split()
THINGS = "umbrella lantern kettle violin compass blanket ladder basket mirror clock hammer wallet teapot".split()
LINES, ASKED, MIN = 358, 23, 3


def thing(n):
    return f"{SHAPES[n % 10]} {COLOURS[n // 10 % 10]} {THINGS[n * 7 % 13]}"


def prompt():
    rows = [f"Locker {n:03d} holds the {thing(n)}." for n in range(1, LINES + 1)]
    return "A list of lockers and what each one holds.\n" + "\n".join(rows) + f"\n\nFrom the list above: Locker {ASKED:03d} holds the"


def leading(a, b):
    return next((i for i, (x, y) in enumerate(zip(a, b)) if x != y), min(len(a), len(b)))


command, tokenizer = sys.argv[1], Tokenizer.from_file(sys.argv[2])
ids = tokenizer.encode(prompt(), add_special_tokens=False).ids
if command == "make":
    lines, out = Path(sys.argv[3]).read_text().splitlines(), Path(sys.argv[4])
    lines[4] = " ".join(map(str, ids))
    out.mkdir(parents=True, exist_ok=True)
    (out / "prompt.txt").write_bytes(prompt().encode())
    (out / "layout.txt").write_bytes(("\n".join(lines) + "\n").encode())
    print(f"long prompt: {len(ids)} tokens; asks for locker {ASKED:03d}, which holds the {thing(ASKED)}")
else:
    text = Path(sys.argv[4]).read_text(encoding="utf-8", errors="replace")
    assert prompt() in text, "long prompt: llama.cpp did not print the prompt back"
    want = tokenizer.encode(prompt() + text.split(prompt(), 1)[1].rstrip("\n"), add_special_tokens=False).ids
    assert want[:len(ids)] == ids and len(want) > len(ids), "long prompt: llama.cpp gave no tokens to compare"
    want, runs = want[len(ids):], {}
    print(f"long prompt: llama.cpp answers {want} {tokenizer.decode(want)!r}")
    for name, path in (a.split("=", 1) for a in sys.argv[5:]):
        found = re.search(r"generated code answers ([\d ]+)", Path(path).read_text(encoding="utf-8", errors="replace"))
        assert found, f"long prompt: no tokens from the engine {name}"
        runs[name] = list(map(int, found.group(1).split()))
        print(f"long prompt: the engine {name} answers {runs[name]} {tokenizer.decode(runs[name])!r}; {leading(runs[name], want)} of {min(len(want), len(runs[name]))} leading tokens equal llama.cpp's; right: {tokenizer.decode(runs[name]).strip().startswith(thing(ASKED))}")
    first, *others = runs.items()
    same = leading(first[1], want)
    if len(want) < MIN:
        sys.exit(f"long prompt: gate FAILED: llama.cpp gave only {len(want)} tokens, too few to compare")
    for name, got in others:
        print(f"long prompt: {first[0]} and {name}: {'the same tokens' if got == first[1] else f'they part after {leading(got, first[1])} tokens'}")
    if same < len(want):
        here = lambda l: f"{l[same]} {tokenizer.decode([l[same]])!r}" if same < len(l) else "nothing"
        sys.exit(f"long prompt: gate FAILED: token {same + 1} of {len(want)} is the first to differ: llama.cpp {here(want)}, the engine {here(first[1])}")
    print(f"long prompt: gate passed: {len(want)} of {len(want)} tokens equal llama.cpp's after {len(ids)} prompt tokens")
