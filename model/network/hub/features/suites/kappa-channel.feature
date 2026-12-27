Feature: kappa-channel

  The rules the site's storage reader asks (hosts/web/kappa-rules builds them into kappa-storage.holo). The facts are
  found by the host and handed in; the model decides. Left out: whether the facts handed in are true.

  @KSR-21 @build
  Scenario: A promotion moves the checkpoint only when held, signed, trusted, newer and descending
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Channel.KSR_21_a_promotion_moves_the_checkpoint_only_when_held_signed_trusted_newer_and_descending_and_two_at_one_seq_conflict
    And prism-code check has Lean's kernel prove Kappa.Channel.KSR_21_the_js_mirror_gives_the_same_decision_in_every_case
    And prism-code check has Lean's kernel prove Kappa.Channel.KSR_21_an_untrusted_key_never_moves_it
    And prism-code check has Lean's kernel prove Kappa.Channel.KSR_21_bytes_that_are_not_their_kappa_never_move_it
    And prism-code check has Lean's kernel prove Kappa.Channel.KSR_21_a_bad_signature_never_moves_it
    And prism-code check has Lean's kernel prove Kappa.Channel.KSR_21_with_no_checkpoint_a_history_that_does_not_reach_its_first_promotion_is_a_conflict
    Then prism-code build replays the hub vectors

  @KSR-22 @build
  Scenario: A signer set is enough only with enough valid signatures
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Channel.KSR_22_a_signer_set_that_needs_no_signature_is_never_enough
    And prism-code check has Lean's kernel prove Kappa.Channel.KSR_22_fewer_valid_signatures_than_needed_are_never_enough_and_enough_are
    Then prism-code build replays the hub vectors

  @KSR-23 @build
  Scenario: When a device looks for a newer release, and when the loader reloads
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Channel.KSR_23_a_device_that_has_opened_nothing_always_looks
    And prism-code check has Lean's kernel prove Kappa.Channel.KSR_23_a_newer_release_is_looked_for_only_after_the_interval_has_passed
    And prism-code check has Lean's kernel prove Kappa.Channel.KSR_23_a_loader_page_reloads_once_and_not_again_within_ten_seconds
    Then prism-code build replays the hub vectors

  @KSR-24 @build
  Scenario: What the worker serves from the site
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Channel.KSR_24_a_request_that_is_not_the_sites_or_is_for_the_loaders_own_files_is_passed_on
    And prism-code check has Lean's kernel prove Kappa.Channel.KSR_24_a_request_is_answered_from_the_site_only_when_every_fact_is_told
    And prism-code check has Lean's kernel prove Kappa.Channel.KSR_24_nothing_is_served_from_a_site_that_did_not_open
    And prism-code check has Lean's kernel prove Kappa.Channel.KSR_24_the_first_file_found_in_the_order_tried_is_served
    And prism-code check has Lean's kernel prove Kappa.Channel.KSR_24_a_read_that_failed_never_shows_as_a_missing_page
    And prism-code check has Lean's kernel prove Kappa.Channel.KSR_24_a_page_not_in_the_site_gets_the_sites_own_missing_page_or_a_plain_one
    And prism-code check has Lean's kernel prove Kappa.Channel.KSR_24_a_look_that_fails_keeps_the_site_opened_before
    Then prism-code build replays the hub vectors

  @KN-53 @build
  Scenario: A saved thing that cannot be read is failed now, damaged and kept aside, or not supported here
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Unreadable.KN_53_with_no_aside_written_nothing_starts_afresh
    And prism-code check has Lean's kernel prove Kappa.Unreadable.KN_53_with_its_aside_not_read_back_nothing_starts_afresh
    And prism-code check has Lean's kernel prove Kappa.Unreadable.KN_53_an_unknown_code_is_failed_now_and_never_starts_afresh
    And prism-code check has Lean's kernel prove Kappa.Unreadable.KN_53_damaged_is_kept_aside_and_never_answered_as_failed_now_or_as_another_place
    And prism-code check has Lean's kernel prove Kappa.Unreadable.KN_53_a_kind_of_storage_used_before_is_never_passed_over
    And prism-code check has Lean's kernel prove Kappa.Unreadable.KN_53_not_supported_never_starts_afresh_here
    Then prism-code build replays the hub vectors
