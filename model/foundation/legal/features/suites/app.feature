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
    When prism-code check has Lean's kernel prove TermsProofs.a_party_that_agreed_to_exactly_these_terms_is_never_refused, TermsProofs.no_more_than_you_allow_means_not_done_or_allowed, TermsProofs.signed_or_accepted_is_one_comparison
    Then a party that agreed to exactly the person's current terms is never refused

  @TERMS-06 @build @rejects
  Scenario: A request that is not a well-formed check or record is refused, and a check that cannot be read never lets anything act
    Given the model in app/src/App.lex.tex
    When a request is sent that is not a well-formed check or record
    Then the app answers "refused: a request to Your terms is a line of numbers, then for an agreement a new line with its words"

  @TERMS-07 @build @rejects
  Scenario: Something of the person's is sent only when the other side said yes and both hold the same record, or on the person's own yes for that one ask
    Given the model in app/src/MyTerms.lex.tex
    When prism-code check has Lean's kernel prove MyTermsProofs.sent_under_an_agreement_only_when_the_other_side_said_yes, MyTermsProofs.sent_only_when_both_sides_hold_the_same_record, MyTermsProofs.something_of_the_persons_goes_only_on_their_yes_or_the_persons_own
    Then no request breaks the claim
    And prism-code build replays a request answered "6\nNot sent: they have not agreed to your terms."

  @TERMS-08 @build @rejects
  Scenario: Under an agreement, what is sent goes only under exactly the terms that apply: the exception for that side if there is one, else the one usual choice
    Given the model in app/src/MyTerms.lex.tex
    When prism-code check has Lean's kernel prove MyTermsProofs.sent_only_under_exactly_the_terms_that_apply, MyTermsProofs.an_exception_wins_and_everything_else_gets_the_usual_choice
    Then no request breaks the claim
    And prism-code build replays a request answered "9\nNot sent: they agreed to other terms than the ones you chose."

  @TERMS-09 @build @rejects
  Scenario: Under a withdrawn agreement nothing of the person's is sent
    Given the model in app/src/MyTerms.lex.tex
    When prism-code check has Lean's kernel prove MyTermsProofs.a_withdrawn_agreement_sends_nothing
    Then no request breaks the claim
    And prism-code build replays a request answered "5\nNot sent: you stopped this agreement."

  @TERMS-10 @build @rejects
  Scenario: With the limit Only on this PC, nothing leaves, whatever was agreed
    Given the model in app/src/MyTerms.lex.tex
    When prism-code check has Lean's kernel prove MyTermsProofs.only_on_this_pc_means_nothing_leaves
    Then no request breaks the claim
    And prism-code build replays a request answered "4\nNot sent: you chose to keep this on this PC."

  @TERMS-11 @build
  Scenario: What is the person's is never answered as a visit or as done on this PC when it would leave
    Given the model in app/src/MyTerms.lex.tex
    When prism-code check has Lean's kernel prove MyTermsProofs.what_is_the_persons_never_goes_out_as_a_visitor
    Then no request breaks the claim

  @TERMS-12 @build
  Scenario: A side that agreed to exactly the terms that apply is never refused by this rule
    Given the model in app/src/MyTerms.lex.tex
    When prism-code check has Lean's kernel prove MyTermsProofs.a_side_that_agreed_to_exactly_these_terms_is_never_refused
    Then no request breaks the claim

  @TERMS-13 @build @rejects
  Scenario: A change of terms asked for by Q is refused, and terms stay as they were unless the person asks for the change
    Given the model in app/src/MyTerms.lex.tex
    When prism-code check has Lean's kernel prove MyTermsProofs.terms_stay_as_they_were_unless_the_person_asks, MyTermsProofs.a_change_asked_for_by_q_is_never_done
    Then no request breaks the claim
    And prism-code build replays a request answered "1\nNot changed: this was asked by Q, not by you."

  @TERMS-14 @build @rejects
  Scenario: A change of terms asked for by words in a page, file or message is refused
    Given the model in app/src/MyTerms.lex.tex
    When prism-code check has Lean's kernel prove MyTermsProofs.a_change_asked_for_by_content_is_never_done
    Then no request breaks the claim
    And prism-code build replays a request answered "2\nNot changed: this was asked by a page, file or message, not by you."

  @TERMS-15 @build @rejects
  Scenario: A record under a name that is already kept is answered as already kept or refused, never kept as new
    Given the model in app/src/MyTerms.lex.tex
    When prism-code check has Lean's kernel prove MyTermsProofs.a_name_already_kept_is_never_kept_as_new
    Then no request breaks the claim
    And prism-code build replays a request answered "2\nNot kept: another record here already has this name."

  @TERMS-16 @build @rejects
  Scenario: An ask that cannot be read is never answered as sent
    Given the model in app/src/MyTerms.lex.tex
    When prism-code check has Lean's kernel prove MyTermsProofs.an_ask_that_cannot_be_read_sends_nothing
    Then no request breaks the claim
    And prism-code build replays a request answered "3\nNot sent: this could not be read."

  @TERMS-17 @build @rejects
  Scenario: To a side that has given no answer, something of the person's goes only on the person's own yes for that one ask, never on Q's yes or on words in content
    Given the model in app/src/MyTerms.lex.tex
    When prism-code check has Lean's kernel prove MyTermsProofs.without_an_agreement_only_the_persons_own_yes_sends
    Then no request breaks the claim
    And prism-code build replays a request answered "6\nNot sent: they have not agreed to your terms."

  @TERMS-18 @build @rejects
  Scenario: Something of the person's goes only if both this rule and the check of the side's stated behaviour allow it
    Given the model in app/src/MyTerms.lex.tex
    When prism-code check has Lean's kernel prove MyTermsProofs.something_of_the_persons_goes_only_if_both_rules_allow_it, MyTermsBothProofs.something_of_the_persons_goes_only_if_the_existing_check_allows_it, MyTermsBothProofs.a_side_that_gave_no_answer_gets_nothing_without_the_persons_own_yes, MyTermsBothProofs.what_the_request_sends_both_rules_allow, MyTermsBothProofs.what_the_request_sends_has_their_yes_or_the_persons_own
    Then no request breaks the claim
    And prism-code build replays a request answered "11\nNot sent: what they do does not fit your terms."

  @TERMS-19 @build
  Scenario: An app whose line does not say it said yes to the person's terms is sent nothing under them, and one whose line says so is not refused
    Given the model in app/src/MyTerms.lex.tex
    When prism-code check has Lean's kernel prove MyTermsProofs.an_app_not_shown_as_following_your_terms_sends_nothing_under_them, MyTermsProofs.an_app_shown_as_following_your_terms_is_not_refused
    Then no request breaks the claim

  @TERMS-20 @build
  Scenario: An ask under an agreement the person stopped is never answered as sent, and a press of Stop that is not the person's leaves the stop as it was
    Given the model in app/src/MyTerms.lex.tex
    When prism-code check has Lean's kernel prove MyTermsProofs.an_ask_you_stopped_is_never_answered_as_sent, MyTermsProofs.a_press_that_is_not_yours_leaves_the_stop_as_it_was
    Then no request breaks the claim

  @TERMS-21 @build
  Scenario: An answer that something may be sent is counted as sent, and a refusal as blocked
    Given the model in app/src/MyTerms.lex.tex
    When prism-code check has Lean's kernel prove MyTermsProofs.sent_is_counted_as_sent_and_a_refusal_as_blocked
    Then no request breaks the claim
