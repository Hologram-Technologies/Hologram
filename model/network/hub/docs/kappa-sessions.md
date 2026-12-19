# κ-sessions: one session model for Hologram

A session is a chain of steps, each addressed by its BLAKE3 hash (κ), rather than state a server holds. The rules are in `app/src/Kappa/Session.lex.tex` (IDs KSN-01 to KSN-47); Lean's kernel proves each one, and the acceptance vectors replay the refusals.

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

## How it sits on the UOR Containers specification

Hologram's one object format is the UOR Containers specification (github.com/afflom/containers). A session uses it as it stands and adds no format of its own.

- **A step is a specification block.** Each step is one canonical DAG-CBOR block, `{ data }`, whose data is the map `{ kind: "hologram.session/1/step", seq, prev, input, runtime }`. `prev`, `input` and `runtime` are links in the specification's form: CIDv1, DAG-CBOR, BLAKE3-256. The step's κ is BLAKE3-256 over the whole block (RES-06). `stepBytes` in the model writes these bytes exactly, and two vectors check them against the output of the shell's own spec encoder (`hosts/web/kappa-blocks.mjs`). That match is tested by those vectors, not proved.
- **The runtime is the session's own rules, named by their κ.** `runtime` links to the κ of the `Kappa.Session` module together with the locked modules it imports (Accounts.Session, Storage.Holder and Foundation). Any browser can fetch those sources by κ, check them, run them under the pinned evaluator and reach the same verdict on a step. The κ changes only when the session's rules, or a rule they use, change; an unrelated change elsewhere in the accounts app leaves it alone. Moving a session to new rules takes a step signed at Own (UOR-16).
- **The head moves only from the current one.** A step that names a stale head is refused and the agreed head is kept, as the specification refuses a change made against a stale base (UOR-07). Only a higher sequence replaces the head.
- **Devices follow the specification's identity rules.** Linking needs proofs from both an existing device and the new one over the same head, removal needs a device that stays, and losing every device takes a separate recovery step: the printed paper (ID-01).
- **Two independent providers, every block checked.** A head is agreed only once two stores run by two different providers hold it, as a release needs two independent gateway operators (DIST-16). A device reads its own copy first and works offline. Every block fetched from anywhere is checked against its κ before use (RES-01, RES-02, DIST-10).

## Model changes are steps

Every piece of app code is generated or projected from its canonical model, so the model itself changes through the session. The part that improves can never touch the part that judges, so every step is one of two kinds:

- **A skill step** changes what runs, such as a skill or a setting. The person or Q may sign it, within their grant.
- **A rule step** changes what judges: a rule, a checker or an admission gate. The person may sign it. The verifier may sign it only when the change keeps the checker and lowers no threshold. Q never signs one, whatever its grant says (KSN-36, KSN-37).

A step of any other kind, or from any other signer, is refused. The kinds only add refusals: every earlier rule still applies first (KSN-38 to KSN-40).

**Publishing a model revision** is a rule step. Its input is a record, a Containers block holding the new model's κ, its parent's κ, the signer and the κ of each artifact projected from it. The revision is accepted only if the step is, the parent is the model now running, and the record matches its κ (KSN-41 to KSN-43). So Q can propose a revision but never publish one.

**Activating a revision** follows the Containers Run rules. A generation is served only after it verifies, only from an agreed revision, and only if that revision lists it among its artifacts. A failed activation keeps the generation already serving, and each request finishes on the generation that admitted it (KSN-44 to KSN-47). Every device that sees the step re-projects the app from the new model.

## What runs without a server

Running steps, checking them, merging and reading the session are all done in the browser, from blocks fetched by κ and checked on arrival. Blocks are kept in the person's chosen stores and can be read through any IPFS gateway; no Hologram server holds or judges them.

Two pieces used Hologram's relay. Payments has decided how each moves off it:

- **Linking a device** is two scans by default: each device scans the other's code, and nothing passes through a server. The relay is kept only for a device with no camera, and the accounts frame's sheet says so when it is used.
- **Finding the recovery share** needs no relay. The paper carries the seed and the names of the person's stores. The share is found in those stores under a name derived from the seed, and checked by the κ of its sealed bytes. A store list on paper can go out of date, so a new paper is printed whenever the person changes stores.

Both are decided and will be built next. Until they are, adding a device and recovering from the paper still use the relay. Reading and running a session already need no server.

## Limits today

prism-code 0.11.14 has no BLAKE3 primitive. The host computes each κ and checks each signature, then hands the results to the model. The model writes the exact block the host hashes for a step (`stepBytes`), so the host only moves bytes. The missing primitives are on the capability list in the generated-only plan.
