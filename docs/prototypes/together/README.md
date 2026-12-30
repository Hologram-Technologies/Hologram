# Together: the room's rules, and a stress trial

30 December 2026. A prototype, kept as a document. It registers no capability and claims none: nothing here is wired
into the product, and nothing in the product reads these rules. The design is [../../TOGETHER.md](../../TOGETHER.md).

## What is here

- `model/`: a LexLean project of its own, one file, `src/Together.lex.tex`. It is not part of the canonical model.
  It states the rules of a room: handing a pass on, a knock on an invitation, a change by a member, leaving, and
  what comes back on a pass, what Q may do in a room, and whether a block is shown. Three of its rules are also given as
  whole tables (64, 32 and 256 cases).
- `VERDICTS.md`: what Lean's kernel said about those rules, and about a copy with one planted fault.
- `stress-result-2026-12-30.json`: the result of the stress trial, as the trial printed it.
- `stress-result-2-with-q-apps-models-2026-12-30.json`: the second form of the trial, the same day: every earlier check again, and Q's rule for
  every act, apps as trees of blocks, and questions to stand-in models.
- `stress-result-3-engine-rules-2026-12-30.json`: the third form: all of it again after a question to a model on another
  PC was made to need a yes, a model with no licence was refused, and a question's name was given five facts.
- `stress-result-4-one-count-2026-12-30.json`: the fourth form: every judgement through the drawing's one count for Read,
  Write and Own, compared with this model's table of 256 answers before each window starts; and kept answers switched
  off for Read by a room's owner.
- `stress-result-5-talks-2026-12-30.json`: the fifth form: talks. A person's list of rooms, lines written at the same
  moment in one order, delivered and read marks, a typing sign, muting. The talk's rules were proved afterwards.
- `stress-result-6-older-lines-marks-2026-12-30.json`: the sixth form: starting a room by name, older lines for a
  newcomer on request, one mark for each line. The talk's rules were proved afterwards; this run is from before.
- `stress-result-7-stream-2026-12-30.json`: the seventh form: the room as a stream at a steady 60 frames a second
  (one and three senders, a damaging relay, a repeating picture, a room of 1,000 and of 10,000 things), after the
  repair of a window that gave up on a piece it could not fetch.

## Where it stands

- **Proved:** 79 of 79 claims of `model/src/Together.lex.tex`, by Lean's kernel through `prism-code` 0.11.15 on the
  author's PC on 30 December 2026. Not run in this repository's CI.
- **Tested:** the stress trial, once on the finished files: up to seven windows in one browser on one PC, made-up
  data, keys that live in a window's memory. Every check in it passed. Its figures are measurements, not proofs.
- **Planted faults:** three copies, each with one fault, all fail the gate as intended; the one in Q's rule left 8
  of 58 claims open, the one in the talk's order 2 of 79. See `VERDICTS.md`.
- **Stand-ins:** the models in the second trial are two fixed rules. No real model ran and no provider was called.
- **Not here:** the trial's own files. They are hand-written JavaScript, and GOVERNANCE.md rule G1 refuses a new
  hand-written running-code file, so the trial can't be run again from this repository.
- **Not proved, and not claimed:** that a signature can't be forged or a key guessed (properties of the ciphers);
  the rule that the longer line of changes stays; the sealing; how a block is drawn; that an answer is what its model says; anything between two machines.

## To check the proofs again

In `model/`, with `prism-code` 0.11.15: `prism-code check`. It needs about 1.2 GB of memory for a few seconds.
