Feature: holospace

  This repository's Prism application, in app/: the Holospace kernel. One request is a
  kernel word followed by that kernel's fields, and one LexLean module decides each kernel.
  Each claim is every theorem of one module, named in model/ids.toml.

  @HK-01 @build
  Scenario: An app is answered verified exactly when its seal, members, provenance and acceptance vectors all pass and its signature is absent or valid, and blocked otherwise
    Given the model in app/src/HolospaceLaunchVerdictProofs.lex.tex
    When prism-code check proves its 8 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with verdict are answered by HolospaceLaunchVerdict

  @HK-02 @build
  Scenario: Bytes whose hash differs from the requested name are never accepted or re-keyed, and a SHA-256 name is re-keyed only at import
    Given the model in app/src/HolospaceAdmissionProofs.lex.tex
    When prism-code check proves its 7 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with admission are answered by HolospaceAdmission

  @HK-03 @build
  Scenario: A holospace is never allowed another holospace's private state, is always allowed its own, and never writes shared content
    Given the model in app/src/HolospaceIsolationProofs.lex.tex
    When prism-code check proves its 3 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with isolation are answered by HolospaceIsolation

  @HK-04 @build
  Scenario: Nothing is allowed without a grant except a holospace's read and write of its own storage, a denied request is always denied, and a network request through an extension or a node is never answered allow
    Given the model in app/src/HolospaceCapabilityGateProofs.lex.tex
    When prism-code check proves its 22 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with gate are answered by HolospaceCapabilityGate

  @HK-05 @build
  Scenario: Start, suspend and resume are answered only in the phase each needs, resume only with the latest snapshot, and nothing follows terminate
    Given the model in app/src/HolospaceLifecycleProofs.lex.tex
    When prism-code check proves its 17 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with lifecycle are answered by HolospaceLifecycle

  @HK-06 @build
  Scenario: The same architecture and definition digest give the same identity bytes, and a different architecture or digest always gives different ones
    Given the model in app/src/HolospaceIdentity.lex.tex
    When prism-code check proves its 4 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved

  @HK-07 @build
  Scenario: A build replaces the running app exactly when it checked, every theorem was proved, every vector passed, its application κ derives from its manifest and it verified under the pinned toolchain; under another toolchain it is answered migrate, and otherwise the running app is kept
    Given the model in app/src/HolospaceBuildLoopProofs.lex.tex
    When prism-code check proves its 8 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with build are answered by HolospaceBuildLoop

  @HK-08 @build
  Scenario: A workspace operation is refused when its path escapes the workspace, a read is answered only for verified bytes, a change on a stale base is a conflict, and a write never exceeds the quota
    Given the model in app/src/HolospaceWorkspaceProofs.lex.tex
    When prism-code check proves its 7 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with workspace are answered by HolospaceWorkspace

  @HK-09 @build
  Scenario: Prism IDE is answered only from a sandboxed frame, only for the holospace it was opened on, only for that holospace's files, builds and settings, and only when the capability gate allows; the store, keys and grants are never answered
    Given the model in app/src/HolospaceIdeBoundaryProofs.lex.tex
    When prism-code check proves its 5 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with ide are answered by HolospaceIdeBoundary
