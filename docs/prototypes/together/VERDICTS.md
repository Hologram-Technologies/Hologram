# What Lean said

30 December 2026, on the author's PC, `prism-code` 0.11.15, Lean 4.32.2. Local folder paths are left out; the rest
is the checker's own wording, shortened where marked.

## The model as it is

`model/`, address of what was checked: `blake3:16ff4ef10095bf22e1e9e004cd816050476ad5db81443a686b38efa448c51f9c`

    LexLean passed
    Holds  aRightNeverGrows, aPassNeverLastsLonger, everyChainEnds, neverAnotherThing, onlyByItsHolder,
           onlyKnownLevels, withinWhatWasGivenIsGiven, handOnExample1 ... handOnExample12,
           anInvitationWorksOnce and 20 more: Lean proved each.

40 claims: 7 on handing on with 12 examples, 6 on a knock, 3 on a change, 2 on leaving, 8 on what comes back, and
the two tables.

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
