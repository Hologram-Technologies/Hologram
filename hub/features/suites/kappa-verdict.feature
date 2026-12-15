Feature: kappa-verdict

  One verdict on one claim: proved, refuted or uncertain, read from LexLean's statement block. The BLAKE3 of a block
  and whether Hologram ran the check are found by the host and handed in; the model decides and words the answer.

  @VD-01 @build
  Scenario: A verdict Hologram did not check itself is never given
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Verdict.VD_01_a_verdict_hologram_did_not_check_itself_is_never_given
    Then prism-code build replays the hub vectors

  @VD-02 @build
  Scenario: Refuted is given only when its opposite passes every check
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Verdict.VD_02_refuted_is_given_only_when_its_opposite_passes_every_check
    Then prism-code build replays the hub vectors

  @VD-03 @build
  Scenario: An opposite that is missing, not proved, from another model or of another claim is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Verdict.VD_03_an_opposite_that_is_not_the_one_named_is_refused
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_03_an_opposite_that_is_not_proved_is_refused
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_03_an_opposite_from_another_model_is_refused
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_03_a_claim_that_is_not_the_opposite_is_refused
    Then prism-code build replays the hub vectors

  @VD-04 @build
  Scenario: An uncertain verdict has one of two codes, and each says its reason
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Verdict.VD_04_an_uncertain_verdict_has_one_of_two_codes
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_04_the_first_code_says_its_reason
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_04_the_second_code_says_its_reason
    Then prism-code build replays the hub vectors

  @VD-05 @build
  Scenario: A refuted claim is never worth another proof; an uncertain one is
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Verdict.VD_05_a_refuted_claim_is_never_worth_another_proof
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_05_an_uncertain_claim_is_worth_another_proof
    Then prism-code build replays the hub vectors

  @VD-06 @build
  Scenario: A code, a label and an opposite stand only where their state allows, and there is no fourth state
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Verdict.VD_06_a_proved_verdict_names_no_code
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_06_a_proved_verdict_names_no_opposite
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_06_a_refuted_verdict_names_its_code
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_06_a_refuted_verdict_always_names_its_opposite
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_06_a_refuted_verdict_carries_no_label
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_06_an_uncertain_verdict_carries_no_label
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_06_an_uncertain_verdict_names_no_opposite
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_06_there_is_no_fourth_state
    Then prism-code build replays the hub vectors

  @VD-07 @build
  Scenario: An app's claims hold only when there is at least one and every one is proved
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Verdict.VD_07_claims_hold_only_when_there_is_one_and_every_one_is_proved
    Then prism-code build replays the hub vectors

  @VD-08 @build
  Scenario: Each state has one wording, and a state that is none of the three has none
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Verdict.VD_08_proved_is_the_word_for_the_first_state
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_08_refuted_says_what_was_proved
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_08_a_state_that_is_none_of_the_three_has_no_word
    Then prism-code build replays the hub vectors
