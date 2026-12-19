Feature: kappa-container

  A file as a chain of blocks, a revision as four fields, and the exact members it declares. The host hashes each block
  and hands the answers in; the model decides on them and does not establish them.

  @KN-01 @build
  Scenario: A block that is not its own label is refused first
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_01_a_block_that_is_not_its_kappa_is_refused_first
    Then prism-code build replays the hub vectors

  @KN-02 @build
  Scenario: A block that is not the one its list names is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_02_a_block_that_is_not_the_listed_one_is_refused
    Then prism-code build replays the hub vectors

  @KN-03 @build
  Scenario: A block of another size than its place in the file needs is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_03_a_block_of_the_wrong_size_is_refused
    Then prism-code build replays the hub vectors

  @KN-04 @build
  Scenario: A block that links to another block than the list does is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_04_a_link_to_another_block_is_refused
    Then prism-code build replays the hub vectors

  @KN-06 @build
  Scenario: A read at the first byte past the end of a file is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_06_a_byte_past_the_end_is_refused
    Then prism-code build replays the hub vectors

  @KN-07 @build
  Scenario: In the example named, a whole chain that matches its list is accepted
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_07_a_whole_chain_is_accepted
    Then prism-code build replays the hub vectors

  @KN-08 @build
  Scenario: In the example named, a list of the same blocks in another order is not accepted
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_08_a_list_in_another_order_is_not_accepted
    Then prism-code build replays the hub vectors

  @KN-09 @build
  Scenario: In the example named, a list that starts at another block than the one asked for is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_09_a_list_for_another_head_is_refused
    Then prism-code build replays the hub vectors

  @KN-10 @build
  Scenario: In the example named, a chain is not accepted for a file of another size
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_10_another_size_is_not_accepted
    Then prism-code build replays the hub vectors

  @KN-11 @build
  Scenario: Blocks that match a list are called that file only after the whole list was walked
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_11_without_the_whole_walk_it_is_never_called_that_file
    Then prism-code build replays the hub vectors

  @KN-12 @build
  Scenario: A revision has its kind, its manifest, its members and its executable
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_12_a_revision_has_its_four_fields
    Then prism-code build replays the hub vectors

  @KN-13 @build
  Scenario: A revision with a fifth field before its four is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_13_a_fifth_field_is_refused
    Then prism-code build replays the hub vectors

  @KN-14 @build
  Scenario: In the example named, a revision that lacks a declared member is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_14_a_missing_member_is_refused
    Then prism-code build replays the hub vectors

  @KN-15 @build
  Scenario: In the example named, a revision with a member it did not declare is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_15_an_extra_member_is_refused
    Then prism-code build replays the hub vectors

  @KN-16 @build
  Scenario: In the example named, a member named twice is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_16_a_repeated_member_is_refused
    Then prism-code build replays the hub vectors

  @KN-17 @build
  Scenario: In the example named, exactly the declared members are accepted
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_17_the_exact_member_set_is_accepted
    Then prism-code build replays the hub vectors

  @KN-18 @build
  Scenario: the plan asks for the first blocks not held in its order
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_18_the_plan_asks_for_the_first_blocks_not_held_in_its_order
    Then prism-code build replays the hub vectors

  @KN-18 @build
  Scenario: and no more than the window
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_18_and_no_more_than_the_window
    Then prism-code build replays the hub vectors

  @KN-18 @build
  Scenario: and nothing once every block is held
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_18_and_nothing_once_every_block_is_held
    Then prism-code build replays the hub vectors

  @KN-18 @build
  Scenario: and nothing from an empty plan
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_18_and_nothing_from_an_empty_plan
    Then prism-code build replays the hub vectors

  @KN-18 @build
  Scenario: resuming asks only what is still missing
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_18_resuming_asks_only_what_is_still_missing
    Then prism-code build replays the hub vectors

  @KN-19 @build
  Scenario: a plan naming a block twice is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_19_a_plan_naming_a_block_twice_is_refused
    Then prism-code build replays the hub vectors

  @KN-19 @build
  Scenario: a window outside one to 64 is never accepted
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_19_a_window_outside_one_to_64_is_never_accepted
    Then prism-code build replays the hub vectors

  @KN-19 @build
  Scenario: and a window of 64 is
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_19_and_a_window_of_64_is
    Then prism-code build replays the hub vectors

  @KN-20 @build
  Scenario: everyone s objects may be asked of any holder
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_20_everyone_s_objects_may_be_asked_of_any_holder
    Then prism-code build replays the hub vectors

  @KN-20 @build
  Scenario: a publisher s image from one holder at a time
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_20_a_publisher_s_image_from_one_holder_at_a_time
    Then prism-code build replays the hub vectors

  @KN-20 @build
  Scenario: and a second holder only once none is in flight
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_20_and_a_second_holder_only_once_none_is_in_flight
    Then prism-code build replays the hub vectors

  @KN-20 @build
  Scenario: a person s own records follow the leaving rule
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_20_a_person_s_own_records_follow_the_leaving_rule
    Then prism-code build replays the hub vectors

  @KN-20 @build
  Scenario: and a holder not known to be their own device is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_20_and_a_holder_not_known_to_be_their_own_device_is_refused
    Then prism-code build replays the hub vectors

  @KN-20 @build
  Scenario: a class not named is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_20_a_class_not_named_is_refused
    Then prism-code build replays the hub vectors

  @KN-20 @build
  Scenario: every ask case answers as the table says
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_20_every_ask_case_answers_as_the_table_says
    Then prism-code build replays the hub vectors

  @KN-21 @build
  Scenario: a range answer without its facts is refused before its body
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_21_a_range_answer_without_its_facts_is_refused_before_its_body
    Then prism-code build replays the hub vectors

  @KN-21 @build
  Scenario: a partial answer with the range asked is read
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_21_a_partial_answer_with_the_range_asked_is_read
    Then prism-code build replays the hub vectors

  @KN-21 @build
  Scenario: or with the range hidden and the length asked
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_21_or_with_the_range_hidden_and_the_length_asked
    Then prism-code build replays the hub vectors

  @KN-22 @build
  Scenario: no request passes the byte cap
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_22_no_request_passes_the_byte_cap
    Then prism-code build replays the hub vectors

  @KN-23 @build
  Scenario: a shared piece is given out only once kept
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_23_a_shared_piece_is_given_out_only_once_kept
    Then prism-code build replays the hub vectors

  @KN-24 @build
  Scenario: a child is used only when its signed parent names it
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_24_a_child_is_used_only_when_its_signed_parent_names_it
    Then prism-code build replays the hub vectors

  @KN-24 @build
  Scenario: a piece table is used only when it folds to its tensor
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_24_a_piece_table_is_used_only_when_it_folds_to_its_tensor
    Then prism-code build replays the hub vectors

  @KN-25 @build
  Scenario: a program handed in any order is whole once every place is held
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_25_a_program_handed_in_any_order_is_whole_once_every_place_is_held
    Then prism-code build replays the hub vectors

  @KN-25 @build
  Scenario: and until then the reading asks for what is missing
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_25_and_until_then_the_reading_asks_for_what_is_missing
    Then prism-code build replays the hub vectors

  @KN-25 @build
  Scenario: and it is not whole
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_25_and_it_is_not_whole
    Then prism-code build replays the hub vectors

  @KN-25 @build
  Scenario: a program of no blocks is never whole
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_25_a_program_of_no_blocks_is_never_whole
    Then prism-code build replays the hub vectors

  @KN-26 @build
  Scenario: a block handed for a place that names another is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_26_a_block_handed_for_a_place_that_names_another_is_refused
    Then prism-code build replays the hub vectors

  @KN-26 @build
  Scenario: a block whose address is not known to be its own is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_26_a_block_whose_address_is_not_known_to_be_its_own_is_refused
    Then prism-code build replays the hub vectors

  @KN-26 @build
  Scenario: a place outside the list is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_26_a_place_outside_the_list_is_refused
    Then prism-code build replays the hub vectors

  @KN-26 @build
  Scenario: and a refused block makes nothing whole
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_26_and_a_refused_block_makes_nothing_whole
    Then prism-code build replays the hub vectors

  @KN-26 @build
  Scenario: and a place past the end too
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_26_and_a_place_past_the_end_too
    Then prism-code build replays the hub vectors

  @KN-27 @build
  Scenario: the order link reads the placement policy
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_27_the_order_link_reads_the_placement_policy
    Then prism-code build replays the hub vectors

  @KN-27 @build
  Scenario: and asks from the place it is given
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_27_and_asks_from_the_place_it_is_given
    Then prism-code build replays the hub vectors

  @KN-27 @build
  Scenario: from this device the order starts at this device
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_27_from_this_device_the_order_starts_at_this_device
    Then prism-code build replays the hub vectors

  @KN-27 @build
  Scenario: from own devices it starts at own devices
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_27_from_own_devices_it_starts_at_own_devices
    Then prism-code build replays the hub vectors

  @KN-27 @build
  Scenario: from the named provider it starts there
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_27_from_the_named_provider_it_starts_there
    Then prism-code build replays the hub vectors

  @KN-27 @build
  Scenario: from public holders it starts there
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_27_from_public_holders_it_starts_there
    Then prism-code build replays the hub vectors

  @KN-27 @build
  Scenario: no place comes before this device
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_27_no_place_comes_before_this_device
    Then prism-code build replays the hub vectors

  @KN-27 @build
  Scenario: and none after public holders
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_27_and_none_after_public_holders
    Then prism-code build replays the hub vectors

  @KN-27 @build
  Scenario: this device open is asked first
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_27_this_device_open_is_asked_first
    Then prism-code build replays the hub vectors

  @KN-27 @build
  Scenario: this device closed passes to own devices
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_27_this_device_closed_passes_to_own_devices
    Then prism-code build replays the hub vectors

  @KN-27 @build
  Scenario: own devices open are asked next
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_27_own_devices_open_are_asked_next
    Then prism-code build replays the hub vectors

  @KN-27 @build
  Scenario: own devices closed pass to the named provider
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_27_own_devices_closed_pass_to_the_named_provider
    Then prism-code build replays the hub vectors

  @KN-27 @build
  Scenario: the named provider open is asked next
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_27_the_named_provider_open_is_asked_next
    Then prism-code build replays the hub vectors

  @KN-27 @build
  Scenario: the named provider closed passes to public holders
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_27_the_named_provider_closed_passes_to_public_holders
    Then prism-code build replays the hub vectors

  @KN-27 @build
  Scenario: public holders open are asked last
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_27_public_holders_open_are_asked_last
    Then prism-code build replays the hub vectors

  @KN-27 @build
  Scenario: with no open place the answer is wait
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_27_with_no_open_place_the_answer_is_wait
    Then prism-code build replays the hub vectors

  @KN-28 @build
  Scenario: the holder check is the one address check
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_28_the_holder_check_is_the_one_address_check
    Then prism-code build replays the hub vectors

  @KN-28 @build
  Scenario: bytes that are their address are used
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_28_bytes_that_are_their_address_are_used
    Then prism-code build replays the hub vectors

  @KN-28 @build
  Scenario: a holder that served a wrong byte is struck and its bytes never used
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_28_a_holder_that_served_a_wrong_byte_is_struck_and_its_bytes_never_used
    Then prism-code build replays the hub vectors

  @KN-28 @build
  Scenario: a missing answer never strikes
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_28_a_missing_answer_never_strikes
    Then prism-code build replays the hub vectors

  @KN-28 @build
  Scenario: and no other fact uses or strikes
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_28_and_no_other_fact_uses_or_strikes
    Then prism-code build replays the hub vectors

  @KN-28 @build
  Scenario: a struck holder is never asked again
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_28_a_struck_holder_is_never_asked_again
    Then prism-code build replays the hub vectors

  @KN-28 @build
  Scenario: a holder not struck follows the class rule
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_28_a_holder_not_struck_follows_the_class_rule
    Then prism-code build replays the hub vectors

  @KN-29 @build
  Scenario: the first public holder is hologram's own
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_29_the_first_public_holder_is_hologram_s_own
    Then prism-code build replays the hub vectors

  @KN-29 @build
  Scenario: the second is filebase
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_29_the_second_is_filebase
    Then prism-code build replays the hub vectors

  @KN-29 @build
  Scenario: the third is orbitor
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_29_the_third_is_orbitor
    Then prism-code build replays the hub vectors

  @KN-29 @build
  Scenario: and there is no other
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_29_and_there_is_no_other
    Then prism-code build replays the hub vectors

  @KN-29 @build
  Scenario: and no holder at place zero
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_29_and_no_holder_at_place_zero
    Then prism-code build replays the hub vectors

  @KN-31 @build
  Scenario: a wrong byte strikes the holder for that kappa
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_31_a_wrong_byte_strikes_the_holder_for_that_kappa
    Then prism-code build replays the hub vectors

  @KN-31 @build
  Scenario: a right byte does not strike
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_31_a_right_byte_does_not_strike
    Then prism-code build replays the hub vectors

  @KN-31 @build
  Scenario: a missing answer does not strike
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_31_a_missing_answer_does_not_strike
    Then prism-code build replays the hub vectors

  @KN-31 @build
  Scenario: a struck holder stays struck for that kappa
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_31_a_struck_holder_stays_struck_for_that_kappa
    Then prism-code build replays the hub vectors

  @KN-31 @build
  Scenario: the strike reads the one holder check
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_31_the_strike_reads_the_one_holder_check
    Then prism-code build replays the hub vectors

  @KN-31 @build
  Scenario: a struck holder is asked after every holder not struck
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_31_a_struck_holder_is_asked_after_every_holder_not_struck
    Then prism-code build replays the hub vectors

  @KN-31 @build
  Scenario: a holder not struck keeps its place
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_31_a_holder_not_struck_keeps_its_place
    Then prism-code build replays the hub vectors

  @KN-32 @build
  Scenario: two allowed places keep two copies
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_32_two_allowed_places_keep_two_copies
    Then prism-code build replays the hub vectors

  @KN-32 @build
  Scenario: more allowed places still keep two
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_32_more_allowed_places_still_keep_two
    Then prism-code build replays the hub vectors

  @KN-32 @build
  Scenario: this device alone keeps one
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_32_this_device_alone_keeps_one
    Then prism-code build replays the hub vectors

  @KN-32 @build
  Scenario: never more than two and never more than the allowed places
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_32_never_more_than_two_and_never_more_than_the_allowed_places
    Then prism-code build replays the hub vectors

  @KN-32 @build
  Scenario: a root short of its copies is reported
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_32_a_root_short_of_its_copies_is_reported
    Then prism-code build replays the hub vectors

  @KN-32 @build
  Scenario: a root with its copies is not reported
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_32_a_root_with_its_copies_is_not_reported
    Then prism-code build replays the hub vectors

  @KN-32 @build
  Scenario: what a kept root reaches is never dropped by use
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_32_what_a_kept_root_reaches_is_never_dropped_by_use
    Then prism-code build replays the hub vectors

  @KN-32 @build
  Scenario: it is dropped only with its root
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_32_it_is_dropped_only_with_its_root
    Then prism-code build replays the hub vectors

  @KN-32 @build
  Scenario: a preset change deletes nothing
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_32_a_preset_change_deletes_nothing
    Then prism-code build replays the hub vectors

  @KN-32 @build
  Scenario: repair is a plain get in the order of asking
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_32_repair_is_a_plain_get_in_the_order_of_asking
    Then prism-code build replays the hub vectors
