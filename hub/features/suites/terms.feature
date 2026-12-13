Feature: terms

  Your terms (written by MyTerms, kept by Payments): the terms each person sets, the agreements apps and providers make to them, and the check before anything acts for the person.

  @TRM-01 @build
  Scenario: Nothing acts for a person without an agreement to their terms that checks, and a provider with no stated terms is never shown as agreed
    Given the model in app/src/Terms/
    When prism-code check has Lean's kernel prove Terms.Proofs.TRM_01_nothing_acts_without_an_agreement_unless_the_person_allows_unstated_terms
    Then prism-code build replays the terms vectors

  @TRM-02 @build
  Scenario: An agreement covers only the terms and the version it names; a changed term needs a new agreement
    Given the model in app/src/Terms/
    When prism-code check has Lean's kernel prove Terms.Proofs.TRM_02_an_agreement_covers_only_the_terms_it_names
    Then prism-code build replays the terms vectors

  @TRM-03 @build
  Scenario: Withdrawn or unconfirmed terms stop every action, and the default terms forbid training, keeping, logging, sharing and tracking
    Given the model in app/src/Terms/
    When prism-code check has Lean's kernel prove Terms.Proofs.TRM_03_withdrawn_terms_stop_every_action
    Then prism-code build replays the terms vectors

  @TRM-04 @build
  Scenario: An app or provider never does what the person's terms forbid, and a published policy counts only if the person accepts it
    Given the model in app/src/Terms/
    When prism-code check has Lean's kernel prove Terms.Proofs.TRM_04_a_party_never_does_what_the_terms_forbid
    Then prism-code build replays the terms vectors

  @TRM-05 @build
  Scenario: A party that agreed to exactly the person's current terms is never refused
    Given the model in app/src/Terms/
    When prism-code check has Lean's kernel prove Terms.Proofs.TRM_05_a_party_that_agreed_to_exactly_these_terms_is_never_refused
    Then prism-code build replays the terms vectors

  @TRM-06 @build @rejects
  Scenario: A request that is not a well-formed check or record is refused, and a check that cannot be read never lets anything act
    Given the model in app/src/Terms/
    When prism-code check has Lean's kernel prove Terms.Proofs.TRM_06_a_check_that_cannot_be_read_never_goes
    Then prism-code build replays the terms vectors
