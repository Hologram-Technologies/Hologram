Feature: kappa-admission

  Which apps open, from the counts of their claims. It is the rule alone: nothing calls it yet, so it stops no app.
  What a caller must do is in docs/kappa-admission.md.

  @KA-01 @build
  Scenario: A refuted claim stops the app from opening
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Admission.KA_01_a_refuted_claim_stops_the_app
    Then model/ids.toml names each of them for this claim

  @KA-02 @build
  Scenario: Nothing but a refuted claim stops it
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Admission.KA_02_nothing_else_stops_the_app
    Then model/ids.toml names each of them for this claim

  @KA-03 @build
  Scenario: An app is shown as proved only when every claim of a record is proved
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Admission.KA_03_shown_as_proved_only_when_every_claim_of_a_record_is_proved
    Then model/ids.toml names each of them for this claim

  @KA-04 @build
  Scenario: A refuted claim stays refuted when it is checked again
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Admission.KA_04_a_refuted_claim_stays_refuted
    Then model/ids.toml names each of them for this claim

  @KA-05 @build
  Scenario: An unfinished run takes no proof away
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Admission.KA_05_an_unfinished_run_takes_no_proof_away
    Then model/ids.toml names each of them for this claim

  @KA-06 @build
  Scenario: The order of the runs does not matter
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Admission.KA_06_the_order_of_the_runs_does_not_matter
    Then model/ids.toml names each of them for this claim

  @KA-07 @build
  Scenario: The order of two claims does not matter
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Admission.KA_07_the_order_of_two_claims_does_not_matter
    Then model/ids.toml names each of them for this claim

  @KA-08 @build
  Scenario: Claims join in any grouping
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Admission.KA_08_claims_join_in_any_grouping
    Then model/ids.toml names each of them for this claim

  @KA-09 @build
  Scenario: Two claims open the app unless together they are refuted
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Admission.KA_09_two_claims_open_the_app_unless_together_they_are_refuted
    Then model/ids.toml names each of them for this claim

  @KA-10 @build
  Scenario: Two claims show as proved exactly when together they are proved
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Admission.KA_10_two_claims_show_as_proved_exactly_when_together_they_are_proved
    Then model/ids.toml names each of them for this claim

  @KA-11 @build
  Scenario: An app opens exactly when no claim is refuted, and only one with every claim proved is shown as proved
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Admission.KA_11_all_claims_proved_opens
    And prism-code check has Lean's kernel prove Kappa.Admission.KA_11_one_refuted_claim_does_not_open
    And prism-code check has Lean's kernel prove Kappa.Admission.KA_11_no_app_with_a_refuted_claim_opens
    And prism-code check has Lean's kernel prove Kappa.Admission.KA_11_every_app_with_no_refuted_claim_opens
    And prism-code check has Lean's kernel prove Kappa.Admission.KA_11_only_an_app_with_every_claim_proved_is_shown_as_proved
    Then model/ids.toml names each of them for this claim

  @KA-12 @build
  Scenario: An uncertain claim opens, and is not shown as proved
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Admission.KA_12_an_uncertain_claim_opens
    And prism-code check has Lean's kernel prove Kappa.Admission.KA_12_an_uncertain_claim_is_not_shown_as_proved
    Then model/ids.toml names each of them for this claim

  @KA-13 @build
  Scenario: An app with no proof record opens, and is not shown as proved
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Admission.KA_13_no_record_opens
    And prism-code check has Lean's kernel prove Kappa.Admission.KA_13_no_record_is_not_shown_as_proved
    And prism-code check has Lean's kernel prove Kappa.Admission.KA_13_no_app_without_a_record_is_shown_as_proved
    Then model/ids.toml names each of them for this claim

  @KA-14 @build
  Scenario: A claim nobody checked is not shown as proved
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Admission.KA_14_a_claim_nobody_checked_is_not_shown_as_proved
    Then model/ids.toml names each of them for this claim

  @KA-15 @build
  Scenario: An app that makes no claims is not shown as proved
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Admission.KA_15_an_app_that_claims_nothing_is_not_shown_as_proved
    And prism-code check has Lean's kernel prove Kappa.Admission.KA_15_no_app_that_claims_nothing_is_shown_as_proved
    Then model/ids.toml names each of them for this claim

  @KA-16 @build
  Scenario: The label says why a claim is uncertain, and says when there is no record or the reason is not known
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Admission.KA_16_uncertain_says_its_reason
    And prism-code check has Lean's kernel prove Kappa.Admission.KA_16_a_later_reason_is_shown_too
    And prism-code check has Lean's kernel prove Kappa.Admission.KA_16_an_unknown_reason_says_so
    And prism-code check has Lean's kernel prove Kappa.Admission.KA_16_no_record_says_so
    And prism-code check has Lean's kernel prove Kappa.Admission.KA_16_reason_2_is_shown
    And prism-code check has Lean's kernel prove Kappa.Admission.KA_16_reason_6_is_shown
    And prism-code check has Lean's kernel prove Kappa.Admission.KA_16_reason_7_is_shown
    And prism-code check has Lean's kernel prove Kappa.Admission.KA_16_reason_8_is_shown
    And prism-code check has Lean's kernel prove Kappa.Admission.KA_16_reason_9_is_shown
    Then model/ids.toml names each of them for this claim

  @KA-17 @build
  Scenario: With several uncertain claims the label names no single reason
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Admission.KA_17_several_uncertain_claims_name_no_single_reason
    Then model/ids.toml names each of them for this claim
