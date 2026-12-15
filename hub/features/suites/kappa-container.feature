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

  @KN-05 @build
  Scenario: Every byte of a file is at one place in one block, inside the file
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_05_every_byte_of_a_file_is_at_one_place_in_one_block
    Then prism-code build replays the hub vectors

  @KN-06 @build
  Scenario: A read past the end of a file is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_06_a_byte_past_the_end_is_refused
    Then prism-code build replays the hub vectors

  @KN-07 @build
  Scenario: A whole chain that matches its list is accepted
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_07_a_whole_chain_is_accepted
    Then prism-code build replays the hub vectors

  @KN-08 @build
  Scenario: A list of the same blocks in another order is not accepted
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_08_a_list_in_another_order_is_not_accepted
    Then prism-code build replays the hub vectors

  @KN-09 @build
  Scenario: A list that starts at another block than the one asked for is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_09_a_list_for_another_head_is_refused
    Then prism-code build replays the hub vectors

  @KN-10 @build
  Scenario: A chain is not accepted for a file of another size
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
  Scenario: A revision with a fifth field is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_13_a_fifth_field_is_refused
    Then prism-code build replays the hub vectors

  @KN-14 @build
  Scenario: A revision that lacks a declared member is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_14_a_missing_member_is_refused
    Then prism-code build replays the hub vectors

  @KN-15 @build
  Scenario: A revision with a member it did not declare is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_15_an_extra_member_is_refused
    Then prism-code build replays the hub vectors

  @KN-16 @build
  Scenario: A member named twice is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_16_a_repeated_member_is_refused
    Then prism-code build replays the hub vectors

  @KN-17 @build
  Scenario: Exactly the declared members are accepted
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Container.KN_17_the_exact_member_set_is_accepted
    Then prism-code build replays the hub vectors
