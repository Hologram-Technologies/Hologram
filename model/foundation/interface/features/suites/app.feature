Feature: app

  The app in app/: it answers every request with the request itself. Replace
  it with your own model, registering each capability here first.

  @APP-01 @build
  Scenario: The app answers every request with the request itself
    Given the model in app/src/App.lex.tex
    When prism-code check has Lean's kernel prove App.answers_with_the_request
    Then the answer to every request is that request, byte for byte
    And prism-code build replays the request hello, answered hello

  @UI-01 @build
  Scenario: Every role Q may start a helper in reads or writes the workspace, and none reaches the network
    Given the model in app/src/HelperRoles.lex.tex
    When prism-code check has Lean's kernel prove HelperRoles.no_helper_reaches_the_network
    Then the explorer, modeller, reviewer and designer each read or write, and agents.start narrows a helper to its role

  @UI-02 @build
  Scenario: The words of Q's desk hold recovery text for each of the eleven refusals the roster, hold and budget words give
    Given the model in app/src/AgentDesk.lex.tex
    When prism-code check has Lean's kernel prove AgentDesk.every_refusal_has_its_words
    Then the six roster refusals, the two hold refusals and the three budget refusals each have words a person reads
    And the shell's test q-desk-kernel holds those words to the refusals the agent kernel's words give

  @UI-03 @build
  Scenario: Hologram's own window shows only Hologram's pages, sends only web links to the person's browser, and gives a device only to Hologram's page, only the microphone or reading the clipboard
    Given the model in app/src/HologramWindow.lex.tex
    When prism-code check has Lean's kernel prove its six theorems
    Then a page from elsewhere, or a new window, is never shown in Hologram's window, and only a web link leaves for the person's browser
    And no page but Hologram's is given a device, and Hologram's page only the microphone or reading the clipboard
    And the desktop core (desktop-tauri) decides with this judge as LexLean's certified Rust, never a copy of it

  @UI-04 @build
  Scenario: The desk's windows snap to halves, quarters and thirds with a gap between them, a dropped window is fitted to the desk at least 360 by 260, an app opens one window, and closing the front window focuses the next
    Given the model in app/src/WindowDesk.lex.tex
    When prism-code check has Lean's kernel prove its thirteen theorems
    Then a window dropped at an edge or a corner takes that part of the desk, less half the gap on each inner side
    And a window dropped anywhere else is fitted to the desk, never smaller than 360 by 260
    And the shell's test window-desk holds shell/wm.mjs's snaps, apps and each answer the theorems state to the model

  @UI-05 @build
  Scenario: What a component of a surface may hold, what text and action it may carry and which variant it may have are three rules, each stated as its complete list of answers, and a component or variant the model does not name gets the answer no
    Given the model in app/src/SurfaceRules.lex.tex
    When prism-code check has Lean's kernel prove the three theorems of each of SurfaceHoldAnswers, SurfaceCarryAnswers and SurfaceLookAnswers
    Then each list is the rule's answer to every question, and each rule keeps every number to the last one listed before it answers
    And the shell's test surface-rules holds the names and digits of surface.mjs to the model, and asks the page every question

  @UI-06 @build
  Scenario: The desktop app's text rules are one model: which page a hologram: link opens, which file of the release an address names and its content type, and which names are a κ, a SHA-256, a machine's or a release file's address; an outside address, a step up, a malformed escape or a malformed name is refused
    Given the model in app/src/AppText.lex.tex and its modules Links, Names, Octets and Release
    When prism-code check has Lean's kernel prove their 47 theorems
    Then a link to an outside address opens nothing, and an address that steps up, names a drive or holds a malformed escape names no file
    And the desktop core (desktop-tauri) decides with this model as LexLean's certified Rust, never a copy of it

  @UI-07 @build
  Scenario: The commands Hologram's own page may call in the desktop app are named once, in the model: the handler's list, Tauri's permission names and the two capability files are printed from it, and a name it does not print is refused
    Given the model in app/src/Commands.lex.tex
    When prism-code check has Lean's kernel prove its six theorems
    Then ten commands are the Browser's and twenty-three the machine's, each spelled from one name
    And the desktop core (desktop-tauri) is built from those lists, and its test holds the two capability files to them, printed, not proved

  @UI-08 @build
  Scenario: The desktop app's calls to its window, its tabs and the person's other programs are one typed table, in the model: what each is called on, what it is given and whether its failure is told or dropped; only a web address is ever opened outside the app
    Given the model in app/src/Calls.lex.tex
    When prism-code check has Lean's kernel prove its six theorems
    Then the table has seventeen calls, and an address that skips the web rule may not leave the app
    And the desktop core (desktop-tauri) is built with those calls, printed, not proved, and compiled against Tauri's own types

  @UI-09 @build
  Scenario: A file the desktop app keeps is saved whole by one order of steps, in the model: written beside the old one, synced to the disk, closed, and only then put in its place; an order that replaces before the sync, or writes after it, is refused
    Given the model in app/src/Saves.lex.tex
    When prism-code check has Lean's kernel prove its five theorems
    Then the app's own order is safe, and four broken orders are refused
    And the desktop core (desktop-tauri) saves with the function printed from that order, printed, not proved
