# Claude Code instructions

<!-- BEGIN QORTARA GOVERNANCE: managed by qortara repository init -->
## Qortara governance for Claude

Read AGENTS.md at the repository root first and apply its Qortara governed-work
routing together with existing Claude instructions. Follow the accepted
GOVERNANCE.md, SECURITY.md, architecture entrypoint, and Qortara lifecycle
checks. Do not bypass a failing check, claim owner approval, or edit .qortara/
history by hand. Stop on conflicting instructions or unverified authority;
request the authorized owner's resolution. Record NOT_ESTABLISHED owner policy
as an open owner action and continue only work that does not depend on it.
Claude instructions are guidance, not a substitute for runtime enforcement.
<!-- END QORTARA GOVERNANCE -->

## Hologram is written in LexLean

GOVERNANCE.md rule G1: one canonical LexLean model is the only source, and everything
that runs is either generated from it or interprets it. Write the model, never the
running code. Hand-written code outside LexLean may only fall. A new hand-written
running-code file is refused. A hand-written interpreter or host still counts as
hand-written. If LexLean cannot yet generate something, name the missing capability
in model/network/hub/model/hosts.toml and stop; do not hand-write it.
