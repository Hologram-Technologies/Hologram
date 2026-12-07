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
