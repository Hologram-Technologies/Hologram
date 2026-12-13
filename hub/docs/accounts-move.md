# Accounts in the one tree

This is the hub kernel, the one LexLean project in the Hologram repo (note 41, approved by the owner on 2026-12-12). Each concern is a folder under `app/src`: Hub, Router, Storage, Accounts, Composition and Foundation. The accounts holo is built from the Accounts modules only. Hub, Router and Storage never import Accounts.

Accounts arrived from `payments/app` (branch payments/stage-1) as three modules:

- `Accounts.Policy`: pay, ask or refuse within the person's limits.
- `Accounts.Sponsor`: the sponsor allowance and child keys.
- `Accounts.Route`: sponsor or wallet, and the answer to each question.

## Gate evidence

- Build: 19 of 19 theorems were proved by Lean's kernel, and 33 of 33 acceptance vectors passed. `verify` gave the same result.
- Same behaviour: 3000 random questions got identical answers from the old `payments.holo` and the new `accounts.holo`. Most random questions are refusals, so pay, ask and grant answers are covered by the 33 vectors.
- Planted defect: the daily-pool check was removed from `Accounts.Sponsor.sponsorAnswer`.
  - `prism-code check` refused the change and proved only 18 of 19 theorems, with `contract.theorem-unproved` for SPN-02 (`Accounts.Sponsor.no_sponsored_reply_passes_the_daily_pool`, no proof found).
  - With the check restored, all 19 of 19 were proved.

`payments/app` is deleted only after this tree is merged.
