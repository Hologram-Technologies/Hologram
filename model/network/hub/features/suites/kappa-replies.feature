Feature: kappa-replies

  What each module's own answer means to the ten stages of Kappa.Kernel: go on, not yet with its reason, on another device, or refused. Limits:
  - It covers a start in the room, a machine's start, a place, a session step, and the refusal code of an object or a program.
  - Each "clears" statement is about the answer once its cause is gone, not about when that happens.
  - That a kept answer or a verdict reaches the stages as it was given is the host's.
  - No running host asks it yet.

  @KN-58 @build
  Scenario: Every answer of a module becomes one reply to the stages
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Replies.KN_58_a_start_in_the_room_goes_on_only_when_allowed
    And prism-code check has Lean's kernel prove Kappa.Replies.KN_58_a_start_in_the_room_that_waits_is_recorded_as_not_yet_with_its_reason
    And prism-code check has Lean's kernel prove Kappa.Replies.KN_58_a_start_in_the_room_with_any_other_answer_is_refused
    And prism-code check has Lean's kernel prove Kappa.Replies.KN_58_a_machine_start_goes_on_only_when_allowed
    And prism-code check has Lean's kernel prove Kappa.Replies.KN_58_a_machine_start_that_waits_is_recorded_as_not_yet_with_its_reason
    And prism-code check has Lean's kernel prove Kappa.Replies.KN_58_a_machine_start_with_any_other_answer_is_refused
    And prism-code check has Lean's kernel prove Kappa.Replies.KN_58_a_place_goes_on_only_when_allowed
    And prism-code check has Lean's kernel prove Kappa.Replies.KN_58_a_place_that_waits_is_recorded_as_not_yet_with_its_reason
    And prism-code check has Lean's kernel prove Kappa.Replies.KN_58_a_place_with_any_other_answer_is_refused
    And prism-code check has Lean's kernel prove Kappa.Replies.KN_58_a_session_step_goes_on_only_when_allowed
    And prism-code check has Lean's kernel prove Kappa.Replies.KN_58_a_session_step_that_waits_is_recorded_as_not_yet_with_its_reason
    And prism-code check has Lean's kernel prove Kappa.Replies.KN_58_a_session_step_with_any_other_answer_is_refused
    And prism-code check has Lean's kernel prove Kappa.Replies.KN_58_an_object_or_a_program_goes_on_only_with_no_refusal
    And prism-code check has Lean's kernel prove Kappa.Replies.KN_58_a_place_on_another_device_is_recorded_as_elsewhere
    And prism-code check has Lean's kernel prove Kappa.Replies.KN_58_waiting_for_room_clears_here_once_there_is_room
    And prism-code check has Lean's kernel prove Kappa.Replies.KN_58_waiting_for_a_turn_clears_here_once_it_comes
    And prism-code check has Lean's kernel prove Kappa.Replies.KN_58_waiting_for_a_place_clears_here_once_there_is_room
    And prism-code check has Lean's kernel prove Kappa.Replies.KN_58_waiting_for_the_engine_clears_here_once_it_is_awake
    And prism-code check has Lean's kernel prove Kappa.Replies.KN_58_waiting_for_the_person_clears_here_once_every_conflict_is_answered
    Then prism-code build replays the hub vectors
