# What Lean said

30 December 2026, on the author's PC, `prism-code` 0.11.15, Lean 4.32.2. Local folder paths are left out; the rest
is the checker's own wording, shortened where marked.

## The model as it is

`model/`, address of what was checked: `blake3:426ec19bf008f95c8f2c98262dc3ce5522c98558f5cd10da6da046878175dc53`

    LexLean passed
    Holds  aRightNeverGrows, aPassNeverLastsLonger, everyChainEnds, neverAnotherThing, onlyByItsHolder,
           onlyKnownLevels, withinWhatWasGivenIsGiven, handOnExample1 ... handOnExample12,
           anInvitationWorksOnce and 59 more: Lean proved each.

79 claims: 7 on handing on with 12 examples, 6 on a knock, 3 on a change, 2 on leaving, 8 on what comes back, 14 on Q
in a room, 4 on a block, 18 on a talk, and six tables (64, 32, 256, 256, 64 and 64 cases).

The gate gave this answer from a verdict it keeps under the address of exactly these files; that run took one second
and no memory figure. The same gate's fresh run on the copy with a fault in the talk's order, below, peaked at 1,146 MB.

One of the 14 says Q's level in a room is Reach's rule `pass` for every input. Reach is in the canonical model, which
this folder can't read, so `pass` is copied here word for word as `reachPass`. If Reach's rule changes, the copy has
to change with it; nothing checks that.

## Its earlier forms

Before talks were added: address `blake3:461ef90f5249dc1a678503b46dbc6984180b7342dcb3a3530625a8249be095ef`, LexLean
passed, 58 claims, peak 1,192 MB over 6 s. The fault in Q's rule below was judged on that form.


The model before Q and blocks were added, address `blake3:16ff4ef10095bf22e1e9e004cd816050476ad5db81443a686b38efa448c51f9c`:
LexLean passed, 40 claims. The planted fault below was judged on that form.

## With one planted fault

A copy in which the line of `handOn` that refuses a wider right is taken out. Nothing else changed.

    LexLean failed
    Fails  aRightNeverGrows: it fails at heldLevel = 0, askedLevel = 1, heldEnd = 0, askedEnd = 0, heldHands = 1,
           askedHands = 0, other = 0, stranger = 0 (there, handOn(0, 1, 0, 0, 1, 0, 0, 0) = 0).
    Fails  handOnExample3: Lean's kernel proved the opposite, (((handOn 2 3 100 100 1 0 0 0) =? 3) = false).
    Fails  handOnExample11: Lean's kernel proved the opposite, (((handOn 1 2 100 100 2 1 0 0) =? 3) = false).
    Holds  aPassNeverLastsLonger, everyChainEnds, neverAnotherThing, onlyByItsHolder, onlyKnownLevels,
           withinWhatWasGivenIsGiven, handOnExample1, handOnExample2, handOnExample4 ... and 17 more: Lean proved each.

One fault was planted. Longer, unnamed, used twice and withdrawn are not planted yet.

## A second planted fault: Q takes the larger level

A copy of the present model in which Q takes the larger of the two levels where it should take the smaller.
Run through the same gate on 30 December 2026: **failed, as intended.** 50 of 58 claims proved, 8 left open.
κ of the judged copy: `blake3:846000f3ed764bbfe43629481cafa8bc7ed4c4bb319f0f702f5631c073c94d2e`. Peak memory 1,205 MB.

The eight left open are the ones that should break: `qLevelIsReachsPass`, `qNeverBeyondThePerson`,
`qNeverBeyondWhatItWasAllowed`, `qOffDoesNothing`, `qAsksOnlyForWhatThePersonMay`,
`qNeverGivesMoreThanThePersonHolds`, `qNeverGivesMoreThanItWasAllowed`, and `q_table_is_every_answer`.

What this does and does not say. Lean found no proof for seven of them, and the gate's quick evaluation names an input
where each seems to fail (for instance mode 1, level 0); Lean's kernel did not confirm those inputs, so they are not
proved false. For the eighth, the table of all answers, the kernel refused the proof that was found. The fault is
caught in the sense that the model no longer passes; it is not a proof that the faulty rule is wrong.

## A third planted fault: two lines both before each other

A copy of the present model in which two lines with the same number each come before the other, whoever wrote them.
Run through the same gate on 30 December 2026: **failed, as intended.** 77 of 79 claims proved, 2 left open.
κ of the judged copy: `blake3:b273e8f30caf1a070c8625927409803f42d5dfdec3ef7850a06f32a449e83d8a`. Peak memory 1,146 MB.

Left open: `neverBothBeforeEachOther`, for which no proof was found and the gate's quick evaluation names the input
numA = 0, whoA = 0, numB = 0, whoB = 0; and `before_table_is_every_answer`, where Lean's kernel refused the proof that
was found. The kernel did not confirm the named input, so the fault is caught, not proved false. The other claims on
the order still hold in that copy: it still gives every two different lines an order, and the order still carries on.
