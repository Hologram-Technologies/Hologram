Feature: kappa-standing

  Who stands for the person: which device stands under the person's chain, which key may seal, which yes counts, who
  may ask, what anchors an id and what a holder may be asked. A yes-or-no fact is 1 yes, 2 no, 0 missing, and a
  missing fact permits nothing. Left out: whether those facts are true. Nothing asks these rules yet.

  @KST-01 @build
  Scenario: A device stands only under a checked head of the person's chain that names it, within its signed statement, and never once the held chain removes it. Left out: whether the chain handed in is the person's, which the chain rules decide; a missing fact never lets a device stand
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Standing.a_device_the_held_chain_removes_never_stands
    And prism-code check has Lean's kernel prove Kappa.Standing.standing_never_outlives_its_signed_statement
    And prism-code check has Lean's kernel prove Kappa.Standing.a_device_stands_only_under_a_checked_head_that_names_it

  @KST-02 @build
  Scenario: Nothing sealed after a removal opens for the removed device, and every key that seals new data, the sealing key, the bucket key and the workspace key alike, is made after the last removal. Left out: the cryptography itself, which is imported, and data sealed before the removal, which the removed device may still hold
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Standing.nothing_sealed_after_a_removal_opens_for_the_removed_device
    And prism-code check has Lean's kernel prove Kappa.Standing.every_key_that_seals_new_data_is_made_after_the_last_removal
    And prism-code check has Lean's kernel prove Kappa.Standing.the_sealing_key_the_bucket_key_and_the_workspace_key_follow_one_rule

  @KST-03 @build
  Scenario: A yes counts only when the person's own key signed it over this request, inside its window, and it was not used before. Left out: checking the signature, which the host does and hands in as a fact; a bare fact that a yes was given counts as missing
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Standing.a_yes_counts_only_signed_by_the_person_over_this_request_in_its_window_once
    And prism-code check has Lean's kernel prove Kappa.Standing.a_yes_counts_only_signed_by_the_person_for_this_request_in_its_window

  @KST-04 @build
  Scenario: Q never asks as the person, and asks only with a kept skill; a caller whose device does not stand never asks. Left out: which skills are kept, which the skill rules decide
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Standing.q_never_asks_as_the_person_and_only_with_a_kept_skill
    And prism-code check has Lean's kernel prove Kappa.Standing.a_caller_whose_device_does_not_stand_never_asks

  @KST-05 @build
  Scenario: An id anchors only when its record and its name both check, and no request to a holder names the id. Left out: what a holder learns from the addresses and timing of requests, which is open
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Standing.an_id_anchors_only_when_its_record_and_its_name_both_check
    And prism-code check has Lean's kernel prove Kappa.Standing.no_request_to_a_holder_names_the_id

  @KST-06 @build
  Scenario: Each identity row answers the stated examples: who stands, which key may seal, which yes counts, who asks, what anchors and what a holder may be asked, with each refusal named 280 to 297. Left out: requests the host makes, which nothing wires to these rows yet
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Standing.example_a_named_device_under_a_checked_head_stands_in_date
    And prism-code check has Lean's kernel prove Kappa.Standing.example_a_removed_device_is_refused_even_in_date
    And prism-code check has Lean's kernel prove Kappa.Standing.example_a_statement_one_past_its_end_has_lapsed
    And prism-code check has Lean's kernel prove Kappa.Standing.example_a_device_the_head_does_not_name_is_refused
    And prism-code check has Lean's kernel prove Kappa.Standing.example_an_unchecked_head_is_refused
    And prism-code check has Lean's kernel prove Kappa.Standing.example_a_removal_not_told_is_missing
    And prism-code check has Lean's kernel prove Kappa.Standing.example_a_key_made_at_the_removal_step_is_closed_to_the_removed_device
    And prism-code check has Lean's kernel prove Kappa.Standing.example_a_key_from_before_the_removal_still_opens_what_it_sealed
    And prism-code check has Lean's kernel prove Kappa.Standing.example_a_key_one_step_after_the_removal_may_seal
    And prism-code check has Lean's kernel prove Kappa.Standing.example_a_workspace_key_from_the_removal_step_may_not_seal
    And prism-code check has Lean's kernel prove Kappa.Standing.example_a_key_of_no_known_kind_is_refused
    And prism-code check has Lean's kernel prove Kappa.Standing.example_the_persons_yes_at_the_window_edge_counts
    And prism-code check has Lean's kernel prove Kappa.Standing.example_a_yes_one_after_its_window_is_refused
    And prism-code check has Lean's kernel prove Kappa.Standing.example_a_yes_signed_by_q_is_refused
    And prism-code check has Lean's kernel prove Kappa.Standing.example_a_yes_for_another_machine_is_refused
    And prism-code check has Lean's kernel prove Kappa.Standing.example_a_yes_used_before_is_refused
    And prism-code check has Lean's kernel prove Kappa.Standing.example_a_yes_handed_in_as_a_bare_fact_is_missing
    And prism-code check has Lean's kernel prove Kappa.Standing.example_q_with_a_kept_skill_asks_as_q
    And prism-code check has Lean's kernel prove Kappa.Standing.example_q_with_a_skill_not_kept_is_refused
    And prism-code check has Lean's kernel prove Kappa.Standing.example_the_person_on_a_standing_device_asks_as_the_person
    And prism-code check has Lean's kernel prove Kappa.Standing.example_a_caller_on_a_removed_device_is_refused
    And prism-code check has Lean's kernel prove Kappa.Standing.example_an_id_whose_name_does_not_match_its_record_does_not_anchor
    And prism-code check has Lean's kernel prove Kappa.Standing.example_a_request_naming_the_id_is_refused
    And prism-code check has Lean's kernel prove Kappa.Standing.example_identity_a_standing_device_reads_stands
    And prism-code check has Lean's kernel prove Kappa.Standing.example_identity_a_yes_outside_its_window_is_named
    And prism-code check has Lean's kernel prove Kappa.Standing.example_identity_a_fact_not_told_is_missing
    And prism-code check has Lean's kernel prove Kappa.Standing.example_identity_an_unknown_row_is_named
