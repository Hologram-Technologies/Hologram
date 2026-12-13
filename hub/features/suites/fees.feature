Feature: fees

  OpenRouter-style pricing: a call passes the provider's price through with no markup; the platform
  fee is charged on funding only; own provider keys are free up to an allowance; failed calls are free.

  @FEE-01 @build @rejects
  Scenario: A card top-up's platform fee is 5.5% rounded up, never below 0.80
    Given the model in app/src/Accounts/
    When prism-code check has Lean's kernel prove Accounts.Fees.a_card_top_up_fee_is_five_and_a_half_percent_rounded_up_and_never_below_eighty_cents
    Then prism-code build replays a fee of 0.80 on a 10.00 card top-up, answered fee: exact
    And a fee of 0.79 on the same top-up is answered fee: not the platform fee

  @FEE-02 @build @rejects
  Scenario: A USDC top-up's platform fee is 5% rounded up, with no minimum
    Given the model in app/src/Accounts/
    When prism-code check has Lean's kernel prove Accounts.Fees.a_usdc_top_up_fee_is_five_percent_rounded_up_with_no_minimum
    Then prism-code build replays a fee of 5.00 on a 100.00 USDC top-up, answered fee: exact
    And a fee of 5.000001 on the same top-up is answered fee: not the platform fee

  @FEE-03 @build @rejects
  Scenario: Calls on the person's own provider keys are free within the monthly allowance of 25,000
    Given the model in app/src/Accounts/
    When prism-code check has Lean's kernel prove Accounts.Fees.own_keys_are_free_within_the_monthly_allowance
    Then prism-code build replays no fee on 100.00 of own-key use with 24,000 used this month, answered fee: exact
    And a fee of 0.01 there is answered fee: not the platform fee

  @FEE-04 @build @rejects
  Scenario: A fee is charged only on a known rail
    Given the model in app/src/Accounts/
    When prism-code check has Lean's kernel prove Accounts.Fees.a_fee_is_charged_only_on_a_known_rail
    Then prism-code build replays rail 4, answered fee: unknown rail

  @FEE-05 @build
  Scenario: A call that did not complete is never billed
    Given the model in app/src/Accounts/
    When prism-code check has Lean's kernel prove Accounts.Fees.a_call_that_did_not_complete_is_never_billed
    Then prism-code build replays a call that failed, answered bill: nothing
    And a call that completed is answered bill: the price
