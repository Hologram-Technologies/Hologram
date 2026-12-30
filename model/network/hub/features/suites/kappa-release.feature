Feature: kappa-release

  When a release, or a step back to an earlier one, may be published. Whether the signatures hold, the files have their
  addresses, the history follows and the tests passed is found by the host and handed in; the model decides. Left out:
  whether those facts are true, how it is shown that an older release can read newer data, and a page still open on the
  newer release. Asked once for each step. Signatures count by the keys the step before names, never by
  those the new release names. Tested means the Node tests, the three browsers and the hub's proofs green on exactly
  the commit released. The same module says when a device takes a release: only the file list the signed step names,
  with every file matching. A fact that is missing has a value that refuses. It also says what a
  device opens when the release asked for is refused, and when its files are measured. Left out: that the other
  release was measured whole, and that a failed read is noticed. Nothing asks these rules yet.

  @RLS-01 @build
  Scenario: Only a release or a step back is published
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Release.RLS_01_only_a_release_or_a_step_back_is_published
    Then prism-code build replays the hub vectors

  @RLS-02 @build
  Scenario: Nothing is published unless every file is held under its own address
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Release.RLS_02_nothing_is_published_unless_every_file_is_held_under_its_own_address
    Then prism-code build replays the hub vectors

  @RLS-03 @build
  Scenario: Nothing is published that does not follow from the signed history
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Release.RLS_03_nothing_is_published_outside_the_signed_history
    Then prism-code build replays the hub vectors

  @RLS-04 @build
  Scenario: Once something is published the release number always rises, also for a step back
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Release.RLS_04_the_number_always_rises_also_for_a_step_back
    Then prism-code build replays the hub vectors

  @RLS-05 @build
  Scenario: Nothing is published without enough signatures, and a key set that needs none publishes nothing
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Release.RLS_05_nothing_is_published_without_enough_signatures
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_05_a_key_set_that_needs_no_signature_publishes_nothing
    Then prism-code build replays the hub vectors

  @RLS-06 @build
  Scenario: A withdrawn release is never published
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Release.RLS_06_a_withdrawn_release_is_never_published
    Then prism-code build replays the hub vectors

  @RLS-07 @build
  Scenario: A new release is published only when its tests passed
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Release.RLS_07_a_new_release_is_published_only_when_its_tests_passed
    Then prism-code build replays the hub vectors

  @RLS-08 @build
  Scenario: A step back names only a release that was published before
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Release.RLS_08_a_step_back_names_only_what_was_published_before
    Then prism-code build replays the hub vectors

  @RLS-09 @build
  Scenario: The answer is always publish, already current, or a refusal with a name
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Release.RLS_09_the_answer_is_publish_or_a_named_refusal
    Then prism-code build replays the hub vectors

  @RLS-10 @build
  Scenario: One example each: a tested and signed release and a step back are published; a step back with too few signatures, played again, never published, withdrawn or unable to read newer data is refused, and so is a release that leaves out a withdrawn one
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Release.RLS_10_a_tested_release_signed_by_two_of_two_is_published
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_10_a_step_back_to_a_published_release_is_published
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_10_a_step_back_with_one_of_two_signatures_is_refused
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_10_the_old_signed_step_played_again_is_refused
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_10_a_step_back_to_a_release_never_published_is_refused
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_10_a_step_back_to_a_withdrawn_release_is_refused
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_10_a_step_back_that_cannot_read_newer_data_is_refused
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_10_a_release_that_leaves_out_a_withdrawn_one_is_refused
    Then prism-code build replays the hub vectors

  @RLS-11 @build
  Scenario: Each refusal has its own name
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Release.RLS_11_refusal_161_is_named_kind
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_11_refusal_162_is_named_files
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_11_refusal_163_is_named_history
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_11_refusal_164_is_named_not_newer
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_11_refusal_165_is_named_unsigned
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_11_refusal_166_is_named_withdrawn
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_11_refusal_167_is_named_untested
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_11_refusal_168_is_named_never_published
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_11_refusal_169_is_named_data
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_11_refusal_170_is_named_withdrawn_dropped
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_11_refusal_261_is_named_state_unknown
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_11_refusal_262_is_named_not_the_signed_build
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_11_refusal_263_is_named_conflict
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_11_refusal_264_is_named_not_first
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_11_refusal_265_is_named_skips
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_11_refusal_266_is_named_promotion_missing
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_11_refusal_267_is_named_untrusted
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_11_refusal_268_is_named_step_unknown
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_11_refusal_269_is_named_list_not_promoted
    Then prism-code build replays the hub vectors

  @RLS-12 @build
  Scenario: A step back is published only when the older release can read what the newer one saved
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Release.RLS_12_a_step_back_is_published_only_when_it_can_read_what_the_newer_release_saved
    Then prism-code build replays the hub vectors

  @RLS-13 @build
  Scenario: A release once withdrawn stays on the list of withdrawn releases
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Release.RLS_13_a_release_once_withdrawn_stays_on_the_list
    Then prism-code build replays the hub vectors

  @RLS-14 @build
  Scenario: When nothing is published yet, only the first number is published
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Release.RLS_14_the_first_release_carries_the_first_number
    Then prism-code build replays the hub vectors

  @RLS-15 @build
  Scenario: The same release asked again is answered as already current, whatever else holds, and is never published again
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Release.RLS_15_the_same_release_is_never_published_again
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_15_already_current_is_answered_only_for_the_release_that_is_live
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_15_the_live_release_asked_again_is_already_current_whatever_else_holds
    Then prism-code build replays the hub vectors

  @RLS-16 @build
  Scenario: Nothing is published unless what is built is what was signed
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Release.RLS_16_nothing_is_published_unless_what_is_built_is_what_was_signed
    Then prism-code build replays the hub vectors

  @RLS-17 @build
  Scenario: Nothing is published unless its number is carried by one release only
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Release.RLS_17_nothing_is_published_while_two_releases_carry_one_number
    Then prism-code build replays the hub vectors

  @RLS-18 @build
  Scenario: Releases are published one step at a time: the number is exactly one above the one before
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Release.RLS_18_the_number_is_exactly_one_above_the_one_before
    Then prism-code build replays the hub vectors

  @RLS-19 @build
  Scenario: A fact nobody handed in, read as 0, never publishes
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Release.RLS_19_a_fact_nobody_handed_in_never_publishes
    Then prism-code build replays the hub vectors

  @RLS-20 @build
  Scenario: One example each: a first release with number 0 is published; a first release with another number, a release built from something else, a number carried by two releases, a skipped number and a missing state are refused; the live release asked again is already current
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Release.RLS_20_a_first_release_with_number_0_is_published
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_20_a_first_release_with_number_1_is_refused
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_20_a_release_built_from_something_else_is_refused
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_20_a_number_carried_by_two_releases_is_refused
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_20_a_skipped_number_is_refused
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_20_a_missing_state_is_refused
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_20_the_live_release_asked_again_is_already_current
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_20_a_step_back_before_anything_is_published_is_refused
    Then prism-code build replays the hub vectors

  @RLS-21 @build
  Scenario: A device takes a release only on a signed step that moved, and keeps the one it holds only on a step that is already current
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Release.RLS_21_a_release_is_taken_only_on_a_step_that_moved
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_21_the_held_release_is_kept_only_on_a_step_already_current
    Then prism-code build replays the hub vectors

  @RLS-22 @build
  Scenario: A device takes or keeps nothing unless the file list is the one the signed step names, and never a list without an address
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Release.RLS_22_nothing_is_taken_or_kept_unless_the_list_is_the_one_the_signed_step_names
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_22_a_list_without_an_address_is_never_taken_or_kept
    Then prism-code build replays the hub vectors

  @RLS-23 @build
  Scenario: A device takes or keeps nothing unless every file matches the list
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Release.RLS_23_nothing_is_taken_or_kept_unless_every_file_matches_the_list
    Then prism-code build replays the hub vectors

  @RLS-24 @build
  Scenario: An older step, two successors, an untrusted key, a missing step and an unsigned step are each refused by their own name, whatever else holds
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Release.RLS_24_each_failed_step_is_refused_by_its_own_name_whatever_else_holds
    Then prism-code build replays the hub vectors

  @RLS-25 @build
  Scenario: A step answer nobody handed in, read as 0, and one nobody knows are refused on every input
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Release.RLS_25_a_step_answer_nobody_handed_in_or_knows_is_refused
    Then prism-code build replays the hub vectors

  @RLS-26 @build
  Scenario: The device's answer is always take, keep, or a refusal with a name
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Release.RLS_26_the_answer_is_take_keep_or_a_named_refusal
    Then prism-code build replays the hub vectors

  @RLS-27 @build
  Scenario: Whenever a device takes or keeps and the publish rule publishes, the list is the one the signed step names, every file is held and matches, the build is the signed one, one release carries the number and the signatures suffice
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Release.RLS_27_what_a_device_takes_is_what_the_publish_rule_published
    Then prism-code build replays the hub vectors

  @RLS-28 @build
  Scenario: One example each: a moved step with the named list and every file is taken, and the same release asked again is kept; a list the step does not name, a list without an address, a changed file, an older step, two successors, an untrusted key, a missing step, an unsigned step and a missing step answer are refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Release.RLS_28_a_moved_step_with_the_named_list_and_every_file_is_taken
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_28_the_same_release_asked_again_is_kept
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_28_a_list_the_signed_step_does_not_name_is_refused
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_28_a_list_without_an_address_is_refused
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_28_a_changed_file_under_the_current_release_is_refused
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_28_an_older_step_is_refused
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_28_two_successors_are_refused
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_28_an_untrusted_key_is_refused
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_28_a_missing_step_is_refused
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_28_an_unsigned_step_is_refused
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_28_a_missing_step_answer_is_refused
    Then prism-code build replays the hub vectors

  @RLS-29 @build
  Scenario: A device opens a release newly only when the take rule says take, and goes on with the one it holds only when the take rule says keep; either way the list is the one the signed step names and every file matches
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Release.RLS_29_a_release_is_opened_newly_only_when_it_is_taken
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_29_the_held_release_goes_on_only_when_it_is_kept
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_29_what_opens_as_taken_or_kept_is_the_named_list_with_every_file
    Then prism-code build replays the hub vectors

  @RLS-30 @build
  Scenario: When the release asked for is refused, a device opens another release it holds whole, and nothing when it holds none; a missing fact about the other release opens nothing
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Release.RLS_30_another_release_opens_only_when_the_one_asked_is_refused_and_another_is_held_whole
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_30_nothing_opens_only_when_the_one_asked_is_refused_and_no_other_is_held_whole
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_30_a_missing_fact_about_the_other_release_never_opens_it
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_30_the_answer_is_take_keep_another_or_nothing
    Then prism-code build replays the hub vectors

  @RLS-31 @build
  Scenario: Files are believed whole without measuring only for the release already current, when its note and its blocks are kept in one store and no read has failed since; in every other case, and when a fact is missing, they are measured
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Release.RLS_31_the_note_is_believed_only_for_the_current_release_in_one_store_with_no_failed_read
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_31_a_release_not_yet_current_is_always_measured
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_31_a_missing_fact_means_measure
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_31_the_answer_is_measure_or_believe
    Then prism-code build replays the hub vectors

  @RLS-32 @build
  Scenario: One example each: a new whole release opens as taken and the current one as kept; a new release with a file missing leaves the other whole one open, or nothing when there is none; a current release with a changed file is not opened as kept; after a failed read, and with note and blocks in two stores, the files are measured
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Release.RLS_32_a_new_whole_release_opens_as_taken
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_32_the_current_whole_release_opens_as_kept
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_32_a_new_release_with_a_file_missing_leaves_the_other_open
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_32_a_new_release_with_a_file_missing_and_no_other_opens_nothing
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_32_a_current_release_with_a_changed_file_is_not_kept
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_32_an_unsigned_step_with_no_other_release_opens_nothing
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_32_the_current_release_in_one_store_with_no_failed_read_is_believed
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_32_after_a_failed_read_the_files_are_measured
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_32_with_note_and_blocks_in_two_stores_the_files_are_measured
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_32_a_new_release_is_measured
    Then prism-code build replays the hub vectors

  @KN-44 @build
  Scenario: A kept checkpoint is used only when its bytes are its name; otherwise it counts as absent, and no version older than the last whole one opens
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Release.KN_44_a_checkpoint_whose_bytes_are_its_name_is_used
    And prism-code check has Lean's kernel prove Kappa.Release.KN_44_a_checkpoint_whose_bytes_differ_counts_as_absent
    And prism-code check has Lean's kernel prove Kappa.Release.KN_44_a_checkpoint_not_named_counts_as_absent
    And prism-code check has Lean's kernel prove Kappa.Release.KN_44_differs_and_a_newer_version_is_found_it_is_taken
    And prism-code check has Lean's kernel prove Kappa.Release.KN_44_differs_and_only_an_older_one_is_found_the_kept_version_opens
    And prism-code check has Lean's kernel prove Kappa.Release.KN_44_the_older_one_is_refused_as_not_newer
    And prism-code check has Lean's kernel prove Kappa.Release.KN_44_differs_and_nothing_is_kept_as_a_new_device
    And prism-code check has Lean's kernel prove Kappa.Release.KN_44_a_damaged_whole_record_counts_as_none
    Then prism-code build replays the hub vectors

  @KN-45 @build
  Scenario: No single key changes which Hologram version is current; a head needs M distinct trusted signatures of the policy in force
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Current.KN_45_an_accepted_head_names_a_chain
    And prism-code check has Lean's kernel prove Kappa.Current.KN_45_an_accepted_head_has_a_higher_sequence
    And prism-code check has Lean's kernel prove Kappa.Current.KN_45_an_accepted_head_has_at_least_m_distinct_trusted_keys
    And prism-code check has Lean's kernel prove Kappa.Current.KN_45_an_accepted_head_has_m_at_least_one
    And prism-code check has Lean's kernel prove Kappa.Current.KN_45_an_accepted_head_has_m_at_most_n
    And prism-code check has Lean's kernel prove Kappa.Current.KN_45_m_zero_is_never_accepted
    And prism-code check has Lean's kernel prove Kappa.Current.KN_45_m_above_n_is_never_accepted
    And prism-code check has Lean's kernel prove Kappa.Current.KN_45_one_key_never_accepts_when_m_is_at_least_two
    And prism-code check has Lean's kernel prove Kappa.Current.KN_45_a_policy_change_without_the_old_policy_is_never_accepted
    And prism-code check has Lean's kernel prove Kappa.Current.KN_45_a_rollback_that_names_no_earlier_version_is_never_accepted
    And prism-code check has Lean's kernel prove Kappa.Current.KN_45_a_kept_head_at_the_maximum_sequence_is_never_replaced
    And prism-code check has Lean's kernel prove Kappa.Current.KN_45_a_sequence_past_the_maximum_is_never_accepted
    And prism-code check has Lean's kernel prove Kappa.Current.KN_45_a_count_above_n_is_never_accepted
    And prism-code check has Lean's kernel prove Kappa.Current.KN_45_a_duplicate_signature_counts_once
    And prism-code check has Lean's kernel prove Kappa.Current.KN_45_an_unknown_key_counts_as_none
    And prism-code check has Lean's kernel prove Kappa.Current.KN_45_a_revoked_key_counts_as_none
    And prism-code check has Lean's kernel prove Kappa.Current.KN_45_two_distinct_trusted_keys_count_as_two
    And prism-code check has Lean's kernel prove Kappa.Current.KN_45_two_of_three_at_a_higher_sequence_is_accepted
    And prism-code check has Lean's kernel prove Kappa.Current.KN_45_one_of_three_is_refused_as_under_signed
    And prism-code check has Lean's kernel prove Kappa.Current.KN_45_m_zero_is_refused_as_policy_needs_none
    And prism-code check has Lean's kernel prove Kappa.Current.KN_45_m_above_n_is_refused_as_policy_m_above_n
    And prism-code check has Lean's kernel prove Kappa.Current.KN_45_a_kept_head_at_sequence_4096_is_refused_as_seq_at_maximum
    And prism-code check has Lean's kernel prove Kappa.Current.KN_45_a_replay_at_the_same_sequence_is_refused_as_not_higher
    And prism-code check has Lean's kernel prove Kappa.Current.KN_45_a_rollback_at_a_higher_sequence_naming_an_earlier_version_is_accepted
    And prism-code check has Lean's kernel prove Kappa.Current.KN_45_a_policy_change_approved_under_the_old_policy_is_accepted
    And prism-code check has Lean's kernel prove Kappa.Current.KN_45_a_head_that_names_no_chain_is_refused
    And prism-code check has Lean's kernel prove Kappa.Current.KN_45_reuse_quorum_needs_at_least_one
    And prism-code check has Lean's kernel prove Kappa.Current.KN_45_reuse_pointer_kept_only_when_trusted_and_higher
    Then prism-code build replays the hub vectors
