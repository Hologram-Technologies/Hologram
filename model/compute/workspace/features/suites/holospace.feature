Feature: holospace

  The Prism application in app/ of this folder: the Holospace work kernel, loaded only when one of its decisions
  is first asked. One request is a kernel word followed by that kernel's fields, and one LexLean module decides
  each kernel. Each claim is every theorem of one module, named in model/ids.toml. The decisions every visit needs
  before an app runs are the Holospace kernel's, in the repository's root; this kernel answers their words invalid.

  @HK-07 @build
  Scenario: A build replaces the running app exactly when it checked, every theorem was proved, every vector passed, its application κ derives from its manifest and it verified under the pinned toolchain; under another toolchain it is answered migrate, and otherwise the running app is kept
    Given the model in app/src/HolospaceBuildLoopProofs.lex.tex
    When prism-code check proves its 8 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with build are answered by the work kernel, by HolospaceBuildLoop

  @HK-08 @build
  Scenario: A workspace operation is refused when its path escapes the workspace, a read is answered only for verified bytes, a change on a stale base is a conflict, and a write never exceeds the quota
    Given the model in app/src/HolospaceWorkspaceProofs.lex.tex
    When prism-code check proves its 7 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with workspace are answered by the work kernel, by HolospaceWorkspace

  @HK-09 @build
  Scenario: Prism IDE is answered only from a sandboxed frame, only for the holospace it was opened on, only for that holospace's files, builds and settings, and only when the capability gate allows; the store, keys and grants are never answered
    Given the model in app/src/HolospaceIdeBoundaryProofs.lex.tex
    When prism-code check proves its 5 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with ide are answered by the work kernel, by HolospaceIdeBoundary

  @HK-10 @build
  Scenario: A program is linked to exactly the imports it declares that may be granted: sockets never, the file system only inside its workspace, outgoing HTTP only with a grant, and its own input, output, clock and randomness always when declared
    Given the model in app/src/HolospaceProgramImportsProofs.lex.tex
    When prism-code check proves its 7 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with imports are answered by the work kernel, by HolospaceProgramImports

  @HK-11 @build
  Scenario: A process starts only once and only from a verified program; nothing is delivered before it starts or after it exits; a kill or an exit always ends it; while it runs, its input and output are delivered
    Given the model in app/src/HolospaceProcessProofs.lex.tex
    When prism-code check proves its 6 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with process are answered by the work kernel, by HolospaceProcess

  @HK-12 @build
  Scenario: A command runs only from the holospace's own command table and only when its program is verified; a name not found is answered not found; nothing runs, builtin or not, outside the workspace
    Given the model in app/src/HolospaceCommandProofs.lex.tex
    When prism-code check proves its 5 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with command are answered by the work kernel, by HolospaceCommand

  @HK-13 @build
  Scenario: A request to a holospace's server is answered only by that holospace's current verified build; another holospace's, a candidate's or a stale build's handler never answers; with no handler it is answered none
    Given the model in app/src/HolospaceRoutingProofs.lex.tex
    When prism-code check proves its 4 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with route are answered by the work kernel, by HolospaceRouting

  @HK-14 @build
  Scenario: A command line is read one character at a time by one table: inside single quotes every character is itself; an operator is read only outside quotes; a line never ends as read inside a quote, an escape or a variable; a character put back is read at most once more; a control character is refused
    Given the model in app/src/HolospaceLineProofs.lex.tex
    When prism-code check proves its 6 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with line are answered by the work kernel, by HolospaceLine

  @HK-15 @build
  Scenario: The words of a command line are grouped by one table: an operator with nothing to run before it is refused; after a redirection only a word is taken, as its file; a word is an assignment only before the first word of its command; a line never ends as read after a pipe, an and or an or, or with a redirection and nothing to run
    Given the model in app/src/HolospaceLineProofs.lex.tex
    When prism-code check proves its 5 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with line are answered by the work kernel, by HolospaceLine
