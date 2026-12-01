# Kernel words

How the runtime kernel's rule-table words (HK-17 `blocking`, HK-18 `builtin`, HK-20 `resolve`, HK-21 `tree`, HK-22
`install`) are written. HK-19 `semver` is written by hand.

A word starts as a rule table, `shell/test/specs/<word>.json` (schema `holospace/kernel-spec/1`): its fields and their
values, its outcomes, its rules in order (the first that matches answers), the answer when none does, and the
guarantees it must keep (`properties`: "always" or "never"). The same file is the reference the shell's tests read
again by hand, sharing no code with the kernel.

- `kgen.py <spec> <out-dir>` renders the word's model (`Holospace<Word>.lex.tex`: request parsing, one definition per
  rule, the judge, the answer) and its proofs (`Holospace<Word>Proofs.lex.tex`: each guarantee a theorem, proved by
  Lean's kernel with `linear_arithmetic`).
- `add_word.py <repo> <word> <after-module> "<statement>"` puts a rendered word into the runtime kernel: its import and
  route in `HolospaceRuntime.lex.tex`, its acceptance vectors, its modules in `lexlean.toml`, its row in
  `model/ids.toml` and its scenario in `features/suites/holospace.feature`.
- `cover_word.py <repo> <word>` keeps a word's acceptance vectors to a covering set: one request per rule that answers
  it first, every example, four malformed requests. A list of vectors nests one level per vector and LexLean reads at
  most 1,024 levels, so the kernel cannot carry every combination of every word. The theorems cover every request,
  and the shell's tests (`test/kernels.test.mjs`, `test/tree.test.mjs` and the like) hold the built kernel to the spec
  on every combination.
- `check.py` holds `kgen.py` to what it wrote: every rendered word, rendered again from its spec, must be the module
  in `runtime/app/src` byte for byte. Run it before trusting a change to `kgen.py`.

Then, in `runtime/`: `npx prism-code@0.11.9 build` (it re-locks the project, LexLean judging the lock, regenerates
`CONFORMANCE.md`, proves every theorem and replays every vector), `npx prism-code@0.11.9 verify`, and plant a defect
in one rule to see `check` refuse it by name. Pin the built holo in `shell/kernels/kernel.json`.

These scripts decide nothing about a request: the kernel does. They are trusted only for reproducing, byte for byte,
the modules Lean's kernel then proves.
