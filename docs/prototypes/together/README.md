# Together: the room's rules, and a stress trial

30 December 2026. A prototype, kept as a document. It registers no capability and claims none: nothing here is wired
into the product, and nothing in the product reads these rules. The design is [../../TOGETHER.md](../../TOGETHER.md).

## What is here

- `model/`: a LexLean project of its own, one file, `src/Together.lex.tex`. It is not part of the canonical model.
  It states the rules of a room: handing a pass on, a knock on an invitation, a change by a member, leaving, and
  what comes back on a pass. Two of its rules are also given as whole tables (64 and 32 cases).
- `VERDICTS.md`: what Lean's kernel said about those rules, and about a copy with one planted fault.
- `stress-result-2026-12-30.json`: the result of the stress trial, as the trial printed it.

## Where it stands

- **Proved:** 40 of 40 claims of `model/src/Together.lex.tex`, by Lean's kernel through `prism-code` 0.11.15 on the
  author's PC on 30 December 2026. Not run in this repository's CI.
- **Tested:** the stress trial, once on the finished files: up to seven windows in one browser on one PC, made-up
  data, keys that live in a window's memory. Every check in it passed. Its figures are measurements, not proofs.
- **Not here:** the trial's own files. They are hand-written JavaScript, and GOVERNANCE.md rule G1 refuses a new
  hand-written running-code file, so the trial can't be run again from this repository.
- **Not proved, and not claimed:** that a signature can't be forged or a key guessed (properties of the ciphers);
  the rule that the longer line of changes stays; the sealing; anything between two machines.

## To check the proofs again

In `model/`, with `prism-code` 0.11.15: `prism-code check`. It needs about 1.2 GB of memory for a few seconds.
