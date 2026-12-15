# Which apps open

`Kappa.Admission` decides whether an app opens and what is said beside it. A refuted claim stops the app. An app with uncertain claims, unchecked claims, no claims or no proof record opens with a plain label and is never shown as proved.

This is the rule, not yet a working stop. Nothing calls it, and nothing should until a check that can refute a claim runs where apps open.

## What a caller must do

1. Count the claims from the model, not from the proof record. Otherwise a record that leaves a claim out could show as fully proved.
2. Ask once the run has ended or its time limit has passed.
3. Keep states per model κ and per prover version, and join them with `kept`. Then a slower device that runs out of time cannot reopen a refuted app.
4. Count only states Hologram checked itself. `kept` makes refuted permanent, so a forged record could close a good app for ever.
5. If one claim is ever both proved and refuted, for the same model and prover, report it. Both cannot be true, so it is a fault in the checking. `kept` keeps the app closed, but never store the clash silently.

To show an app as proved, use `openingOf`, which compares the proofs with the number of claims. `Kappa.Verdict`'s `claimsHold` alone does not.

The label comes from `openingLabel opening uncertain code`. With one uncertain claim it gives that claim's reason, from `code`. With several it names no single reason, so show `Kappa.Verdict`'s `countLine` beside it, which says how many there are.

## What it does not say

It checks an app's own statements, not that the app is safe. The theorems cover these functions, not the code that will call them.
