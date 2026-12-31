Feature: kappa-kernel

  The order in which one request passes the parts of the kernel, and how its end is reached only from a written record.
  It stands beside Accounts.Route, which still passes requests on. Limits:
  - "Exactly one record" is about the order of stages. That the host writes it, and writes it once, is the host's.
  - The record's name for an unknown stop is KN-56's kindName; the record's shape is not designed yet.
  - Statement 3 covers the words, not the time taken: a slower refusal could still hint that we hold something.
  - A lookup made by the host outside these stages is not seen.
  - Each stage's answer is taken as given from its own module.
  - While stage 8 runs a machine has no bound here; a time limit would be a separate rule.

  @KN-57 @build
  Scenario: A request passes every stage in order, and its end is reached only from a written record
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Kernel.KN_57_no_stage_is_skipped
    And prism-code check has Lean's kernel prove Kappa.Kernel.KN_57_stages_3_to_8_need_a_granted_right
    And prism-code check has Lean's kernel prove Kappa.Kernel.KN_57_a_refusal_before_the_right_never_tells_whether_it_is_held
    And prism-code check has Lean's kernel prove Kappa.Kernel.KN_57_a_kept_answer_is_given_only_at_stage_5
    And prism-code check has Lean's kernel prove Kappa.Kernel.KN_57_a_refusal_goes_to_the_record_and_never_to_the_machine
    And prism-code check has Lean's kernel prove Kappa.Kernel.KN_57_the_question_follows_a_started_machine_or_its_own_answer
    And prism-code check has Lean's kernel prove Kappa.Kernel.KN_57_the_end_is_reached_only_from_a_written_record
    And prism-code check has Lean's kernel prove Kappa.Kernel.KN_57_nothing_happens_after_the_end
    And prism-code check has Lean's kernel prove Kappa.Kernel.KN_57_the_result_is_set_exactly_when_a_path_turns_to_the_record
    And prism-code check has Lean's kernel prove Kappa.Kernel.KN_57_a_result_once_set_never_changes
    And prism-code check has Lean's kernel prove Kappa.Kernel.KN_57_an_unknown_stop_is_recorded_as_refused
    And prism-code check has Lean's kernel prove Kappa.Kernel.KN_57_the_record_names_the_stage_where_the_path_turned
    And prism-code check has Lean's kernel prove Kappa.Kernel.KN_57_the_stage_named_never_changes
    And prism-code check has Lean's kernel prove Kappa.Kernel.KN_57_not_yet_is_recorded_as_not_yet
    And prism-code check has Lean's kernel prove Kappa.Kernel.KN_57_only_not_yet_is_recorded_as_not_yet
    And prism-code check has Lean's kernel prove Kappa.Kernel.KN_57_the_reason_for_not_yet_is_recorded_unchanged
    And prism-code check has Lean's kernel prove Kappa.Kernel.KN_57_a_reason_once_set_never_changes
    And prism-code check has Lean's kernel prove Kappa.Kernel.KN_57_a_verdict_that_is_said_never_turns_into_a_refusal
    And prism-code check has Lean's kernel prove Kappa.Kernel.KN_57_a_state_unknown_or_not_said_stops_at_stage_4
    And prism-code check has Lean's kernel prove Kappa.Kernel.KN_57_the_state_of_the_evidence_is_recorded_unchanged
    And prism-code check has Lean's kernel prove Kappa.Kernel.KN_57_a_state_once_recorded_never_changes
    And prism-code check has Lean's kernel prove Kappa.Kernel.KN_57_elsewhere_is_never_a_start_nor_a_refusal_and_names_the_device
    And prism-code check has Lean's kernel prove Kappa.Kernel.KN_57_only_a_machine_that_belongs_elsewhere_is_recorded_as_elsewhere
    And prism-code check has Lean's kernel prove Kappa.Kernel.KN_57_a_device_once_named_never_changes
    And prism-code check has Lean's kernel prove Kappa.Kernel.KN_57_a_whole_path_is_done
    And prism-code check has Lean's kernel prove Kappa.Kernel.KN_57_a_kept_answer_ends_in_a_record
    And prism-code check has Lean's kernel prove Kappa.Kernel.KN_57_a_path_with_no_right_ends_in_a_record
    And prism-code check has Lean's kernel prove Kappa.Kernel.KN_57_a_halted_machine_ends_in_a_record
    And prism-code check has Lean's kernel prove Kappa.Kernel.KN_57_a_machine_waiting_for_room_ends_in_a_record_as_not_yet
    And prism-code check has Lean's kernel prove Kappa.Kernel.KN_57_a_refuted_program_still_runs_to_its_end
    And prism-code check has Lean's kernel prove Kappa.Kernel.KN_57_a_machine_that_belongs_elsewhere_ends_in_a_record
    Then prism-code build replays the hub vectors
