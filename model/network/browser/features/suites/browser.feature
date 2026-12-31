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

  @BROWSER-14 @build
  Scenario: The host gate's rule is its complete list of answers, and refuses what rule G1 refuses
    Given the model in app/src/HostGate.lex.tex and app/src/HostGateLast.lex.tex
    When prism-code check has Lean's kernel prove the two theorems of HostGateAnswers, the one of HostGateLast, and the seven of HostGate
    Then the list is the rule's answer to every request it covers, a clean change passes, and a missing base, a new hand-written file, a rise, an added branch, an evasion and a false claim are refused
    And that a larger number therefore gets the answer of the last one listed is the reader's step, which no single theorem states
    And the hosts gate holds hosts/web/host-gate.answers to the list

  @BROWSER-15 @build
  Scenario: After a promote or an undo, the base of a kept path moves to the new label or leaves, and a path not kept stays
    Given the model in app/src/PromoteBase.lex.tex and app/src/PromoteBaseLast.lex.tex
    When prism-code check has Lean's kernel prove the four theorems of PromoteBase, the two of PromoteBaseAnswers and the one of PromoteBaseLast
    Then a path not kept keeps its base, a kept path that is present takes the new label, a kept path that is gone leaves the base, and promote and undo answer alike
    And that a larger number therefore gets the answer of the last one listed is the reader's step, which no single theorem states
    And the hosts gate holds hosts/web/promote-base.answers to the list
    And that the host writes the label the change or the undo record holds is tested, not proved: the labels are hashes of file bytes

  @BROWSER-16 @build
  Scenario: The mirror's ad-stopping rule is its complete list of answers for the numbers listed, and answers every other number from the last one listed
    Given the model in app/src/MirrorBlock.lex.tex and app/src/MirrorBlockLast.lex.tex
    When prism-code check has Lean's kernel prove the two theorems of MirrorBlockAnswers and the one of MirrorBlockLast
    Then the list is the rule's answer to every request it covers, each number is kept to the last one listed before the rule answers, and keeping it twice is keeping it once
    And the hosts gate holds the shell's mirror-block.answers to the list, and the shell's test mirror-block holds the page's copy to that file

  @BROWSER-17 @build
  Scenario: The consent-banner rule is its complete list of answers for the numbers listed, and answers every other number from the last one listed
    Given the model in app/src/MirrorConsent.lex.tex and app/src/MirrorConsentLast.lex.tex
    When prism-code check has Lean's kernel prove the two theorems of MirrorConsentAnswers and the one of MirrorConsentLast
    Then the list is the rule's answer to every request it covers, each number is kept to the last one listed before the rule answers, and keeping it twice is keeping it once
    And the hosts gate holds the shell's mirror-consent.answers to the list, and the shell's test mirror-q holds the page's copy to that file

  @BROWSER-18 @build
  Scenario: The wallet gate is its complete list of answers for the numbers listed, and answers every other number from the last one listed
    Given the model in app/src/QWallet.lex.tex and app/src/QWalletLast.lex.tex
    When prism-code check has Lean's kernel prove the two theorems of QWalletAnswers and the one of QWalletLast
    Then the list is the rule's answer to every request it covers, each number is kept to the last one listed before the rule answers, and keeping it twice is keeping it once
    And the hosts gate holds the shell's q-wallet.answers to the list, and the shell's test mirror-own holds the page's copy to that file

  @BROWSER-09 @build @rejects
  Scenario: A request that is not six bytes is refused
    Given the model in app/src/App.lex.tex
    When the request is four bytes
    Then the answer is the refusal that names the six bytes a request is
