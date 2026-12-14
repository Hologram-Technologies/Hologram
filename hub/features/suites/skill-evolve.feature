Feature: skill-evolve

  The exam a learned skill must pass, and the record a run leaves: QSkill's skill, judged by pure functions over
  recorded runs, with no model. The records and the runs are handed in; the model decides. Skill/ is this machinery
  (form, judging, exam); Skills/ holds the skills themselves, one module a domain.

  @EVO-01 @build
  Scenario: The exam's tightening never lowers it, reaches its target or stays, and never passes the ceiling
    Given the model in app/src/Skill/
    When prism-code check has Lean's kernel prove Skill.Evolve.the_models_tightening_never_lowers_the_exam, Skill.Evolve.the_models_tightening_reaches_its_target_or_stays, Skill.Evolve.the_models_tightening_never_passes_the_ceiling, Skill.Evolve.the_capped_tightening_never_lowers_the_exam
    Then prism-code build replays the hub vectors

  @EVO-02 @build
  Scenario: A skill learned from two runs passes the exam of those runs
    Given the model in app/src/Skill/
    When prism-code check has Lean's kernel prove Skill.Evolve.a_skill_learned_from_two_runs_passes_their_exam
    Then prism-code build replays the hub vectors

  @EVO-03 @build
  Scenario: A skill that answers a recorded run differently fails the exam
    Given the model in app/src/Skill/
    When prism-code check has Lean's kernel prove Skill.Evolve.a_skill_that_answers_a_recorded_run_differently_fails_the_exam
    Then prism-code build replays the hub vectors

  @EVO-04 @build
  Scenario: A stricter exam refuses a skill with too few fitting runs
    Given the model in app/src/Skill/
    When prism-code check has Lean's kernel prove Skill.Evolve.a_stricter_exam_rule_refuses_a_skill_with_too_few_fitting_runs
    Then prism-code build replays the hub vectors

  @EVO-05 @build
  Scenario: Recording a run never changes its outcome, whatever was logged before
    Given the model in app/src/Skill/
    When prism-code check has Lean's kernel prove Skill.Evolve.recording_never_changes_an_outcome, Skill.Evolve.no_log_so_far_changes_an_outcome
    Then prism-code build replays the hub vectors

  @EVO-06 @build
  Scenario: The record of a run is its words and its outcome
    Given the model in app/src/Skill/
    When prism-code check has Lean's kernel prove Skill.Evolve.the_record_of_a_run_is_its_words_and_its_outcome
    Then prism-code build replays the hub vectors
