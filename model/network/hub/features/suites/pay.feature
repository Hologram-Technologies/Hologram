Feature: pay

  The payment rules in app/src/Accounts/. The host asks one question per
  payment, with the person's policy, what was spent, the offer, the request,
  their kappas and the transfer authorisation; the model answers pay, ask or
  a typed refusal. Signature checks are the host's facts, passed as one byte.

  @PAY-01 @build
  Scenario: A payment is made only within the person's per-payment, daily and per-seller limits
    Given the model in app/src/Accounts/
    When prism-code check has Lean's kernel prove Accounts.Policy.no_payment_passes_the_per_payment_limit, Accounts.Policy.no_payment_passes_the_daily_limit, Accounts.Policy.no_payment_passes_the_per_seller_limit
    Then prism-code build replays a payment of 10000 within limits of 50000, 100000 and 100000, answered pay
    And and a payment that would pass the daily limit is answered refuse: policy

  @PAY-02 @build
  Scenario: A payment above the person's ask threshold is never made without asking the person
    Given the model in app/src/Accounts/
    When prism-code check has Lean's kernel prove Accounts.Policy.a_payment_above_the_ask_threshold_is_never_silent
    Then prism-code build replays a payment of 30000 with an ask threshold of 20000, answered ask

  @PAY-03 @build @rejects
  Scenario: A payment the person's policy does not allow is refused: a seller it does not allow, or a policy that is off
    Given the model in app/src/Accounts/
    When prism-code check has Lean's kernel prove Accounts.Policy.a_disallowed_seller_is_never_paid, Accounts.Policy.a_policy_that_is_off_never_pays
    Then prism-code build replays a policy that allows only another seller, answered refuse: policy

  @PAY-04 @build @rejects
  Scenario: A payment whose offer or request is not signed is refused
    Given the model in app/src/Accounts/
    When prism-code check has Lean's kernel prove Accounts.Policy.an_unsigned_offer_or_request_never_pays
    Then prism-code build replays an offer whose signature the host could not verify, answered refuse: unsigned

  @PAY-05 @build @rejects
  Scenario: A payment request that does not fit its offer is refused: another offer, another price, or expired
    Given the model in app/src/Accounts/
    When prism-code check has Lean's kernel prove Accounts.Policy.a_request_that_does_not_fit_its_offer_never_pays
    Then prism-code build replays a request naming another offer's kappa, answered refuse: offer

  @PAY-06 @build @rejects
  Scenario: A transfer authorisation that does not fit its request is refused: another address, another amount, another one-time number, or outliving the request
    Given the model in app/src/Accounts/
    When prism-code check has Lean's kernel prove Accounts.Policy.an_authorization_that_does_not_fit_never_pays
    Then prism-code build replays an authorisation whose one-time number is not the request's kappa, answered refuse: authorization

  @PAY-07 @build @rejects
  Scenario: A request that is not a payment question of the expected size and kind is refused as malformed
    Given the model in app/src/Accounts/
    When prism-code check has Lean's kernel prove Accounts.Route.a_request_of_the_wrong_size_or_kind_is_refused_as_malformed
    Then prism-code build replays a request one byte short, answered refuse: malformed
