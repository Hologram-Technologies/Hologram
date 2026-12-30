# What Lean said

30 December 2026, on the author's PC, `prism-code` 0.11.15, Lean 4.32.2. Local folder paths are left out; the rest
is the checker's own wording, shortened where marked.

## The model as it is

`model/`, address of what was checked: `blake3:461ef90f5249dc1a678503b46dbc6984180b7342dcb3a3530625a8249be095ef`

    LexLean passed
    Holds  aRightNeverGrows, aPassNeverLastsLonger, everyChainEnds, neverAnotherThing, onlyByItsHolder,
           onlyKnownLevels, withinWhatWasGivenIsGiven, handOnExample1 ... handOnExample12,
           anInvitationWorksOnce and 38 more: Lean proved each.
    peak 1,192 MB over 6 s

58 claims: 7 on handing on with 12 examples, 6 on a knock, 3 on a change, 2 on leaving, 8 on what comes back, 14 on Q
in a room, 4 on a block, and three tables (64, 32 and 256 cases).

One of the 14 says Q's level in a room is Reach's rule `pass` for every input. Reach is in the canonical model, which
this folder can't read, so `pass` is copied here word for word as `reachPass`. If Reach's rule changes, the copy has
to change with it; nothing checks that.

## Its first form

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

## A second planted fault, not judged yet

A copy of the present model in which Q takes the larger of the two levels where it should take the smaller is
written. Lean has not judged it: the PC had no memory free for the run when this was written. Until it has, nothing
here says that Lean catches that fault.
