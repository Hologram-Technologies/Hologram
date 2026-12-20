Feature: kappa-machine

  The states of one Linux machine that belongs to one app, and the steps between them. The host finds the facts and
  hands them in; the model decides. Left out: whether those facts are true, how many machines run and which one sleeps
  first, when the files are saved, and everything that happens inside the machine. Nothing asks these rules yet.

  @KMA-01 @build
  Scenario: A machine moves only by listed steps: a need ends waiting, starting, running or refused, only a waiting machine is given room, only a running one shuts down, only a running or starting one breaks off, only a waiting need is withdrawn, and each of these refuses a removed machine. Left out: whether the state handed in is the true one
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Machine.KMA_01_a_need_ends_waiting_on_its_way_or_running
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_01_a_need_never_runs_a_machine_by_itself
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_01_a_need_never_takes_room_by_itself
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_01_only_a_waiting_machine_is_given_room
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_01_room_answers_starting_or_a_refusal
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_01_only_a_running_machine_shuts_down
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_01_shutting_down_answers_stopped_or_a_refusal
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_01_a_machine_broken_off_is_never_called_running
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_01_only_a_running_or_starting_machine_breaks_off
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_01_a_withdrawn_need_never_starts
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_01_only_a_waiting_need_is_withdrawn
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_01_a_start_broken_off_is_asleep_again
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_01_a_run_broken_off_is_asleep_again
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_01_a_withdrawn_need_is_asleep_again
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_01_a_start_broken_off_is_stopped_again
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_01_a_run_broken_off_is_stopped_again
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_01_a_withdrawn_need_is_stopped_again
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_01_a_start_broken_off_is_new_again
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_01_a_run_broken_off_is_new_again
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_01_a_withdrawn_need_is_new_again
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_01_a_removed_machine_is_refused_by_needState
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_01_a_removed_machine_is_refused_by_roomState
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_01_a_removed_machine_is_refused_by_shutState
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_01_a_removed_machine_is_refused_by_brokeState
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_01_a_removed_machine_is_refused_by_withdrawState
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_01_a_need_in_any_other_state_is_refused
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_01_breaking_off_answers_new_asleep_stopped_or_a_refusal
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_01_withdrawing_answers_new_asleep_stopped_or_a_refusal
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_01_room_given_starts_a_waiting_machine
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_01_a_running_machine_shuts_down
    Then prism-code build replays the hub vectors

  @KMA-02 @build
  Scenario: A machine comes to run only from starting, for its own app, held here, with every piece here and right, from the release the take rule answers take or keep for, and with its engine awake; every other case is still starting or refused under its own name. Left out: how these facts are found, and whether a saved memory was used before
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Machine.KMA_02_another_apps_machine_never_runs
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_02_a_machine_held_elsewhere_never_runs
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_02_a_machine_in_another_setup_never_runs
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_02_a_machine_whose_engine_has_not_answered_never_runs
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_02_a_machine_with_a_missing_piece_never_runs
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_02_a_machine_with_a_wrong_piece_never_runs
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_02_starting_answers_a_named_refusal_or_what_its_tail_answers
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_02_the_tail_answers_not_ready_still_starting_or_what_the_record_answers
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_02_the_record_answers_run_resume_or_a_named_refusal
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_02_the_parent_answers_yes_or_a_named_refusal
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_02_only_a_starting_machine_comes_to_run
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_02_a_whole_machine_runs
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_02_a_whole_machine_waits_for_its_engine
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_02_another_apps_machine_is_refused_as_such
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_02_a_machine_that_is_not_starting_is_refused_as_such
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_02_a_machine_held_elsewhere_is_refused_as_such
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_02_a_machine_in_another_setup_is_refused_as_such
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_02_a_missing_piece_is_refused_as_such
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_02_a_wrong_piece_is_refused_as_such
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_02_a_machine_whose_engine_has_not_answered_is_still_starting
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_02_a_machine_that_passes_every_question_runs
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_02_a_fresh_boot_of_the_release_head_is_ready_to_run
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_02_when_every_check_passes_the_start_answers_as_its_tail
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_02_a_start_goes_on_only_when_the_take_rule_answers_take_or_keep
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_02_a_start_never_answers_the_take_rules_not_whole
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_02_a_missing_fact_about_the_image_never_starts_a_machine
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_02_a_fresh_boot_with_no_image_fact_never_runs
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_02_a_start_is_refused_for_its_pieces_exactly_when_they_are_not_whole
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_02_pieces_are_whole_exactly_when_all_are_here_and_match
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_02_the_last_whole_record_is_kept_exactly_when_the_new_is_not_whole
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_02_a_machine_starts_from_the_release_it_keeps
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_02_a_machine_whose_release_was_withdrawn_is_refused
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_02_a_start_through_the_route_asks_the_take_rule
    Then prism-code build replays the hub vectors

  @KMA-03 @build
  Scenario: A running machine goes to sleep only when its state is sealed and its pieces and its record are kept; every other case is refused under its own name. Left out: how a state is sealed and how it is stored
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Machine.KMA_03_no_machine_sleeps_without_its_pieces_kept
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_03_no_machine_sleeps_without_its_record_kept
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_03_no_machine_sleeps_unsealed
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_03_only_an_awake_machine_goes_to_sleep
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_03_a_machine_kept_whole_sleeps
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_03_a_machine_that_does_not_run_is_refused_as_such
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_03_an_unsealed_state_is_refused_as_such
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_03_pieces_not_kept_are_refused_as_such
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_03_a_record_not_kept_is_refused_as_such
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_03_a_machine_that_passes_every_question_sleeps
    Then prism-code build replays the hub vectors

  @KMA-04 @build
  Scenario: A new record takes the place of the last one only when it is whole, by the one rule of the release rules that keeps the last whole one. Left out: how it is found out that a record is whole
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Machine.KMA_04_a_record_that_is_not_whole_never_replaces_the_last
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_04_a_whole_record_replaces_the_last
    And prism-code check has Lean's kernel prove Kappa.Release.wholeOrLast_gives_the_new_when_whole
    And prism-code check has Lean's kernel prove Kappa.Release.wholeOrLast_keeps_the_last_unless_whole
    Then prism-code build replays the hub vectors

  @KMA-05 @build
  Scenario: Only the current holder's number writes, a take-over needs the person's yes and gives the next number, and after it no earlier number writes. Left out: that the number is read and stored in one step
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Machine.KMA_05_after_a_take_over_no_earlier_holder_writes
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_05_only_the_current_holder_writes
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_05_nobody_takes_over_without_the_persons_yes
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_05_the_current_holder_writes
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_05_any_other_holder_is_refused_as_such
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_05_a_take_over_is_the_next_number
    Then prism-code build replays the hub vectors

  @KMA-06 @build
  Scenario: A machine reaches one of the five listed kinds of thing only after a yes given by the person, for this app, for a version that asks for no more; every other case is refused under its own name. Left out: which address or folder, and that the yes came from the person
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Machine.KMA_06_nothing_is_reached_without_a_yes
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_06_nothing_is_reached_by_a_yes_not_given_by_the_person
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_06_nothing_is_reached_by_a_yes_given_to_another_app
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_06_a_version_that_asks_for_more_reaches_nothing_until_asked_again
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_06_a_new_machine_reaches_nothing
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_06_what_the_person_allowed_is_reached
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_06_an_unknown_kind_is_refused
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_06_an_unknown_kind_is_refused_as_such
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_06_a_missing_yes_is_refused_as_such
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_06_a_yes_not_given_by_the_person_is_refused_as_such
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_06_a_yes_for_another_app_is_refused_as_such
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_06_a_version_that_asks_for_more_is_refused_as_such
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_06_every_listed_kind_is_reached_after_its_yes
    Then prism-code build replays the hub vectors

  @KMA-07 @build
  Scenario: Exactly the four listed kinds of message cross from a machine; any other is refused. Left out: what a message says
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Machine.KMA_07_only_the_four_listed_messages_cross
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_07_each_listed_message_crosses
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_07_any_other_message_is_refused_as_such
    Then prism-code build replays the hub vectors

  @KMA-08 @build
  Scenario: What a machine says counts as said, never as proved, and no window of a machine is shown while a question of Hologram is on the screen. Left out: how it is found out where a message or a window comes from
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Machine.KMA_08_what_a_machine_says_is_never_called_proved
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_08_a_machine_never_covers_a_question
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_08_what_a_machine_says_counts_as_said
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_08_what_hologram_says_keeps_its_word
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_08_a_machine_over_a_question_is_refused_as_such
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_08_without_a_question_a_machine_may_be_shown
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_08_holograms_own_windows_may_be_shown
    Then prism-code build replays the hub vectors

  @KMA-09 @build
  Scenario: A private state leaves only sealed and only to the person's own device, and nothing leaves that the fleet's sharing rule refuses: 0 is that rule's yes and every other number is refused. Left out: how a state is marked private, whose device it is, and that a missing answer never arrives as 0, which the code that calls this rule must see to
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Machine.KMA_09_private_state_never_leaves_unsealed
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_09_private_state_never_leaves_to_another_persons_device
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_09_nothing_leaves_that_the_sharing_rule_refuses
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_09_nothing_leaves_that_this_rule_refuses
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_09_a_sealed_state_goes_to_the_persons_own_device
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_09_a_state_that_is_not_private_still_needs_the_sharing_rule
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_09_an_unsealed_private_state_is_refused_as_such
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_09_a_private_state_for_another_device_is_refused_as_such
    Then prism-code build replays the hub vectors

  @KMA-10 @build
  Scenario: Only a machine at rest is deleted, and only with the person's yes or when it is marked temporary. Left out: that the yes came from the person, and that the mark was set when the machine was made
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Machine.KMA_10_work_is_never_deleted_without_the_persons_yes
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_10_a_machine_that_runs_or_is_on_its_way_is_never_deleted
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_10_a_machine_not_at_rest_is_refused_as_such
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_10_without_a_yes_the_person_decides
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_10_with_the_persons_yes_a_machine_at_rest_is_deleted
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_10_a_temporary_machine_at_rest_is_deleted
    Then prism-code build replays the hub vectors

  @KMA-11 @build
  Scenario: Each refusal of a machine has its own name. Left out: the sentence a person reads
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Machine.KMA_11_170_has_no_name
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_11_176_has_no_name
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_11_refusal_195_has_its_name
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_11_refusal_196_has_its_name
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_11_refusal_197_has_its_name
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_11_refusal_198_has_its_name
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_11_refusal_199_has_its_name
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_11_refusal_200_has_its_name
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_11_refusal_203_has_its_name
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_11_refusal_204_has_its_name
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_11_refusal_205_has_its_name
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_11_refusal_206_has_its_name
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_11_207_has_no_name
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_11_refusal_201_has_its_name
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_11_202_has_no_name
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_11_refusal_219_has_its_name
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_11_refusal_220_has_its_name
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_11_refusal_221_has_its_name
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_11_refusal_222_has_its_name
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_11_refusal_223_has_its_name
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_11_224_has_no_name
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_11_refusal_171_has_its_name
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_11_refusal_172_has_its_name
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_11_refusal_173_has_its_name
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_11_refusal_174_has_its_name
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_11_refusal_175_has_its_name
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_11_refusal_177_has_its_name
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_11_refusal_178_has_its_name
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_11_refusal_179_has_its_name
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_11_refusal_180_has_its_name
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_11_refusal_181_has_its_name
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_11_refusal_182_has_its_name
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_11_refusal_183_has_its_name
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_11_refusal_184_has_its_name
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_11_refusal_185_has_its_name
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_11_refusal_186_has_its_name
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_11_refusal_187_has_its_name
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_11_refusal_188_has_its_name
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_11_refusal_189_has_its_name
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_11_refusal_190_has_its_name
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_11_refusal_191_has_its_name
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_11_refusal_192_has_its_name
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_11_refusal_193_has_its_name
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_11_refusal_194_has_its_name
    Then prism-code build replays the hub vectors

  @KMA-12 @build
  Scenario: Inside the installed app its own engine is used, outside it the browser's; one that is not ready is refused and never replaced by the other. Left out: how it is found out that an engine is ready
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Machine.KMA_12_inside_the_app_the_browser_engine_is_never_used
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_12_outside_the_app_its_engine_is_never_used
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_12_an_engine_that_is_not_ready_is_never_used
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_12_inside_the_app_its_ready_engine_is_used
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_12_inside_the_app_an_engine_not_ready_is_refused_as_such
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_12_outside_the_app_the_ready_browser_engine_is_used
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_12_outside_the_app_an_engine_not_ready_is_refused_as_such
    Then prism-code build replays the hub vectors

  @KMA-13 @build
  Scenario: Setting, size, image and moment are never asked of the person; every other kind of decision is. Left out: whether a question was given its right kind
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Machine.KMA_13_nothing_outside_the_automatic_list_is_decided_without_the_person
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_13_no_setting_size_image_or_moment_is_asked
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_13_anything_else_is_asked
    Then prism-code build replays the hub vectors

  @KMA-14 @build
  Scenario: A machine whose app is gone takes no need, and the same app added again gets it back. Left out: deleting the app, and whether it is the same app
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Machine.KMA_14_a_machine_whose_app_is_gone_takes_no_need
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_14_the_same_app_added_again_gets_its_machine_back
    Then prism-code build replays the hub vectors

  @KMA-15 @build
  Scenario: A need at a machine at rest makes it wait for room, and a second need starts no second machine. Left out: two needs at the same moment, unless the state is read and stored in one step
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Machine.KMA_15_a_second_need_starts_no_second_machine
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_15_a_need_leaves_a_machine_that_runs_or_is_on_its_way_as_it_is
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_15_every_machine_at_rest_is_started_by_a_need
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_15_a_first_need_waits_for_room
    Then prism-code build replays the hub vectors

  @KMA-16 @build
  Scenario: A machine started by a machine is its child: it starts only while its parent runs, takes no reach its parent lacks, and never runs, waits for room or fetches while its parent does not; how deep it sits changes none of this. Left out: what a child may share with its parent, how a child is told its parent changed, and a parent keeping a child awake on purpose
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Machine.KMA_16_a_machine_known_to_have_no_parent_is_not_held_back
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_16_a_child_starts_only_while_its_parent_runs
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_16_a_missing_fact_about_the_parent_never_lets_a_machine_start
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_16_a_machine_runs_only_while_its_parent_runs_or_it_has_none
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_16_a_parent_says_yes_only_when_it_runs_or_there_is_none
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_16_a_child_whose_parent_sleeps_is_refused
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_16_a_child_whose_parent_runs_starts
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_16_a_parents_step_never_puts_a_child_to_sleep
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_16_a_child_never_runs_while_its_parent_does_not
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_16_a_child_never_waits_for_room_or_fetches_while_its_parent_does_not_run
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_16_a_parents_withdrawal_withdraws_every_child
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_16_a_running_parent_changes_no_child
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_16_a_child_holds_a_reach_only_when_its_parent_holds_it
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_16_a_grandchild_never_holds_a_reach_its_grandparent_lacks
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_16_a_parent_that_does_not_run_is_named
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_16_a_reach_the_parent_lacks_is_named
    Then prism-code build replays the hub vectors

  @KMA-17 @build
  Scenario: A machine with a saved record resumes from it, never boots fresh by default, and resumes only from the last whole record, made from the image it starts with, onto as many cores; a resume passes every rule a start passes, and a missing fact about the record never resumes. Left out: what a page is and how pages are fetched, converting a record between images, and the person choosing to boot fresh
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Machine.KMA_17_a_machine_resumes_only_from_a_record_of_the_image_it_starts_with
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_17_a_machine_resumes_only_onto_as_many_cores_as_its_record_was_made_on
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_17_an_unfinished_record_resumes_only_as_the_last_whole_one
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_17_an_unfinished_record_is_judged_by_the_last_whole_one
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_17_a_machine_with_a_record_never_boots_fresh_by_default
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_17_the_tail_runs_only_what_the_record_says_runs
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_17_a_machine_with_no_record_never_resumes
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_17_a_resume_passes_every_check_a_start_passes
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_17_a_resume_needs_the_parent_and_the_engine
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_17_a_record_with_no_saved_fact_never_resumes
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_17_a_record_with_no_wholeness_fact_never_resumes
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_17_a_record_with_no_cores_here_never_resumes
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_17_a_record_with_no_image_fact_never_resumes
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_17_a_machine_resumes_from_its_whole_record
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_17_a_machine_resumes_from_its_last_whole_record_when_the_new_one_is_unfinished
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_17_a_record_of_another_image_is_named
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_17_a_record_for_other_cores_is_named
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_17_an_unfinished_record_with_no_whole_one_before_it_is_named
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_17_a_record_nobody_told_about_is_named
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_17_a_fresh_boot_starts_only_the_image_the_release_takes
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_17_a_description_naming_another_image_is_named
    Then prism-code build replays the hub vectors

  @KMA-20 @build
  Scenario: A start on the κ engine path, where the run claims an end κ, goes on only with one core; more are refused as machine.one-core-only (204). A start on the KVM hardware path makes no end-κ claim and is not refused by this rule, only by HCI-104's limit. The rule is lifted on the engine path by ABT-21 (multi-core quanta) when it lands
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Machine.KMA_20_more_than_one_core_on_the_engine_path_is_refused
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_20_one_core_on_the_engine_path_answers_as_its_rules_do
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_20_the_hardware_path_is_never_refused_by_this_rule
    And prism-code check has Lean's kernel prove Kappa.Machine.KMA_20_a_two_core_start_on_the_engine_path_is_refused
    And prism-code check has Lean's kernel prove Hci.MachineStart.KMA_20_the_same_two_core_start_on_the_hardware_path_meets_only_the_host_limit
