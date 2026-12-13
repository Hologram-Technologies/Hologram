# κ-sessions: one session model for Hologram

A session is a chain of steps, each addressed by its BLAKE3 hash (κ), rather than state a server holds. The rules are in `app/src/Kappa/Session.lex.tex` (IDs KSN-01 to KSN-15); Lean's kernel proves each one, and the acceptance vectors replay the refusals.

## What it gives a person

- **Sessions survive a closed tab, a new device or a lost server.** The session is its chain of signed steps and one signed pointer to the newest. Any device that can fetch those blocks by κ picks the session up where it stopped; no server holds the only copy.
- **One undo timeline.** Q's changes, wallet payments and terms are steps on the same kind of chain, ordered by the chain and never by a clock. Undo names an earlier step. A payment is never undone; it is refunded by a new step.
- **Revoking an agent works everywhere at once.** Every step must be signed by a key a live grant allows. Revoke the grant, or drop Q from Own to Read, and that key's next step is refused on every device, because each one checks the same grant, not a key it was handed earlier.
- **No double charges.** A voucher is a step. A replayed or forked step does not extend the current head, so it is refused before any money moves.
- **Private blocks that infrastructure cannot read or classify by size.** A private block is addressed by the κ of its sealed bytes, never its plaintext, and padded to 4, 16 or 64 KiB, so a holder sees only one of three sizes.

## What it does not promise

- Per-session keys come from BLAKE3 derive_key, one chain key per step, each erased once the head moves past it. A later key's leak does not expose earlier steps. A leak of the starting secret exposes every step.
- Network metadata is not hidden: who talks to which holder, and when, is still visible.
- Clocks still matter for rules in human time: the daily spending limit and terms expiry read the time the host hands in through the io-clock boundary. The model never reads a clock itself.

## How the existing sessions map onto it

| Today | As a κ-session step | Grant needed |
| --- | --- | --- |
| Payments voucher: a signed running total | A step whose input is the voucher; Accounts.Session's voucher rules then decide the amount | Write |
| Q change record: a signed change at Read, Write or Own | A step; the grant's level is the session's live grant for Q's key | Write to change, Own to grant |
| MyTerms terms: the person's signed terms | A step that needs Own and terms that have not expired | Own |
| Storage head: a signed pointer with a sequence number | The session's agreed head, under the same pointer rule (only a higher sequence replaces it) | Owner's key |

## Limits today

prism-code 0.11.14 has no BLAKE3 primitive, so the host computes each κ and checks each signature, and hands the model the results. The model defines the exact bytes the host hashes for a new head (`stepBytes`), so the host only moves bytes. The primitives needed are on the capability list in the generated-only plan.
