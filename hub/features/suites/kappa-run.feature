Feature: kappa-run

  Whether an image may start, and what a person's permissions say about it. Every fact about the blocks, the place an
  image was fetched from and the step between two lists is found by the host and handed in; the model decides. Which
  of two lists is newer is the storage rules app's answer.

  @KU-01 @build
  Scenario: An image whose blocks, kind, executable, pin, platform or permission fails never runs
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Run.KU_01_blocks_that_do_not_hold_never_runs
    And prism-code check has Lean's kernel prove Kappa.Run.KU_01_a_kind_that_is_not_an_image_never_runs
    And prism-code check has Lean's kernel prove Kappa.Run.KU_01_a_missing_executable_never_runs
    And prism-code check has Lean's kernel prove Kappa.Run.KU_01_an_executable_that_is_not_pinned_never_runs
    And prism-code check has Lean's kernel prove Kappa.Run.KU_01_a_platform_refusal_never_runs
    And prism-code check has Lean's kernel prove Kappa.Run.KU_01_an_image_without_permission_never_runs
    Then prism-code build replays the hub vectors

  @KU-02 @build
  Scenario: With no permission given, no image runs
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Run.KU_02_with_no_grants_no_image_is_permitted
    And prism-code check has Lean's kernel prove Kappa.Run.KU_02_with_no_grants_no_image_runs
    Then prism-code build replays the hub vectors

  @KU-03 @build
  Scenario: The first check that fails is the one named
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Run.KU_03_blocks_are_named_first
    And prism-code check has Lean's kernel prove Kappa.Run.KU_03_then_the_kind
    And prism-code check has Lean's kernel prove Kappa.Run.KU_03_then_the_executable
    And prism-code check has Lean's kernel prove Kappa.Run.KU_03_then_the_pin
    And prism-code check has Lean's kernel prove Kappa.Run.KU_03_then_an_unknown_need
    And prism-code check has Lean's kernel prove Kappa.Run.KU_03_then_the_platform
    And prism-code check has Lean's kernel prove Kappa.Run.KU_03_then_permission
    Then prism-code build replays the hub vectors

  @KU-04 @build
  Scenario: An image that passes every check runs
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Run.KU_04_an_image_that_passes_every_check_runs
    Then prism-code build replays the hub vectors

  @KU-05 @build
  Scenario: A skill is not run as an image
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Run.KU_05_a_skill_is_not_run_as_an_image
    Then prism-code build replays the hub vectors

  @KU-06 @build
  Scenario: A pinned runner does not permit the image it runs
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Run.KU_06_a_pinned_runner_does_not_permit_the_image
    Then prism-code build replays the hub vectors

  @KU-07 @build
  Scenario: Permission for an image from one place does not count for another place
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Run.KU_07_permission_for_the_same_image_from_elsewhere_does_not_count
    Then prism-code build replays the hub vectors

  @KU-08 @build
  Scenario: An image for another processor is refused before it runs
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Run.KU_08_an_image_for_another_processor_is_refused_before_it_runs
    Then prism-code build replays the hub vectors

  @KU-09 @build
  Scenario: A need the reader does not know is refused, not skipped
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Run.KU_09_an_unknown_need_is_refused_and_not_skipped
    Then prism-code build replays the hub vectors

  @KU-10 @build
  Scenario: An image that states no need is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Run.KU_10_an_image_that_states_no_need_is_refused
    Then prism-code build replays the hub vectors

  @KU-11 @build
  Scenario: Only a permission for this image from this place is called allowed
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Run.KU_11_only_a_grant_for_this_place_is_called_allowed
    Then prism-code build replays the hub vectors

  @KU-12 @build
  Scenario: An image not allowed is told apart from one allowed from another place
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Run.KU_12_an_image_not_allowed_anywhere_is_called_so
    And prism-code check has Lean's kernel prove Kappa.Run.KU_12_an_image_allowed_elsewhere_is_called_so
    Then prism-code build replays the hub vectors

  @KU-13 @build
  Scenario: The places an image is allowed from are named
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Run.KU_13_the_places_allowed_before_are_named
    Then prism-code build replays the hub vectors

  @KU-14 @build
  Scenario: Allowing a new place adds it beside the old one
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Run.KU_14_a_yes_to_a_new_place_allows_it
    And prism-code check has Lean's kernel prove Kappa.Run.KU_14_a_yes_to_a_new_place_keeps_the_old_one
    Then prism-code build replays the hub vectors

  @KU-15 @build
  Scenario: An image refused for its permission never runs
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Run.KU_15_a_refusal_of_permission_is_never_a_yes
    Then prism-code build replays the hub vectors

  @KU-16 @build
  Scenario: Dropping a permission from the list drops what it permitted
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Run.KU_16_dropping_a_place_drops_its_permission
    And prism-code check has Lean's kernel prove Kappa.Run.KU_16_dropping_an_image_drops_its_permission
    Then prism-code build replays the hub vectors

  @KU-17 @build
  Scenario: After one place, or every place of an image, is taken away, the list no longer permits it
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Run.KU_17_a_place_taken_away_is_not_permitted
    And prism-code check has Lean's kernel prove Kappa.Run.KU_17_an_image_taken_away_is_permitted_from_no_place
    Then prism-code build replays the hub vectors

  @KU-18 @build
  Scenario: An image never runs from a place taken away, nor from any place once the image is
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Run.KU_18_an_image_never_runs_from_a_place_taken_away
    And prism-code check has Lean's kernel prove Kappa.Run.KU_18_an_image_taken_away_never_runs_from_any_place
    Then prism-code build replays the hub vectors

  @KU-19 @build
  Scenario: A list that does not move the head changes nothing
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Run.KU_19_a_list_that_does_not_move_the_head_changes_nothing
    Then prism-code build replays the hub vectors

  @KU-20 @build
  Scenario: A list that does not move the head never brings back what was taken away
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Run.KU_20_a_list_that_does_not_move_the_head_never_brings_a_place_back
    And prism-code check has Lean's kernel prove Kappa.Run.KU_20_a_list_that_does_not_move_the_head_never_brings_an_image_back
    Then prism-code build replays the hub vectors

  @KU-21 @build
  Scenario: Only the step named moved moves the head
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Run.KU_21_only_moved_moves_the_head
    And prism-code check has Lean's kernel prove Kappa.Run.KU_21_already_does_not_move_the_head
    And prism-code check has Lean's kernel prove Kappa.Run.KU_21_older_does_not_move_the_head
    And prism-code check has Lean's kernel prove Kappa.Run.KU_21_conflict_does_not_move_the_head
    And prism-code check has Lean's kernel prove Kappa.Run.KU_21_untrusted_does_not_move_the_head
    And prism-code check has Lean's kernel prove Kappa.Run.KU_21_missing_does_not_move_the_head
    And prism-code check has Lean's kernel prove Kappa.Run.KU_21_signature_does_not_move_the_head
    Then prism-code build replays the hub vectors

  @KU-22 @build
  Scenario: Taking one permission away leaves the others, and a new yes allows it again
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Run.KU_22_taking_one_place_away_keeps_the_other
    And prism-code check has Lean's kernel prove Kappa.Run.KU_22_taking_one_image_away_keeps_the_other
    And prism-code check has Lean's kernel prove Kappa.Run.KU_22_a_new_yes_after_a_removal_allows_it_again
    Then prism-code build replays the hub vectors

  @KU-23 @build
  Scenario: A first list permits nothing on a device until it is confirmed there
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Run.KU_23_a_list_not_confirmed_here_permits_nothing
    And prism-code check has Lean's kernel prove Kappa.Run.KU_23_no_image_runs_by_a_list_not_confirmed_here
    Then prism-code build replays the hub vectors

  @KU-24 @build
  Scenario: A yes confirms only the list that was shown
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Run.KU_24_without_the_persons_yes_no_list_is_confirmed
    And prism-code check has Lean's kernel prove Kappa.Run.KU_24_a_yes_to_another_list_does_not_confirm_this_one
    And prism-code check has Lean's kernel prove Kappa.Run.KU_24_a_yes_to_the_list_shown_confirms_it
    Then prism-code build replays the hub vectors

  @KU-25 @build
  Scenario: Two answers are a yes only when both are
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Run.KU_25_two_answers_are_a_yes_only_when_both_are
    Then prism-code build replays the hub vectors

  @KU-26 @build
  Scenario: While two lists differ, an image runs only if both permit it
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Run.KU_26_while_two_lists_differ_an_image_runs_only_if_both_permit_it
    Then prism-code build replays the hub vectors

  @KU-27 @build
  Scenario: While two lists differ, what was taken away in either stays away
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Run.KU_27_a_place_taken_away_in_the_list_held_stays_away
    And prism-code check has Lean's kernel prove Kappa.Run.KU_27_a_place_taken_away_in_the_other_list_stays_away
    And prism-code check has Lean's kernel prove Kappa.Run.KU_27_an_image_taken_away_in_the_list_held_stays_away
    And prism-code check has Lean's kernel prove Kappa.Run.KU_27_an_image_taken_away_in_the_other_list_stays_away
    Then prism-code build replays the hub vectors

  @KU-28 @build
  Scenario: A settled list keeps only entries both lists permit
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Run.KU_28_settling_keeps_a_permission_only_if_both_lists_permit_it
    And prism-code check has Lean's kernel prove Kappa.Run.KU_28_every_permission_kept_is_in_both_lists
    And prism-code check has Lean's kernel prove Kappa.Run.KU_28_a_settled_list_holds_only_what_both_lists_permit
    Then prism-code build replays the hub vectors

  @KU-29 @build
  Scenario: Settling keeps what both lists permit and drops what one took away
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Run.KU_29_settling_keeps_what_both_permit
    And prism-code check has Lean's kernel prove Kappa.Run.KU_29_settling_drops_what_one_took_away
    Then prism-code build replays the hub vectors

  @KU-30 @build
  Scenario: Only a conflict sets two lists apart
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Run.KU_30_only_a_conflict_sets_two_lists_apart
    And prism-code check has Lean's kernel prove Kappa.Run.KU_30_moved_does_not_set_two_lists_apart
    And prism-code check has Lean's kernel prove Kappa.Run.KU_30_already_does_not_set_two_lists_apart
    And prism-code check has Lean's kernel prove Kappa.Run.KU_30_older_does_not_set_two_lists_apart
    And prism-code check has Lean's kernel prove Kappa.Run.KU_30_untrusted_does_not_set_two_lists_apart
    And prism-code check has Lean's kernel prove Kappa.Run.KU_30_missing_does_not_set_two_lists_apart
    And prism-code check has Lean's kernel prove Kappa.Run.KU_30_signature_does_not_set_two_lists_apart
    Then prism-code build replays the hub vectors

  @KU-31 @build
  Scenario: While two lists differ, what only one permits is called so and never called allowed
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Run.KU_31_while_two_lists_differ_only_what_both_permit_is_called_allowed
    And prism-code check has Lean's kernel prove Kappa.Run.KU_31_a_place_only_one_list_permits_is_called_so
    And prism-code check has Lean's kernel prove Kappa.Run.KU_31_an_image_neither_list_permits_is_called_so
    Then prism-code build replays the hub vectors

  @KU-32 @build
  Scenario: The list of what differs holds nothing both lists permit
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Run.KU_32_what_both_lists_permit_is_left_out
    And prism-code check has Lean's kernel prove Kappa.Run.KU_32_nothing_kept_as_differing_is_in_both_lists
    And prism-code check has Lean's kernel prove Kappa.Run.KU_32_the_differing_list_holds_nothing_both_permit
    Then prism-code build replays the hub vectors

  @KU-33 @build
  Scenario: Three lists settled in two orders give the same answers
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Run.KU_33_three_lists_in_one_order_what_all_three_permit_runs
    And prism-code check has Lean's kernel prove Kappa.Run.KU_33_three_lists_in_another_order_what_all_three_permit_runs
    And prism-code check has Lean's kernel prove Kappa.Run.KU_33_three_lists_in_one_order_what_one_took_away_does_not
    And prism-code check has Lean's kernel prove Kappa.Run.KU_33_three_lists_in_another_order_what_one_took_away_does_not
    Then prism-code build replays the hub vectors
