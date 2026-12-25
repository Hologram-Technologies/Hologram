Feature: kappa-object

  One object, one kappa: what must hold before stored bytes are read, how a value becomes bytes, and which kinds
  exist. The BLAKE3 of a block and the aliases' checks are found by the host and handed in; the model decides.

  @KO-01 @build
  Scenario: A block whose bytes are not its kappa is refused before anything else is read
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Object.KO_01_a_block_that_is_not_its_kappa_is_refused_first
    Then prism-code build replays the hub vectors

  @KO-02 @build
  Scenario: A stored object is one wrapped value in one block; any other shape is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Object.KO_02_a_block_that_is_not_one_wrapped_value_is_refused
    Then prism-code build replays the hub vectors

  @KO-03 @build
  Scenario: Bytes that are not the canonical encoding are refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Object.KO_03_bytes_that_are_not_canonical_are_refused
    Then prism-code build replays the hub vectors

  @KO-04 @build
  Scenario: An object that names no kind is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Object.KO_04_an_object_that_names_no_kind_is_refused
    Then prism-code build replays the hub vectors

  @KO-05 @build
  Scenario: An object of a kind with no row in Kappa.Kind is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Object.KO_05_an_object_of_an_unknown_kind_is_refused
    Then prism-code build replays the hub vectors

  @KO-06 @build
  Scenario: An object whose outside identifier does not hold is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Object.KO_06_an_alias_that_does_not_hold_is_refused
    Then prism-code build replays the hub vectors

  @KO-07 @build
  Scenario: An object that passes every check is read
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Object.KO_07_an_object_that_passes_every_check_is_read
    Then prism-code build replays the hub vectors

  @KO-08 @build
  Scenario: An outside identifier is an alias and never opens an object; only a kappa does
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Object.KO_08_an_alias_never_opens_an_object
    And prism-code check has Lean's kernel prove Kappa.Object.KO_08_a_kappa_opens_an_object
    Then prism-code build replays the hub vectors

  @KO-09 @build
  Scenario: A wrapped value of more than 262144 bytes is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Object.KO_09_a_value_over_262144_bytes_is_refused
    Then prism-code build replays the hub vectors

  @KO-10 @build
  Scenario: For the sizes tried, only the first block of a chain is short, and nothing is one empty block
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Object.KO_10_only_the_first_block_of_a_chain_is_short
    And prism-code check has Lean's kernel prove Kappa.Object.KO_10_nothing_is_one_empty_block
    Then prism-code build replays the hub vectors

  @KO-11 @build
  Scenario: A length is written with its shortest head
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Object.KO_11_a_length_takes_its_shortest_head
    Then prism-code build replays the hub vectors

  @KO-12 @build
  Scenario: An address matches its contents only when both sides are whole and equal
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Object.KO_12_an_address_matches_only_when_both_sides_are_whole
    Then prism-code build replays the hub vectors

  @KO-14 @build
  Scenario: An object's kappa is the BLAKE3 of its whole bytes, written as 71 bytes
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Rule.KO_14_a_kappa_label_is_71_bytes
    And prism-code check has Lean's kernel prove Kappa.Rule.KO_14_a_kappa_label_begins_with_blake3_and_a_colon
    And prism-code check has Lean's kernel prove Kappa.Rule.KO_14_its_64_digits_are_small_hex
    And prism-code check has Lean's kernel prove Kappa.Rule.KO_14_a_capital_hex_digit_is_no_kappa_label
    Then prism-code build replays the hub vectors

  @KK-01 @build
  Scenario: A format that is not a row of Kappa.Kind is neither read nor written
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Kind.KK_01_a_format_that_is_not_a_row_is_neither_read_nor_written
    Then prism-code build replays the hub vectors

  @KK-02 @build
  Scenario: An earlier version of a kind is read and never written
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Kind.KK_02_hologram_bucket_2_is_read_and_never_written
    And prism-code check has Lean's kernel prove Kappa.Kind.KK_02_hologram_skills_index_1_is_read_and_never_written
    Then prism-code build replays the hub vectors

  @KK-03 @build
  Scenario: The table of kinds ends where its count says
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Kind.KK_03_the_row_past_the_last_has_no_name
    Then prism-code build replays the hub vectors

  @KC-01 @build
  Scenario: A block that is not held is missing, which is not the same as wrong
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Chain.KC_01_a_block_that_is_not_held_is_missing_and_not_wrong
    Then prism-code build replays the hub vectors

  @KC-02 @build
  Scenario: A block that is not its kappa is refused wherever it stands in a chain
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Chain.KC_02_a_block_that_is_not_its_kappa_is_refused_wherever_it_stands
    Then prism-code build replays the hub vectors

  @KC-03 @build
  Scenario: A chain's block that is not canonical is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Chain.KC_03_a_block_that_is_not_canonical_is_refused
    Then prism-code build replays the hub vectors

  @KC-04 @build
  Scenario: A chain's block that holds more than data and next is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Chain.KC_04_a_block_that_holds_more_than_data_and_next_is_refused
    Then prism-code build replays the hub vectors

  @KC-05 @build
  Scenario: A later block that is not full, an empty block before another and a payload of more than 262144 bytes are refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Chain.KC_05_a_later_block_that_is_not_full_is_refused
    And prism-code check has Lean's kernel prove Kappa.Chain.KC_05_an_empty_block_before_another_is_refused
    And prism-code check has Lean's kernel prove Kappa.Chain.KC_05_a_payload_over_262144_bytes_is_refused_anywhere
    Then prism-code build replays the hub vectors

  @KC-06 @build
  Scenario: A later full block and the first block the cut makes are read
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Chain.KC_06_a_later_full_block_is_read
    And prism-code check has Lean's kernel prove Kappa.Chain.KC_06_the_first_block_the_cut_makes_is_read
    Then prism-code build replays the hub vectors

  @KF-01 @build
  Scenario: A kind whose fields are not stated is never said to hold what it should
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Shape.KF_01_a_kind_whose_fields_are_not_stated_is_never_said_to_hold
    And prism-code check has Lean's kernel prove Kappa.Shape.KF_01_the_kinds_not_stated_are_these
    Then prism-code build replays the hub vectors

  @KF-02 @build
  Scenario: An object without a field its kind needs is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Shape.KF_02_a_needed_field_that_is_not_there_is_refused
    And prism-code check has Lean's kernel prove Kappa.Shape.KF_02_a_field_that_may_be_left_out_is_not_refused_when_it_is
    And prism-code check has Lean's kernel prove Kappa.Shape.KF_02_a_field_that_is_not_what_it_must_be_is_refused
    Then prism-code build replays the hub vectors

  @KF-03 @build
  Scenario: A promotion names the one before it and the first, and the first names neither
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Shape.KF_03_the_first_of_a_channel_names_no_promotion_before_it
    And prism-code check has Lean's kernel prove Kappa.Shape.KF_03_a_later_promotion_names_the_one_before_it
    And prism-code check has Lean's kernel prove Kappa.Shape.KF_03_a_later_promotion_names_the_first
    Then prism-code build replays the hub vectors

  @KF-04 @build
  Scenario: A chunk index lists chunks or other indexes, and never both or neither
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Shape.KF_04_a_chunk_index_lists_chunks_or_indexes_and_not_both
    Then prism-code build replays the hub vectors

  @KF-05 @build
  Scenario: A refusal of one field comes before one of the whole
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Shape.KF_05_a_refusal_of_a_rule_comes_before_one_of_the_whole
    Then prism-code build replays the hub vectors

  @KF-06 @build
  Scenario: Fields that agree hold only when both numbers pass; that fields that disagree are refused is shown for the case tried
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Shape.KF_06_fields_that_disagree_are_refused
    And prism-code check has Lean's kernel prove Kappa.Shape.KF_06_fields_that_pass_every_rule_hold
    And prism-code check has Lean's kernel prove Kappa.Shape.KF_06_fields_that_agree_hold_only_when_both_numbers_pass
    Then prism-code build replays the hub vectors
