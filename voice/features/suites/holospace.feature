Feature: holospace

  The Prism application in app/ of this folder: the Holospace voice kernel, loaded only when a holospace first
  asks one of its words. One request is a kernel word followed by that kernel's fields, and one LexLean module decides
  each word. Each claim is every theorem of one module, named in model/ids.toml. The Holospace kernel, the work
  kernel and the runtime kernel decide the rest; this kernel answers their words invalid.

  @HK-70 @build
  Scenario: The microphone opens only on the person's own action, never for an agent, a model's reply or another script; speech is transcribed and spoken in the tab, and by a remote engine only for an open holospace on the person's yes; a recording is kept only on the person's yes
    Given the model in app/src/HolospaceVoiceProofs.lex.tex
    When prism-code check proves its 11 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with voice are answered by the voice kernel, by HolospaceVoice

  @HK-72 @build
  Scenario: The voice loop starts only on the person's press and stops at once on their release; speech always interrupts the answer and the assistant never speaks over the person; nothing is transcribed, answered or spoken out of order
    Given the model in app/src/HolospaceTurnProofs.lex.tex
    When prism-code check proves its 8 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with turn are answered by the voice kernel, by HolospaceTurn
