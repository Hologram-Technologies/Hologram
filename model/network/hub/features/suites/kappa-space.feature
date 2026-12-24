Feature: kappa-space

  Who may say yes, and the right a yes gives. A yes comes from the person the agent acts for, as Session found out
  who asks; an agent holds at most what that person lent it, until an end. Which key signed, and whether Hologram's
  own page saw the click or the sentence, are the door's to find out and are facts here.

  @SPC-01 @build
  Scenario: A yes counts only from the person the agent acts for: never from an agent's key, never from the agent's own PrismID, never from another person, and never when no person is known
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Space.SPC_01_a_yes_counts_only_from_a_person, Kappa.Space.SPC_01_a_yes_counts_only_from_the_person_the_agent_acts_for, Kappa.Space.SPC_01_an_agents_key_never_says_yes, Kappa.Space.SPC_01_the_agents_own_prismid_never_says_yes, Kappa.Space.SPC_01_with_no_person_known_no_yes_counts
    Then prism-code build replays the hub vectors

  @SPC-02 @build
  Scenario: A yes always counts or is refused with its reason, with one example each
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Space.SPC_02_a_yes_counts_or_is_refused_with_its_reason, Kappa.Space.SPC_02_the_persons_own_click_is_a_yes, Kappa.Space.SPC_02_an_agents_answer_is_refused, Kappa.Space.SPC_02_another_persons_click_is_refused, Kappa.Space.SPC_02_outside_text_is_refused
    Then prism-code build replays the hub vectors

  @SPC-03 @build
  Scenario: An agent holds at most what its person holds and at most what it was lent, and nothing after the end or when no end is known
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Space.SPC_03_an_agent_never_holds_more_than_its_person, Kappa.Space.SPC_03_an_agent_never_holds_more_than_it_was_lent, Kappa.Space.SPC_03_an_agent_holds_nothing_after_the_end, Kappa.Space.SPC_03_an_agent_holds_nothing_when_no_end_is_known, Kappa.Space.SPC_03_a_person_who_may_write_lends_reading_until_the_end
    Then prism-code build replays the hub vectors

  @SPC-04 @build
  Scenario: A placement policy is one of four presets: This device, keeping to this device and asking nobody; Private cloud, the person's own devices plus public updates; Public cloud, the provider the person named plus this device plus public updates; Hybrid cloud, own devices plus the named provider plus public updates. A public holder only ever gets public release bytes, a provider is reached only when named, and an unknown preset or place never permits
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Space.SPC_04_this_device_keeps_to_this_device, Kappa.Space.SPC_04_private_cloud_never_reaches_a_provider, Kappa.Space.SPC_04_public_cloud_never_reaches_the_persons_other_devices, Kappa.Space.SPC_04_a_public_holder_only_ever_gets_public_release_bytes, Kappa.Space.SPC_04_a_provider_is_reached_only_when_named, Kappa.Space.SPC_04_every_preset_allows_this_device, Kappa.Space.SPC_04_an_unknown_preset_or_place_never_permits, Kappa.Space.SPC_04_this_device_never_fetches_a_public_update, Kappa.Space.SPC_04_this_device_refuses_the_persons_other_device, Kappa.Space.SPC_04_private_cloud_allows_the_persons_own_device, Kappa.Space.SPC_04_private_cloud_fetches_a_public_update_from_a_public_holder, Kappa.Space.SPC_04_public_cloud_allows_the_named_provider, Kappa.Space.SPC_04_public_cloud_refuses_a_provider_not_named, Kappa.Space.SPC_04_hybrid_cloud_allows_own_devices_and_the_named_provider, Kappa.Space.SPC_04_hybrid_cloud_refuses_a_public_holder_any_bytes_but_public_ones
    Then prism-code build replays the hub vectors

  @SPC-05 @build
  Scenario: A machine's own placement policy only narrows its person's, a grandchild never reaches a place its grandparent lacks, and a missing setting never permits
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Space.SPC_05_a_narrower_setting_never_widens_the_outer_one, Kappa.Space.SPC_05_the_inner_setting_is_kept_too, Kappa.Space.SPC_05_a_grandchild_never_reaches_a_place_its_grandparent_lacks, Kappa.Space.SPC_05_a_missing_setting_never_permits, Kappa.Space.SPC_05_a_machine_never_goes_where_its_person_refuses, Kappa.Space.SPC_05_a_private_cloud_persons_machine_set_to_this_device_stays_here
    Then prism-code build replays the hub vectors

  @SPC-06 @build
  Scenario: A switch of placement policy needs the person's signed yes, never deletes a held copy, and never switches to an unknown preset
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Space.SPC_06_a_switch_needs_the_persons_signed_yes, Kappa.Space.SPC_06_a_switch_never_deletes_a_held_copy, Kappa.Space.SPC_06_an_unknown_preset_is_never_switched_to, Kappa.Space.SPC_06_a_signed_switch_to_private_cloud_is_made, Kappa.Space.SPC_06_a_switch_without_a_yes_is_refused
    Then prism-code build replays the hub vectors

  @SPC-07 @build
  Scenario: Bytes go only where the placement policy allows and the leaving rule lets them: private bytes never reach a public holder and leave this device only sealed, to a place the person's chain names
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Space.SPC_07_private_bytes_never_reach_a_public_holder, Kappa.Space.SPC_07_private_bytes_leave_this_device_only_sealed, Kappa.Space.SPC_07_bytes_go_only_where_the_placement_policy_allows, Kappa.Space.SPC_07_sealed_private_bytes_reach_a_named_provider_under_hybrid_cloud, Kappa.Space.SPC_07_unsealed_private_bytes_never_reach_the_persons_other_device, Kappa.Space.SPC_07_a_public_update_reaches_a_private_cloud_device_from_a_public_holder
    Then prism-code build replays the hub vectors

  @SPC-08 @build
  Scenario: A Linux machine reaches the open internet only with the person's counted yes, never under This device
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Space.SPC_08_this_device_never_reaches_the_open_internet
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_08_without_a_counted_yes_no_machine_reaches_the_open_internet
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_08_a_missing_yes_is_off
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_08_a_counted_yes_turns_it_on_under_private_cloud
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_08_a_counted_yes_turns_it_on_under_hybrid_cloud
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_08_a_machine_on_this_device_stays_off_whatever_the_person_said
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_08_the_machine_record_without_the_yes_is_off
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_08_the_yes_counts_only_as_kappa_session_counts_it
    Then prism-code build replays the hub vectors

  @SPC-09 @build
  Scenario: A result is public only when every input it was made from is public
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Space.SPC_09_a_result_of_public_inputs_is_public
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_09_a_result_with_a_private_first_input_is_private
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_09_a_private_input_anywhere_makes_it_private
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_09_an_input_of_unknown_kind_makes_it_private
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_09_a_result_of_no_known_input_is_private
    Then prism-code build replays the hub vectors

  @SPC-10 @build
  Scenario: Asking a cache for a result is a placement ask: it passes policyAnswer with the result's computed public flag, so This device asks no cache beyond the device, the person's own cache is asked under Private and Hybrid cloud, and a public cache only for public results or sealed ones under Hybrid cloud
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Space.SPC_10_a_cache_ask_is_a_placement_ask
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_10_this_device_asks_no_cache_beyond_the_device
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_10_this_device_asks_none_of_the_persons_other_devices
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_10_private_cloud_asks_the_persons_own_cache
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_10_private_cloud_asks_a_public_cache_for_a_public_result
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_10_a_private_result_never_goes_to_a_public_cache_unsealed
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_10_a_sealed_private_result_reaches_a_public_holder_only_under_hybrid_cloud
    Then prism-code build replays the hub vectors

  @SPC-11 @build
  Scenario: A grant lets one person read another person's result
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Space.SPC_11_a_grant_is_a_step_record
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_11_a_grant_is_read_as_a_grant
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_11_it_names_the_result
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_11_it_names_the_reader
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_11_it_names_the_window
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_11_it_holds_addresses_only_so_its_length_is_fixed
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_11_a_step_of_another_rule_is_not_a_grant
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_11_a_revocation_is_not_a_grant
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_11_a_node_is_not_a_grant
    Then prism-code build replays the hub vectors

  @SPC-12 @build
  Scenario: A grant opens only while it stands
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Space.SPC_12_a_grant_opens_only_when_its_signer_owns_the_result
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_12_a_grant_opens_only_when_its_signature_holds
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_12_a_grant_opens_only_while_its_signing_device_stands
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_12_a_grant_opens_only_inside_its_window
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_12_a_revoked_grant_never_opens
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_12_a_missing_clock_opens_nothing
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_12_a_missing_fact_opens_nothing
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_12_a_standing_grant_opens_inside_its_window
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_12_a_grant_is_shut_one_moment_after_its_window
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_12_a_grant_is_shut_one_moment_before_its_window
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_12_a_removed_devices_grant_opens_nothing
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_12_a_standing_devices_grant_opens
    Then prism-code build replays the hub vectors

  @SPC-13 @build
  Scenario: A grant opens the one result it names, for the one reader it names, on the one window it names, and nothing else
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Space.SPC_13_a_grant_opens_the_result_it_names
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_13_it_never_opens_an_object_it_does_not_name
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_13_it_never_opens_for_another_reader
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_13_it_never_opens_on_another_window
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_13_window_bytes_of_another_length_open_nothing
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_13_a_step_that_is_no_grant_opens_nothing
    Then prism-code build replays the hub vectors

  @SPC-14 @build
  Scenario: A grant is revoked by a Step of rule revoke that names it, signed by a standing device of the person who owns the result; in a union of two tapes revocation wins, and nothing sealed after the revocation opens for the reader (KST-02). Limits
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Space.SPC_14_in_a_union_of_two_tapes_revocation_wins
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_14_a_grant_stands_in_a_union_only_when_neither_tape_revokes_it
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_14_only_the_person_who_owns_the_result_revokes
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_14_nothing_sealed_after_the_revocation_opens_for_the_reader
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_14_a_revocation_names_its_grant
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_14_a_revocation_of_another_grant_leaves_this_one
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_14_a_grant_is_not_a_revocation
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_14_a_revocation_whose_signature_was_not_checked_leaves_the_fact_missing
    Then prism-code build replays the hub vectors

  @SPC-15 @build
  Scenario: A grant never makes a result public
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Space.SPC_15_a_grant_never_makes_a_private_result_public
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_15_the_public_flag_is_the_one_of_the_inputs
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_15_the_readers_copy_leaves_the_device_only_sealed
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_15_a_public_holder_gets_the_readers_copy_only_sealed_and_only_under_hybrid_cloud
    Then prism-code build replays the hub vectors

  @SPC-16 @build
  Scenario: Asking for a granted result is a cache ask under the reader's own preset (SPC-10)
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Space.SPC_16_asking_for_a_granted_result_is_a_cache_ask
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_16_a_reader_on_this_device_asks_nobody
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_16_a_reader_under_private_cloud_asks_no_outside_holder
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_16_a_reader_under_hybrid_cloud_asks_an_outside_holder_for_the_sealed_result
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_16_a_reader_never_asks_an_outside_holder_for_it_unsealed
    Then prism-code build replays the hub vectors

  @SPC-28 @build
  Scenario: A machine reaches exactly its image's names on a counted yes, and none otherwise
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Space.SPC_28_a_counted_yes_gives_exactly_the_images_names
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_28_a_refusal_gives_no_name
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_28_a_missing_answer_gives_no_name
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_28_an_uncounted_answer_gives_no_name
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_28_the_internet_answer_decides_the_names
    Then prism-code build replays the hub vectors

  @SPC-29 @build
  Scenario: The newest counted answer decides at every moment: a counted no closes a running machine's names at once
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Space.SPC_29_a_later_no_takes_the_yes_back
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_29_a_later_yes_replaces_a_no
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_29_no_answer_is_off
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_29_an_uncounted_answer_changes_nothing
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_29_a_missing_answer_changes_nothing
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_29_a_taken_back_yes_is_off
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_29_a_counted_no_closes_the_names_at_once
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_29_a_running_machine_keeps_its_names_only_while_the_newest_answer_is_yes
    Then prism-code build replays the hub vectors

  @SPC-30 @build
  Scenario: A yes opens only its own machine
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Space.SPC_30_a_yes_opens_only_its_own_machine
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_30_another_machines_yes_leaves_it_off
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_30_its_own_yes_opens_it
    Then prism-code build replays the hub vectors

  @SPC-31 @build
  Scenario: A machine with no names is never asked
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Space.SPC_31_a_machine_with_no_names_is_never_asked
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_31_a_machine_with_names_is_asked
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_31_a_yes_gives_a_machine_with_no_names_nothing
    Then prism-code build replays the hub vectors

  @SPC-32 @build
  Scenario: A machine's names are the list its image's record carries
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Space.SPC_32_a_record_with_its_list_gives_its_names
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_32_a_record_without_a_well_formed_list_gives_no_name
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_32_a_counted_yes_gives_the_records_names
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_32_a_counted_yes_gives_nothing_without_a_list
    Then prism-code build replays the hub vectors

  @SPC-33 @build
  Scenario: A name is handed over only when its entries together mean what the machine grants for a name
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Space.SPC_33_all_four_facts_hand_the_name_over
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_33_without_the_name_on_80_nothing_is_handed_over
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_33_without_the_name_on_443_nothing_is_handed_over
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_33_without_the_wildcard_on_80_nothing_is_handed_over
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_33_without_the_wildcard_on_443_nothing_is_handed_over
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_33_no_facts_hand_nothing_over
    And prism-code check has Lean's kernel prove Kappa.Space.SPC_33_a_handed_over_name_is_one_the_record_lists
    Then prism-code build replays the hub vectors
