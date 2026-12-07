Feature: holospace

  The Prism application in app/ of this folder: the Holospace net kernel, loaded only when a holospace first
  asks one of its words. One request is a kernel word followed by that kernel's fields, and one LexLean module decides
  each word. Each claim is every theorem of one module, named in model/ids.toml. The Holospace kernel, the work
  kernel, the runtime kernel and the agent kernel decide the rest; this kernel answers their words invalid.

  @HK-83 @build
  Scenario: A session with another tab is opened only with one of the person's devices, an identity they granted or a guest holding a live invite, only on a fresh description whose signature covers its DTLS fingerprint and checks, never over a local holospace, never to a guest over a private one, and never by an agent without the person's yes
    Given the model in app/src/HolospacePeerProofs.lex.tex
    When prism-code check proves its 12 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with peer are answered by the net kernel, by HolospacePeer

  @HK-84 @build
  Scenario: A frame travels directly only sealed, on the same network or, after that was tried and the person's setting allows, on a path found with a STUN server; through the relay only sealed, only when the person's setting allows, and always labelled relayed; and what is for this machine only never travels
    Given the model in app/src/HolospaceCarryProofs.lex.tex
    When prism-code check proves its 10 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with carry are answered by the net kernel, by HolospaceCarry

  @HK-85 @build
  Scenario: A request over a session is answered only within what the person shared with that party; never with a secret or a setting, never with what is for this machine only, never a write from a guest or a granted identity, and never anything private to a guest
    Given the model in app/src/HolospaceServeProofs.lex.tex
    When prism-code check proves its 7 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with serve are answered by the net kernel, by HolospaceServe

  @HK-86 @build
  Scenario: A frame of a stream is used only when its bytes are the BLAKE3 label its head names, the head continues that stream's chain in order, it arrived on the session of the party the stream belongs to, the stream is open and within its budget; a frame ahead of its turn waits, and one already used is never used again
    Given the model in app/src/HolospaceFlowProofs.lex.tex
    When prism-code check proves its 9 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with flow are answered by the net kernel, by HolospaceFlow

  @HK-87 @build
  Scenario: A connection from a guest or a container is answered here when it is to itself or to the pinned mirror, carried as a stream to a port another of the person's devices shared only while a session is open, and leaves for the internet only through an exit the person runs, to a host they granted, as TLS from the guest's own end; with no exit it is refused
    Given the model in app/src/HolospaceReachProofs.lex.tex
    When prism-code check proves its 10 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with reach are answered by the net kernel, by HolospaceReach

  @HK-1011 @build
  Scenario: The Linux machine runs on the tab's emulator only in a browser that compiles WebAssembly, starts module workers and unpacks gzip; in any other the answer is machine.engine and nothing is fetched or run in its place
    Given the model in app/src/HolospaceEngineProofs.lex.tex
    When prism-code check proves its 5 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with engine are answered by the net kernel, by HolospaceEngine

  @HK-10111 @build @rejects
  Scenario: A browser with no engine for the machine is refused by name: machine.engine
    Given the model in app/src/HolospaceEngine.lex.tex
    When a engine request meets the rule that answers machine.engine
    Then the answer is exactly: machine.engine
    And prism-code build replays an acceptance vector answered with that text

  @HK-1012 @build
  Scenario: A visit opens on the machine asleep, with nothing of it fetched; it runs only once the person opens it, with an engine, in a shown tab; a hidden tab's machine never runs, and without an engine there is none
    Given the model in app/src/HolospaceVisitProofs.lex.tex
    When prism-code check proves its 6 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with visit are answered by the net kernel, by HolospaceVisit
