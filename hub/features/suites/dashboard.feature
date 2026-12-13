Feature: dashboard

  The holohub Dashboard: what it shows and what it may change, decided from the
  records it is given. Prism ID is the only way in.

  @DSH-01 @build
  Scenario: Nothing of the dashboard shows before Prism ID opens it
    Given the model in hub/app/src/Dashboard/Dashboard.Gate.lex.tex
    When prism-code check has Lean's kernel prove Dashboard.Gate.nothing_shows_before_prism_id and Dashboard.Gate.an_open_dashboard_never_shows_sign_in
    Then a dashboard that is not open shows only the sign-in, whatever page is asked
    And prism-code build replays a request for the logs while locked, answered with the sign-in screen

  @DSH-02 @build @rejects
  Scenario: A dashboard Prism ID has not opened changes nothing
    Given the model in hub/app/src/Dashboard/Dashboard.Gate.lex.tex
    When prism-code check has Lean's kernel prove Dashboard.Gate.a_locked_dashboard_changes_nothing
    Then every change asked of a locked dashboard is refused
    And prism-code build replays a key revoke while locked, answered refuse: open_your_dashboard_with_prism_id, which reads "Open your dashboard with Prism ID first."

  @DSH-03 @build
  Scenario: Loosening a limit asks for the passkey
    Given the model in hub/app/src/Dashboard/Dashboard.Gate.lex.tex
    When prism-code check has Lean's kernel prove Dashboard.Gate.loosening_asks_the_passkey and Dashboard.Gate.raising_a_limit_is_loosening
    Then raising a limit, turning off private mode or adding a provider key needs this device's passkey
    And prism-code build replays a raised daily limit, answered with a passkey step before the change

  @DSH-04 @build @rejects
  Scenario: A wallet's message is good only for this site, this address and this chain
    Given the model in hub/app/src/Dashboard/Entry.lex.tex
    When prism-code check has Lean's kernel prove Dashboard.Entry.a_message_for_another_site_is_refused, Dashboard.Entry.a_message_for_another_address_is_refused and Dashboard.Entry.a_message_for_another_chain_is_refused
    Then a signed message naming any other site, address or chain lets no one in
    And prism-code build replays a message made for evil.example, answered refuse: this_message_was_made_for_another, which reads "This message was made for another site."

  @DSH-05 @build @rejects
  Scenario: A sign-in code is good once, only if this page issued it, for five minutes
    Given the model in hub/app/src/Dashboard/Entry.lex.tex
    When prism-code check has Lean's kernel prove Dashboard.Entry.a_code_we_did_not_issue_is_refused, Dashboard.Entry.a_used_code_is_refused and Dashboard.Entry.a_code_older_than_five_minutes_is_refused
    Then a replayed, foreign or stale signature lets no one in
    And prism-code build replays a code already used, answered refuse: this_sign_in_code_was_already, which reads "This sign-in code was already used."

  @DSH-06 @build @rejects
  Scenario: A wallet reaches a Prism ID, never in place of one
    Given the model in hub/app/src/Dashboard/Entry.lex.tex
    When prism-code check has Lean's kernel prove Dashboard.Entry.no_entry_without_the_wallet_signature, Dashboard.Entry.no_entry_with_a_refused_message, Dashboard.Entry.a_wallet_alone_never_opens_a_dashboard, Dashboard.Entry.a_wallet_never_makes_a_second_id_here and Dashboard.Entry.a_wallet_opens_only_the_id_it_is_linked_to
    Then without the wallet's own signature and this device's passkey nothing opens, a wallet opens only the Prism ID it is linked to, and it never makes a second one
    And prism-code build replays a signature from another wallet, answered refuse: the_signature_is_not_from_the, which reads "The signature is not from the wallet named in the message."
