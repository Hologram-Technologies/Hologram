# κ-sessions: one session model for Hologram

A session is a chain of steps, each addressed by its BLAKE3 hash (κ), rather than state a server holds. The rules are in `app/src/Kappa/Session.lex.tex` (IDs KSN-01 to KSN-35); Lean's kernel proves each one, and the acceptance vectors replay the refusals.

## What it gives a person

- **Sessions survive a closed tab, a new device or a lost server.** The session is its chain of signed steps and one signed pointer to the newest. Any device that can fetch those blocks by κ picks the session up where it stopped; no server holds the only copy.
- **One undo timeline.** Q's changes, wallet payments and terms are steps on the same kind of chain, ordered by the chain and never by a clock. Undo names an earlier step. A payment is never undone; it is refunded by a new step.
- **Revoking an agent works everywhere at once.** Every step must be signed by a key a live grant allows. Revoke the grant, or drop Q from Own to Read, and that key's next step is refused on every device, because each one checks the same grant, not a key it was handed earlier.
- **No double charges.** A voucher is a step. A replayed or forked step does not extend the current head, so it is refused before any money moves.
- **Private blocks that infrastructure cannot read or classify by size.** A private block is addressed by the κ of its sealed bytes, never its plaintext, and each step seals to at most 4 KiB, so the private store's padding makes every step exactly the same size. The session adds no padding of its own; the store pads every file.

- **The same workspace on every device.** Every step and the signed head are kept in the person's private store, not only in the browser, so a device with no local copy rebuilds the same head from the store alone. The session's head lives inside that private store and is never published on its own: a holder cannot count a person's steps from it. The store's own public record still shows its file count and total size; bucketing those is Storage's choice.
- **Edits on two devices at once merge by themselves.** Each item is merged on its own. A change made on one device only is kept. When both devices changed the same item differently, nothing is picked silently: the person sees both versions and chooses. The merge comes out the same whichever device syncs first, and work done offline waits and merges when the device reconnects.

- **Kept on holohub's storage providers, free by default.** Every step and head is sealed on your device and copied to at least two stores on two different providers before it becomes the agreed head; your device's own copy never counts. Free stores are offered first. A store that asks to be paid, or that your terms rule out, is never used without your say. Losing any one company, server or device loses nothing, and any device you link reads the session back from whichever store answers. Sessions are small (each step is at most 4 KiB, and the private store pads every step to the same size; the session adds no padding of its own), so they fit comfortably in free tiers. Nothing is free at very large scale, and a paid store is always your choice.

- **Your look and language follow you.** Theme (light, dark or immersive) and language are saved as steps on the same session, so a change on one device shows up on the others. Changes sign without a prompt only while this device is unlocked with its passkey; otherwise the accounts frame asks first.

## Adding a device

1. On the device you already use, open Add a device. It shows a QR code for five minutes.
2. On the new device, scan the code with its camera. holohub.io opens and shows six digits.
3. Your first device asks, on its own Allow sheet: "Link a new device? Allow only if it shows 123 456." Check the digits match and tap Allow. Scan only a code shown on a device you are holding.
4. The workspace appears on the new device, with the same access as the first one, unless you lowered it on the sheet.

A code works once. An expired code, a second use, or a device that shows different digits is refused. To remove a device, choose it in your device list and tap Allow; its next step is refused everywhere. You cannot remove the device you are using or your last one.

It works the other way round too: the new device can show the code and your first device scans it. Then both devices ask you to Allow after you compare the digits, and your first device's Allow is always the one that counts. A device can never approve its own link. The rules (KSN-16 to KSN-22, KSN-28, KSN-29) are the same in both directions, and the protocol is Prism ID's own link offer, wrapped, not a second one.

## If you lose your only device

1. While you still have a device, choose Print a recovery code. The accounts frame asks on its own sheet; tap Allow and print the code. Keep it like a passport: anyone holding it can take over your account.
2. On a new device, open holohub.io and scan the paper. The device joins with the access you had, every other device is removed, and you are asked to print a new code at once. The old paper no longer works.

A paper works once. A used paper, or one replaced by a newer paper, is refused. The paper holds only a short seed; it finds and opens your sealed recovery share from your storage providers, so nothing readable is stored anywhere.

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
