# A diagnostic, not a host: move the reader's one production clause (Load.File.plan) onto one of its sections, so that
# LexLean's preservation proof is built for that section alone. Used by the reader-bisect job: the A certificate of
# Load.File.plan grew one Lean process past 15 GB (run 49405307785); each job proves one section to find the costly part.
# Usage: preserve_bisect.py <File.lex.tex> <definition name>
import re, sys

path, name = sys.argv[1], sys.argv[2]
text = open(path, encoding="utf-8", newline="").read()
clause = "production: {effects: [allocation, overflow, recursion], targets: [rust-std]}"
text = text.replace(",\n  " + clause, "")
start = text.index("definition{\n  name: " + name + ",\n")
end = text.index("\n}", start)
text = text[:start] + text[start:end] + ",\n  " + clause + text[end:]
assert text.count(clause) == 1
open(path, "w", encoding="utf-8", newline="").write(text)
print(f"bisect: the production clause is on Load.File.{name}")
