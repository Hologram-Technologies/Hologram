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
    And prism-code check has Lean's kernel prove Kappa.Standing.a_sealing_key_may_seal_only_when_made_after_the_last_removal
    And prism-code check has Lean's kernel prove Kappa.Standing.a_sealing_key_made_after_the_last_removal_may_seal
    And prism-code check has Lean's kernel prove Kappa.Standing.a_bucket_key_may_seal_only_when_made_after_the_last_removal
    And prism-code check has Lean's kernel prove Kappa.Standing.a_bucket_key_made_after_the_last_removal_may_seal
    And prism-code check has Lean's kernel prove Kappa.Standing.a_workspace_key_may_seal_only_when_made_after_the_last_removal
    And prism-code check has Lean's kernel prove Kappa.Standing.a_workspace_key_made_after_the_last_removal_may_seal

  @KST-03 @build
  Scenario: A yes counts only when the person's own key signed it over this request, inside its window, and it was not used before. Left out: checking the signature, which the host does and hands in as a fact; a bare fact that a yes was given counts as missing
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Standing.a_yes_counts_only_signed_by_the_person_over_this_request_in_its_window_once
    And prism-code check has Lean's kernel prove Kappa.Standing.the_identity_answer_for_a_yes_is_the_yes_rules_answer

  @KST-04 @build
  Scenario: Q never asks as the person, and asks only with a kept skill; a caller whose device does not stand never asks. Left out: which skills are kept, which the skill rules decide
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Standing.q_never_asks_as_the_person
    And prism-code check has Lean's kernel prove Kappa.Standing.q_asks_only_with_a_kept_skill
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

  @KST-07 @build
  Scenario: A device is bound only when the record received is exactly the address the approving device scanned, the approver stands, and the approver is present; a missing fact binds nothing. Left out: the hashing that makes the address, which is host code
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Standing.KST_07_the_link_check_is_the_one_address_check
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_07_a_record_that_is_the_scanned_address_binds_when_the_approver_stands_and_is_present
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_07_a_record_that_is_not_the_scanned_address_never_binds
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_07_a_missing_address_answer_never_binds
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_07_nor_any_other_answer
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_07_an_approver_that_does_not_stand_binds_nothing
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_07_nor_one_whose_standing_is_missing
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_07_an_approver_not_present_binds_nothing
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_07_nor_one_whose_presence_is_missing
    Then prism-code build replays the hub vectors

  @KST-08 @build
  Scenario: Match digits are shown only when the new device committed to its record's address before the approver revealed its value, and the record sent is the committed one; the digits are the first 3 bytes of
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Standing.KST_08_the_match_check_is_the_one_address_check
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_08_digits_are_shown_only_when_the_phone_committed_before_the_reveal_and_sent_the_committed_record
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_08_a_reveal_before_the_commitment_shows_no_digits
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_08_a_record_that_is_not_the_committed_one_shows_no_digits
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_08_a_missing_order_shows_no_digits
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_08_nor_a_missing_record_answer
    Then prism-code build replays the hub vectors
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_08_the_pair_is_a_node_of_type_match_with_two_children
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_08_a_step_record_is_not_a_pair
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_08_a_node_of_another_type_is_not_a_pair
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_08_a_node_of_three_children_is_not_a_pair
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_08_the_digits_are_the_first_three_bytes_mod_a_million

  @KST-09 @build
  Scenario: The person's chain is a Node of type standing whose children are its steps, as a tape is a Node (KRC-07); bytes that are another record or no record are refused as Kappa.Record refuses them, a chain w
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Standing.KST_09_a_head_that_holds_all_of_ours_and_more_is_newer_and_taken
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_09_the_same_set_is_the_same_head_and_ours_is_kept
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_09_an_older_head_is_not_taken
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_09_two_heads_neither_holding_the_other_merge
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_09_a_head_with_a_signature_that_fails_is_refused
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_09_a_head_whose_signatures_are_unchecked_is_refused
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_09_a_head_that_does_not_walk_back_to_the_first_block_is_refused
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_09_nor_one_whose_walk_is_missing
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_09_a_step_counts_when_its_signer_stood_in_the_steps_it_names
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_09_a_removed_signers_later_step_never_counts
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_09_nor_a_step_whose_signer_is_unknown
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_09_removal_wins_over_anything_else_in_the_union
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_09_and_a_missing_removal_answer_counts_as_removed
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_09_a_bound_device_no_step_removes_stays
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_09_the_walk_is_computed_by_the_rule_not_told_by_the_host
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_09_a_chain_of_the_first_step_alone_walks
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_09_steps_naming_back_to_the_first_walk
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_09_a_step_naming_a_step_not_held_does_not_walk
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_09_a_second_root_that_names_nothing_does_not_walk
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_09_a_chain_without_its_first_step_does_not_walk
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_09_an_empty_chain_is_missing
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_09_a_head_whose_steps_do_not_walk_is_refused_with_306
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_09_a_newer_head_that_walks_is_taken
    Then prism-code build replays the hub vectors
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_09_the_chain_is_a_node_of_type_standing
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_09_a_step_record_is_not_a_chain
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_09_a_node_of_another_type_is_not_a_chain
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_09_bytes_that_are_no_record_are_refused_as_the_record_rule_refuses_them
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_09_a_chain_counting_past_the_node_limit_is_refused_record_length
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_09_a_head_is_read_from_its_chain_and_walks
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_09_steps_that_are_not_the_chains_children_are_refused
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_09_a_head_on_bytes_that_are_no_chain_is_refused_by_the_chain_check

  @KST-10 @build
  Scenario: While two or more devices stand, a device stands only while renewed within the period (30 days, the owner's number to set); past it, it lapses by itself. A device is renewed when another standing device sees it, when it approves a link, or by a presence step carrying a passkey assertion checked like any other step (a missing or failing assertion renews nothing), so a lost device lapses and a device in use does not; an unlock writes such a step only when the last is more than a day old. A device renewed at the stated time standing then, and no step at the stated moment of its last, hold at the stated times only (no induction; spec 10.10). A person's only device never lapses, since a lapse there would lock the person out with no gain. Left out: how devices renew each other
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Standing.KST_10_a_device_renewed_at_the_stated_time_stands_then
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_10_on_the_last_second_of_the_period_it_still_stands
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_10_a_persons_only_device_never_lapses
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_10_a_missing_member_count_stands_nothing
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_10_one_second_later_it_has_lapsed_by_itself
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_10_a_presence_step_whose_passkey_assertion_checks_renews
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_10_a_presence_step_whose_assertion_fails_renews_nothing
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_10_a_presence_step_with_a_missing_assertion_renews_nothing
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_10_an_unlock_writes_a_renewal_step_only_when_the_last_is_more_than_a_day_old
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_10_an_unlock_within_a_day_of_the_last_step_writes_none
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_10_nor_an_unlock_at_the_stated_moment_of_its_last_step
    Then prism-code build replays the hub vectors

  @KST-11 @build
  Scenario: The 24 hours limit the remover: a device linked less than a day ago removes nobody, any older member removes a newly linked device at once, and the device of the chain's first block was never linked so the 24 hours never hold it; a device may sign itself out while another member remains, never as the last
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Standing.KST_11_an_older_member_removes_a_newly_linked_device_at_once
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_11_the_first_blocks_device_is_never_held_by_the_24_hours
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_11_a_missing_first_block_answer_removes_nothing
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_11_a_device_under_24_hours_old_removes_nobody
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_11_a_device_may_sign_itself_out_while_another_member_remains
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_11_but_not_as_the_last_member
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_11_a_missing_answer_removes_nothing
    Then prism-code build replays the hub vectors

  @KST-12 @build
  Scenario: Each link answer has one plain name, from link.not-the-scanned-device (300) to link.last-member (310)
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Standing.KST_12_answer_300_is_named_not_the_scanned_device
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_12_answer_301_is_named_approver_not_standing
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_12_answer_302_is_named_no_presence
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_12_answer_303_is_named_revealed_before_commit
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_12_answer_304_is_named_not_the_committed_record
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_12_answer_305_is_named_signature_fails
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_12_answer_306_is_named_not_from_the_first_block
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_12_answer_307_is_named_lapsed
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_12_answer_308_is_named_too_new_to_remove
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_12_answer_309_is_named_missing
    And prism-code check has Lean's kernel prove Kappa.Standing.KST_12_answer_310_is_named_last_member
    Then prism-code build replays the hub vectors
