Feature: session

  Fast payment: one deposit settled on chain, then each call paid by a running total the
  payer signs on the device and the seller checks with the same rules. No chain and no
  Privy per call. Sessions in tests are stand-ins.

  @SES-01 @build @rejects
  Scenario: A payment session never spends past its deposit
    Given the model in app/src/Accounts/
    When prism-code check has Lean's kernel prove Accounts.Session.a_session_never_spends_past_its_deposit
    Then prism-code build replays a voucher of 0.25 against a deposit of 0.25, answered voucher: accept
    And a voucher of 0.26 is answered voucher: past the deposit

  @SES-02 @build @rejects
  Scenario: A voucher is never accepted twice
    Given the model in app/src/Accounts/
    When prism-code check has Lean's kernel prove Accounts.Session.a_voucher_is_never_accepted_twice
    Then prism-code build replays the same running total presented again, answered voucher: not above the last

  @SES-03 @build @rejects
  Scenario: Every accepted voucher pays exactly the call's price, with no markup
    Given the model in app/src/Accounts/
    When prism-code check has Lean's kernel prove Accounts.Session.every_accepted_voucher_pays_exactly_the_calls_price
    Then prism-code build replays a running total one unit short of the price, answered voucher: short of the price

  @SES-04 @build @rejects
  Scenario: Only a voucher signed by the session's payer, for a session the seller opened, is accepted
    Given the model in app/src/Accounts/
    When prism-code check has Lean's kernel prove Accounts.Session.only_a_signed_voucher_of_a_known_session_is_accepted
    Then prism-code build replays a voucher whose Prism ID signature did not verify, answered voucher: unsigned
    And a voucher for a session the seller never opened is answered voucher: session unknown

  @SES-05 @build @rejects
  Scenario: A closed session returns exactly what was not spent: refund and spent add up to the deposit
    Given the model in app/src/Accounts/
    When prism-code check has Lean's kernel prove Accounts.Session.a_closed_session_returns_exactly_what_was_not_spent
    Then prism-code build replays a refund of 0.07 after 0.03 spent of a 0.10 deposit, answered close: refund
    And a refund of 0.08 there is answered close: refund is not the unspent rest

  @SES-06 @build @rejects
  Scenario: Only the session's payer closes a session the seller opened
    Given the model in app/src/Accounts/
    When prism-code check has Lean's kernel prove Accounts.Session.only_the_payer_closes_a_known_session
    Then prism-code build replays a close whose Prism ID signature did not verify, answered close: unsigned
    And a close for a session the seller never opened is answered close: session unknown
