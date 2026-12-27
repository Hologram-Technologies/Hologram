# Repository governance

## Roles
The accountable owner is the GitHub account `trinityinvestor` (formerly `humuhumu33`), named by that owner on 2026-11-30 in a Claude Code session (stated in the session, recorded by the agent; not verified by the Qortara runtime, which was not available there). Maintainer decision authority beyond the owner is NOT_ESTABLISHED.

## Rules

### G1. Hologram is written in LexLean

Stated by the owner on 2026-12-14: "all hologram native features and apps are 100% written in lexlean; any generated code must be a projection from canonical lexlean model".

1. Every Hologram-native feature and app is written in LexLean. Its behaviour, its rules and its refusals are definitions and theorems of the canonical model.
2. Any code that runs is generated as a projection of that model. No person or agent writes running code by hand.
3. When LexLean cannot yet generate something, the contributor names the missing capability by its id in the closed list of `model/network/hub/model/hosts.toml` (or asks for a new id there) and stops. The missing part is not hand-written in the meantime.

What measures it: the hosts gate (`tools/hub/hosts.py`, the `hub-hosts` check). It counts every hand-written file and every place such a file decides something, and it refuses a change that raises a count above the base branch.

What is true today, said plainly:

- The hand-written hosts on main are counted debt. The count may only fall. No host is removed before its model is on main and shown equal to it.
- The gate's ledger covers `model/network/hub/`, `services/dashboard/`, `services/payments/` and `tools/hub/`, one row a file. Everything else, `hosts/web/` above all, is held only by two repository-wide totals (hand-written files and their branches), with no row a file and no named capability. Giving `hosts/web/` its own rows is an open owner decision.
- A generator that is itself hand-written does not make its output a projection. Such output is counted until LexLean projects it.

What the rule does not forbid, and where each lives:

- Third-party code kept byte for byte under its own licence: `vendor/` folders and the sources cited in `model/network/hub/model/hosts.toml`. Code from Hologram's own organisations is not third-party and is counted.
- Tests and their fixtures: `test/` and `fixtures/` folders. They check; they implement nothing.
- CI and deployment configuration: `.github/` and `deploy/`.
- Documentation: `docs/` and `.md` files.

Design detail is in the Hologram specification, sections 1.0b and 10.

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
