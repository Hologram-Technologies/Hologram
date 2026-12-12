Feature: app

  The search rule of Messenger: whether a message is kept, from five facts the page reads off it. A request
  of n bytes asks about facts number n minus 1: in time 1, by the sender asked for 2, in the chat asked for 4,
  every word present 8, a left-out word present 16. The answer is 1 (kept) or 0 (dropped).

  @SR-01 @build
  Scenario: A message with a left-out word is never kept
    Given the model in app/src/App.lex.tex
    When prism-code check has Lean's kernel prove App.aLeftOutWordAlwaysDrops
    Then the rule answers as the theorem states
    And prism-code build replays the 32 requests, one per case of the five facts

  @SR-02 @build
  Scenario: A message outside the time window is never kept
    Given the model in app/src/App.lex.tex
    When prism-code check has Lean's kernel prove App.outsideTheTimeWindowIsDropped
    Then the rule answers as the theorem states
    And prism-code build replays the 32 requests, one per case of the five facts

  @SR-03 @build
  Scenario: A message from another sender than the one asked for is never kept
    Given the model in app/src/App.lex.tex
    When prism-code check has Lean's kernel prove App.anotherSenderIsDropped
    Then the rule answers as the theorem states
    And prism-code build replays the 32 requests, one per case of the five facts

  @SR-04 @build
  Scenario: A message in another chat than the one asked for is never kept
    Given the model in app/src/App.lex.tex
    When prism-code check has Lean's kernel prove App.anotherChatIsDropped
    Then the rule answers as the theorem states
    And prism-code build replays the 32 requests, one per case of the five facts

  @SR-05 @build
  Scenario: A message missing a searched word is never kept
    Given the model in app/src/App.lex.tex
    When prism-code check has Lean's kernel prove App.aMissingWordIsDropped
    Then the rule answers as the theorem states
    And prism-code build replays the 32 requests, one per case of the five facts

  @SR-06 @build
  Scenario: A message is kept when every fact holds and no left-out word is present
    Given the model in app/src/App.lex.tex
    When prism-code check has Lean's kernel prove App.keptWhenEveryFactHolds
    Then the rule answers as the theorem states
    And prism-code build replays the 32 requests, one per case of the five facts

  @SR-07 @build @rejects
  Scenario: A request of no bytes or more than 32 bytes is refused
    Given the model in app/src/App.lex.tex
    When the request has no bytes, or 33
    Then the answer is invalid
