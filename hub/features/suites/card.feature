Feature: card

  Card payments to sellers through Stripe Connect. The host only fetches what
  Stripe reports; the accounts rules decide whether a checkout may open and
  whether a paid session may deliver the file. Sessions in tests are stand-ins.

  @CRD-01 @build @rejects
  Scenario: A paid card session delivers only when Stripe knows the session and reports it paid
    Given the model in app/src/Accounts/
    When prism-code check has Lean's kernel prove Accounts.Card.a_card_session_delivers_only_when_paid
    Then prism-code build replays a session Stripe reports paid for this request, in dollars, at the offer's price, answered card: deliver
    And a session not yet paid is answered card: not paid

  @CRD-02 @build @rejects
  Scenario: A paid card session delivers only the request it was paid for
    Given the model in app/src/Accounts/
    When prism-code check has Lean's kernel prove Accounts.Card.a_card_session_delivers_only_the_request_it_paid_for
    Then prism-code build replays a paid session whose request κ is not this request's, answered card: paid for another request

  @CRD-03 @build @rejects
  Scenario: A paid card session delivers only when it paid the offer's price exactly, in US dollars
    Given the model in app/src/Accounts/
    When prism-code check has Lean's kernel prove Accounts.Card.a_card_session_delivers_only_the_offer_price_in_dollars
    Then prism-code build replays a session paid one cent short, answered card: amount does not match the offer
    And a session paid in euros is answered card: amount does not match the offer

  @CRD-04 @build @rejects
  Scenario: A paid card session delivers once
    Given the model in app/src/Accounts/
    When prism-code check has Lean's kernel prove Accounts.Card.a_card_session_delivers_once
    Then prism-code build replays a paid session presented a second time, answered card: session already used

  @CRD-05 @build @rejects
  Scenario: A card checkout opens only for a seller whose Stripe account accepts cards
    Given the model in app/src/Accounts/
    When prism-code check has Lean's kernel prove Accounts.Card.a_checkout_opens_only_for_a_seller_accepting_cards
    Then prism-code build replays a checkout of 50 cents for a 0.50 USDC offer, answered card: open
    And a checkout for a seller not yet accepting cards is answered card: seller does not accept cards

  @CRD-06 @build @rejects
  Scenario: A card checkout charges exactly the offer's price, in whole cents, and never less than Stripe's 50-cent minimum
    Given the model in app/src/Accounts/
    When prism-code check has Lean's kernel prove Accounts.Card.a_checkout_charges_exactly_the_offer_price_and_never_below_the_minimum
    Then prism-code build replays a checkout of 49 cents, answered card: below minimum
    And a price that is not whole cents is answered card: amount not whole cents

  @CRD-07 @build @rejects
  Scenario: A payment serves only the call its request names
    Given the model in app/src/Accounts/
    When prism-code check has Lean's kernel prove Accounts.Card.a_payment_serves_only_the_call_it_names
    Then prism-code build replays a call whose κ is the one the request names, answered call: serve
    And a different call under the same request is answered refuse: request names another call
