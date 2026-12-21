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

  @KN-04 @open
  Scenario: retired, a container is one Node and the chained form is refused by KN-36
    Given the model in app/src/Kappa/
    When the register marks KN-04 retired
    Then no theorem is named for it and KN-36 refuses the chained form

  @KN-06 @build
  Scenario: A read at the first byte past the end of a file is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_06_a_byte_past_the_end_is_refused
    Then prism-code build replays the hub vectors

  @KN-07 @build
  Scenario: In the example named, a whole chain that matches its list is accepted
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_07_a_whole_node_is_accepted
    Then prism-code build replays the hub vectors

  @KN-08 @build
  Scenario: In the example named, a list of the same blocks in another order is not accepted
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_08_children_in_another_order_are_not_accepted
    Then prism-code build replays the hub vectors

  @KN-09 @build
  Scenario: In the example named, a list that starts at another block than the one asked for is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_09_a_node_for_another_head_is_refused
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

  @KN-33 @build
  Scenario: a memory node uses 256 kib blocks and a fan out of 512
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_33_a_memory_node_uses_256_kib_blocks_and_a_fan_out_of_512
    Then prism-code build replays the hub vectors

  @KN-33 @build
  Scenario: one level covers up to 128 mib
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_33_one_level_covers_up_to_128_mib
    Then prism-code build replays the hub vectors

  @KN-33 @build
  Scenario: 16 mib is one level of 64 blocks
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_33_16_mib_is_one_level_of_64_blocks
    Then prism-code build replays the hub vectors

  @KN-33 @build
  Scenario: 128 mib is one level of 512 blocks
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_33_128_mib_is_one_level_of_512_blocks
    Then prism-code build replays the hub vectors

  @KN-33 @build
  Scenario: one block more needs a second level of 2 nodes
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_33_one_block_more_needs_a_second_level_of_2_nodes
    Then prism-code build replays the hub vectors

  @KN-33 @build
  Scenario: and its children are nodes not blocks
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_33_and_its_children_are_nodes_not_blocks
    Then prism-code build replays the hub vectors

  @KN-33 @build
  Scenario: while a 16 mib node's children are blocks
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_33_while_a_16_mib_node_s_children_are_blocks
    Then prism-code build replays the hub vectors

  @KN-33 @build
  Scenario: the second level's children are 128 mib then the rest
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_33_the_second_level_s_children_are_128_mib_then_the_rest
    Then prism-code build replays the hub vectors

  @KN-33 @build
  Scenario: 1 gib is two levels of 8 nodes
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_33_1_gib_is_two_levels_of_8_nodes
    Then prism-code build replays the hub vectors

  @KN-34 @build
  Scenario: a memory node of size 0 is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_34_a_memory_node_of_size_0_is_refused
    Then prism-code build replays the hub vectors

  @KN-34 @build
  Scenario: and one of one block is accepted
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_34_and_one_of_one_block_is_accepted
    Then prism-code build replays the hub vectors

  @KN-34 @build
  Scenario: a size not a whole number of blocks is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_34_a_size_not_a_whole_number_of_blocks_is_refused
    Then prism-code build replays the hub vectors

  @KN-34 @build
  Scenario: and two whole blocks are accepted
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_34_and_two_whole_blocks_are_accepted
    Then prism-code build replays the hub vectors

  @KN-34 @build
  Scenario: an unblocked memory node is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_34_an_unblocked_memory_node_is_refused
    Then prism-code build replays the hub vectors

  @KN-34 @build
  Scenario: and one with 256 kib blocks is accepted
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_34_and_one_with_256_kib_blocks_is_accepted
    Then prism-code build replays the hub vectors

  @KN-34 @build
  Scenario: 63 children for 16 mib are refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_34_63_children_for_16_mib_are_refused
    Then prism-code build replays the hub vectors

  @KN-34 @build
  Scenario: and 65 too
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_34_and_65_too
    Then prism-code build replays the hub vectors

  @KN-34 @build
  Scenario: no memory node with another block size is accepted
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_34_no_memory_node_with_another_block_size_is_accepted
    Then prism-code build replays the hub vectors

  @KN-35 @build
  Scenario: address 0x123456 of 16 mib is block 4 at offset 0x23456
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_35_address_0x123456_of_16_mib_is_block_4_at_offset_0x23456
    Then prism-code build replays the hub vectors

  @KN-35 @build
  Scenario: the last byte of 16 mib is block 63 at offset 262143
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_35_the_last_byte_of_16_mib_is_block_63_at_offset_262143
    Then prism-code build replays the hub vectors

  @KN-35 @build
  Scenario: in two levels an address past 128 mib goes to the second node
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_35_in_two_levels_an_address_past_128_mib_goes_to_the_second_node
    Then prism-code build replays the hub vectors

  @KN-35 @build
  Scenario: the last byte is read
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_35_the_last_byte_is_read
    Then prism-code build replays the hub vectors

  @KN-35 @build
  Scenario: and the byte after it is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_35_and_the_byte_after_it_is_refused
    Then prism-code build replays the hub vectors

  @KN-35 @build
  Scenario: no address at or past the size is read
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_35_no_address_at_or_past_the_size_is_read
    Then prism-code build replays the hub vectors

  @KN-34 @build
  Scenario: and one block less one byte is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_34_and_one_block_less_one_byte_is_refused
    Then prism-code build replays the hub vectors

  @KN-36 @build
  Scenario: a chained container is refused where a node is required
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_36_a_chained_container_is_refused_where_a_node_is_required
    Then prism-code build replays the hub vectors

  @KN-36 @build
  Scenario: and a node is accepted
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_36_and_a_node_is_accepted
    Then prism-code build replays the hub vectors

  @KN-36 @build
  Scenario: no form but a node is accepted
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_36_no_form_but_a_node_is_accepted
    Then prism-code build replays the hub vectors

  @KN-37 @build
  Scenario: only the last block of a node is short
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_37_only_the_last_block_of_a_node_is_short
    Then prism-code build replays the hub vectors

  @KN-37 @build
  Scenario: nothing is one empty block
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_37_nothing_is_one_empty_block
    Then prism-code build replays the hub vectors

  @KN-37 @build
  Scenario: a node cut with its short block first is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_37_a_node_cut_with_its_short_block_first_is_refused
    Then prism-code build replays the hub vectors
