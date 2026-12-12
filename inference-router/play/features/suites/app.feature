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

  @PLAY-05 @build
  Scenario: A provider that does not answer or does not have the model is never used
    Given the model in app/src/App.lex.tex
    When prism-code check has Lean's kernel prove App.absent_never_used
    Then no provider is used unless it answers and has the model
    And prism-code build replays the request p010000, answered skip

  @PLAY-06 @build
  Scenario: A private request is answered only by the person's own devices
    Given the model in app/src/App.lex.tex
    When prism-code check has Lean's kernel prove App.private_stays_with_the_person
    Then a private request is never sent to an exact provider or a third party
    And prism-code build replays the request p211110, answered skip

  @PLAY-07 @build
  Scenario: A request leaves this device only with the person's word
    Given the model in app/src/App.lex.tex
    When prism-code check has Lean's kernel prove App.leaving_needs_the_persons_word
    Then a provider off this device is used only if allowed, and a third party only with the device's key
    And prism-code build replays the request p311100, answered skip

  @PLAY-08 @build
  Scenario: A web site needs the person's grant
    Given the model in app/src/App.lex.tex
    When prism-code check has Lean's kernel prove App.a_site_needs_the_persons_grant
    Then a site that is not a whole origin, or that the person did not allow, gets no answer beyond pairing
    And prism-code build replays the request s10000, answered refuse

  @PLAY-09 @build
  Scenario: A refusal is passed on only when no provider is left
    Given the model in app/src/App.lex.tex
    When prism-code check has Lean's kernel prove App.a_refusal_is_passed_on_only_when_none_is_left
    Then a refused request moves on to the next provider while one remains
    And prism-code build replays the request f01, answered next

  @PLAY-10 @build
  Scenario: No payment without the person's word or a cap
    Given the model in app/src/App.lex.tex
    When prism-code check has Lean's kernel prove App.no_silent_payment_without_a_cap and App.a_refused_payment_is_never_made
    Then a provider with no capped way of paying always asks the person
    And prism-code build replays the request w02, answered ask

  @PLAY-11 @build
  Scenario: The free allowance is capped
    Given the model in app/src/App.lex.tex
    When prism-code check has Lean's kernel prove App.the_free_allowance_is_never_overspent and App.one_capped_free_key_at_a_time
    Then no free key is issued beyond what is left, above 32 tokens, or while one is active
    And prism-code build replays the request a0010240, answered refuse
