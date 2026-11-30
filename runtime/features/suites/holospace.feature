Feature: holospace

  The Prism application in app/ of this folder: the Holospace runtime kernel, loaded only when a holospace first
  runs a Node workload. One request is a kernel word followed by that kernel's fields, and one LexLean module decides
  each kernel. Each claim is every theorem of one module, named in model/ids.toml. The Holospace kernel and the work
  kernel decide the rest; this kernel answers their words invalid.

  @HK-17 @build
  Scenario: A process waits for a synchronous call by Atomics exactly when the page is cross-origin isolated; otherwise a WebAssembly caller waits by JSPI where the engine has it, and any caller by a synchronous request its service worker answers; JSPI never serves a JavaScript caller, and with no way to wait the call is refused, never spun on
    Given the model in app/src/HolospaceBlockingProofs.lex.tex
    When prism-code check proves its 8 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with blocking are answered by the runtime kernel, by HolospaceBlocking

  @HK-18 @build
  Scenario: A workload runs on the in-tab Node runtime only when it is JavaScript or WebAssembly and the runtime provides every built-in it uses; a native addon runs only as its named WebAssembly substitute; anything else goes to a Linux guest only when one is there, and otherwise is refused
    Given the model in app/src/HolospaceBuiltinProofs.lex.tex
    When prism-code check proves its 9 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with builtin are answered by the runtime kernel, by HolospaceBuiltin

  @HK-19 @build
  Scenario: A version comparison for package resolution: a larger major, else minor, else patch is the greater release version; the order is total, antisymmetric and transitive; greater and at most, and less and at least, are complements; a caret match is never below its base, keeps a major above 0 and is exact on 0.0.z; a tilde match lies within the caret match unless the base is 0.0.z; and on major 0 the caret match lies within the tilde match
    Given the model in app/src/HolospaceSemverProofs.lex.tex
    When prism-code check proves its 15 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with semver are answered by the runtime kernel, by HolospaceSemver, as npm's semver 7.7.3 answers them for release versions
