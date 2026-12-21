Feature: kappa-room

  Who gets what of the device: which start is decided next, whether it starts, waits or is refused, which machine gives
  way, what a machine inside another may take, what a machine may reach, and where a machine is placed. It asks the
  device rules and restates none. A yes-or-no fact is 1 yes, 2 no, 0 missing, and a missing fact permits nothing.
  Left out: whether those facts are true, storage and which blocks are kept. Nothing asks these rules yet.

  @KRO-01 @build
  Scenario: A machine gives way for room only while it runs and is known to be neither in front nor at work, with no unsaved work and no sleep left unanswered for this start; an agent never displaces the machine of the person; a temporary one is dropped, one that may be kept sleeps, and any other stays. Left out: whether the facts handed in are true, and unsaved work the machine does not report; any missing fact means the machine stays
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Room.KRO_01_a_machine_that_is_not_running_never_gives_way
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_01_a_machine_not_known_to_be_out_of_front_and_idle_never_gives_way
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_01_a_machine_with_unsaved_work_or_an_unanswered_sleep_never_gives_way
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_01_an_agent_never_displaces_the_persons_machine
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_01_a_temporary_machine_is_dropped
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_01_a_machine_that_may_be_kept_sleeps
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_01_and_a_machine_that_may_not_be_kept_stays
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_01_a_missing_fact_never_lets_a_machine_give_way
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_01_no_machine_gives_way_to_one_ranked_below_its_owner
    Then prism-code build replays the hub vectors

  @KRO-02 @build
  Scenario: Of two machines that may give way, a temporary one goes before one that is kept, and otherwise the one unused longer goes first; two machines are never each before the other. Left out: how long a machine was unused, which is handed in
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Room.KRO_02_a_temporary_machine_goes_before_one_that_is_kept
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_02_a_kept_machine_never_goes_before_a_temporary_one
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_02_otherwise_the_one_unused_longer_goes_first
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_02_and_no_other_goes_first
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_02_two_machines_are_never_each_before_the_other
    Then prism-code build replays the hub vectors

  @KRO-03 @build
  Scenario: The person goes first, but after three of the starts of the person in a row the other line is decided next; the other line passes the person only then or when the person is known not to wait; a start whose turn it is never waits once it can be decided; and the count moves by at most one and never passes four. Left out: who counts as the person, which the session rules decide, and the order of kinds, which is the device rule; with a missing answer on who waits nobody is passed
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Room.KRO_03_after_three_of_the_persons_starts_the_other_line_is_decided_next
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_03_before_that_the_person_goes_first
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_03_with_the_person_known_not_to_wait_the_other_line_is_decided
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_03_and_otherwise_nobody_is_chosen
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_03_the_other_line_passes_the_person_only_when_its_turn_has_come_or_the_person_does_not_wait
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_03_only_a_start_that_waits_and_can_be_decided_is_chosen
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_03_a_decision_for_the_other_line_starts_the_count_again
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_03_with_the_other_line_known_to_be_empty_the_count_starts_again
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_03_a_decision_for_the_person_adds_exactly_one
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_03_and_otherwise_the_count_stays
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_03_the_count_never_passes_four
    Then prism-code build replays the hub vectors

  @KRO-04 @build
  Scenario: A start is asked about only when it is known not to be withdrawn, its app is known to have no machine, its cost is known, no running machine is of unknown cost, and it is first in its line; each refusal has its own answer. Left out: whether a start was withdrawn or the app has a machine, which the record of Kappa.Machine says; any of these answers missing means the start waits
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Room.KRO_04_a_withdrawn_start_is_never_started
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_04_an_app_never_gets_a_second_machine
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_04_a_machine_of_unknown_cost_is_refused
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_04_a_start_with_any_answer_missing_or_not_first_in_line_waits
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_04_and_otherwise_the_start_is_asked_about
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_04_a_missing_answer_never_lets_a_start_be_asked_about
    Then prism-code build replays the hub vectors

  @KRO-05 @build
  Scenario: Whether a machine can ever run on this device is the answer of the device rule and no second one: a machine that names nothing, wants more threads than the device has for work or more memory than one wish may name is refused at once and never waits. Left out: the threads for work and the ceiling, which are the answers of the device rule, and reading the description
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Room.KRO_05_a_machine_the_device_rule_says_names_nothing_is_refused_as_of_unknown_cost
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_05_a_machine_the_device_rule_says_has_too_many_threads_is_refused_at_once
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_05_a_machine_the_device_rule_says_is_too_large_is_refused_at_once
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_05_and_what_the_device_rule_says_fits_is_not_refused_for_its_size
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_05_the_room_refuses_for_size_exactly_what_the_device_rule_refuses
    Then prism-code build replays the hub vectors

  @KRO-06 @build
  Scenario: With memory and threads free a start is told to start; unless no machine is known to be on its way to sleep it waits for that; unless the limit is known not to rise it waits; sleep is asked for only when it can make enough of both; and no room is said only when it cannot. Left out: which machines give way, which the rule above decides one by one; with a missing answer on a sleep under way or on a limit that may rise the start waits
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Room.KRO_06_a_start_with_memory_and_threads_free_is_told_to_start
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_06_unless_no_machine_is_going_to_sleep_the_start_waits_for_it
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_06_unless_the_limit_cannot_rise_the_start_waits
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_06_sleep_is_asked_for_when_it_can_make_enough
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_06_and_no_room_is_said_only_when_sleep_cannot_make_enough
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_06_a_start_never_takes_more_memory_or_threads_than_are_free
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_06_no_machine_is_put_to_sleep_or_refused_while_the_limit_may_still_rise
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_06_two_starts_never_both_take_the_last_room
    Then prism-code build replays the hub vectors

  @KRO-07 @build
  Scenario: The answer to a start is the first of the three that is not a yes: whether it is asked about, its size, then the room; and only a start that is allowed takes room. Left out: nothing; it only puts the three answers in order
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Room.KRO_07_what_keeps_a_start_from_being_asked_about_is_said_first
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_07_then_its_size
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_07_then_the_room
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_07_a_start_that_is_allowed_adds_exactly_its_own_memory
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_07_and_any_other_answer_takes_nothing
    Then prism-code build replays the hub vectors

  @KRO-08 @build
  Scenario: Split work never passes a machine ahead of it: a job waits for a machine ahead only while that machine is known not to run and the job is known to end, and otherwise leaves the part of that machine free. Left out: who is ahead, which is handed in as places in the line; with a missing answer the job leaves the room free
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Room.KRO_08_a_machine_earlier_in_line_or_older_at_the_same_place_is_ahead_of_a_job
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_08_and_no_other_machine_is
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_08_a_job_waits_for_a_machine_ahead_that_does_not_run_while_the_job_will_end
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_08_and_in_no_other_case
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_08_with_no_machine_known_to_be_ahead_a_job_may_take_all_that_is_free
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_08_a_job_takes_nothing_where_the_part_ahead_needs_all_that_is_free
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_08_and_otherwise_exactly_what_is_free_less_the_part_ahead
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_08_a_job_leaves_room_for_the_machine_ahead_of_it
    Then prism-code build replays the hub vectors

  @KRO-09 @build
  Scenario: A machine inside another is cut from the share of its parent: it starts only while the children together stay within that share, and its depth changes nothing else. Left out: that a parent and its children are recorded, which Kappa.Machine does not do yet, and what a child may reach, which the rights rules decide; with a missing answer on whether there is a parent the machine waits
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Room.KRO_09_a_machine_known_to_have_no_parent_is_not_judged_here
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_09_with_no_answer_on_a_parent_the_machine_waits
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_09_a_child_of_unknown_cost_is_refused
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_09_a_child_within_what_its_parent_has_left_may_start
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_09_and_a_child_that_asks_for_more_is_refused
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_09_the_children_together_never_pass_their_parents_share
    Then prism-code build replays the hub vectors

  @KRO-10 @build
  Scenario: The room refuses a destination it does not name before the link is looked at; with no link nothing is reached; a connection not known to stay inside, of a kind the host cannot carry itself, is made only through a device on the same log of the person, never a hired relay; and a machine never gets more of the link than it wished or than is free. Left out: which address may be reached, which the rights rules decide; the yes of the person, which is the reach rule of Kappa.Machine, so not refused here is not yet a go; for content by address, which holder is asked and in what order, which the pull plan of Kappa.Container decides; and enforcement on real destinations, which is open. A missing answer on whether a connection is outside counts as outside
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Room.KRO_10_nothing_is_reached_unless_the_room_names_it
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_10_nothing_is_reached_without_a_link
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_10_a_connection_the_host_cannot_carry_goes_only_through_one_of_the_persons_own_devices
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_10_and_otherwise_the_room_does_not_refuse_it
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_10_an_unnamed_destination_is_refused_whatever_the_link_is
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_10_a_relay_or_a_missing_answer_does_not_carry_an_outside_connection
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_10_what_is_not_named_gets_no_part_of_the_link
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_10_and_what_is_named_gets_exactly_the_grant_of_the_device_rule
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_10_a_machine_never_gets_more_of_the_link_than_it_wished_or_than_is_free
    Then prism-code build replays the hub vectors

  @KRO-11 @build
  Scenario: A described machine is placed on this device when it fits and there is known to be room, else on another of the own devices of the person that it is known to fit, else it waits here if it fits here, else it is placed nowhere; and a hired holder is used only where the room names it. Left out: whether another device is on the log of the person, which the session rules decide, and moving the machine, which the leave rule of Kappa.Machine decides; any missing answer places the machine nowhere else
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Room.KRO_11_a_machine_that_fits_here_with_room_runs_here
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_11_else_it_goes_to_another_of_the_persons_own_devices_that_it_fits
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_11_else_it_waits_here_if_it_fits_here
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_11_and_otherwise_it_is_placed_nowhere
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_11_a_hired_holder_is_used_only_where_the_room_names_it
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_11_this_device_the_persons_own_devices_and_public_holders_are_holders
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_11_and_no_other_number_is_a_holder
    Then prism-code build replays the hub vectors

  @KRO-12 @build
  Scenario: Each refusal the room rules give has exactly one name. Left out: numbers this rule set does not give, which are tried and not proved
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Room.KRO_12_answer_201_is_named_too_large
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_12_answer_202_is_named_withdrawn
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_12_answer_203_is_named_has_a_machine
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_12_answer_204_is_named_no_room
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_12_answer_205_is_named_cost_unknown
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_12_answer_207_is_named_too_many_threads
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_12_answer_209_is_named_more_than_the_parent_has
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_12_answer_210_is_named_not_named
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_12_answer_211_is_named_no_link
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_12_answer_212_is_named_no_second_device
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_12_answer_0_is_named_nothing
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_12_answer_206_is_named_nothing
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_12_answer_208_is_named_nothing
    Then prism-code build replays the hub vectors

  @KRO-13 @build
  Scenario: Placement follows the placement policy: a machine never goes to another device the policy refuses, the policy only narrows placement, and nothing is placed when this device's policy is unknown
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Room.KRO_13_a_machine_never_goes_to_another_device_its_placement_policy_refuses, Kappa.Room.KRO_13_the_placement_policy_only_narrows_placement, Kappa.Room.KRO_13_nothing_is_placed_when_this_devices_policy_is_unknown, Kappa.Room.KRO_13_this_device_keeps_a_machine_waiting_here_though_another_device_fits, Kappa.Room.KRO_13_private_cloud_sends_it_to_the_persons_other_device, Kappa.Room.KRO_13_a_private_cloud_persons_machine_set_to_this_device_waits_here, Kappa.Room.KRO_13_hybrid_cloud_runs_it_here_when_it_fits_with_room
    Then prism-code build replays the hub vectors

  @KRO-14 @build
  Scenario: Two devices of the person connect on the cheapest path that opened: the same network, then a direct path, then a reachable device of the person's own, then a relay the person names, then small objects through the meeting relay, else they wait. Under Disconnected nothing leaves the device; a path opens only to a device the chain names; no relay path carries unsealed bytes; the meeting relay carries only what fits its limit. Left out: whether the facts handed in are true, the relay's limits as figures, which are open, and how fast any path is; a missing fact opens no path
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Room.KRO_14_nothing_leaves_the_device_under_disconnected
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_14_a_preset_not_told_opens_nothing
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_14_a_path_opens_only_to_a_device_the_chain_names
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_14_under_any_cloud_preset_a_named_device_passes_the_gate
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_14_the_persons_own_device_carries_only_sealed_bytes
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_14_a_named_relay_carries_only_sealed_bytes
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_14_the_meeting_relay_carries_only_sealed_bytes
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_14_the_meeting_relay_carries_only_what_fits_its_limit
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_14_the_same_network_opens_only_when_told_yes
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_14_a_direct_path_opens_only_when_told_yes
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_14_the_persons_own_device_carries_only_when_told_yes
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_14_a_named_relay_carries_only_when_told_yes
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_14_the_same_network_is_never_skipped
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_14_a_direct_path_that_opened_is_never_skipped
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_14_the_persons_own_device_goes_before_a_named_relay
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_14_with_no_path_told_yes_the_device_waits
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_14_the_answer_is_the_gates_refusal_or_else_the_path_that_opened
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_14_example_a_device_on_the_same_network_is_reached_there
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_14_example_a_relay_is_allowed_under_private_cloud
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_14_example_a_named_relay_carries_when_no_own_device_can
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_14_example_a_small_object_goes_through_the_meeting_relay
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_14_example_unsealed_bytes_never_take_a_relay
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_14_example_disconnected_reaches_nobody_even_on_the_same_network
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_14_example_a_missing_preset_opens_nothing
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_14_example_a_device_outside_the_chain_is_never_reached
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_14_example_a_missing_answer_is_not_a_path

  @KRO-15 @build
  Scenario: Each refusal of the path rule has exactly one name. Left out: numbers this rule does not give
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Room.KRO_15_answer_250_is_named_disconnected
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_15_answer_251_is_named_preset_not_told
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_15_answer_252_is_named_not_in_the_chain
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_15_answer_253_is_named_not_sealed
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_15_answer_254_is_named_wait
    And prism-code check has Lean's kernel prove Kappa.Room.KRO_15_answer_1_is_named_nothing
