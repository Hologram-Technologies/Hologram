Feature: holospace

  This repository's Prism application, in app/: the Holospace kernel, the one every visit opens before an
  app runs. One request is a kernel word followed by that kernel's fields, and one LexLean module decides each
  kernel. Each claim is every theorem of one module, named in model/ids.toml. The decisions about work inside a
  running holospace are the work kernel's, in work/, a holo of their own; this kernel answers their words invalid.

  @HK-01 @build
  Scenario: An app is answered verified exactly when its seal, members, provenance and acceptance vectors all pass and its signature is absent or valid, and blocked otherwise
    Given the model in app/src/HolospaceLaunchVerdictProofs.lex.tex
    When prism-code check proves its 8 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with verdict are answered by the Holospace kernel, by HolospaceLaunchVerdict

  @HK-02 @build
  Scenario: Bytes whose hash differs from the requested name are never accepted or re-keyed, and a SHA-256 name is re-keyed only at import
    Given the model in app/src/HolospaceAdmissionProofs.lex.tex
    When prism-code check proves its 7 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with admission are answered by the Holospace kernel, by HolospaceAdmission

  @HK-03 @build
  Scenario: A holospace is never allowed another holospace's private state, is always allowed its own, and never writes shared content
    Given the model in app/src/HolospaceIsolationProofs.lex.tex
    When prism-code check proves its 3 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with isolation are answered by the Holospace kernel, by HolospaceIsolation

  @HK-04 @build
  Scenario: Nothing is allowed without a grant except a holospace's read and write of its own storage, a denied request is always denied, and a network request through an extension or a node is never answered allow
    Given the model in app/src/HolospaceCapabilityGateProofs.lex.tex
    When prism-code check proves its 22 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with gate are answered by the Holospace kernel, by HolospaceCapabilityGate

  @HK-05 @build
  Scenario: Start, suspend and resume are answered only in the phase each needs, resume only with the latest snapshot, and nothing follows terminate
    Given the model in app/src/HolospaceLifecycleProofs.lex.tex
    When prism-code check proves its 17 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with lifecycle are answered by the Holospace kernel, by HolospaceLifecycle

  @HK-06 @build
  Scenario: The same architecture and definition digest give the same identity bytes, and a different architecture or digest always gives different ones
    Given the model in app/src/HolospaceIdentity.lex.tex
    When prism-code check proves its 4 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved

  @HK-16 @build
  Scenario: A holospace opens on what it was asked for: a named app is always opened as itself, and nothing else opens one; the start page is shown when it is asked for, and when nothing is named unless the person turned it off, and then a project is begun; a choice made on the start page is the one carried out
    Given the model in app/src/HolospaceStartProofs.lex.tex
    When prism-code check proves its 6 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with start are answered by the Holospace kernel, by HolospaceStart

  @HK-1065 @build
  Scenario: For a launch request the rule answers `hash` whenever the address itself names an app or a bundle, `param` only when it names neither and a start value is present, and `start` when it names neither and none is present: ten theorems over all eight requests. A well-formed request is answered one of these three fixed words and any other request `invalid`: shown by replay of thirteen vectors through the kernel's own reader on every build, not a theorem, because this prover does not cover equality over bytes. The page takes the start page when the rule cannot be asked, and how a browser behaves is not shown.
    Given the model in app/src/HolospaceLaunchProofs.lex.tex
    When prism-code check proves its 10 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with launch are answered by the Holospace kernel, by HolospaceLaunch
