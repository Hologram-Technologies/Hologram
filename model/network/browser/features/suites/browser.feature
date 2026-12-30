Feature: browser

  Hologram's Browser: one set of eleven actions on any web page (open, read, snapshot, extract, screenshot, click,
  type, scroll, PDF, download, upload) for the person and for agents alike. Each action is decided by this model:
  go, ask the person, refused, or take a new snapshot first. A request is five bytes: who (0 the person, 1 an agent),
  the action (0 to 10), whether the person granted the site, whether the agent has read text it cannot trust, and
  whether the agent's snapshot of the page is current.

  @BROWSER-01 @build
  Scenario: The person is never refused an action in their own browser
    Given the model in app/src/BrowserAct.lex.tex
    When prism-code check has Lean's kernel prove BrowserActProofs.the_person_is_never_refused_their_own_browser
    Then every action of the person's goes ahead
    And prism-code build replays the person opening a page, answered go

  @BROWSER-02 @build
  Scenario: An agent never opens, reads or acts on a site the person did not grant
    Given the model in app/src/BrowserAct.lex.tex
    When prism-code check has Lean's kernel prove BrowserActProofs.an_agent_never_touches_a_host_the_person_did_not_grant
    Then every action of an agent's on a site not granted is refused
    And prism-code build replays an agent opening a site not granted, answered refused

  @BROWSER-03 @build
  Scenario: An agent never downloads or uploads a file without asking the person
    Given the model in app/src/BrowserAct.lex.tex
    When prism-code check has Lean's kernel prove the download and upload theorems
    Then an agent's download or upload is put to the person
    And prism-code build replays an agent downloading on a granted site, answered ask

  @BROWSER-04 @build
  Scenario: An agent never clicks or types on a page it has not seen as it is now
    Given the model in app/src/BrowserAct.lex.tex
    When prism-code check has Lean's kernel prove the click and type theorems
    Then an agent whose snapshot is not current is told to take a new one
    And prism-code build replays an agent clicking with an old snapshot, answered snapshot again

  @BROWSER-05 @build
  Scenario: An agent that has read text it cannot trust asks the person before it goes elsewhere or acts
    Given the model in app/src/BrowserAct.lex.tex
    When prism-code check has Lean's kernel prove the untrusted-text theorems
    Then the agent's next move is put to the person
    And prism-code build replays an agent clicking after untrusted text, answered ask

  @BROWSER-06 @build
  Scenario: An agent reads a page on a granted site without asking
    Given the model in app/src/BrowserAct.lex.tex
    When prism-code check has Lean's kernel prove BrowserActProofs.an_agent_reads_a_granted_page_without_asking
    Then the read goes ahead
    And prism-code build replays an agent reading a granted page, answered go

  @BROWSER-07 @build
  Scenario: Only web pages load, no page is given a device, and a popup becomes a Hologram tab or nothing
    Given the model in app/src/HologramBrowser.lex.tex, the judge the desktop app's webviews obey
    When prism-code check has Lean's kernel prove its three theorems
    Then the desktop app's Browser tab loads web pages only, grants no device, and opens popups as tabs

  @BROWSER-08 @build
  Scenario: An action outside the twelve is refused
    Given the model in app/src/BrowserAct.lex.tex
    When prism-code check has Lean's kernel prove BrowserActProofs.an_action_outside_the_set_is_refused
    Then action 12 or above is refused
    And prism-code build replays the person asking for action 11, answered refused

  @BROWSER-10 @build
  Scenario: An agent never submits a form without asking the person, and only on a page it has seen as it is now
    Given the model in app/src/BrowserAct.lex.tex
    When prism-code check has Lean's kernel prove BrowserActProofs.an_agent_never_submits_a_form_without_asking and BrowserActProofs.an_agent_never_submits_a_page_it_has_not_seen_as_it_is
    Then an agent's submit on a granted page is put to the person, or sent back for a new snapshot
    And prism-code build replays an agent's submit, answered ask, and a stale one, answered snapshot again

  @BROWSER-11 @build
  Scenario: With public read on, an agent opens and reads any site, still never acts on one the person did not grant, and an open after untrusted text still asks
    Given the model in app/src/BrowserAct.lex.tex
    When prism-code check has Lean's kernel prove the four public read theorems of BrowserActProofs
    Then reads go on any site, acts and files on a site not granted are refused, and a tainted open asks
    And prism-code build replays a public read, answered go, a click on a site not granted, refused, and a tainted open, answered ask

  @BROWSER-12 @build
  Scenario: The rule is its complete list of answers for the numbers listed, and answers every other number from the last one listed
    Given the model in app/src/BrowserAct.lex.tex and app/src/BrowserActLast.lex.tex
    When prism-code check has Lean's kernel prove the two theorems of BrowserActAnswers and the one of BrowserActLast
    Then the list is the rule's answer to every request it covers, each number is kept to the last one listed before the rule answers, and keeping it twice is keeping it once
    And that a larger number therefore gets the answer of the last one listed is the reader's step, which no single theorem states
    And the hosts gate holds the shell's browser-act.answers to the list, and the shell's test browser-act holds the page's copy to that file, and its reading

  @BROWSER-13 @build
  Scenario: The mirror's draw rules are their complete lists of answers for the numbers listed, and answer every other number from the last one listed
    Given the model in app/src/MirrorDraw.lex.tex and app/src/MirrorDrawLast.lex.tex
    When prism-code check has Lean's kernel prove the four theorems of MirrorDrawAnswers and the one of MirrorDrawLast
    Then each list is the rule's answer to every kind it covers, each number is kept to the last one listed before the rule answers, and keeping it twice is keeping it once
    And that a larger number therefore gets the answer of the last one listed is the reader's step, which no single theorem states
    And the hosts gate holds the shell's mirror-draw-node.answers and mirror-draw-attr.answers to the lists, and the shell's test mirror-draw holds the page's copies to those files, and its reading

  @BROWSER-09 @build @rejects
  Scenario: A request that is not six bytes is refused
    Given the model in app/src/App.lex.tex
    When the request is four bytes
    Then the answer is the refusal that names the six bytes a request is

  @MACHINE-01 @build
  Scenario: The person is never refused a known act in their own machine
    Given the model in app/src/MachineAct.lex.tex
    When prism-code check has Lean's kernel prove MachineActProofs.the_person_is_never_refused_a_known_act
    Then every known act of the person's goes ahead

  @MACHINE-02 @build
  Scenario: An act whose verb is outside the five is refused
    Given the model in app/src/MachineAct.lex.tex
    When prism-code check has Lean's kernel prove MachineActProofs.an_unknown_verb_is_refused
    Then verb 5 or above is refused

  @MACHINE-03 @build
  Scenario: An agent may always look at the machine
    Given the model in app/src/MachineAct.lex.tex
    When prism-code check has Lean's kernel prove MachineActProofs.an_agent_may_always_look
    Then the look goes ahead

  @MACHINE-04 @build
  Scenario: An agent never points, types or keys into a password field
    Given the model in app/src/MachineAct.lex.tex
    When prism-code check has Lean's kernel prove MachineActProofs.an_agent_never_acts_into_a_password_field
    Then the act is refused

  @MACHINE-05 @build
  Scenario: An agent's run goes only when it writes in the home folder; anything else asks
    Given the model in app/src/MachineAct.lex.tex
    When prism-code check has Lean's kernel prove MachineActProofs.an_agent_run_goes_only_in_the_home_folder
    Then a run in the home folder goes, and any other run asks

  @MACHINE-06 @build
  Scenario: An agent aims only by the current screen, unless the field is a password, which is refused
    Given the model in app/src/MachineAct.lex.tex
    When prism-code check has Lean's kernel prove MachineActProofs.an_agent_aims_only_by_the_current_screen
    Then a stale look is taken again, and a password field is still refused

  @MACHINE-07 @build
  Scenario: An agent asks on what it cannot name, and types or keys into a terminal only after asking
    Given the model in app/src/MachineAct.lex.tex
    When prism-code check has Lean's kernel prove the two theorems of MACHINE-07
    Then an unnamed role asks, pointing at a terminal goes, and typing or keying into it asks

  @MACHINE-08 @build
  Scenario: The machine-act rule is its complete list of answers for the numbers listed, and answers every other number from the last one listed
    Given the model in app/src/MachineAct.lex.tex and app/src/MachineActLast.lex.tex
    When prism-code check has Lean's kernel prove the two theorems of MachineActAnswers and the one of MachineActLast
    Then the list is the rule's answer to every request it covers, each number is kept to the last one listed before the rule answers, and keeping it twice is keeping it once
    And that a larger number therefore gets the answer of the last one listed is the reader's step, which no single theorem states
    And the hosts gate holds the shell's machine-act.answers to the list, and the shell's test machine-act holds the page's copy to that file, and its reading
