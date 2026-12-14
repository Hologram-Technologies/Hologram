Feature: kappa-improve

  The person-side decisions of Q's self-improvement (spec 8c): when a learned skill takes effect with no person,
  when a skill's shape may leave the device, and what a public supersede needs. The verdict, the taint and private
  marks, the crowd count and the lexicon check are found by the host and handed in; the model decides.

  @IMP-01 @build
  Scenario: A skill activation Improve accepts is one Session accepts
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Improve.IMP_01_what_improve_accepts_session_accepts, Kappa.Improve.IMP_01_an_activation_improve_accepts_session_accepts
    Then prism-code build replays the hub vectors

  @IMP-02 @build
  Scenario: A skill activation with no passing verdict is refused, whoever signed it
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Improve.IMP_02_an_activation_with_no_passing_verdict_is_refused, Kappa.Improve.IMP_02_a_q_signed_skill_step_session_accepts_has_no_verdict_and_is_refused
    Then prism-code build replays the hub vectors

  @IMP-03 @build
  Scenario: A passing activation inside the may list, signed by the verifier, is accepted with no person
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Improve.IMP_03_a_passing_activation_inside_the_may_list_signed_by_the_verifier_is_accepted
    Then prism-code build replays the hub vectors

  @IMP-04 @build
  Scenario: An activation that would change the judge (a rule, the pin list, a record, money, a model revision) is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Improve.IMP_04_an_activation_touching_the_judge_is_refused
    Then prism-code build replays the hub vectors

  @IMP-05 @build
  Scenario: An activation that widens asks is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Improve.IMP_05_an_activation_widening_asks_is_refused
    Then prism-code build replays the hub vectors

  @IMP-06 @build
  Scenario: An activation that raises bounds is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Improve.IMP_06_an_activation_raising_bounds_is_refused
    Then prism-code build replays the hub vectors

  @IMP-07 @build
  Scenario: Q never changes the checker pin list nor removes an exam record: each is a rule step, and Q's rule step is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Improve.IMP_07_q_never_changes_the_pin_list_nor_removes_a_record
    Then prism-code build replays the hub vectors

  @IMP-08 @build
  Scenario: The activation decision is total: it answers Session's refusal, accept, or a named refusal, so the loop never waits on a person
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Improve.IMP_08_the_activation_decision_answers_session_accept_or_a_named_refusal
    Then prism-code build replays the hub vectors

  @IMP-09 @build
  Scenario: A skill a later record fails gives way to the revision before it
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Improve.IMP_09_a_skill_a_record_fails_gives_way_to_the_revision_before_it, Kappa.Improve.IMP_09_a_skill_no_record_fails_stays_in_force
    Then prism-code build replays the hub vectors

  @IMP-10 @build
  Scenario: A shape is never published from a run marked tainted or private
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Improve.IMP_10_a_shape_from_a_tainted_run_is_never_published, Kappa.Improve.IMP_10_a_shape_from_a_private_run_is_never_published
    Then prism-code build replays the hub vectors

  @IMP-11 @build
  Scenario: A published exam that carries a record's values is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Improve.IMP_11_a_published_exam_carrying_a_record_value_is_refused
    Then prism-code build replays the hub vectors

  @IMP-12 @build
  Scenario: A literal outside the lexicon is published only at or above the crowd floor of five
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Improve.IMP_12_a_literal_outside_the_lexicon_under_the_crowd_floor_is_never_published
    Then prism-code build replays the hub vectors

  @IMP-13 @build
  Scenario: A lexicon-only shape with a shape-only exam is published
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Improve.IMP_13_a_lexicon_only_shape_with_a_shape_only_exam_is_published, Kappa.Improve.IMP_13_a_literal_at_the_crowd_floor_is_published
    Then prism-code build replays the hub vectors

  @IMP-14 @build
  Scenario: A public supersede needs a failing record that may itself be published and that fails the skill it replaces
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Improve.IMP_14_a_supersede_whose_failing_record_may_not_be_published_is_refused, Kappa.Improve.IMP_14_a_supersede_whose_record_does_not_fail_the_old_skill_is_refused, Kappa.Improve.IMP_14_a_shape_only_failing_record_supersedes
    Then prism-code build replays the hub vectors

  @IMP-15 @build
  Scenario: Each refusal has one name
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Improve.IMP_15_refusal_121_is_named_verdict, Kappa.Improve.IMP_15_refusal_122_is_named_asks, Kappa.Improve.IMP_15_refusal_123_is_named_bounds, Kappa.Improve.IMP_15_refusal_124_is_named_rule, Kappa.Improve.IMP_15_refusal_125_is_named_private, Kappa.Improve.IMP_15_refusal_126_is_named_supersede
    Then prism-code build replays the hub vectors
