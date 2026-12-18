Feature: kappa-read

  One reader of a block's bytes: where each item ends, which fields it holds, and whether it is the one canonical
  form. It judges the bytes alone; what a field means is the importing model's.

  @KR-01 @build
  Scenario: A length is read only from the head its size needs
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Read.KR_01_a_length_of_23_fits_a_head_of_0_more_bytes
    And prism-code check has Lean's kernel prove Kappa.Read.KR_01_a_length_of_23_is_refused_in_a_head_of_1_more_bytes
    And prism-code check has Lean's kernel prove Kappa.Read.KR_01_a_length_of_24_fits_a_head_of_1_more_bytes
    And prism-code check has Lean's kernel prove Kappa.Read.KR_01_a_length_of_255_fits_a_head_of_1_more_bytes
    And prism-code check has Lean's kernel prove Kappa.Read.KR_01_a_length_of_255_is_refused_in_a_head_of_2_more_bytes
    And prism-code check has Lean's kernel prove Kappa.Read.KR_01_a_length_of_256_fits_a_head_of_2_more_bytes
    And prism-code check has Lean's kernel prove Kappa.Read.KR_01_a_length_of_65535_fits_a_head_of_2_more_bytes
    And prism-code check has Lean's kernel prove Kappa.Read.KR_01_a_length_of_65535_is_refused_in_a_head_of_4_more_bytes
    And prism-code check has Lean's kernel prove Kappa.Read.KR_01_a_length_of_65536_fits_a_head_of_4_more_bytes
    And prism-code check has Lean's kernel prove Kappa.Read.KR_01_a_length_of_4294967295_is_refused_in_a_head_of_8_more_bytes
    And prism-code check has Lean's kernel prove Kappa.Read.KR_01_a_length_of_4294967296_fits_a_head_of_8_more_bytes
    And prism-code check has Lean's kernel prove Kappa.Read.KR_01_a_length_of_4294967295_fits_a_head_of_4_more_bytes
    And prism-code check has Lean's kernel prove Kappa.Read.KR_01_every_length_is_read_only_from_the_head_its_size_needs
    Then prism-code build replays the hub vectors

  @KR-02 @build
  Scenario: An item with no stated length is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Read.KR_02_an_item_with_no_stated_length_is_refused
    Then prism-code build replays the hub vectors

  @KR-03 @build
  Scenario: A list holds the items it says, a map two for each field, and text only bytes
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Read.KR_03_a_list_holds_as_many_items_as_it_says
    And prism-code check has Lean's kernel prove Kappa.Read.KR_03_a_map_holds_two_for_each_field
    And prism-code check has Lean's kernel prove Kappa.Read.KR_03_text_holds_bytes_and_no_items
    And prism-code check has Lean's kernel prove Kappa.Read.KR_03_a_list_holds_no_bytes_of_its_own
    And prism-code check has Lean's kernel prove Kappa.Read.KR_03_text_holds_as_many_bytes_as_it_says
    Then prism-code build replays the hub vectors

  @KR-04 @build
  Scenario: Text, true, false and null are read; a tag that is no link and a number with a fraction are refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Read.KR_04_a_tag_that_is_no_link_is_refused
    And prism-code check has Lean's kernel prove Kappa.Read.KR_04_a_number_with_a_fraction_is_refused
    And prism-code check has Lean's kernel prove Kappa.Read.KR_04_true_false_and_null_are_read
    And prism-code check has Lean's kernel prove Kappa.Read.KR_04_text_is_read
    Then prism-code build replays the hub vectors
