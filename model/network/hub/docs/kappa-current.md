# Current version heads (KN-45)

Written 2026-12-30. Rule only: nothing in the product asks it yet, and no key was created or changed.

A head that would change which Hologram version is current is accepted only when it names a chain, carries a higher sequence than the head kept, and at least M distinct trusted keys out of N have signed that same head. M and N come from the policy in force. The model is `app/src/Kappa/Current.lex.tex`. It reuses Storage's `pointerKept` (KSR-19), Channel's `quorum` (KSR-22), and Session's signed higher head (KSN-08).

Limits: 13 theorems hold for every input. Counting of distinct keys, and the named examples, hold at the listed cases only. Whether a signature holds, and which keys are trusted or revoked, are told to the model. Freshness is not proved: a device that is offline cannot know a newer version exists.

## Planted defect

On 2026-12-30 the quorum in `currentAnswer` was changed from `policyM` to `1`, so one trusted signature would keep a head. `npx prism-code@0.11.15 check` exited 1 with `contract.theorem-unproved` on KN-45: `KN_45_an_accepted_head_has_at_least_m_distinct_trusted_keys`, `KN_45_one_key_never_accepts_when_m_is_at_least_two`, and `KN_45_one_of_three_is_refused_as_under_signed`. Restored, `prism-code check` and `prism-code build` pass again.
