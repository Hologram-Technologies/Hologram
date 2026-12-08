Feature: app

  Hologram's interface in app/: its surfaces, Q's desk words, its window, the
  desk's windows, the AI settings panel, the home sidebar, the agents' card, the boot page, the run page, the voice test page and the project page, whose
  step and view the app's one entry answers as the desk, panel, side, card, boot, run, talk and project words.

  @APP-01 @build @rejects
  Scenario: A request that is not the desk word and its numbers is refused with the words to ask the desk
    Given the model in app/src/App.lex.tex
    When prism-code check has Lean's kernel prove App.a_request_without_the_desk_word_is_refused
    Then the answer to hello, to desk alone and to desk with too few numbers is exactly: refused: ask desk with its numbers
    And prism-code build replays an acceptance vector answered with that text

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
    And the shell's test window-desk holds the apps, snaps and layouts shell/wm.mjs draws, and each answer the desk word gives, to the model

  @UI-05 @build
  Scenario: The desk word answers an event and the desk's numbers with the next desk and its view, the model's step and view, as numbers that decode to what they encode; a window dragged to the left edge shows the left half
    Given the model in app/src/WindowDesk.lex.tex
    When prism-code check has Lean's kernel prove its three theorems
    Then the desk word's answer is the numbers of step and of view of the next desk, by definition
    And a desk of two windows, one held, and an event decode from their numbers to themselves
    And prism-code build replays a launch, a grab, a move and a release, each answered with the model's next desk and view
    And the shell's test window-desk holds the screen shell/wm.mjs draws to the view of the desk it holds, and catches a host that keeps its own z order

  @UI-06 @build
  Scenario: The AI settings panel's model decides what it says, offers, picks, shows and does: a key typed for another provider or none at all is never kept, a server without HTTPS is never added, a kept key turns the model form to it, a failed save says so, a bridge that stops pairing withdraws its question, and a screen change that did not hold is put back while a quarantined one is never drawn
    Given the model in app/src/AgentPanel.lex.tex
    When prism-code check has Lean's kernel prove its fifteen theorems
    Then the panel word's answer is the numbers of step and of view of the next state, by definition, and an event of kind 0 keeps what the panel says, asks no effect, and a second changes nothing
    And a refused form names its refusal and asks no effect, and an accepted one asks the effect that carries it out
    And prism-code build replays the panel's first draw and a key refused for another provider, each answered with the model's numbers
    And the shell's test agent-panel holds the screen shell/agent-panel.mjs draws to the view of the state it holds, and catches a host that keeps its own disconnect button

  @UI-07 @build @rejects
  Scenario: A panel ask whose numbers do not decode is refused with the words to ask the panel
    Given the model in app/src/App.lex.tex
    When prism-code check has Lean's kernel prove App.a_panel_ask_without_its_numbers_is_refused
    Then the answer to panel with too few numbers is exactly: refused: ask panel with its numbers
    And prism-code build replays an acceptance vector answered with that text

  @UI-08 @build
  Scenario: The home sidebar's model decides its sections, folds, pins and menus: a project is folded unless it is the current one, a project moved by its menu into a section the person names is drawn there, a name left empty makes no section, the Projects section is never deleted and a deleted one gives its projects back to Projects, a pinned project is drawn first under Pinned, and a folded section shows no projects
    Given the model in app/src/SideProjects.lex.tex
    When prism-code check has Lean's kernel prove its twelve theorems
    Then the side word's answer is the numbers of step and of view of the next state, by definition, and an event of kind 0 asks no effect and a second changes nothing
    And a section is made only from a name the person typed, and the Projects section is never deleted
    And prism-code build replays the sidebar's first draw and a project listed and pinned, each answered with the model's numbers
    And the shell's test agents-side holds the screen shell/agents-side.mjs draws to the view of the state it holds, and catches a host that keeps its own folds

  @UI-09 @build @rejects
  Scenario: A sidebar ask whose numbers do not decode is refused with the words to ask the sidebar
    Given the model in app/src/App.lex.tex
    When prism-code check has Lean's kernel prove App.a_sidebar_ask_without_its_numbers_is_refused
    Then the answer to side with too few numbers is exactly: refused: ask side with its numbers
    And prism-code build replays an acceptance vector answered with that text

  @UI-10 @build
  Scenario: The agents list's card is decided by its model: Q is never renamed or deleted, a second press while the card works asks nothing, a name LexLean refuses is said and the card stays open, deleting the open agent goes home, details offer write only when Q holds it, and Q is current when no agent is open
    Given the model in app/src/AgentCard.lex.tex
    When prism-code check has Lean's kernel prove its eleven theorems
    Then the card word's answer is the numbers of step and of view of the next state, by definition, and an event of kind 0 asks no effect and a second changes nothing
    And each act the card asks is the roster word's to decide; the card only says what the answer was
    And prism-code build replays the list's first draw and a card opened for a new agent, each answered with the model's numbers
    And the shell's test agents-roster holds the screen shell/agents-roster.mjs draws to the view of the state it holds, and catches a host that keeps its own busy button

  @UI-11 @build @rejects
  Scenario: A card ask whose numbers do not decode is refused with the words to ask the card
    Given the model in app/src/App.lex.tex
    When prism-code check has Lean's kernel prove App.a_card_ask_without_its_numbers_is_refused
    Then the answer to card with too few numbers is exactly: refused: ask card with its numbers
    And prism-code build replays an acceptance vector answered with that text

  @UI-12 @build
  Scenario: The boot page's progress is decided by its model: a link that names no machine fetches nothing and says why, a catalog of machines is never started, a named machine is fetched then started, the first frame shows the splash and the login prompt ends the boot, a prompt before the splash is not the end of the boot, and a failed boot stays failed and keeps its reason
    Given the model in app/src/BootPage.lex.tex
    When prism-code check has Lean's kernel prove its eleven theorems
    Then the boot word's answer is the numbers of step and of view of the next state, by definition, and an event of kind 0 asks no effect and a second changes nothing
    And fetching and starting the machine are the host's effects, carried out only when the view names them
    And prism-code build replays a named and an unnamed machine, a catalog refused, the splash and the end of the boot, each answered with the model's numbers
    And the shell's test boot-page holds the screen shell/boot.mjs draws to the view of the state it holds, and catches a host that keeps its own phase

  @UI-13 @build @rejects
  Scenario: A boot ask whose numbers do not decode is refused with the words to ask the boot page
    Given the model in app/src/App.lex.tex
    When prism-code check has Lean's kernel prove App.a_boot_ask_without_its_numbers_is_refused
    Then the answer to boot with three numbers is exactly: refused: ask boot with its numbers
    And prism-code build replays an acceptance vector answered with that text

  @UI-14 @build
  Scenario: The run page of an app opened by its label is decided by its model: a link that names no app opens nothing and says so, a named app is opened, an app pulled from the registry and one kept in this browser each say so, the minimal grant is said only for an open app, an app ends only once it is open, and a refusal keeps its reason
    Given the model in app/src/RunPage.lex.tex
    When prism-code check has Lean's kernel prove its 11 theorems
    Then the run word's answer is the numbers of step and of view of the next state, by definition, and an event of kind 0 asks no effect and a second changes nothing
    And opening the app is the host's effect, carried out only when the view names it
    And prism-code build replays a named and an unnamed link, an app opened, ended and refused, each answered with the model's numbers
    And the shell's test run-page holds the screen shell/electron/run-page.mjs draws to the view of the state it holds, and catches a host that keeps its own phase

  @UI-15 @build @rejects
  Scenario: A run ask whose numbers do not decode is refused with the words to ask the run page
    Given the model in app/src/App.lex.tex
    When prism-code check has Lean's kernel prove App.a_run_ask_without_its_numbers_is_refused
    Then the answer to run with too few numbers is exactly: refused: ask run with its numbers
    And prism-code build replays an acceptance vector answered with that text

  @UI-16 @build
  Scenario: The voice test page is decided by its model: a language model still downloading fails the page and says so, Talk is offered only when the voice is ready, the microphone opens only when the voice kernel allows, a press while talking stops and the button says so, the save button counts its recordings, and an empty transcript is said as nothing heard
    Given the model in app/src/VoicePage.lex.tex
    When prism-code check has Lean's kernel prove its 12 theorems
    Then the talk word's answer is the numbers of step and of view of the next state, by definition, and an event of kind 0 asks no effect and a second changes nothing
    And pressing the voice, opening the microphone, stopping and starting an answer are the host's effects, carried out only when the view names them; the voice's own states stay the voice kernel's
    And prism-code build replays a model half downloaded, the page ready, a press, the microphone allowed and a second recording kept, each answered with the model's numbers
    And the shell's test voice-page holds the screen shell/voice-demo.mjs draws to the view of the state it holds, and catches a host that keeps its own microphone state

  @UI-17 @build @rejects
  Scenario: A talk ask whose numbers do not decode is refused with the words to ask the voice test page
    Given the model in app/src/App.lex.tex
    When prism-code check has Lean's kernel prove App.a_talk_ask_without_its_numbers_is_refused
    Then the answer to talk with too few numbers is exactly: refused: ask talk with its numbers
    And prism-code build replays an acceptance vector answered with that text

  @UI-18 @build
  Scenario: The SDK's project page is decided by its model: a project given before the click waits for it, only the first project given is started, one port is served, a file opened twice is one tab and current, only an open file is made current, the preview moves only with a server, a server that stops is said and an end with a server is not, a project that is not node shows its files only, the scripts named are run else dev else start, the terminal's height is kept between ten and ninety, and an unknown theme is dark and an unknown view the default
    Given the model in app/src/ProjectPage.lex.tex
    When prism-code check has Lean's kernel prove its 16 theorems
    Then the project word's answer is the numbers of step and of view of the next state, by definition, and an event of kind 0 asks no effect and a second changes nothing
    And starting, serving, showing a file, the preview, installing and isolating are the host's effects, carried out only when the view names them
    And prism-code build replays a project given, a click to load, a server ready, a second file opened and the scripts chosen, each answered with the model's numbers
    And the shell's test project-page holds the screen shell/project.mjs draws to the view of the state it holds, and catches a host that keeps its own tabs

  @UI-19 @build @rejects
  Scenario: A project ask whose numbers do not decode is refused with the words to ask the project page
    Given the model in app/src/App.lex.tex
    When prism-code check has Lean's kernel prove App.a_project_ask_without_its_numbers_is_refused
    Then the answer to project with too few numbers is exactly: refused: ask project with its numbers
    And prism-code build replays an acceptance vector answered with that text

  @UI-20 @build
  Scenario: The System Console's verdict is decided by its model: kernels that open offer the registry and kernels that fail offer nothing, an app being opened hides the verdict, a verified app runs and offers its link, an unverified app is blocked with no link and no view, a Hologram archive does not run, signed statements that cannot be judged block and are counted, a stateful app runs as a session and a signer is named, skipped vectors are said and are not good, the build is said only for a verified app, and an app that could not be opened says where it came from
    Given the model in app/src/ConsolePage.lex.tex
    When prism-code check has Lean's kernel prove its 16 theorems
    Then every theorem holds, so the console's status, facts, verdict, link and view are its model's

  @UI-21 @build @rejects
  Scenario: A console ask whose numbers do not decode is refused with the words to ask the System Console
    Given the model in app/src/App.lex.tex
    When prism-code check has Lean's kernel prove App.a_console_ask_without_its_numbers_is_refused
    Then the answer to console with too few numbers is exactly: refused: ask console with its numbers
    And prism-code build replays an acceptance vector answered with that text
