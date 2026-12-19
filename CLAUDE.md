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

GOVERNANCE.md rule G1: every Hologram-native feature and app is written in LexLean,
and any code that runs is a projection of the canonical model. Write the model, never
the running code. If LexLean cannot yet generate something, name the missing
capability in model/network/hub/model/hosts.toml and stop; do not hand-write it.
