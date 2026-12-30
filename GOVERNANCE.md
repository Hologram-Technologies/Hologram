# Repository governance

## Roles
The accountable owner is the GitHub account `trinityinvestor` (formerly `humuhumu33`), named by that owner on 2026-11-30 in a Claude Code session (stated in the session, recorded by the agent; not verified by the Qortara runtime, which was not available there). Maintainer decision authority beyond the owner is NOT_ESTABLISHED.

## Rules

### G1. Hologram is written in LexLean

Stated by the owner on 2026-12-14: "all hologram native features and apps are 100% written in lexlean; any generated code must be a projection from canonical lexlean model".

Stated by the owner on 2026-12-30: "Let's add this as rule and CI check going forward for all new merged PRs. Hologram will be written in LexLean only, all code will be generated from it."

Stated by the owner at 08:17 on 2026-12-30: "Hologram will be model centric runtime. With all code generated from canonical LexLean model."

Going forward, for every new merged pull request:

1. One canonical LexLean model is the only source. Everything that runs is either generated from that model or interprets it.
2. Every Hologram-native feature and app is written in LexLean. Its behaviour, its rules and its refusals are definitions and theorems of that model.
3. Any code that runs is generated as a projection of that model. No person or agent writes running code by hand. New behaviour starts in the LexLean model, and running code is generated from it.
4. Hand-written code outside LexLean may only fall. A new hand-written running-code file is refused.
5. When LexLean cannot yet generate something, the contributor names the missing capability by its id in the closed list of `model/network/hub/model/hosts.toml` (or asks for a new id there) and stops. The missing part is not hand-written in the meantime.
6. Existing hand-written code is listed debt until it is translated. Nothing is hidden or deleted to make a count look lower.

What measures it: the hosts gate (`tools/hub/hosts.py`). The required `qualification` check runs it on every pull request. It counts every programming language in the repository, shell among them. It reports hand-written files, lines and branches before and after, the change, and the remaining total. It refuses a rise, a new hand-written file even when totals fall, an added branch, and a reduction made by reclassifying, renaming, minifying, a linguist override, wrapping old code as text in `.tex`, or marking a file generated or vendored without a verified source. A generated file names its LexLean source and is reproduced exactly from it. A hand-written interpreter or host still counts as hand-written. Interpreting a model does not exempt it.

A page file (`.mjs` or `.css`) printed from the model counts as generated, by the owner's decision of 2026-12-30, only while all of this holds:

- The whole file is printed from a page in a LexLean model, by the one printer the owner has allowed by its address in `tools/hub/hosts.py`. A page given as finished text does not count.
- Its first line is the address of the module it is printed from.
- The required check prints it afresh on every run and compares every byte. A file edited by hand afterwards is refused.
- A printed page holds no decision of its own: every choice in it is a look-up in a rule's list of answers. The check refuses a printed page in which it finds a condition, a comparison or a question answered yes or no (such as `in` or `.includes(`), or, in a style sheet, a block that asks the screen or the person's wishes (such as `@media`).
- Some things are allowed because they decide nothing: measuring a number or a place in a list, to ask such a list with it; one step for every item of a list; and naming what follows when something asked for does not come. A style sheet may follow marks: those a rule's answer wrote, what a part holds or is not, and the browser's own, such as the pointer on a part. It says only where a look belongs.
- It was not hand-written before. A hand-written page file is never relabelled, and neither is a copy of one: a printed page is a new file, and the hand-written one goes.

Such a file is generated, never proved: the check runs the model, and no proof reaches how a browser reads the result. Any other JavaScript or style sheet is hand-written.

The words proved, tested and generated stay distinct. A theorem Lean's kernel accepted is proved. A check that ran is tested. A file reproduced from its LexLean source is generated.

What is true today, said plainly:

- The hand-written hosts on main are counted debt. The count may only fall. No host is removed before its model is on main and shown equal to it.
- The gate's ledger covers `model/network/hub/`, `services/dashboard/`, `services/payments/` and `tools/hub/`, one row a file. Everything else, `hosts/web/` above all, is held by repository-wide totals, with no row a file and no named capability. Giving `hosts/web/` its own rows is an open owner decision.
- A generator that is itself hand-written does not make its output a projection. Such output is counted until LexLean projects it.
- The checker that counts and compares is tested, not proved. The decision that reads its flags is the LexLean rule `HostGate.judge`, shipped as the proved list `hosts/web/host-gate.answers`.
- Today's released tools do not generate the checker from that model. The missing capabilities are named on the gate's ledger row. The checker stays listed debt.

Listed exceptions, counted and named, not LexLean:

- Third-party code kept byte for byte under its own licence: `vendor/` folders and the sources cited in `model/network/hub/model/hosts.toml`. Code from Hologram's own organisations is not third-party and is counted.
- Tests and their fixtures: `test/` and `fixtures/` folders. They check; they implement nothing.
- CI and deployment configuration: `.github/` and `deploy/`.
- Documentation: `docs/` and `.md` files.

Each exception is reported with its file, line and branch counts. An exception is not a second source.

Design detail of the model-centric runtime comes in a separate change. Earlier design notes remain in the Hologram specification, sections 1.0b and 10.

### G2. Everything Hologram shows has an address

Stated by the owner on 2026-12-27: "every element rendered in hologram is a k addressed streaming object (BLAKE hash)" and "Public things share one address everywhere; personal content gets a private keyed name."

1. Every element Hologram shows is an object addressed by its κ, the BLAKE3 hash of its bytes. It is streamed by that address, or by a keyed name where item 5 asks for one.
2. Whoever receives an object checks its bytes against its address or keyed name before using it. An object that does not match is not shown.
3. Rules of the LexLean model decide what is shown and how it is laid out.
4. Every surface uses this one way in: a machine's screen, its serial console and the app's own views. An older way is removed once this one is measured to be better.
5. The same bytes have the same address on every machine. The address of something private stays on the person's own device, because anyone who holds it can test a guess of the content. A page served from the web is beyond the device, even when it is open there. Private means a person's screen, console, input, memory pages and disk blocks. Beyond the device a private object is named only by a keyed BLAKE3 hash. The key for something shown and gone is new for each machine and session. The key for something saved is one the person keeps.

What is true today, said plainly: this is the design every change moves toward. The app still sends a machine's screen as raw pixels and its console as plain bytes. Keyed names are not in use, and the key a person keeps is not designed. The link between a person's own devices does not use keyed names yet; it is encrypted and reaches only that person's devices. No frame rate is claimed until it is measured on real Linux frames.

## Decisions
The required review, decision, and approval process is NOT_ESTABLISHED.

## Amendments
The authority for policy changes, exceptions, and escalation is NOT_ESTABLISHED.
