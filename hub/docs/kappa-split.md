# One job, cut into parts

`Kappa.Split` says how a range is cut into parts that run side by side, and how the answers of the parts become one sum. Nothing calls it yet.

## What a caller must do

1. Hand out parts of at least one number. A cut of nothing leaves as much to do as before.
2. Mark a part done when its answer is added. The rule refuses a part marked done; it cannot see that a mark was forgotten.
3. Read the sum at the moment a part is added, not before the part ran. Otherwise parts that came back in between are lost.
4. Split only work that is a sum over independent numbers.

## What it does not say

The theorems cover one cut into two parts, and one part coming back at a time. That all parts of a range add up to the answer for the whole range needs induction, which prism-code 0.11.14 does not cover. They do not say that a part's answer is right, nor what happens when a sum outgrows the number it is kept in.

## Planted mistakes

On 2026-12-17 each change below was made to the module alone, in a project of its own, and `prism-code check --json` (0.11.14) was run. The unchanged module passed, 11 of 11. Each change was refused with `proof.rejected`, "no proof found (no certificate found)", for the theorems named. That means the theorem is left without a proof; it is not a counterexample. KSP-01, KSP-03 and KSP-05 were renamed afterwards; their formulas did not change.

| Mistake | Was | Became | Left without a proof |
| --- | --- | --- | --- |
| The sum read before the part ran is used | `then (now + value) else now)` | `then (seen + value) else now)` | KSP-04, KSP-11 |
| The cut number is in both parts | `((begin <=? x) && (x <? end))` | `((begin <=? x) && (x <=? end))` | KSP-01 |
| A part goes past the end | `(if ((begin + size) <? end) then (begin + size) else end)` | `(begin + size)` | KSP-01, KSP-02 |
| A part that came twice is added twice | `(if ((done =? 0) && (good =? 1)) then 1 else 0)` | `(if ((done <? 2) && (good =? 1)) then 1 else 0)` | KSP-05 |
| A failed part counts | `(if ((done =? 0) && (good =? 1)) then 1 else 0)` | `(if ((done =? 0) && (good <? 2)) then 1 else 0)` | KSP-06, KSP-07 |
| A good part stays missing | `then (prim subtract missing 1 : Nat) else missing)` | `then missing else missing)` | KSP-08 |
| Answers with one part missing | `(if (missing =? 0) then 0` | `(if (missing <? 2) then 0` | KSP-09, KSP-10 |
| A failed part is forgotten | `(if (failed =? 1) then 2 else 1)` | `(if (failed =? 1) then 1 else 1)` | KSP-10 |

No planted mistake reached KSP-03.
