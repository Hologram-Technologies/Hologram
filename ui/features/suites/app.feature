Feature: app

  Hologram's interface in app/: its surfaces, Q's desk words, its window, the
  desk's windows, and the window frame with what stands beside it, whose step and view the app's one
  entry answers, each by its own word.

  @APP-01 @build @rejects
  Scenario: The request hello, which is none of the frame's words, is refused with the words to ask the window
    Given the model in app/src/App.lex.tex
    When prism-code check has Lean's kernel prove App.a_request_without_a_word_of_the_frame_is_refused
    Then the answer to hello is exactly: refused: ask window with its numbers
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
    And the shell's test window-desk holds shell/wm.mjs's snaps, apps and each answer the theorems state to the model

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
  Scenario: What Home shows at a window's size is decided by its model: the room left above and below the group shared by the golden section, less above and more below, the dial and the greeting smaller together in one proportion as the window narrows or shortens, then the dial gone (on a phone the round button goes first and the day's ring always shows), then the round buttons and the greeting, and at every size tried nothing drawn over or under the card overlaps it or leaves the window
    Given the model in app/src/QFit.lex.tex
    When prism-code check has Lean's kernel prove its 14 theorems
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
  Scenario: Which of the welcome's four badges is shown is decided by a model from one number: only a check that passed shows Verified, a check that did not run shows Not checked, one still running shows Checking, a failed one shows Not verified, and every state shows a badge
    Given the model in app/src/WelcomeProof.lex.tex
    When prism-code check has Lean's kernel prove its 6 theorems
    Then the proof word's answer is the model's number
    And prism-code build replays an ask answered with the model's number

  @UI-35 @build @rejects
  Scenario: A proof ask that is not its number is refused with the words to ask with its number
    Given the model in app/src/WelcomeProof.lex.tex
    When prism-code check has Lean's kernel prove App.a_proof_ask_that_is_not_its_number_is_refused
    Then the answer to a proof ask that is not its number is exactly: refused: ask proof with its number
    And prism-code build replays an acceptance vector answered with that text

  @UI-38 @build
  Scenario: The edge of the left bar and the edge of the panel are drawn to the width the person puts them at, within bounds: drawn narrow the bar folds to its icons, it never takes more than half the window, and a width kept for a person comes back as it was, or within bounds if it was damaged
    Given the model in app/src/FrameShell.lex.tex
    When prism-code check has Lean's kernel prove its 8 theorems
    Then each statement holds at the window, bar and panel widths it names
