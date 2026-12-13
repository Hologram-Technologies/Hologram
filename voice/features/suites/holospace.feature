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

  @HK-73 @build
  Scenario: What the person says goes to the IDE's agent as their own message, and the answer to what they said is spoken; a typed request is never spoken, silence is never sent, and nothing is sent or spoken once the person stops or speaks over it
    Given the model in app/src/HolospaceRelayProofs.lex.tex
    When prism-code check proves its 8 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with relay are answered by the voice kernel, by HolospaceRelay

  @HK-74 @build
  Scenario: Each voice engine runs on the GPU wherever there is one and it answers its canary as the CPU does, and on the CPU otherwise: a GPU path never serves before its canary or after failing it
    Given the model in app/src/HolospacePlaceProofs.lex.tex
    When prism-code check proves its 7 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with place are answered by the voice kernel, by HolospacePlace

  @HK-88 @build
  Scenario: The person is heard by the larger transcriber on every machine that is not a phone or tablet and on which it opens, and by the smaller one everywhere else
    Given the model in app/src/HolospaceHearProofs.lex.tex
    When prism-code check proves its 4 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with hear are answered by the voice kernel, by HolospaceHear

  @HK-89 @build
  Scenario: The answer is spoken as its sound is made wherever the page has four threads and the streaming voice said its check's words, and by the voice that makes each piece whole otherwise
    Given the model in app/src/HolospaceSpeakProofs.lex.tex
    When prism-code check proves its 6 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with speak are answered by the voice kernel, by HolospaceSpeak

  @HK-90 @build
  Scenario: The person's turn ends at the first pause after what sounds finished, at a silence where nothing is known of how it sounds, and only at a long silence after what sounds unfinished
    Given the model in app/src/HolospaceEndProofs.lex.tex
    When prism-code check proves its 6 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with end are answered by the voice kernel, by HolospaceEnd

  @HK-91 @build
  Scenario: A sentence is spoken in a lively manner when it opens with good news and in a gentle one when it opens with an apology, wherever the voice has those manners, and in the voice's own manner otherwise
    Given the model in app/src/HolospaceMannerProofs.lex.tex
    When prism-code check proves its 6 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with manner are answered by the voice kernel, by HolospaceManner

  @HK-101 @build
  Scenario: Each language is heard only by an on-device transcriber made for it: English always, Parakeet's European languages where the machine holds Parakeet, every other one only once a multilingual transcriber is pinned, and a language none was made for never
    Given the model in app/src/HolospaceTongueProofs.lex.tex
    When prism-code check proves its 8 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with tongue are answered by the voice kernel, by HolospaceTongue

  @HK-102 @build
  Scenario: Q's answer is spoken in its own language by an on-device voice wherever one exists for it, in Hologram's own voice for English, and shown, never sent away to be spoken, everywhere else
    Given the model in app/src/HolospaceUtterProofs.lex.tex
    When prism-code check proves its 5 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with utter are answered by the voice kernel, by HolospaceUtter
