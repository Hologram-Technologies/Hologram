Feature: kappa-device

  The one account of the device a machine runs on: threads, memory, storage and the network link, found from what the
  browser or the desktop app tells and shared out by rule. The host finds the facts and hands them in; the model
  decides. Left out: whether those facts are true, and which machine sleeps or waits, which the room rules decide.
  Nothing asks these rules yet.

  @KDV-01 @build
  Scenario: At least one thread always works, the page keeps the threads set aside for it, and every other thread is used. Left out: whether the browser tells the true number of threads, and how many the page needs
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Device.KDV_01_there_is_always_one_thread_for_work
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_02_the_page_keeps_its_threads
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_03_every_other_thread_is_used
    Then prism-code build replays the hub vectors

  @KDV-02 @build
  Scenario: Memory for work is at most a quarter of what the device tells, a device that tells nothing is given a small fixed amount, and one wish names at most four times the pieces told, or 4 GB where nothing is told. The unit is a piece of 16 MB. Left out: how much memory is free, which no browser tells
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Device.KDV_04_at_most_a_quarter_of_the_memory_told
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_05_memory_not_told_is_never_read_as_plenty
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_31_a_single_wish_never_names_more_than_is_told_or_4_GB_where_nothing_is_told
    Then prism-code build replays the hub vectors

  @KDV-03 @build
  Scenario: The limit never passes the top, trouble lowers it and never raises it, and it rises a step while somebody waits. Left out: how trouble is noticed, and the size of a step
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Device.KDV_06_the_limit_never_passes_the_top
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_07_trouble_lowers_the_limit
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_08_the_limit_rises_while_somebody_waits
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_30_trouble_never_raises_the_limit
    Then prism-code build replays the hub vectors

  @KDV-04 @build
  Scenario: Nothing is promised twice: what machines and others hold plus a new grant never passes the limit, the part for machines and the others fit together, and a share given back is free again. Left out: that everyone reports what it holds
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Device.KDV_09_nothing_is_promised_twice
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_10_the_part_for_machines_and_the_others_fit_together
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_15_a_share_given_back_is_free_again
    Then prism-code build replays the hub vectors

  @KDV-05 @build
  Scenario: Who gets a part gets enough to work, who gets less than wished is told, nobody waits for what can never come, and work starts only with both threads and memory. Left out: whether the least a job names is true
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Device.KDV_11_who_gets_a_part_gets_enough_to_work
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_12_who_gets_less_is_told
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_13_nobody_waits_for_what_can_never_come
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_14_work_starts_only_with_threads_and_memory
    Then prism-code build replays the hub vectors

  @KDV-06 @build
  Scenario: No machine at work or in front is put to sleep for room, nothing sleeps while there is room, and an agent never sends the person's machine to sleep. Left out: unsaved work and a sleep that was not answered, which the room rules add
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Device.KDV_16_no_machine_at_work_or_in_front_is_put_to_sleep_for_room
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_17_nothing_sleeps_while_there_is_room
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_27_an_agent_never_sends_the_machine_of_the_person_to_sleep
    Then prism-code build replays the hub vectors

  @KDV-07 @build
  Scenario: The graphics chip is used only where it is there, the way is open, it gave the same answer here and was faster here. Left out: how the same answer and the time were found
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Device.KDV_18_the_chip_only_with_the_same_answer_and_faster_here
    Then prism-code build replays the hub vectors

  @KDV-08 @build
  Scenario: The person goes first, then Q and agents, then background work. Left out: fairness among many waiting starts, which the room rules decide
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Device.KDV_19_the_person_goes_first
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_20_q_and_agents_go_before_the_background
    Then prism-code build replays the hub vectors

  @KDV-09 @build
  Scenario: Never is said only when the device is too small for the machine; the machine rules are asked only with room and a place for one; no machine is put to sleep or refused while the limit can still rise; and a machine waits while all others are at work. Left out: which machine sleeps
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Device.KDV_21_never_is_said_only_when_the_device_is_too_small
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_22_the_machine_rules_are_asked_only_with_room_for_one
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_25_no_machine_is_put_to_sleep_or_refused_while_the_limit_can_still_rise
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_26_a_machine_waits_while_all_others_are_at_work
    Then prism-code build replays the hub vectors

  @KDV-10 @build
  Scenario: Nobody waits for a machine behind them or for work that never ends, and a job leaves room for the machine ahead of it. Left out: who is ahead, which is handed in
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Device.KDV_23_nobody_waits_for_a_machine_behind_him_or_for_what_never_ends
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_24_a_job_leaves_room_for_the_machine_ahead_of_it
    Then prism-code build replays the hub vectors

  @KDV-11 @build
  Scenario: Above the quarter only one who is alone, within the ceiling, and never after a refusal; after a refusal the quarter holds; and after two tabs that ended in such a try nothing above the quarter is tried. Left out: why a tab ended
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Device.KDV_28_above_the_quarter_only_alone_within_the_ceiling_and_never_after_a_refusal
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_29_after_a_refusal_the_quarter_holds
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_32_after_two_tabs_that_ended_in_a_try_nothing_above_the_quarter_is_tried
    Then prism-code build replays the hub vectors

  @KDV-12 @build
  Scenario: The store is never filled past its margin, a store the browser does not tell gives nothing, all that is left above the margin is free, and a save is taken whole or not at all. Left out: that the browser's figures are true, and what is saved
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Device.KDV_33_the_store_is_never_filled_past_its_margin
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_34_a_store_not_told_gives_nothing
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_35_all_that_is_left_above_the_margin_is_free
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_36_a_save_is_whole_or_not_at_all
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_37_a_save_that_fits_is_taken_whole
    Then prism-code build replays the hub vectors

  @KDV-13 @build
  Scenario: A store is called kept only when the browser promised to keep it, one not promised is called a store that may go, and one not told is called none. Left out: whether the browser keeps its promise
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Device.KDV_38_only_a_store_the_browser_promised_is_called_kept
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_39_a_promised_store_is_called_kept
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_40_a_store_not_promised_is_called_one_that_may_go
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_41_a_store_not_told_is_called_none
    Then prism-code build replays the hub vectors

  @KDV-14 @build
  Scenario: Offline is no link, a link the browser does not tell and a metered one are saving links, and open is said only of a link that is told, online and not metered. Left out: speed and delay, which are measured, and whether the browser's word is true
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Device.KDV_42_offline_is_no_link
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_43_a_link_not_told_is_never_read_as_open
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_44_a_metered_link_is_saving
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_45_told_online_and_not_metered_is_open
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_46_open_is_said_of_nothing_else
    Then prism-code build replays the hub vectors

  @KDV-15 @build
  Scenario: Nothing is fetched without a link; what the person asks for and small work go on any link; large work nobody asked for waits on a saving link; an open link carries everything on at most the given number of lanes, a saving link on one. Left out: what a machine may reach, which the room rules decide, and what counts as small
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Device.KDV_47_nothing_is_fetched_without_a_link
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_48_what_the_person_asks_for_is_fetched_on_any_link
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_49_large_work_nobody_asked_for_waits_on_a_saving_link
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_50_small_work_goes_on_any_link
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_51_everything_goes_on_an_open_link
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_52_no_lane_without_a_link
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_53_one_lane_on_a_saving_link
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_54_never_more_lanes_than_the_most
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_55_all_lanes_on_an_open_link
    Then prism-code build replays the hub vectors

  @KDV-16 @build
  Scenario: Threads are never promised twice, a wish that fits is met whole, a larger wish gets all that is free, and no machine gets more threads than it wished. Left out: fairness between machines
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Device.KDV_56_threads_are_never_promised_twice
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_57_a_wish_for_threads_that_fits_is_met_whole
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_58_no_machine_gets_more_threads_than_it_wished
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_59_a_larger_wish_gets_all_that_is_free
    Then prism-code build replays the hub vectors

  @KDV-17 @build
  Scenario: A machine as it is described fits this device only with at least one thread and one piece of memory, no more threads than the device has for work and no more memory than one wish may name, and each refusal has its own answer. Left out: reading a description, which the HCI machine rules do, and turning its memory into pieces
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Device.KDV_60_a_described_machine_fits_only_within_threads_and_ceiling
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_61_a_described_machine_within_both_fits
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_62_a_description_that_names_no_threads_or_no_memory_is_refused_as_such
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_63_too_many_threads_is_said_before_too_much_memory
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_64_too_much_memory_is_refused_as_such
    Then prism-code build replays the hub vectors

  @KDV-18 @build
  Scenario: The ceiling is exactly four times the pieces told, or 256 pieces where nothing is told; passing the quarter is open in exactly one case and reaches exactly the least asked for; and a refusal is counted from exactly two ended tabs. Left out: the same as the rows these complete
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Device.KDV_65_the_ceiling_is_exactly_four_times_the_pieces_told_or_256
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_66_one_who_is_alone_within_the_ceiling_and_not_refused_may_pass_the_quarter
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_67_anyone_else_may_not
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_68_what_may_be_reached_above_the_quarter_is_exactly_the_least
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_69_otherwise_exactly_the_quarter
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_70_a_refusal_is_counted_from_exactly_two_ended_tabs
    Then prism-code build replays the hub vectors

  @KDV-19 @build
  Scenario: The limit moves by exactly one step: down at trouble and never below nothing, up while somebody waits and never past the top, and it stays where nobody waits. Left out: the size of a step
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Device.KDV_71_trouble_lowers_the_limit_by_exactly_one_step_and_never_below_nothing
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_72_waiting_raises_the_limit_by_exactly_one_step_or_to_the_top
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_73_with_no_trouble_and_nobody_waiting_the_limit_stays_or_falls_to_the_top
    Then prism-code build replays the hub vectors

  @KDV-20 @build
  Scenario: What is free is exactly the limit less what is held; a grant is the wish, all that is free, or nothing; the reply is full, part, wait or never, each in exactly its case; and work starts on exactly a full or part answer for both threads and memory. Left out: that everyone reports what it holds
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Device.KDV_74_what_is_free_is_exactly_the_limit_less_what_is_held
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_75_the_part_for_machines_is_exactly_the_limit_less_the_others
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_76_a_grant_is_the_wish_or_all_that_is_free_or_nothing
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_77_the_reply_is_full_part_wait_or_never_each_in_exactly_its_case
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_78_work_starts_on_exactly_a_full_or_a_part_answer
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_79_the_worse_of_two_answers_is_exactly_the_larger
    Then prism-code build replays the hub vectors

  @KDV-21 @build
  Scenario: A machine is put to sleep for room in exactly one case, the chip is used in exactly one case, and background work is third while nobody has no place. Left out: the same as the rows these complete
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Device.KDV_80_a_machine_is_put_to_sleep_for_room_in_exactly_one_case
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_81_the_chip_is_used_in_exactly_that_case
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_82_background_work_is_third_and_nobody_has_no_place
    Then prism-code build replays the hub vectors

  @KDV-22 @build
  Scenario: A machine larger than the most is answered never, one that fits waits in exactly the listed cases and otherwise the machine rules are asked; who is ahead, who waits behind and what a job may take are each fixed in every case; and a link with no number given has one lane. Left out: the same as the rows these complete
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Device.KDV_83_a_machine_larger_than_the_most_is_answered_never
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_84_a_machine_that_fits_the_device_waits_in_exactly_the_listed_cases
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_85_in_every_other_case_the_machine_rules_are_asked
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_86_a_machine_is_ahead_of_a_job_in_exactly_one_case
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_87_a_job_waits_for_a_machine_in_exactly_one_case
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_88_what_a_job_may_take_is_exactly_what_is_free_less_the_part_ahead
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_89_with_a_link_and_no_number_given_there_is_one_lane
    Then prism-code build replays the hub vectors

  @KDV-23 @build
  Scenario: Each refusal of a described machine has exactly one name, and no other number has a name. Left out: numbers above four, which are tried and not proved
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Device.KDV_90_answer_0_is_named_nothing
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_91_answer_1_is_named_names_nothing
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_92_answer_2_is_named_too_many_threads
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_93_answer_3_is_named_too_much_memory
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_94_answer_4_is_named_nothing
    Then prism-code build replays the hub vectors
