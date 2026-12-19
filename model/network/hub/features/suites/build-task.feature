Feature: build-task

  The stages of a build task that Q runs for a person or an agent: which stage follows which, what may be written,
  which class of act keeping, sharing and shipping are, and when a build is kept. The verdict counts, the app
  contract's answer and the facts about the act are found by the host and handed in; the model decides.

  @BLD-01 @build
  Scenario: Only a build that was shown is kept
    Given the model in app/src/Build/
    When prism-code check has Lean's kernel prove Build.Task.BLD_01_only_a_shown_build_is_kept
    Then prism-code build replays the hub vectors

  @BLD-02 @build
  Scenario: Only a model that was built is shown
    Given the model in app/src/Build/
    When prism-code check has Lean's kernel prove Build.Task.BLD_02_only_a_built_model_is_shown
    Then prism-code build replays the hub vectors

  @BLD-03 @build
  Scenario: Only a model that checked is built
    Given the model in app/src/Build/
    When prism-code check has Lean's kernel prove Build.Task.BLD_03_only_a_checked_model_is_built
    Then prism-code build replays the hub vectors

  @BLD-04 @build
  Scenario: A shown build and a kept build can each be undone. Under the four verbs, keep and undo are updates: the app's name moved forward or back one step (a placement, not a theorem here)
    Given the model in app/src/Build/
    When prism-code check has Lean's kernel prove Build.Task.BLD_04_a_shown_build_can_be_undone, Build.Task.BLD_04_a_kept_build_can_be_undone
    Then prism-code build replays the hub vectors

  @BLD-05 @build
  Scenario: A finished task takes no further event, and a request reaches kept in six events
    Given the model in app/src/Build/
    When prism-code check has Lean's kernel prove Build.Task.BLD_05_a_finished_task_takes_no_further_event, Build.Task.BLD_05_a_request_walks_to_kept_in_six_events
    Then prism-code build replays the hub vectors

  @BLD-06 @build
  Scenario: Only a model is written, only on a branch, and never to the frozen core
    Given the model in app/src/Build/
    When prism-code check has Lean's kernel prove Build.Task.BLD_06_only_a_model_is_written_on_a_branch_and_never_the_frozen_core, Build.Task.BLD_06_a_hand_written_file_is_refused, Build.Task.BLD_06_a_write_to_the_frozen_core_is_refused
    Then prism-code build replays the hub vectors

  @BLD-07 @build
  Scenario: Keeping is classed as an act that can be undone only when all six facts hold
    Given the model in app/src/Build/
    When prism-code check has Lean's kernel prove Build.Task.BLD_07_an_act_is_classed_as_undone_only_when_all_six_facts_hold
    Then prism-code build replays the hub vectors

  @BLD-08 @build
  Scenario: An act from an unknown source, or of an app that is not admitted, is refused
    Given the model in app/src/Build/
    When prism-code check has Lean's kernel prove Build.Task.BLD_08_an_act_from_an_unknown_source_or_of_an_app_not_admitted_is_refused
    Then prism-code build replays the hub vectors

  @BLD-09 @build
  Scenario: Sharing and shipping are never classed as acts that can be undone. Under the four verbs, each is the create of a name outside the space (a placement, not a theorem here)
    Given the model in app/src/Build/
    When prism-code check has Lean's kernel prove Build.Task.BLD_09_sharing_or_shipping_is_never_classed_as_undone, Build.Task.BLD_09_keeping_that_would_also_run_the_app_asks, Build.Task.BLD_09_keeping_with_all_six_facts_is_classed_as_undone
    Then prism-code build replays the hub vectors

  @BLD-10 @build
  Scenario: A build with a guarantee refuted, uncertain or absent is never kept
    Given the model in app/src/Build/
    When prism-code check has Lean's kernel prove Build.Task.BLD_10_a_build_with_a_guarantee_refuted_uncertain_or_absent_is_never_kept
    Then prism-code build replays the hub vectors

  @BLD-11 @build
  Scenario: A refused act and an app that is not admitted are never kept
    Given the model in app/src/Build/
    When prism-code check has Lean's kernel prove Build.Task.BLD_11_a_refused_act_is_never_kept, Build.Task.BLD_11_an_app_not_admitted_is_never_kept, Build.Task.BLD_11_an_app_the_contract_refuses_keeps_the_contracts_own_answer
    Then prism-code build replays the hub vectors

  @BLD-12 @build
  Scenario: What Build keeps, the session's app step accepts, and an act that must ask is kept only by a key at Own
    Given the model in app/src/Build/
    When prism-code check has Lean's kernel prove Build.Task.BLD_12_what_build_keeps_session_accepts, Build.Task.BLD_12_an_act_that_asks_is_kept_only_by_a_key_at_own, Build.Task.BLD_12_q_at_write_is_refused_a_keep_that_asks, Build.Task.BLD_12_a_build_not_yet_shown_is_not_kept, Build.Task.BLD_12_a_shown_build_with_three_proved_guarantees_is_kept, Build.Task.BLD_12_a_shown_build_with_one_uncertain_guarantee_is_refused
    Then prism-code build replays the hub vectors

  @BLD-13 @build
  Scenario: A message steers or queues only while Q works
    Given the model in app/src/Build/
    When prism-code check has Lean's kernel prove Build.Task.BLD_13_a_message_steers_or_queues_only_while_q_works
    Then prism-code build replays the hub vectors

  @BLD-14 @build
  Scenario: The card offers Keep and Undo only when each would be accepted
    Given the model in app/src/Build/
    When prism-code check has Lean's kernel prove Build.Task.BLD_14_the_card_offers_keep_only_for_a_build_that_may_be_kept, Build.Task.BLD_14_the_card_offers_undo_exactly_when_undo_fits
    Then prism-code build replays the hub vectors

  @BLD-15 @build
  Scenario: Each refusal has one name
    Given the model in app/src/Build/
    When prism-code check has Lean's kernel prove Build.Task.BLD_15_refusal_141_is_named_not_a_model, Build.Task.BLD_15_refusal_142_is_named_frozen, Build.Task.BLD_15_refusal_143_is_named_no_branch, Build.Task.BLD_15_refusal_144_is_named_not_shown, Build.Task.BLD_15_refusal_145_is_named_unproved, Build.Task.BLD_15_refusal_146_is_named_source, Build.Task.BLD_15_refusal_148_is_named_no_model, Build.Task.BLD_15_refusal_149_is_named_request
    Then prism-code build replays the hub vectors

  @BLD-16 @build
  Scenario: A tool call never waits for a model, and a kept skill answers before any model
    Given the model in app/src/Build/
    When prism-code check has Lean's kernel prove Build.Task.BLD_16_a_tool_call_never_waits_for_a_model, Build.Task.BLD_16_a_kept_skill_answers_before_any_model, Build.Task.BLD_16_a_tool_call_from_an_agent_with_nothing_granted_runs, Build.Task.BLD_16_a_kept_skill_answers_though_a_model_is_granted
    Then prism-code build replays the hub vectors

  @BLD-17 @build
  Scenario: The person's granted model answers only when no kept skill fits and the caller does not think for itself; a caller that thinks is never asked for a model
    Given the model in app/src/Build/
    When prism-code check has Lean's kernel prove Build.Task.BLD_17_own_model_only_when_no_skill_fits_and_the_caller_does_not_think, Build.Task.BLD_17_a_caller_that_thinks_is_never_asked_for_a_model, Build.Task.BLD_17_an_agent_that_thinks_uses_its_own_model, Build.Task.BLD_17_a_person_with_a_granted_model_gets_it
    Then prism-code build replays the hub vectors

  @BLD-18 @build
  Scenario: The person is asked for a model only when they are there, nothing is granted and no card is up for the thread; a later message waits behind the card; every request gets one named answer. Until a record of the asking exists the host derives cardUp from whether a card is up, and a page test plants a second card, which must fail; when the record exists it is a lookup
    Given the model in app/src/Build/
    When prism-code check has Lean's kernel prove Build.Task.BLD_18_the_person_is_asked_only_when_there_and_only_once, Build.Task.BLD_18_every_request_gets_one_named_answer, Build.Task.BLD_18_a_person_with_no_model_is_asked, Build.Task.BLD_18_a_person_already_asked_waits_behind_the_card, Build.Task.BLD_18_no_skill_no_model_and_no_person_is_refused, Build.Task.BLD_18_a_request_of_no_known_kind_is_refused
    Then prism-code build replays the hub vectors

  @BLD-19 @build
  Scenario: Each refusal says why and what to do next, in one line; a code has a name and a line exactly when it is a refusal of this model
    Given the model in app/src/Build/
    When prism-code check has Lean's kernel prove Build.Task.BLD_19_a_code_has_a_row_exactly_when_it_is_a_refusal, Build.Task.BLD_19_a_code_with_no_row_has_no_name, Build.Task.BLD_19_a_code_with_no_row_has_no_line, Build.Task.BLD_19_refusal_141_not_a_model_says_why_and_what_next, Build.Task.BLD_19_refusal_142_frozen_says_why_and_what_next, Build.Task.BLD_19_refusal_143_no_branch_says_why_and_what_next, Build.Task.BLD_19_refusal_144_not_shown_says_why_and_what_next, Build.Task.BLD_19_refusal_145_unproved_says_why_and_what_next, Build.Task.BLD_19_refusal_146_source_says_why_and_what_next, Build.Task.BLD_19_refusal_148_no_model_says_why_and_what_next, Build.Task.BLD_19_refusal_149_request_says_why_and_what_next
    Then prism-code build replays the hub vectors
