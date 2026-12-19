Feature: kappa-split

  One job over a range, cut into parts that run side by side: which numbers are in which part, and how the answers
  of the parts become one sum. Proved for one cut and for one part coming back at a time, not for a whole list of
  parts. What a part computes, and that its answer is right, is the caller's.

  @KSP-01 @build
  Scenario: A cut puts every number of a range in one of its two parts, and only one
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Split.KSP_01_a_cut_puts_every_number_in_one_of_its_two_parts_and_only_one
    Then prism-code build replays the hub vectors

  @KSP-02 @build
  Scenario: A cut never goes past the end of its range
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Split.KSP_02_no_part_goes_past_the_end
    Then prism-code build replays the hub vectors

  @KSP-03 @build
  Scenario: While something is left, a cut of at least one number leaves less to do
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Split.KSP_03_while_something_is_left_a_cut_of_at_least_one_leaves_less_to_do
    Then prism-code build replays the hub vectors

  @KSP-04 @build
  Scenario: A part is added to the sum as it is at that moment
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Split.KSP_04_a_part_is_added_to_the_sum_of_this_moment
    Then prism-code build replays the hub vectors

  @KSP-05 @build
  Scenario: A part already marked done adds nothing
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Split.KSP_05_a_part_marked_done_adds_nothing
    Then prism-code build replays the hub vectors

  @KSP-06 @build
  Scenario: A failed part adds nothing
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Split.KSP_06_a_failed_part_adds_nothing
    Then prism-code build replays the hub vectors

  @KSP-07 @build
  Scenario: A failed part stays missing
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Split.KSP_07_a_failed_part_stays_missing
    Then prism-code build replays the hub vectors

  @KSP-08 @build
  Scenario: A good part is missing no longer
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Split.KSP_08_a_good_part_is_missing_no_longer
    Then prism-code build replays the hub vectors

  @KSP-09 @build
  Scenario: No sum is given while a part is missing
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Split.KSP_09_no_answer_while_a_part_is_missing
    Then prism-code build replays the hub vectors

  @KSP-10 @build
  Scenario: A failed part is handed out again
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Split.KSP_10_a_failed_part_is_handed_out_again
    Then prism-code build replays the hub vectors

  @KSP-11 @build
  Scenario: The order in which two parts come back does not change the sum
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Split.KSP_11_the_order_of_two_parts_does_not_matter
    Then prism-code build replays the hub vectors
