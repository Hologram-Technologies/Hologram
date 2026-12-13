Feature: app

  Your terms on holohub.io: each person sets their own terms, signed with their Prism ID; every app and provider
  must agree to them before it acts for the person, and the check before every action is the model's.

  @TERMS-01 @build
  Scenario: Nothing acts for a person without an agreement to their terms that checks
    Given the model in app/src/Terms.lex.tex
    When prism-code check has Lean's kernel prove TermsProofs.nothing_acts_without_an_agreement_unless_the_person_allows_unstated_terms, TermsProofs.nothing_acts_on_an_agreement_that_does_not_check
    Then nothing acts for a person without an agreement to their terms that checks

  @TERMS-02 @build
  Scenario: An agreement covers only the terms and the version it names; a changed term needs a new agreement
    Given the model in app/src/Terms.lex.tex
    When prism-code check has Lean's kernel prove TermsProofs.an_agreement_covers_only_the_terms_it_names, TermsProofs.an_agreement_to_an_older_version_never_covers_a_newer_one
    Then an agreement covers only the terms and the version it names; a changed term needs a new agreement

  @TERMS-03 @build
  Scenario: Withdrawn or unsigned terms stop every action
    Given the model in app/src/Terms.lex.tex
    When prism-code check has Lean's kernel prove TermsProofs.withdrawn_terms_stop_every_action, TermsProofs.nothing_acts_on_terms_the_person_did_not_sign, TermsProofs.under_the_default_terms_nothing_is_trained_kept_logged_shared_or_tracked
    Then withdrawn or unsigned terms stop every action

  @TERMS-04 @build
  Scenario: An app or provider never does what the person's terms forbid, and a published policy counts only if the person accepts it
    Given the model in app/src/Terms.lex.tex
    When prism-code check has Lean's kernel prove TermsProofs.a_party_never_does_what_the_terms_forbid, TermsProofs.a_published_policy_counts_only_if_the_person_accepts_it
    Then an app or provider never does what the person's terms forbid, and a published policy counts only if the person accepts it

  @TERMS-05 @build
  Scenario: A party that agreed to exactly the person's current terms is never refused
    Given the model in app/src/Terms.lex.tex
    When prism-code check has Lean's kernel prove TermsProofs.a_party_that_agreed_to_exactly_these_terms_is_never_refused
    Then a party that agreed to exactly the person's current terms is never refused

  @TERMS-06 @build @rejects
  Scenario: A request that is not a well-formed check or record is refused, and a check that cannot be read never lets anything act
    Given the model in app/src/App.lex.tex
    When a request is sent that is not a well-formed check or record
    Then the app answers "refused: a request to Your terms is a line of numbers, then for an agreement a new line with its words"
