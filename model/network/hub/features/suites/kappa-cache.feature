Feature: kappa-cache

  The rules of a public cache of public results: who may publish, what may be published, which entries are admitted
  and what a conflict does. Rules only: no cache is served and nothing is published by them. Signatures, the roster
  and what is public are the host's to find out and are facts here.

  @SPC-17 @build
  Scenario: Publishing to a public cache is off until the person's one recorded yes, counted as SPC-01 counts a yes
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Cache.SPC_17_nothing_is_published_without_the_persons_counted_yes
    And prism-code check has Lean's kernel prove Kappa.Cache.SPC_17_a_missing_yes_publishes_nothing
    And prism-code check has Lean's kernel prove Kappa.Cache.SPC_17_a_record_without_the_yes_publishes_nothing
    And prism-code check has Lean's kernel prove Kappa.Cache.SPC_17_the_yes_counts_only_as_kappa_space_counts_it
    And prism-code check has Lean's kernel prove Kappa.Cache.SPC_17_a_counted_yes_lets_a_public_result_be_published
    Then prism-code build replays the hub vectors

  @SPC-18 @build
  Scenario: Only a Step whose rule and inputs are all public is published
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Cache.SPC_18_only_a_public_step_is_published
    And prism-code check has Lean's kernel prove Kappa.Cache.SPC_18_a_private_rule_makes_the_step_private
    And prism-code check has Lean's kernel prove Kappa.Cache.SPC_18_a_private_input_makes_the_step_private
    And prism-code check has Lean's kernel prove Kappa.Cache.SPC_18_an_input_not_known_to_be_public_makes_the_step_private
    And prism-code check has Lean's kernel prove Kappa.Cache.SPC_18_a_public_rule_over_public_inputs_is_public
    And prism-code check has Lean's kernel prove Kappa.Cache.SPC_18_a_step_with_a_private_input_is_never_published
    And prism-code check has Lean's kernel prove Kappa.Cache.SPC_18_a_grant_never_makes_a_step_public
    Then prism-code build replays the hub vectors

  @SPC-19 @build
  Scenario: An entry is published by the cache's signer, never by the person's own key
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Cache.SPC_19_an_entry_is_published_only_by_the_caches_signer
    And prism-code check has Lean's kernel prove Kappa.Cache.SPC_19_the_persons_own_key_never_publishes_an_entry
    And prism-code check has Lean's kernel prove Kappa.Cache.SPC_19_an_unknown_signer_publishes_nothing
    And prism-code check has Lean's kernel prove Kappa.Cache.SPC_19_the_caches_signer_publishes_a_public_entry
    Then prism-code build replays the hub vectors

  @SPC-20 @build
  Scenario: An entry is admitted only with three signers, two implementation families and two hosts
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Cache.SPC_20_fewer_than_three_signers_admit_nothing
    And prism-code check has Lean's kernel prove Kappa.Cache.SPC_20_one_implementation_family_admits_nothing
    And prism-code check has Lean's kernel prove Kappa.Cache.SPC_20_one_host_admits_nothing
    And prism-code check has Lean's kernel prove Kappa.Cache.SPC_20_three_signers_two_families_and_two_hosts_admit
    And prism-code check has Lean's kernel prove Kappa.Cache.SPC_20_one_signer_twice_counts_once
    And prism-code check has Lean's kernel prove Kappa.Cache.SPC_20_an_attestation_of_another_claim_does_not_count
    And prism-code check has Lean's kernel prove Kappa.Cache.SPC_20_an_attestation_whose_signature_was_not_checked_does_not_count
    And prism-code check has Lean's kernel prove Kappa.Cache.SPC_20_a_signer_off_the_roster_does_not_count
    And prism-code check has Lean's kernel prove Kappa.Cache.SPC_20_a_signer_that_does_not_stand_does_not_count
    And prism-code check has Lean's kernel prove Kappa.Cache.SPC_20_a_struck_signer_does_not_count
    Then prism-code build replays the hub vectors

  @SPC-21 @build
  Scenario: An entry that is not admitted is only a hint
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Cache.SPC_21_an_admitted_entry_is_translated_and_any_other_is_only_a_hint
    And prism-code check has Lean's kernel prove Kappa.Cache.SPC_21_an_admitted_entry_is_translated
    And prism-code check has Lean's kernel prove Kappa.Cache.SPC_21_an_entry_never_admitted_is_never_kept
    And prism-code check has Lean's kernel prove Kappa.Cache.SPC_21_two_signers_entry_is_a_hint
    Then prism-code build replays the hub vectors

  @SPC-22 @build
  Scenario: Two results under one key by one signer strike that signer, once both signatures are checked
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Cache.SPC_22_two_results_under_one_key_strike_their_signer
    And prism-code check has Lean's kernel prove Kappa.Cache.SPC_22_nobody_is_struck_without_both_signatures_checked
    And prism-code check has Lean's kernel prove Kappa.Cache.SPC_22_two_signers_who_differ_strike_nobody_by_that_alone
    And prism-code check has Lean's kernel prove Kappa.Cache.SPC_22_one_result_said_twice_strikes_nobody
    And prism-code check has Lean's kernel prove Kappa.Cache.SPC_22_a_conflict_alone_unadmits_only_with_two_families_and_two_signers
    And prism-code check has Lean's kernel prove Kappa.Cache.SPC_22_a_conflicting_result_with_two_families_and_two_signers_unadmits
    And prism-code check has Lean's kernel prove Kappa.Cache.SPC_22_a_conflicting_result_with_one_signer_does_not_unadmit
    And prism-code check has Lean's kernel prove Kappa.Cache.SPC_22_a_strike_that_leaves_two_standing_signers_unadmits
    And prism-code check has Lean's kernel prove Kappa.Cache.SPC_22_a_strike_that_leaves_three_standing_signers_does_not_unadmit
    And prism-code check has Lean's kernel prove Kappa.Cache.SPC_22_a_signer_that_no_longer_stands_leaves_the_entry_unadmitted
    Then prism-code build replays the hub vectors

  @SPC-23 @build
  Scenario: Once publishing is withdrawn nothing new is published, and in a union of two tapes the withdrawal wins
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Cache.SPC_23_once_withdrawn_nothing_new_is_published
    And prism-code check has Lean's kernel prove Kappa.Cache.SPC_23_in_a_union_of_two_tapes_the_withdrawal_wins
    And prism-code check has Lean's kernel prove Kappa.Cache.SPC_23_withdrawing_recalls_nothing_already_published
    Then prism-code build replays the hub vectors
