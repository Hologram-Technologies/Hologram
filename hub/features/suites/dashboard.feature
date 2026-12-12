Feature: dashboard

  The holohub Dashboard: what it shows and what it may change, decided from the
  records it is given. Prism ID is the only way in.

  @DSH-01 @build
  Scenario: Nothing of the dashboard shows before Prism ID opens it
    Given the model in app/src/Gate.lex.tex
    When prism-code check has Lean's kernel prove Gate.nothing_shows_before_prism_id and Gate.an_open_dashboard_never_shows_sign_in
    Then a dashboard that is not open shows only the sign-in, whatever page is asked
    And prism-code build replays a request for the logs while locked, answered with the sign-in screen

  @DSH-02 @build @rejects
  Scenario: A dashboard Prism ID has not opened changes nothing
    Given the model in app/src/Gate.lex.tex
    When prism-code check has Lean's kernel prove Gate.a_locked_dashboard_changes_nothing
    Then every change asked of a locked dashboard is refused
    And prism-code build replays a key revoke while locked, answered refuse: open_your_dashboard_with_prism_id, which reads "Open your dashboard with Prism ID first."

  @DSH-03 @build
  Scenario: Loosening a limit asks for the passkey
    Given the model in app/src/Gate.lex.tex
    When prism-code check has Lean's kernel prove Gate.loosening_asks_the_passkey and Gate.raising_a_limit_is_loosening
    Then raising a limit, turning off private mode or adding a provider key needs this device's passkey
    And prism-code build replays a raised daily limit, answered with a passkey step before the change
