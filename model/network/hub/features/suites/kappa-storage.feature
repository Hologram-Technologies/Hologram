Feature: kappa-storage

  The rules the site's storage reader asks (hosts/web/kappa-rules builds them into kappa-storage.holo). The facts are
  found by the host and handed in; the model decides. Left out: whether the facts handed in are true.

  @KSR-01 @build
  Scenario: A head is signed only once enough stores hold every block
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Storage.KSR_01_a_head_is_never_signed_when_no_store_holds_every_block
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_01_a_head_is_never_signed_with_fewer_holders_than_needed
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_01_a_head_may_be_signed_once_enough_stores_hold_every_block
    Then prism-code build replays the hub vectors

  @KSR-02 @build
  Scenario: A source is asked only when the person's lists allow it
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Storage.KSR_02_an_ignored_source_is_never_asked
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_02_with_an_only_list_a_source_outside_it_is_never_asked
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_02_with_no_lists_every_source_is_asked
    Then prism-code build replays the hub vectors

  @KSR-03 @build
  Scenario: Sources are asked in the person's order, then the fixed order: the device first, billed stores last
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Storage.KSR_03_a_picked_source_stands_where_the_person_put_it
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_03_the_fixed_order_asks_the_device_first_and_billed_stores_last
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_03_a_network_with_its_own_names_is_asked_after_ipfs_and_before_a_billed_store
    Then prism-code build replays the hub vectors

  @KSR-04 @build
  Scenario: A pin is kept only when it is named ours and was uploaded
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Storage.KSR_04_a_pin_the_store_names_otherwise_is_never_kept
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_04_nothing_is_kept_that_was_not_uploaded
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_04_a_pin_named_as_ours_is_kept
    Then prism-code build replays the hub vectors

  @KSR-05 @build
  Scenario: A block is given only when its bytes are its name, it is in the table and its length is as tabled
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Storage.KSR_05_no_table_makes_other_bytes_right
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_05_a_range_of_the_wrong_length_is_a_miss
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_05_a_block_missing_from_the_table_is_a_miss
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_05_a_found_block_of_the_right_bytes_is_given
    Then prism-code build replays the hub vectors

  @KSR-06 @build
  Scenario: A store holds an object only when it takes writes, every block was placed and none failed
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Storage.KSR_06_a_store_that_takes_no_writes_holds_nothing
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_06_one_failed_block_means_the_store_does_not_hold_the_object
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_06_every_block_placed_and_none_failed_means_it_holds_the_object
    Then prism-code build replays the hub vectors

  @KSR-07 @build
  Scenario: A price is shown only with its small print and date, and an unconfirmed one only when marked
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Storage.KSR_07_a_price_is_never_shown_without_its_small_print
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_07_a_price_is_never_shown_without_its_date
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_07_an_unconfirmed_price_is_shown_only_when_marked
    Then prism-code build replays the hub vectors

  @KSR-08 @build
  Scenario: A head is admitted only when its owner signed it, it follows and its counts are true
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Storage.KSR_08_a_head_signed_by_another_person_is_never_admitted
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_08_a_head_of_another_action_is_never_admitted
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_08_a_payload_that_is_not_the_head_is_never_admitted
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_08_a_head_prism_id_refuses_is_never_admitted
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_08_a_head_that_does_not_follow_is_never_admitted
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_08_a_head_for_a_version_nobody_holds_is_never_admitted
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_08_a_head_with_untrue_counts_is_never_admitted
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_08_a_true_following_head_by_its_owner_is_admitted
    Then prism-code build replays the hub vectors

  @KSR-09 @build
  Scenario: A store counts as working only when it wrote, read back and knew what it lacks
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Storage.KSR_09_a_store_is_not_shown_as_working_before_it_wrote
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_09_a_store_that_returns_other_bytes_is_not_proved
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_09_a_store_that_answers_for_what_it_never_got_is_not_proved
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_09_a_store_that_wrote_read_back_and_knew_what_it_lacks_is_proved
    Then prism-code build replays the hub vectors

  @KSR-10 @build
  Scenario: A private bucket leaves only sealed, and its key only sealed for the person's own devices
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Storage.KSR_10_nothing_of_a_private_bucket_leaves_the_device_unsealed
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_10_a_public_bucket_leaves_as_it_is
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_10_a_bucket_key_never_leaves_unless_sealed_for_the_persons_own_devices
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_10_a_sealed_file_with_its_key_sealed_may_leave
    Then prism-code build replays the hub vectors

  @KSR-11 @build
  Scenario: A sealed segment is given only when its seal opens in its own place with the key
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Storage.KSR_11_bytes_whose_seal_does_not_open_are_never_given
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_11_a_segment_of_another_file_or_place_is_never_given
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_11_nothing_is_given_without_the_bucket_key
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_11_a_segment_that_opens_in_its_own_place_with_the_key_is_given
    Then prism-code build replays the hub vectors

  @KSR-12 @build
  Scenario: Blocks a first reply needs are fetched first, and a file it does not need is never fetched
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Storage.KSR_12_a_block_a_first_reply_needs_is_fetched_before_any_weight_block
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_12_weights_are_fetched_from_the_front_of_the_file
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_12_a_file_a_reply_does_not_need_is_never_fetched
    Then prism-code build replays the hub vectors

  @KSR-13 @build
  Scenario: A copy is complete only when it holds every planned block of a plan that is not empty
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Storage.KSR_13_a_copy_with_a_block_missing_is_not_complete
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_13_an_empty_plan_is_never_complete
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_13_a_copy_holding_every_planned_block_is_complete
    Then prism-code build replays the hub vectors

  @KSR-14 @build
  Scenario: Free providers are offered before paid ones, then a decentralized network before a company
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Storage.KSR_14_a_free_provider_is_offered_before_a_paid_one_whatever_its_network
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_14_a_paid_decentralized_provider_is_not_offered_before_a_free_company
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_14_among_equally_free_providers_a_decentralized_network_comes_first
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_14_offered_order_never_puts_a_row_before_itself
    Then prism-code build replays the hub vectors

  @KSR-15 @build
  Scenario: A vault is published only with files, the person's approval and enough holders, in two steps
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Storage.KSR_15_a_vault_is_its_first_publish_with_no_separate_create_step
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_15_nothing_is_published_without_the_person_approving
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_15_nothing_is_published_without_files
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_15_nothing_is_published_until_enough_holders_keep_every_block
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_15_publishing_takes_two_steps_with_no_login_form_or_install
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_15_each_extra_gate_adds_a_step
    Then prism-code build replays the hub vectors

  @KSR-16 @build
  Scenario: Why a head is not signed is named in an order the person can act on
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Storage.KSR_16_enough_holders_sign_whatever_else_refused
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_16_a_store_asking_to_be_paid_is_reported_first
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_16_terms_are_reported_when_agreement_would_have_been_enough
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_16_otherwise_too_few_stores_held_it
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_16_no_need_of_zero_ever_signs
    Then prism-code build replays the hub vectors

  @KSR-17 @build
  Scenario: A signed head is taken only when every fact holds, and the first that fails is named
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Storage.KSR_17_a_link_with_every_fact_true_is_taken
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_17_a_malformed_head_is_named_before_anything_else
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_17_another_persons_bucket_is_named_before_the_log_or_signature
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_17_a_log_that_drops_records_is_refused_even_with_a_good_signature
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_17_a_head_that_does_not_follow_is_refused
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_17_untrue_counts_are_the_last_refusal
    Then prism-code build replays the hub vectors

  @KSR-18 @build
  Scenario: Which head of a vault counts
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Storage.KSR_18_no_live_chain_means_no_current_head
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_18_one_newest_end_is_current
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_18_two_ends_at_the_newest_seq_are_a_fork
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_18_the_later_head_wins_and_never_its_equal
    Then prism-code build replays the hub vectors

  @KSR-19 @build
  Scenario: A pointer is taken only when well formed and signed, and kept only from a trusted key at a higher seq
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Storage.KSR_19_a_pointer_whose_signature_fails_is_never_taken
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_19_a_well_formed_signed_pointer_is_taken
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_19_an_untrusted_key_is_never_kept_whatever_its_seq
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_19_only_a_higher_seq_replaces_the_kept_pointer
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_19_the_first_trusted_pointer_is_kept
    Then prism-code build replays the hub vectors

  @KSR-20 @build
  Scenario: Sizes pad to their class
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Storage.KSR_20_sizes_pad_to_their_class
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_20_a_padded_size_is_its_own_class
    And prism-code check has Lean's kernel prove Kappa.Storage.KSR_20_class_edges_pad_as_stated
    Then prism-code build replays the hub vectors

  @KSR-25 @build
  Scenario: Bytes already held add no copy
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.BothHashes.KSR_25_bytes_already_held_add_no_copy
    And prism-code check has Lean's kernel prove Kappa.BothHashes.KSR_25_new_bytes_add_one_copy
    Then prism-code build replays the hub vectors

  @KSR-26 @build
  Scenario: A sha256 digest is recorded only as computed from the same bytes, and points to their κ
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.BothHashes.KSR_26_a_computed_sha256_digest_points_to_its_kappa
    And prism-code check has Lean's kernel prove Kappa.BothHashes.KSR_26_a_sha256_digest_not_computed_here_is_not_recorded
    Then prism-code build replays the hub vectors

  @KSR-27 @build
  Scenario: A sha256 digest finds bytes only while their κ is held
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.BothHashes.KSR_27_a_sha256_digest_finds_held_bytes
    And prism-code check has Lean's kernel prove Kappa.BothHashes.KSR_27_a_sha256_digest_of_released_bytes_finds_nothing
    Then prism-code build replays the hub vectors

  @KSR-28 @build
  Scenario: A sha256 digest is never a child of a Node
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.BothHashes.KSR_28_a_kappa_is_a_child
    And prism-code check has Lean's kernel prove Kappa.BothHashes.KSR_28_a_sha256_digest_is_never_a_child
    Then prism-code build replays the hub vectors
