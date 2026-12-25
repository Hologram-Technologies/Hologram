Feature: holospace

  The Prism application in app/ of this folder: the Holospace door kernel, asked only by the launch page. One
  request is a kernel word followed by that kernel's fields, and one LexLean module decides the word. The claim is
  every theorem of that module, named in model/ids.toml. The other kernels decide the rest; this kernel answers
  their words invalid.

  @HK-1065 @build
  Scenario: For a launch request the rule answers `hash` whenever the address itself names an app or a bundle, `param` only when it names neither and a start value is present, and `start` when it names neither and none is present: ten theorems over all eight requests. A well-formed request is answered one of these three fixed words and any other request `invalid`: shown by replay of fifteen vectors through the kernel's own reader on every build, not a theorem, because this prover does not cover equality over bytes. The page takes the start page when the rule cannot be asked, and how a browser behaves is not shown.
    Given the model in app/src/HolospaceLaunchProofs.lex.tex
    When prism-code check proves its 10 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with launch are answered by the door kernel, by HolospaceLaunch
