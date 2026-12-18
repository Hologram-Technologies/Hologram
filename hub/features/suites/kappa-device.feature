Feature: kappa-device

  The one account of the device a machine runs on: threads, memory, storage and the network link, found from what the
  browser or the desktop app tells and shared out by rule. The host finds the facts and hands them in; the model
  decides. A yes-or-no fact is 1 yes, 2 no, 0 missing, and a missing fact permits nothing. Left out: whether those facts
  are true, and which machine starts, waits or sleeps, which the room rules decide. Nothing asks these rules yet.

  @KDV-01 @build
  Scenario: At least one thread always works, the page keeps the threads set aside for it, and every other thread is used. Left out: whether the browser tells the true number of threads, and how many the page needs
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Device.KDV_01_a_device_with_no_thread_to_spare_still_has_one_for_work
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_01_and_otherwise_every_thread_the_page_does_not_keep_works
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_01_there_is_always_one_thread_for_work
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_01_the_page_keeps_its_threads_and_no_more
    Then prism-code build replays the hub vectors

  @KDV-02 @build
  Scenario: Memory for work is what the device tells, or a small fixed amount where it tells nothing, and one wish names at most four times the pieces told, or 256 pieces where nothing is told. The unit is a piece of 16 MB. Left out: how much memory is free, which no browser tells; a device that tells nothing counts as a missing fact and gets the small amount
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Device.KDV_02_memory_not_told_is_never_read_as_plenty
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_02_and_memory_told_is_taken_as_told
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_02_where_nothing_is_told_one_wish_names_at_most_256_pieces
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_02_and_otherwise_at_most_four_times_the_pieces_told
    Then prism-code build replays the hub vectors

  @KDV-03 @build
  Scenario: Above the quarter only one who is alone, within the ceiling, and known not to have been refused; what is reached then is exactly the least asked for; and two tabs that ended in such a try count as a refusal. Left out: why a tab ended; a missing answer on whether memory was refused counts as refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Device.KDV_03_two_tabs_that_ended_in_a_try_count_as_a_refusal
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_03_and_fewer_do_not
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_03_one_who_is_alone_within_the_ceiling_and_not_refused_may_pass_the_quarter
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_03_and_anyone_else_may_not
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_03_what_is_reached_above_the_quarter_is_exactly_the_least
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_03_and_otherwise_exactly_the_quarter
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_03_a_missing_answer_on_refusal_never_passes_the_quarter
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_03_after_two_ended_tabs_nothing_above_the_quarter_is_tried
    Then prism-code build replays the hub vectors

  @KDV-04 @build
  Scenario: The limit moves by exactly one step: down at trouble and never below nothing, up only when there is known to be no trouble and somebody waits, never past the top, and otherwise it stays. Left out: how trouble is noticed, and the size of a step; a missing answer on trouble never raises the limit
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Device.KDV_04_trouble_never_lowers_the_limit_below_nothing
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_04_trouble_lowers_the_limit_by_exactly_one_step
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_04_with_no_trouble_and_somebody_waiting_the_limit_rises_by_exactly_one_step
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_04_but_never_past_the_top
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_04_and_otherwise_the_limit_stays
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_04_or_falls_to_the_top
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_04_the_limit_never_passes_the_top
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_04_a_missing_answer_on_trouble_never_raises_the_limit
    Then prism-code build replays the hub vectors

  @KDV-05 @build
  Scenario: What is free is exactly the limit less what is held, the part for machines is the limit less the others, a share given back is free again, and nothing is promised twice. Left out: that everyone reports what it holds
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Device.KDV_05_with_the_limit_used_up_nothing_is_free
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_05_and_otherwise_exactly_the_limit_less_what_is_held
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_05_with_the_limit_held_by_others_machines_get_nothing
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_05_and_otherwise_exactly_the_limit_less_the_others
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_05_giving_back_all_leaves_nothing_held
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_05_and_otherwise_exactly_the_rest
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_05_a_wish_that_fits_is_met_whole
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_05_one_that_does_not_gets_all_that_is_free_if_that_is_enough_to_work
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_05_and_otherwise_nothing
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_05_nothing_is_promised_twice
    Then prism-code build replays the hub vectors

  @KDV-06 @build
  Scenario: The reply is full, part, wait or never, each in exactly its case; the worse of two replies counts; and work starts on exactly a full or a part reply. Left out: whether the least a job names is true
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Device.KDV_06_a_wish_that_fits_is_answered_full
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_06_enough_to_work_is_answered_part
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_06_what_the_limit_could_give_is_answered_wait
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_06_and_what_it_never_could_is_answered_never
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_06_of_two_replies_the_larger_counts
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_06_whichever_it_is
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_06_work_starts_on_a_full_or_a_part_reply
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_06_and_on_no_other
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_06_a_missing_reply_starts_nothing
    Then prism-code build replays the hub vectors

  @KDV-07 @build
  Scenario: The graphics chip is used only where it is there, the way is open, it gave the same answer here and was faster here. Left out: how the same answer and the time were found; any of the four facts missing means the chip is not used
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Device.KDV_07_the_chip_is_used_when_all_four_are_known_to_hold
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_07_and_never_otherwise
    Then prism-code build replays the hub vectors

  @KDV-08 @build
  Scenario: The person goes first, then Q and agents, then background work, and what is none of these has no place. Left out: fairness among many waiting starts, which the room rules decide; who is the person, which the session rules decide
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Device.KDV_08_the_person_goes_first
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_08_then_q_and_agents
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_08_then_background_work
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_08_and_what_is_none_of_these_has_no_place
    Then prism-code build replays the hub vectors

  @KDV-09 @build
  Scenario: The store is never filled past its margin, a store not told gives nothing, all that is left above the margin is free, and a save is taken whole or not at all. Left out: that the figures of the browser are true, and what is saved; a store the browser does not tell is a missing fact and gives nothing
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Device.KDV_09_a_store_not_told_gives_nothing
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_09_a_store_at_its_margin_gives_nothing
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_09_and_otherwise_all_that_is_left_above_the_margin_is_free
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_09_a_save_that_fits_is_taken_whole
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_09_and_one_that_does_not_is_not_taken_at_all
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_09_the_store_is_never_filled_past_its_margin
    Then prism-code build replays the hub vectors

  @KDV-10 @build
  Scenario: A store is called kept only when the browser is known to have promised to keep it; one not promised, or with no answer on the promise, is called a store that may go; and one not told is called none. Left out: whether the browser keeps its promise
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Device.KDV_10_a_store_not_told_is_called_none
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_10_a_promised_store_is_called_kept
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_10_and_any_other_is_called_a_store_that_may_go
    Then prism-code build replays the hub vectors

  @KDV-11 @build
  Scenario: A device not known to be online has no link, a link is open only when it is known not to be metered, and any other link is a saving link. Left out: speed and delay, which are measured, and whether the word of the browser is true; a missing answer on online is no link, and a missing answer on metered is a saving link
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Device.KDV_11_not_known_to_be_online_is_no_link
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_11_online_and_known_not_to_be_metered_is_open
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_11_and_any_other_link_is_saving
    Then prism-code build replays the hub vectors

  @KDV-12 @build
  Scenario: Nothing is fetched without a link; what the person asks for and small work go on any link; large work nobody is known to have asked for waits on a saving link; an open link carries everything on at most the given number of lanes, a saving link on one. Left out: what a machine may reach, which the room rules decide, and what counts as small; an app the person opens counts as asked for; a release fetched ahead does not
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Device.KDV_12_nothing_is_fetched_without_a_link
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_12_what_the_person_asks_for_is_fetched_on_any_link
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_12_everything_goes_on_an_open_link
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_12_small_work_goes_on_any_link
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_12_and_large_work_nobody_asked_for_waits_on_a_saving_link
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_12_no_lane_without_a_link
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_12_one_lane_on_a_saving_link
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_12_one_lane_where_no_number_is_given
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_12_and_otherwise_all_the_lanes_given
    Then prism-code build replays the hub vectors

  @KDV-13 @build
  Scenario: Threads are never promised twice, a wish that fits is met whole, a larger wish gets all that is free, and no machine gets more threads than it wished. Left out: fairness between machines, which the room rules decide
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Device.KDV_13_with_every_thread_in_use_none_is_free
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_13_and_otherwise_exactly_the_rest
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_13_a_wish_for_threads_that_fits_is_met_whole
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_13_and_a_larger_wish_gets_all_that_is_free
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_13_threads_are_never_promised_twice
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_13_no_machine_gets_more_threads_than_it_wished
    Then prism-code build replays the hub vectors

  @KDV-14 @build
  Scenario: A machine as it is described fits this device only with at least one thread and one piece of memory, no more threads than the device has for work and no more memory than one wish may name, and each refusal has its own answer. Left out: reading a description, which the HCI machine rules do, and turning its memory into pieces; a description that leaves out threads or memory is refused as naming nothing
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Device.KDV_14_a_description_that_names_no_threads_or_no_memory_is_refused_as_such
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_14_too_many_threads_is_said_before_too_much_memory
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_14_too_much_memory_is_refused_as_such
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_14_and_a_described_machine_within_both_fits
    Then prism-code build replays the hub vectors

  @KDV-15 @build
  Scenario: Each refusal of a described machine has exactly one name, and no other number has a name. Left out: numbers this rule set does not give, which are tried and not proved
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Device.KDV_15_answer_1_is_named_names_nothing
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_15_answer_2_is_named_too_many_threads
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_15_answer_3_is_named_too_much_memory
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_15_answer_0_is_named_nothing
    And prism-code check has Lean's kernel prove Kappa.Device.KDV_15_answer_4_is_named_nothing
    Then prism-code build replays the hub vectors
