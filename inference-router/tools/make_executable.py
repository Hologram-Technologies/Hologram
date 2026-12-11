"""Mark every definition in the given modules executable, so production roots may call them."""
import re, sys
for p in sys.argv[1:]:
    t = open(p, newline="").read(); out = []; i = 0
    for m in re.finditer(r"^definition\{", t, re.M):
        # find the matching closing brace of this definition
        d = 0; k = m.start()
        while True:
            c = t[k]
            if c == "{": d += 1
            elif c == "}":
                d -= 1
                if d == 0: break
            k += 1
        block = t[m.start():k]
        if "executable:" not in block:
            if "\n  axioms:" in block:
                block = block.replace("\n  axioms:", "\n  executable: true,\n  axioms:")
            else:
                block = block.rstrip("\n") + ", executable: true" + ("\n" if block.endswith("\n") else "")
        out.append(t[i:m.start()] + block); i = k
    open(p, "w", newline="").write("".join(out) + t[i:])
