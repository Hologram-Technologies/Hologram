Feature: kappa-verdict

  One verdict on one claim: proved, refuted or uncertain, or no verdict, read from LexLean's statement blocks. The
  BLAKE3 of a block and whether Hologram ran the check are found by the host and handed in; the model decides and
  words the answer.

  @VD-01 @build
  Scenario: A claim Hologram did not check itself has no verdict
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Verdict.VD_01_a_claim_hologram_did_not_check_itself_has_no_verdict
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_01_a_claim_hologram_checked_may_have_one
    Then prism-code build replays the hub vectors

  @VD-02 @build
  Scenario: Refuted is given only when its opposite passes every check
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Verdict.VD_02_refuted_is_given_only_when_its_opposite_passes_every_check
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_02_refuted_is_given_when_it_does
    Then prism-code build replays the hub vectors

  @VD-03 @build
  Scenario: A missing opposite gives no verdict; one that is here and not proved, from another model or of another claim is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Verdict.VD_03_a_missing_opposite_gives_no_verdict
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_03_an_opposite_that_is_here_and_not_proved_is_refused
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_03_an_opposite_from_another_model_is_refused
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_03_a_claim_that_is_not_the_opposite_is_refused
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_03_the_opposite_of_the_claim_proved_in_its_model_is_taken
    Then prism-code build replays the hub vectors

  @VD-04 @build
  Scenario: An uncertain block has one of LexLean's two codes, and uncertain always says its reason
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Verdict.VD_04_an_uncertain_block_has_one_of_two_codes
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_04_uncertain_reason_2_is_said
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_04_uncertain_reason_3_is_said
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_04_uncertain_reason_5_is_said
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_04_uncertain_reason_6_is_said
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_04_uncertain_reason_7_is_said
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_04_uncertain_reason_8_is_said
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_04_uncertain_reason_9_is_said
    Then prism-code build replays the hub vectors

  @VD-05 @build
  Scenario: A refuted claim is never worth another proof; an uncertain one is
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Verdict.VD_05_a_refuted_claim_is_never_worth_another_proof
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_05_an_uncertain_claim_is_worth_another_proof
    Then prism-code build replays the hub vectors

  @VD-06 @build
  Scenario: A code, a label and an opposite stand only where their state allows, and a block has one of three states
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Verdict.VD_06_a_proved_verdict_names_no_code
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_06_a_proved_verdict_names_no_opposite
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_06_a_refuted_verdict_names_its_code
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_06_a_refuted_verdict_always_names_its_opposite
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_06_a_refuted_verdict_carries_no_label
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_06_an_uncertain_verdict_carries_no_label
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_06_an_uncertain_verdict_names_no_opposite
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_06_there_is_no_fourth_state
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_06_a_proved_block_with_its_label_is_read
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_06_a_refuted_block_with_its_code_and_opposite_is_read
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_06_an_uncertain_block_with_its_code_is_read
    Then prism-code build replays the hub vectors

  @VD-07 @build
  Scenario: Claims hold only when one is proved and none is refuted or uncertain
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Verdict.VD_07_claims_hold_only_when_one_is_proved_and_none_is_refuted_or_uncertain
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_07_one_proved_claim_holds
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_07_no_claim_does_not_hold
    Then prism-code build replays the hub vectors

  @VD-08 @build
  Scenario: Proved and refuted have one wording each, and a state that is none of the four has none
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Verdict.VD_08_proved_is_the_word_for_the_first_state
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_08_refuted_says_what_was_proved
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_08_a_state_that_is_none_of_the_four_has_no_word
    Then prism-code build replays the hub vectors

  @VD-09 @build
  Scenario: No verdict says why for each of its five reasons
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Verdict.VD_09_no_verdict_30_says_why
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_09_no_verdict_31_says_why
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_09_no_verdict_32_says_why
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_09_no_verdict_33_says_why
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_09_no_verdict_34_says_why
    Then prism-code build replays the hub vectors

  @VD-10 @build
  Scenario: A proved claim needs its dependencies: a missing one gives no verdict; one that is not proved, or is from another model, is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Verdict.VD_10_a_missing_dependency_gives_no_verdict
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_10_a_dependency_that_is_here_and_not_proved_is_refused
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_10_a_dependency_from_another_model_is_refused
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_10_dependencies_that_are_here_proved_and_of_this_model_are_taken
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_10_proved_is_given_only_when_its_dependencies_pass
    Then prism-code build replays the hub vectors

  @VD-11 @build
  Scenario: A prover that finds no proof leaves the claim uncertain and never refutes it
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Verdict.VD_11_a_prover_that_finds_no_proof_never_refutes
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_11_a_proof_the_prover_does_not_accept_is_uncertain
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_11_a_proof_it_accepts_is_proved
    Then prism-code build replays the hub vectors

  @VD-12 @build
  Scenario: An attestation counts as a proof only when its status is verified
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Verdict.VD_12_an_attestation_of_a_verified_claim_is_a_proof
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_12_an_attestation_of_a_refutation_is_not
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_12_an_attestation_with_another_status_is_not
    And prism-code check has Lean's kernel prove Kappa.Verdict.VD_12_no_other_status_counts_as_a_proof
    Then prism-code build replays the hub vectors
