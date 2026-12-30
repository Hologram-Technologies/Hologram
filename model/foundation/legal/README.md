# Your terms (holohub)

Each person sets their own terms. Every app and provider must agree to them before it acts for that person. The check runs before every action.

Modelled on IEEE 7012-2025, machine-readable personal privacy terms, as MyTerms (myterms.info, Customer Commons) presents it. The person is the first party and offers terms. An app or provider is the second party and agrees. Both keep the same record. No text from the standard or MyTerms is reproduced: their pages are marked All Rights Reserved and carry no licence. The choices and wording here are holohub's own.

## The model (app/src)
`tools/gen_terms.py` wrote `Terms`, `TermsProofs` and `App` first. The `MyTerms` files are written in LexLean and that tool does not know them. `App.lex.tex` joins them with one import and two short calls: after running the tool, put those three back.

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

## One answer for every ask (added 2026-12-30)
`Terms.tJudge` still decides one thing: whether what a side says it does fits the person's terms. `MyTerms.finalAnswer` decides whether something may leave: it takes that answer as one of its facts, and something of the person's goes only if both allow it (TERMS-18).
- `tJudge` allows a side that has stated no terms, by the choice "Allow providers that have not stated any terms", which is on by default. That default is unchanged. It only means `tJudge` does not object: such a side gets nothing of the person's unless it agreed to the person's terms, or the person says yes to that one ask.
- Request `6`: eleven facts, then the 24 numbers of request `1`. It works out `tJudge`'s answer itself; no caller hands in a verdict. One of twelve answers comes back, each with its sentence. TERMS-18 is proved about this function: `termsDecision` is `termsWith` given `tJudge`'s answer, and two of its claims hold for every answer that check could give.
- Request `1` still answers by `tJudge` alone. For anything of the person's, a host must ask request `6`.
- TERMS-11 and TERMS-12 name no refusal: the first says which answers are never given, the second that a side is not refused. Each has a planted fault all the same.
- Request `7`: which terms apply. An exception for that side wins; everyone else gets the person's one choice. Each choice is named as a MyTerms agreement (SD-BY and its variants, the ten names, compared with the list at customercommons.org/agreements on 2026-12-30); none of its text is here.
- Request `8`: a change of terms is refused unless the person asks for it. Request `9`: a record under a name already kept is never kept as new.
- The facts are told to the model by the program that calls it. The proofs hold for what it is told; nothing here shows it is told the truth.
- Request `10`: the line Settings shows for an app, worked out from the same facts by the same rule as request `6`, with one tie proved: an app is shown as having said yes only when it is not refused, and an app shown otherwise is sent nothing under the person's terms (TERMS-19). The other lines are shown by examples only. "Blocked" is also the line for no answer and for facts that cannot be read; the person's own yes can still send there once.
- An ask under an agreement the person stopped is never answered as sent (TERMS-20). That is about one ask with the stop marked; keeping the mark is the host's work, and such a side can still be opened as a visitor. An answer that something may be sent is counted as sent and a refusal as blocked (TERMS-21). Nothing reaches `pressStop` or `countAs` through a request yet.
- The person's own yes counts only where the side has given no answer. After a no, it sends nothing.
- Each sentence says what may be done. A host acts first and says so in its own words after; no sentence here reports a deed.
- The claims are about the answer numbers. The sentences and bytes that go with them are checked by examples only.
- TERMS-04 and TERMS-05 did not finish a proof on an ordinary PC. TERMS-04 keeps its statement; its proof no longer unpacks the range test. TERMS-05 says the same with comparisons in place of either/or, and two small claims prove both wordings equal in range. `tools/gen_terms.py` still writes the old forms.
- IDs TERMS-07 to TERMS-21. Nothing calls requests `6` to `10` yet. What becomes a call to this model once LexLean prints it: `services/legal/terms.mjs`, the wallet's second copy (`services/payments/wallet/terms.mjs`), and the `terms` hook of `place` in `hosts/web/kappa-providers.mjs`.
- Q's skills for the terms are the word `terms` of the agent kernel (`model/foundation/agent`, HK-1071). It too says what may be done, and nothing shows its sentences yet. The sentences say stop; the words it listens for say withdraw.

## Planted defect (2026-12-12)
- Defect: the withdrawn rule was removed from `tJudgeIn`, with `(if false then (tAnswerWithdrawn) ...`.
- Result: `prism-code check` failed with 8 of 10 theorems proved. `withdrawn_terms_stop_every_action` was unproved (TERMS-03), and so was `a_party_that_agreed_to_exactly_these_terms_is_never_refused`.
- Restored: check is ok, 10 of 10 (before the rule for providers with no stated terms added an eleventh theorem).

## Use
- `web/terms.mjs`: `check({ kind, party })` returns `{ go, code, reason }`. `kind` is one of pay, store, infer, q-read or q-act. Act only when `go` is true; otherwise show `reason`.
- `web/terms-section.mjs`: `mount(el, { parties })` draws the Dashboard's "Your terms" section.
- `test/serve.mjs` is for tests only. It wraps the Dashboard's test page and adds stand-in providers and a "Run a model" page:

      node terms/test/serve.mjs 8765 http://127.0.0.1:8761 <prism-code src folder>
