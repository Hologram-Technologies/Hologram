# Writes the inputs for the LexLean tokenizer's test (tokenize_test.rs) from a Hugging Face tokenizer.json, and what
# Hugging Face's own tokenizers library answers for each case, so the generated code is held to the reference.
#   vocab.txt   one line per token id: the token's string as UTF-8 byte values (empty for an unused id)
#   ranges.txt  "lo hi kind" for code points from 128 up: kind 1 a letter (\p{L}), 2 a number (\p{N})
#   cases.txt   T <text bytes> / C <roles> + M <message bytes>... ; then E <expected ids>
#   count.txt   the first added token's id (BPE ranks stop there), then the chat specials:
#               <|im_start|> <|im_end|> <think> </think>
# Usage: python3 tokenizer_data.py tokenizer.json outdir
import json, sys, os, unicodedata
from tokenizers import Tokenizer

src, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
data = json.load(open(src, encoding="utf-8"))
tok = Tokenizer.from_file(src)
vocab = dict(data["model"]["vocab"])
for a in data.get("added_tokens", []): vocab[a["content"]] = a["id"]
top = max(vocab.values()) + 1
by_id = [""] * top
for t, i in vocab.items(): by_id[i] = t
with open(os.path.join(out, "vocab.txt"), "w", encoding="utf-8", newline="\n") as f:
    for t in by_id: f.write(" ".join(str(b) for b in t.encode("utf-8")) + "\n")

ranges, last = [], None
for cp in range(128, 0x110000):
    c = unicodedata.category(chr(cp))
    k = 1 if c.startswith("L") else 2 if c.startswith("N") else 0
    if k and last and last[2] == k and last[1] == cp - 1: last[1] = cp
    elif k: last = [cp, cp, k]; ranges.append(last)
    else: last = None
with open(os.path.join(out, "ranges.txt"), "w", encoding="utf-8", newline="\n") as f:
    for lo, hi, k in ranges: f.write(f"{lo} {hi} {k}\n")

first_added = min(a["id"] for a in data.get("added_tokens", [])) if data.get("added_tokens") else top
specials = [tok.token_to_id(s) for s in ("<|im_start|>", "<|im_end|>", "<think>", "</think>")]
with open(os.path.join(out, "count.txt"), "w", encoding="utf-8", newline="\n") as f:
    f.write(f"{first_added}\n{' '.join(str(s) for s in specials)}\n")

texts = [
    "The capital of France is",
    "Hello, world! I'm here, you're there; we've seen they'll go and he'd say it's OK.",
    "Numbers: 12345 and 3.14159, 1,000,000 or -42.",
    "  two leading spaces,   three inside, and a trailing one ",
    "line one\nline two\n\n\nafter blank lines\r\n crlf and \t tab",
    "Punctuation!!! ... ??? -- (brackets) [x] {y} <z> \"quotes\" 'single' `tick`",
    "Café, naïve, Zürich, São Paulo, Ελληνικά, русский язык.",
    "中文测试：你好，世界。日本語のテキスト、한국어 문장.",
    "Emoji 😀🚀 and symbols © ® ™ € £ ¥ ½ ²",
    "def f(x):\n    return x ** 2  # square\n\nprint(f(3))",
    "'S 'T 'RE 'VE 'M 'LL 'D 'sun 'tree",
    "",
]
chats = [
    ([1], ["What is the capital of France?"]),
    ([0, 1], ["You are a helpful assistant.", "Say hello in three languages."]),
    ([1, 2, 1], ["Hi!", "Hello! How can I help?", "Tell me a joke about integers."]),
]
names = {0: "system", 1: "user", 2: "assistant"}
with open(os.path.join(out, "cases.txt"), "w", encoding="utf-8", newline="\n") as f:
    for t in texts:
        f.write("T " + " ".join(str(b) for b in t.encode("utf-8")) + "\n")
        f.write("E " + " ".join(str(i) for i in tok.encode(t, add_special_tokens=False).ids) + "\n")
    for roles, msgs in chats:
        prompt = "".join(f"<|im_start|>{names[r]}\n{m}<|im_end|>\n" for r, m in zip(roles, msgs)) + "<|im_start|>assistant\n<think>\n\n</think>\n\n"
        f.write("C " + " ".join(str(r) for r in roles) + "\n")
        for m in msgs: f.write("M " + " ".join(str(b) for b in m.encode("utf-8")) + "\n")
        f.write("E " + " ".join(str(i) for i in tok.encode(prompt, add_special_tokens=False).ids) + "\n")
print(f"tokenizer data: {top} ids, BPE up to {first_added}, {len(ranges)} letter and number ranges, {len(texts)} texts, {len(chats)} chats; specials {specials}")
