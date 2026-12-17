"""What rounding the conversation memory to 8 bits costs, per layer, on numbers the engine itself saved.
  memory_error.py STATE    STATE is State.Saved's form: a 32-byte name, layers, key-value heads, width, positions, then
                           each entry's numbers as little-endian i32 (a layer's key heads, then its value heads).
The rule is Quant.Eight's, restated here: groups of 32, one power-of-two step, the nearest multiple. A gate, in whole
numbers: no error above half a step and nothing outside 8 bits; either would be a fault and not coarseness. For reading: the
error as a share of the numbers' size, next to the same with llama.cpp's scale (largest / 127)."""
import sys
from array import array

raw = open(sys.argv[1], "rb").read()
head, numbers = array("i"), array("i")
head.frombytes(raw[32:48]); numbers.frombytes(raw[48:])
if sys.byteorder == "big":
    head.byteswap(); numbers.byteswap()
layers, heads, width, positions = head
size = heads * positions * width
assert len(numbers) == layers * 2 * size and size > 0 and width % 32 == 0, "memory: this is not a saved state"


def nearest(x, step):
    return -((2 * -x + step) // (2 * step)) if x < 0 else (2 * x + step) // (2 * step)


def cost(v):
    """Squared size, squared error with our step and with llama.cpp's scale, the largest error and saved number, the groups."""
    whole = ours = theirs = 0
    wrong = outside = 0
    worst = (0, 1)
    for at in range(0, len(v), 32):
        g = v[at:at + 32]
        top = max(map(abs, g)); step = 1
        while step * 127 < top:
            step *= 2
        for x in g:
            q = nearest(x, step); e = abs(x - q * step)
            wrong += 2 * e > step; outside += abs(q) > 127
            if 2 * e * worst[1] > worst[0] * step:
                worst = (2 * e, step)
            whole += x * x; ours += e * e
            if top:
                theirs += (x - round(x * 127 / top) * top / 127) ** 2
    return whole, ours, theirs, worst[0] / worst[1], wrong, outside, max(map(abs, v))


faults, share = 0, lambda a, b: (a / b) ** 0.5 * 100 if b else 0.0
print(f"memory: {layers} layers, {heads} key-value heads of {width}, {positions} positions; one number is 1/65536")
for layer in range(layers):
    for kind, name in enumerate(("keys", "values")):
        v = numbers[(2 * layer + kind) * size:(2 * layer + kind + 1) * size]
        whole, ours, theirs, worst, wrong, outside, top = cost(v)
        faults += wrong + outside
        print(f"memory: layer {layer:2d} {name:6s} largest error {worst:.3f} half steps, {wrong} above one, {outside} outside 8 bits; error {share(ours, whole):.2f}% of size, with llama.cpp's scale {share(theirs, whole):.2f}%; largest number {top / 65536:.1f}")
if faults:
    sys.exit(f"memory: gate FAILED: {faults} numbers break the rounding rule")
print(f"memory: gate passed: {len(numbers)} numbers, every error within half a step")
