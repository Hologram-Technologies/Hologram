Feature: holospace

  The Prism application in app/ of this folder: the Holospace names kernel, loaded only when a holospace first
  asks one of its words. One request is a kernel word followed by that kernel's fields, and one LexLean module decides
  each word. Each claim is every theorem of one module, named in model/ids.toml. The Holospace kernel, the work
  kernel, the runtime kernel, the agent kernel and the net kernel decide the rest; this kernel answers their words invalid.

  @HK-1001 @build
  Scenario: An external name is bound to a label only when the label was computed on this device, every host it was fetched from is admitted and every digest the name carries matched: as fixed when it carries a digest, as movable when it carries none, and only after the person is asked when nobody granted it; a name whose digest differs, a host not admitted, a name of no known kind and a label nothing was hashed against are each refused by name
    Given the model in app/src/HolospaceBindProofs.lex.tex
    When prism-code check proves its 25 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with bind are answered by the names kernel, by HolospaceBind

  @HK-1002 @build @rejects
  Scenario: A name whose bytes are not the digest it carries is refused
    Given the model in app/src/HolospaceBind.lex.tex
    When a bind request meets the rule that answers mismatch
    Then the answer is exactly: mismatch
    And prism-code build replays an acceptance vector answered with that text

  @HK-1003 @build @rejects
  Scenario: A name on a host the page does not admit is refused
    Given the model in app/src/HolospaceBind.lex.tex
    When a bind request meets the rule that answers host
    Then the answer is exactly: host
    And prism-code build replays an acceptance vector answered with that text

  @HK-1004 @build @rejects
  Scenario: A name of no kind the kernel reads is refused
    Given the model in app/src/HolospaceBind.lex.tex
    When a bind request meets the rule that answers form
    Then the answer is exactly: form
    And prism-code build replays an acceptance vector answered with that text

  @HK-1005 @build @rejects
  Scenario: A name whose bytes were not hashed on this device is refused
    Given the model in app/src/HolospaceBind.lex.tex
    When a bind request meets the rule that answers absent
    Then the answer is exactly: absent
    And prism-code build replays an acceptance vector answered with that text

  @HK-1006 @build @rejects
  Scenario: A name that should carry a digest and has none checked is refused
    Given the model in app/src/HolospaceBind.lex.tex
    When a bind request meets the rule that answers integrity
    Then the answer is exactly: integrity
    And prism-code build replays an acceptance vector answered with that text

  @HK-1007 @build
  Scenario: A pasted text is read as a label, a package, a URL with a digest or a bare URL only when it begins as one and is written as that kind requires; what follows a # is read as a digest or the whole name is refused, so a digest is never dropped and the kinds never cross; a URL followed by a named hash other than plain SHA-256 is read as named, with the hash's name kept in the answer
    Given the model in app/src/HolospaceKindProofs.lex.tex
    When prism-code check proves its 29 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with kind are answered by the names kernel, by HolospaceKind

  @HK-1008 @build
  Scenario: A pasted name is answered with a kind only as the kind word's proved judge decides it from the facts read off its bytes: whatever those bytes are, a name not written as its scheme requires, one whose text after # is not a digest and one of no read scheme are each answered form, and a name with a digest after it is never answered as a bare URL. That the facts are read off the bytes correctly is tested on every example and against the shell's reference, not proved
    Given the model in app/src/HolospaceNameProofs.lex.tex
    When prism-code check proves its 8 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with name are answered by the names kernel, by HolospaceName

  @HK-1009 @build @rejects
  Scenario: A pasted text that is not a label, an npm package URL or an https URL, or is not written as one, is refused
    Given the model in app/src/HolospaceName.lex.tex
    When a name request meets the rule that answers form
    Then the answer is exactly: form
    And prism-code build replays an acceptance vector answered with that text

  @HK-1021 @build
  Scenario: What a binding names is ready to be used only when its bytes were hashed again on this device and are what it names, its name is fixed by a digest or was fetched lately, and the person granted it and has not revoked it; otherwise it is refused as unauthentic, unauthorized or stale, in that order.
    Given the model in app/src/HolospaceReadyProofs.lex.tex
    When prism-code check proves its 12 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with ready are answered by the names kernel, by HolospaceReady

  @HK-1010 @build
  Scenario: Bytes are called the data a reference names only when the reference is the owner's, the bytes were read exactly as JSON and the structural address computed on this device equals it; another address is a mismatch, and with no reference of the owner's nothing is verified either way.
    Given the model in app/src/HolospaceSameProofs.lex.tex
    When prism-code check proves its 12 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with same are answered by the names kernel, by HolospaceSame

  @HK-1022 @build
  Scenario: Every line the names page shows for an outcome is a line of this model and is never empty: the page places the text it is given for a key and writes none of its own, and a key the model does not have is answered invalid.
    Given the model in app/src/HolospaceSayProofs.lex.tex
    When prism-code check proves its 30 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with say are answered by the names kernel, by HolospaceSay
