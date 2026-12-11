Feature: app

  The rules for playing a model: which fetched range counts, and when the
  device takes the reply over from the provider.

  @PLAY-01 @build
  Scenario: A range of a model counts only if it checks
    Given the model in app/src/App.lex.tex
    When prism-code check has Lean's kernel prove App.accept_only_checked
    Then no range that did not check is accepted
    And prism-code build replays the request r01, answered elsewhere

  @PLAY-02 @build
  Scenario: The device leads only when it is ready
    Given the model in app/src/App.lex.tex
    When prism-code check has Lean's kernel prove App.lead_only_when_ready
    Then the device leads only with the model arrived, its words matched and right behind
    And prism-code build replays the request d1110, answered lead

  @PLAY-03 @build
  Scenario: A difference keeps the provider
    Given the model in app/src/App.lex.tex
    When prism-code check has Lean's kernel prove App.difference_keeps_provider
    Then a device whose words differed never leads
    And prism-code build replays the request d1210, answered stay

  @PLAY-04 @build @rejects
  Scenario: A request of an unknown kind is refused
    Given the model in app/src/App.lex.tex
    When prism-code check has Lean's kernel prove App.unknown_kind_refused
    Then a request that is neither a range nor a device question is answered bad request
    And prism-code build replays the request x, answered bad request
