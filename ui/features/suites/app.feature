Feature: app

  Hologram's interface in app/: its surfaces, Q's desk words, its window, the
  desk's windows, the AI settings panel, the home sidebar and the agents' card, whose step and view the app's one
  entry answers as the desk, panel, side and card words.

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
    When prism-code check has Lean's kernel prove its nineteen theorems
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
    When prism-code check has Lean's kernel prove its thirteen theorems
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
    When prism-code check has Lean's kernel prove its twelve theorems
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
  Scenario: The window frame is decided by its model: closing settings returns exactly what was behind it and asks focus back, while settings is open nothing behind it acts, one menu gives way to the next, the regions fill the window at every size kept, a narrow window floats the column and the panel takes the conversation its place, Get Hologram is offered in the browser and not in the app, and the view waits for the start to end
    Given the model in app/src/FrameShell.lex.tex
    When prism-code check has Lean's kernel prove its eleven theorems
    Then the window word's answer is the numbers of step and of view of the next state, by definition
    And the widths of the column, the conversation and the panel, the modes of each and the account menu's entries are the view's numbers, and the page draws no other
    And the size rule is proved at the nine sizes the theorem names, not at every width

  @UI-13 @build @rejects
  Scenario: A window ask whose numbers do not decode is refused with the words to ask the window
    Given the model in app/src/App.lex.tex
    When prism-code check has Lean's kernel prove App.a_frame_ask_without_its_numbers_is_refused
    Then the answer to window with too few numbers is exactly: refused: ask window with its numbers
    And prism-code build replays an acceptance vector answered with that text

  @UI-14 @build
  Scenario: The rules the search box keeps are decided by their model: a rule is kept under its word set itself, the numbers of its words in order, so two word sets never share a rule and a rule answers only the very set it was kept under; only a person's pick of one of the frame's commands keeps one, of four words of ten letters at most; undone, it is gone and the others are as they were; forty-eight at most; no rule can close a tab or open the account or a menu; each held on the cases its theorem names
    Given the models in app/src/QKept.lex.tex and app/src/QRules.lex.tex
    When prism-code check has Lean's kernel prove the twelve theorems of the first and the eleven of the second
    Then the rules word's answer is the command found and the table after, by definition
    And prism-code build replays an ask to keep a rule, answered with the model's numbers
    And which words are small ones, and the number of each word, are read by the page's hand-written code

  @UI-15 @build @rejects
  Scenario: A rules ask whose numbers do not decode is refused with the words to ask the rules
    Given the model in app/src/QRules.lex.tex
    When prism-code check has Lean's kernel prove App.a_rules_ask_without_its_numbers_is_refused
    Then the answer to rules with too few numbers is exactly: refused: ask rules with its numbers
    And prism-code build replays an acceptance vector answered with that text

  @UI-16 @build
  Scenario: Which of the frame's commands a phrase names is decided by its model: a command's own words find it first, small words, capitals and marks change nothing, the start of a word is enough and a whole word counts more, a tie goes to the first command, a plural finds its singular, words that name no command find none, and every command found is the frame's; each held on the cases its theorem names, for the letters a to z and the digits only
    Given the model in app/src/QMatch.lex.tex
    When prism-code check has Lean's kernel prove its thirteen theorems
    Then the match word's answer is how many commands the phrase names, then their numbers, best first
    And prism-code build replays a phrase with capitals, small words and marks, answered with the model's numbers
    And letters outside a to z and the digits end a word, and the facts of a page are matched by the page's own code

  @UI-17 @build @rejects
  Scenario: A match ask of more than eighty letters is refused with the words to ask with fewer
    Given the model in app/src/QMatch.lex.tex
    When prism-code check has Lean's kernel prove App.a_match_ask_of_too_many_letters_is_refused
    Then the answer to match with eighty-one letters is exactly: refused: ask match with fewer words
    And prism-code build replays an acceptance vector answered with that text

  @UI-18 @build
  Scenario: Whether what was heard is for Q is decided by its model: words led by Hey Q are, and begin after it; words not led by it are not, nor is Hey Q in the middle of what is said, nor another name after hey; Hey Q alone asks Q to attend; while Q attends, words are for Q without it; silence never is; each held on the cases its theorem names, with Q's name as q, queue or cue
    Given the model in app/src/QWake.lex.tex
    When prism-code check has Lean's kernel prove its eleven theorems, and the three in app/src/QWakeProofs.lex.tex for every first word, second word and count of words
    Then the wake word's answer is the verdict, not for Q, for Q or attend, then where the words begin
    And prism-code build replays words led by Hey Q, answered with the model's numbers

  @UI-19 @build @rejects
  Scenario: A wake ask of more than eighty letters heard is refused with the words to ask with fewer
    Given the model in app/src/QWake.lex.tex
    When prism-code check has Lean's kernel prove App.a_wake_ask_past_the_most_heard_is_refused
    Then the answer to wake with eighty-one letters is exactly: refused: ask wake with fewer words
    And prism-code build replays an acceptance vector answered with that text

  @UI-20 @build
  Scenario: That one word means another is kept by its model only on a person's yes: the word must not be a small one nor name a command, and it means only a word of the frame's own commands, so a meaning never leads to another; undone, it is gone and the others are as they were; kept again, it takes its new meaning; a full table lets its oldest go; each held on the cases its theorem names, for words of ten letters at most
    Given the model in app/src/QMeans.lex.tex
    When prism-code check has Lean's kernel prove its eleven theorems
    Then the means word's answer is the meaning found, or none, then the table after
    And prism-code build replays an ask to keep, answered with the model's numbers

  @UI-21 @build @rejects
  Scenario: A means ask that is not its numbers is refused with the words to ask with its numbers
    Given the model in app/src/QMeans.lex.tex
    When prism-code check has Lean's kernel prove App.a_means_ask_that_is_not_its_numbers_is_refused
    Then the answer to means with an op that is none of find, keep and undo is exactly: refused: ask means with its numbers
    And prism-code build replays an acceptance vector answered with that text

  @UI-22 @build
  Scenario: What the left column holds of the person's widgets is decided by its model: a widget that plays is held though nobody anchored it, only one plays at a time, the one in view is never also held, one that stops stays only if anchored, three are anchored at most, and letting one go leaves the others as they were
    Given the model in app/src/QDock.lex.tex
    When prism-code check has Lean's kernel prove its twelve theorems
    Then the dock word's answer is how many widgets the column holds, which, then the table after
    And prism-code build replays an ask that one plays, answered with the model's numbers

  @UI-23 @build @rejects
  Scenario: A dock ask that is not its numbers is refused with the words to ask with its numbers
    Given the model in app/src/QDock.lex.tex
    When prism-code check has Lean's kernel prove App.a_dock_ask_that_is_not_its_numbers_is_refused
    Then the answer to dock for a widget past the count is exactly: refused: ask dock with its numbers
    And prism-code build replays an acceptance vector answered with that text

  @UI-24 @build
  Scenario: The person's desktop is decided by its model: there are three views and no other, a widget is on one view at a time, a view holds six at most, going to a view shows what is placed there and moves nothing, and a widget removed leaves the others as they were
    Given the model in app/src/QHome.lex.tex
    When prism-code check has Lean's kernel prove its nine theorems
    Then the home word's answer is the view shown, how many widgets are on it, which, then the table after
    And prism-code build replays an ask to go to a view, answered with the model's numbers

  @UI-25 @build @rejects
  Scenario: A home ask that is not its numbers is refused with the words to ask with its numbers
    Given the model in app/src/QHome.lex.tex
    When prism-code check has Lean's kernel prove App.a_home_ask_that_is_not_its_numbers_is_refused
    Then the answer to home for a fourth view is exactly: refused: ask home with its numbers
    And prism-code build replays an acceptance vector answered with that text

  @UI-26 @build
  Scenario: The Messenger heading is decided by its model: rows are in the order of their sections and as sent within one, a muted conversation is not counted, the count stops at ninety-nine, a row pressed is the one open, and no conversations is an empty heading
    Given the model in app/src/QRooms.lex.tex
    When prism-code check has Lean's kernel prove its seven theorems
    Then the rooms word's answer is the count on the heading, the row open, how many rows, then their order
    And prism-code build replays an ask that opens a row, answered with the model's numbers

  @UI-27 @build @rejects
  Scenario: A rooms ask that is not its numbers is refused with the words to ask with its numbers
    Given the model in app/src/QRooms.lex.tex
    When prism-code check has Lean's kernel prove App.a_rooms_ask_that_is_not_its_numbers_is_refused
    Then the answer to rooms for a fifth section is exactly: refused: ask rooms with its numbers
    And prism-code build replays an acceptance vector answered with that text

  @UI-28 @build
  Scenario: The switches of Settings are decided by their model: a switch pressed is the only one that changes, pressed twice it is as it was, looking changes none, set back they stand as at first with every guard on, and none changes but by an ask that says the person's own hand made it
    Given the model in app/src/QSet.lex.tex
    When prism-code check has Lean's kernel prove its eight theorems
    Then the set word's answer is the six switches, each 0 or 1
    And prism-code build replays an ask that presses a switch, answered with the model's numbers

  @UI-29 @build @rejects
  Scenario: A set ask that is not its numbers is refused with the words to ask with its numbers
    Given the model in app/src/QSet.lex.tex
    When prism-code check has Lean's kernel prove App.a_set_ask_that_is_not_its_numbers_is_refused
    Then the answer to set for a seventh switch is exactly: refused: ask set with its numbers
    And prism-code build replays an acceptance vector answered with that text

  @UI-30 @build
  Scenario: What Home shows at a window's size is decided by its model: the card's middle 55 under the golden section in a tall window and lower in a short one, the dial small then gone, the round buttons then the greeting gone as the window shortens, and at every size tried nothing drawn over or under the card overlaps it or leaves the window
    Given the model in app/src/QFit.lex.tex
    When prism-code check has Lean's kernel prove its 9 theorems
    Then the fit word's answer is the model's numbers
    And prism-code build replays an ask answered with the model's numbers

  @UI-31 @build @rejects
  Scenario: A fit ask that is not its numbers is refused with the words to ask with its numbers
    Given the model in app/src/QFit.lex.tex
    When prism-code check has Lean's kernel prove App.a_fit_ask_that_is_not_its_numbers_is_refused
    Then the answer to a fit ask that is not its numbers is exactly: refused: ask fit with its numbers
    And prism-code build replays an acceptance vector answered with that text

  @UI-32 @build
  Scenario: Which keys do which command is decided by a model, for each system: the main key is Control on Windows and Command on Apple, a key alone or with shift is never a command, the keys of copying, pasting, undoing and finding are left to the page, and back is each system's own
    Given the model in app/src/QKeys.lex.tex
    When prism-code check has Lean's kernel prove its 13 theorems
    Then the keys word's answer is the model's numbers
    And prism-code build replays an ask answered with the model's numbers

  @UI-33 @build @rejects
  Scenario: A keys ask that is not its number is refused with the words to ask with its number
    Given the model in app/src/QKeys.lex.tex
    When prism-code check has Lean's kernel prove App.a_keys_ask_that_is_not_its_number_is_refused
    Then the answer to a keys ask that is not its numbers is exactly: refused: ask keys with its number
    And prism-code build replays an acceptance vector answered with that text

  @UI-34 @build
  Scenario: How a screen is drawn from tiles is decided by a model: the screen is cut into tiles 64 on a side, rounded up, a GPU is used whenever there is one, a late frame lowers sharpness one step and never under half, a quick one raises it, and the store keeps at least two screens of tiles
    Given the model in app/src/QScene.lex.tex
    When prism-code check has Lean's kernel prove its 10 theorems
    Then the scene word's answer is the model's numbers
    And prism-code build replays an ask answered with the model's numbers

  @UI-35 @build @rejects
  Scenario: A scene ask that is not its numbers is refused with the words to ask with its numbers
    Given the model in app/src/QScene.lex.tex
    When prism-code check has Lean's kernel prove App.a_scene_ask_that_is_not_its_numbers_is_refused
    Then the answer to a scene ask that is not its numbers is exactly: refused: ask scene with its numbers
    And prism-code build replays an acceptance vector answered with that text

  @UI-36 @build
  Scenario: A scene of layers is decided by a model: each layer is clipped to the screen, a layer off the screen is empty, and a layer wholly behind one solid layer in front is marked hidden; a layer covered only by several others together is still shown
    Given the model in app/src/QScene.lex.tex
    When prism-code check has Lean's kernel prove its 7 theorems of layers
    Then the scene word's answer to a list of layers is the model's numbers
    And prism-code build replays an ask answered with the model's numbers
