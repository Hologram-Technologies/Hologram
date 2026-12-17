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
  Scenario: An empty list permits nothing, and an image its list does not permit never runs
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Run.KU_02_with_no_grants_no_image_is_permitted
    And prism-code check has Lean's kernel prove Kappa.Run.KU_02_an_image_its_list_does_not_permit_never_runs
    And prism-code check has Lean's kernel prove Kappa.Run.KU_02_with_an_empty_list_this_image_is_refused
    Then prism-code build replays the hub vectors

  @KU-03 @build
  Scenario: The first check that fails is the one named
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Run.KU_03_blocks_are_named_first
    And prism-code check has Lean's kernel prove Kappa.Run.KU_03_then_the_kind
    And prism-code check has Lean's kernel prove Kappa.Run.KU_03_then_the_executable
    And prism-code check has Lean's kernel prove Kappa.Run.KU_03_then_the_pin
    And prism-code check has Lean's kernel prove Kappa.Run.KU_03_then_needs_that_could_not_be_read
    And prism-code check has Lean's kernel prove Kappa.Run.KU_03_then_an_unknown_need
    And prism-code check has Lean's kernel prove Kappa.Run.KU_03_then_the_platform
    And prism-code check has Lean's kernel prove Kappa.Run.KU_03_then_permission
    Then prism-code build replays the hub vectors

  @KU-04 @build
  Scenario: An image that passes every check, in the example named, runs
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Run.KU_04_an_image_that_passes_every_check_runs
    Then prism-code build replays the hub vectors

  @KU-05 @build
  Scenario: In the example named, a skill is not run as an image
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Run.KU_05_a_skill_is_not_run_as_an_image
    Then prism-code build replays the hub vectors

  @KU-06 @build
  Scenario: In the example named, a pinned runner does not permit the image it runs
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Run.KU_06_a_pinned_runner_does_not_permit_the_image
    Then prism-code build replays the hub vectors

  @KU-07 @build
  Scenario: In the example named, permission for an image from one place does not count for another place
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Run.KU_07_permission_for_the_same_image_from_elsewhere_does_not_count
    Then prism-code build replays the hub vectors

  @KU-08 @build
  Scenario: In the example named, an image for another processor is refused before it runs
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Run.KU_08_an_image_for_another_processor_is_refused_before_it_runs
    Then prism-code build replays the hub vectors

  @KU-09 @build
  Scenario: In the examples named, a need the reader does not know is refused, not skipped, and so is one for privileged access
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Run.KU_09_an_unknown_need_is_refused_and_not_skipped
    And prism-code check has Lean's kernel prove Kappa.Run.KU_09_an_image_that_asks_for_privileged_access_is_refused
    Then prism-code build replays the hub vectors

  @KU-10 @build
  Scenario: An image that needs nothing special, in the example named, may run
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Run.KU_10_an_image_that_needs_nothing_special_may_run
    Then prism-code build replays the hub vectors

  @KU-11 @build
  Scenario: Only a permission for this image from this place is called allowed
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Run.KU_11_only_a_grant_for_this_place_is_called_allowed
    Then prism-code build replays the hub vectors

  @KU-12 @build
  Scenario: In the lists named, an image not allowed is told apart from one allowed from another place
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Run.KU_12_an_image_not_allowed_anywhere_is_called_so
    And prism-code check has Lean's kernel prove Kappa.Run.KU_12_an_image_allowed_elsewhere_is_called_so
    Then prism-code build replays the hub vectors

  @KU-13 @build
  Scenario: In the lists named, the places an image is allowed from are named
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Run.KU_13_the_places_allowed_before_are_named
    Then prism-code build replays the hub vectors

  @KU-14 @build
  Scenario: In the lists named, allowing a new place adds it beside the old one
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Run.KU_14_a_yes_to_a_new_place_allows_it
    And prism-code check has Lean's kernel prove Kappa.Run.KU_14_a_yes_to_a_new_place_keeps_the_old_one
    Then prism-code build replays the hub vectors

  @KU-15 @build
  Scenario: An image refused for its permission never runs
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Run.KU_15_a_refusal_of_permission_is_never_a_yes
    Then prism-code build replays the hub vectors

  @KU-19 @build
  Scenario: A list that does not move the head changes nothing
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Run.KU_19_a_list_that_does_not_move_the_head_changes_nothing
    Then prism-code build replays the hub vectors

  @KU-21 @build
  Scenario: Of the steps named, only the step named moved moves the head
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
  Scenario: In the lists named, what is taken away is not permitted, the others stay, and a new yes allows it again
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Run.KU_22_a_place_taken_away_is_not_permitted_in_this_list
    And prism-code check has Lean's kernel prove Kappa.Run.KU_22_an_image_taken_away_is_not_permitted_from_either_place_in_this_list
    And prism-code check has Lean's kernel prove Kappa.Run.KU_22_an_older_list_does_not_bring_this_place_back
    And prism-code check has Lean's kernel prove Kappa.Run.KU_22_taking_one_place_away_keeps_the_other
    And prism-code check has Lean's kernel prove Kappa.Run.KU_22_taking_one_image_away_keeps_the_other
    And prism-code check has Lean's kernel prove Kappa.Run.KU_22_a_new_yes_after_a_removal_allows_it_again
    Then prism-code build replays the hub vectors

  @KU-23 @build
  Scenario: A list not confirmed here changes nothing on this device, and an image the list in force does not permit never runs
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Run.KU_23_a_list_not_confirmed_here_changes_nothing
    And prism-code check has Lean's kernel prove Kappa.Run.KU_23_an_image_the_list_in_force_does_not_permit_never_runs
    And prism-code check has Lean's kernel prove Kappa.Run.KU_23_by_a_list_not_confirmed_here_this_image_is_refused
    Then prism-code build replays the hub vectors

  @KU-24 @build
  Scenario: Without the person's yes no list is confirmed, and in the lists named a yes confirms only the list that was shown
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

  @KU-29 @build
  Scenario: In the lists named, settling keeps what both permit and drops what one took away
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Run.KU_29_settling_keeps_what_both_permit
    And prism-code check has Lean's kernel prove Kappa.Run.KU_29_settling_drops_what_one_took_away
    Then prism-code build replays the hub vectors

  @KU-30 @build
  Scenario: Of the steps named, only a conflict sets two lists apart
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
  Scenario: While two lists differ, what only one permits is never called allowed, and in the lists named it is called so
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Run.KU_31_while_two_lists_differ_only_what_both_permit_is_called_allowed
    And prism-code check has Lean's kernel prove Kappa.Run.KU_31_a_place_only_one_list_permits_is_called_so
    And prism-code check has Lean's kernel prove Kappa.Run.KU_31_an_image_neither_list_permits_is_called_so
    Then prism-code build replays the hub vectors

  @KU-32 @build
  Scenario: In the lists named, the list of what differs holds what one list permits and not what both permit
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Run.KU_32_a_place_one_list_permits_is_in_this_differing_list
    And prism-code check has Lean's kernel prove Kappa.Run.KU_32_a_place_both_permit_is_not_in_this_differing_list
    Then prism-code build replays the hub vectors

  @KU-33 @build
  Scenario: In the lists named, three lists settled in two orders give the same answers
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Run.KU_33_three_lists_in_one_order_what_all_three_permit_runs
    And prism-code check has Lean's kernel prove Kappa.Run.KU_33_three_lists_in_another_order_what_all_three_permit_runs
    And prism-code check has Lean's kernel prove Kappa.Run.KU_33_three_lists_in_one_order_what_one_took_away_does_not
    And prism-code check has Lean's kernel prove Kappa.Run.KU_33_three_lists_in_another_order_what_one_took_away_does_not
    Then prism-code build replays the hub vectors

  @KU-34 @build
  Scenario: An image whose needs were not read never runs
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Run.KU_34_an_image_whose_needs_could_not_be_read_never_runs
    And prism-code check has Lean's kernel prove Kappa.Run.KU_34_needs_that_could_not_be_read_are_named
    Then prism-code build replays the hub vectors
