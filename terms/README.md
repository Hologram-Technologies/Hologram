# Your terms (holohub)

Each person sets their own terms. Every app and provider must agree to them before it acts for that person. The check runs before every action.

Modelled on IEEE 7012-2025, machine-readable personal privacy terms, as MyTerms (myterms.info, Customer Commons) presents it. The person is the first party and offers terms. An app or provider is the second party and agrees. Both keep the same record. No text from the standard or MyTerms is reproduced: their pages are marked All Rights Reserved and carry no licence. The choices and wording here are holohub's own.

## The model (app/src, written by tools/gen_terms.py)
- `Terms.tJudge`: the check. It refuses, in this order, when:
  - the person withdrew their terms;
  - the terms are not saved and confirmed by the person;
  - there is no agreement;
  - the agreement does not verify;
  - the agreement is to an older version or to other terms;
  - the agreement is only a stated policy and the person does not accept those;
  - the party trains on, keeps, logs, shares or tracks against the terms, or gives no copy when asked.
- Records are plain text, named by their hash and signed on the device:
  - `hologram.terms/1`, the person's terms;
  - `hologram.terms-withdrawn/1`, a withdrawal;
  - `hologram.terms-agreement/1`, an agreement, signed by the party itself or matched from its stated policy.
- The words on screen also come from the model (request `5`).
- IDs TERMS-01 to TERMS-06 have 12 theorems, all proved by Lean's kernel, and 52 acceptance vectors pass. Holo blake3:678172a7daf7af638cf548714dd6f0f8f49f4206f12742004d587c203a644b7e.
- saved 2 means saved but not yet confirmable by the verifier (agreed with the Inference router): the record may only tighten, each choice the stricter of it and the default. This rule lives in the request reader and is covered by 7 vectors, not by a theorem: a theorem over the request reader stalled the prover.
- A person who never saved terms is judged on the default terms (the owner's word, 2026-12-12: "Use default terms"). The app puts the defaults in place as it reads the request, so the request's own choice numbers do not count then. The check line is 24 numbers, with saved last.
- Signing goes through the accounts frame (hologram.id/1) when a host passes accountsIdentity; the person's terms can be copied to their private vault (useVault with Storage's recordVault).
- A provider that states no terms is allowed and labelled until it does (the owner's word, 2026-12-12). This is the person's choice "Allow providers that have not stated any terms", on by default. Such a provider gets its own answer (15) and is never shown as agreed.

## Planted defect (2026-12-12)
- Defect: the withdrawn rule was removed from `tJudgeIn`, with `(if false then (tAnswerWithdrawn) ...`.
- Result: `prism-code check` failed with 8 of 10 theorems proved. `withdrawn_terms_stop_every_action` was unproved (TERMS-03), and so was `a_party_that_agreed_to_exactly_these_terms_is_never_refused`.
- Restored: check is ok, 10 of 10 (before the rule for providers with no stated terms added an eleventh theorem).

## Use
- `web/terms.mjs`: `check({ kind, party })` returns `{ go, code, reason }`. `kind` is one of pay, store, infer, q-read or q-act. Act only when `go` is true; otherwise show `reason`.
- `web/terms-section.mjs`: `mount(el, { parties })` draws the Dashboard's "Your terms" section.
- `test/serve.mjs` is for tests only. It wraps the Dashboard's test page and adds stand-in providers and a "Run a model" page:

      node terms/test/serve.mjs 8765 http://127.0.0.1:8761 <prism-code src folder>
