Feature: holospace

  The Prism application in app/ of this folder: the Holospace fleet kernel, loaded only when a holospace first
  asks one of its words. One request is a kernel word followed by that kernel's fields, and one LexLean module decides
  each word. Each claim is every theorem of one module, named in model/ids.toml. The Holospace kernel, the work
  kernel, the runtime kernel and the agent kernel decide the rest; this kernel answers their words invalid.

  @HK-991 @build
  Scenario: A machine is admitted only when its processors, memory and disk fit the engine that would run it and this device: never more than one processor in the tab, never more processors than the device has, never memory over the engine's ceiling, never a disk over the storage budget; each refusal names what did not fit
    Given the model in app/src/HolospaceProfileProofs.lex.tex
    When prism-code check proves its 7 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with profile are answered by the fleet kernel, by HolospaceProfile

  @HK-992 @build
  Scenario: A machine's guest connects only to a name on its list, at a public address, on port 443, over TCP: never to an unlisted name, never into a private, loopback or link-local range, never on another port, never over UDP; each refusal names what was wrong
    Given the model in app/src/HolospaceOutboundProofs.lex.tex
    When prism-code check proves its 8 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with outbound are answered by the fleet kernel, by HolospaceOutbound

  @HK-993 @build
  Scenario: One more machine is added only while the count of machines, the memory of those awake and the origin's storage each have room for it; each refusal names the budget that is full
    Given the model in app/src/HolospaceQuotaProofs.lex.tex
    When prism-code check proves its 4 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with quota are answered by the fleet kernel, by HolospaceQuota

  @HK-994 @build
  Scenario: A container image is fetched only from a listed registry and only by its digest; from the mirror whenever the mirror holds those bytes, else from the registry directly, else through the person's extension, else refused by name; never from an unlisted registry and never by a tag alone
    Given the model in app/src/HolospacePullProofs.lex.tex
    When prism-code check proves its 9 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with pull are answered by the fleet kernel, by HolospacePull
