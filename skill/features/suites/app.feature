Feature: app

  The skill kernel in app/: whether a skill record is admitted, given the device's
  tool table and fixed phrases as numbers. Every answer is QSkill's.

  @SKILL-01 @build
  Scenario: A record is admitted only when every tool it calls is in the table, every hole a call uses is bound by its words, it has at least one call, and its words take no fixed phrase
    Given the model in app/src/QSkill.lex.tex
    When prism-code check has Lean's kernel prove QSkill.a_received_record_is_admitted_only_whole, QSkill.a_record_with_no_calls_is_never_admitted
    Then a record is admitted only when every tool it calls is in the table, every hole a call uses is bound by its words, it has at least one call, and its words take no fixed phrase

  @SKILL-02 @build
  Scenario: A skill's calls are made from its words alone: a hole is a whole value, and no call reads another call's output
    Given the model in app/src/QSkill.lex.tex
    When prism-code check has Lean's kernel prove QSkill.a_skill_s_calls_are_made_from_its_words_alone, QSkill.a_hole_in_one_argument_never_reaches_a_fixed_one, QSkill.a_read_then_a_fetch_of_what_was_read_makes_nothing
    Then a skill's calls are made from its words alone: a hole is a whole value, and no call reads another call's output

  @SKILL-03 @build
  Scenario: Two runs of one shape make one skill, and only where their words differ; a value that changes without the words, another tool, another shape, or one run twice make none
    Given the model in app/src/QSkill.lex.tex
    When prism-code check has Lean's kernel prove QSkill.two_opens_that_differ_in_one_word_make_one_skill, QSkill.the_skill_answers_its_own_traces, QSkill.words_the_skill_does_not_fit_give_no_calls, QSkill.a_value_not_from_the_words_makes_nothing, QSkill.a_tool_outside_the_table_makes_nothing, QSkill.two_traces_of_different_shape_make_nothing, QSkill.the_same_trace_twice_makes_nothing, QSkill.a_skill_that_would_shadow_a_fixed_phrase_is_not_admitted, QSkill.an_empty_trace_makes_nothing, QSkill.no_words_fit_a_skill_with_no_words
    Then two runs of one shape make one skill, and only where their words differ; a value that changes without the words, another tool, another shape, or one run twice make none

  @SKILL-04 @build
  Scenario: A skill that only reads runs unseen; one with an act, or a tool not known to read, never does, each act of one from a model, an agent or untrusted text asks, a hole in a write target is confirmed, and a skill runs with the least of its runs' callers
    Given the model in app/src/QSkill.lex.tex
    When prism-code check has Lean's kernel prove QSkill.a_read_skill_runs_unseen_whatever_runs_it_came_from_and_an_act_skill_never_does, QSkill.every_act_of_a_skill_from_a_model_an_agent_or_untrusted_text_asks, QSkill.a_hole_in_a_write_target_is_confirmed_by_the_person, QSkill.a_skill_runs_with_the_least_of_its_two_callers, QSkill.a_caller_is_never_raised_by_the_other, QSkill.a_skill_with_an_act_is_act_class, QSkill.a_tool_not_known_to_read_is_an_act
    Then a skill that only reads runs unseen; one with an act, or a tool not known to read, never does, each act of one from a model, an agent or untrusted text asks, a hole in a write target is confirmed, and a skill runs with the least of its runs' callers

  @SKILL-05 @build
  Scenario: A channel promotion moves a device's checkpoint only when its bytes are its κ, it is signed by enough of the keys before it, its channel is trusted, it is newer and it descends from the checkpoint; two promotions at one sequence number are a conflict, and the checkpoint is kept
    Given the model in app/src/ChannelStep.lex.tex
    When prism-code check has Lean's kernel prove ChannelStep.a_promotion_moves_the_checkpoint_only_when_held_signed_trusted_newer_and_descending_and_two_at_one_seq_conflict, ChannelStep.the_js_mirror_gives_the_same_decision_in_every_case, ChannelStep.an_untrusted_key_never_moves_it, ChannelStep.bytes_that_are_not_their_kappa_never_move_it, ChannelStep.a_bad_signature_never_moves_it, ChannelStep.with_no_checkpoint_a_history_that_does_not_reach_its_first_promotion_is_a_conflict, ChannelStep.a_signer_set_that_needs_no_signature_is_never_enough, ChannelStep.fewer_valid_signatures_than_needed_are_never_enough_and_enough_are
    Then a promotion moves a device's checkpoint only when its bytes are its κ, it is signed by enough of the keys before it, its channel is trusted, it is newer and it descends from the checkpoint; two promotions at one sequence number are a conflict, and the checkpoint is kept

  @SKILL-06 @open
  Scenario: A kept skill is one hologram.skill/1 record written as one canonical LexLean module text, named by the BLAKE3 of that text; a reader takes only the text the writer would write, and the same text as DAG-CBOR blocks is read back by its CID; LexLean check accepts the text in a project that carries the prism.arch lexicon, and no test of the shell runs that check
    Given the Holospace shell's tests q-skill-records.test.mjs, q-skill-schema.test.mjs
    When they are run by node
    Then what they measure is reported in docs/Q-HARNESS.md, and nothing more is asserted

  @SKILL-07 @open
  Scenario: A skill read from a hub bucket is taken only when every block is its CID, the text is the BLAKE3 its key names and is the text the writer would write, and its record is shaped against the tools of this device; a holder that sends other bytes is struck; a skill so read is kept off, so its words run nothing; no test reads a live hub
    Given the Holospace shell's test q-skills-hub.test.mjs
    When it is run by node
    Then what it measures is reported in docs/Q-HARNESS.md, and nothing more is asserted

  @EVO-01 @build @rejects
  Scenario: Q never signs a rule step (the rules, the checker, the exam's records, the admission gate): one it signs is refused, whatever else it carries; a rule step comes only from the person or the verifier
    Given the model in app/src/Evolve.lex.tex
    When prism-code check has Lean's kernel prove Evolve.a_rule_step_q_signs_is_never_accepted, Evolve.a_step_from_no_known_signer_is_never_accepted, Evolve.a_rule_step_comes_only_from_the_person_or_the_verifier, Evolve.a_signed_chained_rule_step_of_the_person_is_accepted
    Then q never signs a rule step (the rules, the checker, the exam's records, the admission gate): one it signs is refused, whatever else it carries; a rule step comes only from the person or the verifier

  @EVO-02 @build
  Scenario: A skill step never moves the pinned checker; a step that changes the checker or the exam rule is a rule step, whoever proposes it
    Given the model in app/src/Evolve.lex.tex
    When prism-code check has Lean's kernel prove Evolve.a_skill_step_never_moves_the_pinned_checker
    Then a skill step never moves the pinned checker; a step that changes the checker or the exam rule is a rule step, whoever proposes it

  @EVO-03 @build @rejects
  Scenario: A skill step is accepted only when the pinned checker admits the skill and the skill passes the exam: every recorded run it fits gets the same calls, and at least the rule's number of runs fit
    Given the model in app/src/Evolve.lex.tex
    When prism-code check has Lean's kernel prove Evolve.a_skill_the_pinned_checker_refuses_is_never_accepted, Evolve.a_skill_that_fails_the_exam_is_never_accepted, Evolve.a_skill_learned_from_two_runs_passes_their_exam, Evolve.a_skill_that_answers_a_recorded_run_differently_fails_the_exam, Evolve.a_stricter_exam_rule_refuses_a_skill_with_too_few_fitting_runs
    Then a skill step is accepted only when the pinned checker admits the skill and the skill passes the exam: every recorded run it fits gets the same calls, and at least the rule's number of runs fit

  @EVO-04 @build @rejects
  Scenario: A step is accepted only when it is signed and chains from the κ of the model that runs
    Given the model in app/src/Evolve.lex.tex
    When prism-code check has Lean's kernel prove Evolve.an_unsigned_step_is_never_accepted, Evolve.a_step_not_from_the_running_model_is_never_accepted
    Then a step is accepted only when it is signed and chains from the κ of the model that runs

  @EVO-05 @build
  Scenario: Recording a run never changes its outcome: the outcome is the skill's run whatever log came before, and the record is exactly the run's words and outcome
    Given the model in app/src/Evolve.lex.tex
    When prism-code check has Lean's kernel prove Evolve.recording_never_changes_an_outcome, Evolve.no_log_so_far_changes_an_outcome, Evolve.the_record_of_a_run_is_its_words_and_its_outcome
    Then recording a run never changes its outcome: the outcome is the skill's run whatever log came before, and the record is exactly the run's words and outcome

  @EVO-06 @build @rejects
  Scenario: With no person, the verifier may only tighten the rules: it keeps the pinned checker and never lowers the exam; a tightening it signs is accepted, a loosening refused
    Given the model in app/src/Evolve.lex.tex
    When prism-code check has Lean's kernel prove Evolve.an_autonomous_rule_step_never_loosens_the_rules, Evolve.a_signed_chained_tightening_by_the_verifier_is_accepted_with_no_person
    Then with no person, the verifier may only tighten the rules: it keeps the pinned checker and never lowers the exam; a tightening it signs is accepted, a loosening refused

  @EVO-07 @build @rejects
  Scenario: A skill's own run enters the exam only as a rule step the verifier or the person signs, chained from the running model; a run Q records itself keeps the model as it was, and its outcome is the same either way
    Given the model in app/src/Evolve.lex.tex
    When prism-code check has Lean's kernel prove Evolve.a_rule_step_q_signs_is_never_accepted, Evolve.recording_never_changes_an_outcome
    Then a skill's own run enters the exam only as a rule step the verifier or the person signs, chained from the running model; a run Q records itself keeps the model as it was, and its outcome is the same either way

  @EVO-08 @build
  Scenario: The model, not a person or a button, decides how far the exam tightens: to the fewest recorded runs any admitted skill fits, never lower than it was and never past its ceiling of three runs, so new skills stay learnable
    Given the model in app/src/Evolve.lex.tex
    When prism-code check has Lean's kernel prove Evolve.the_models_tightening_never_lowers_the_exam, Evolve.the_models_tightening_reaches_its_target_or_stays, Evolve.the_capped_tightening_never_lowers_the_exam, Evolve.the_models_tightening_never_passes_the_ceiling
    Then the model, not a person or a button, decides how far the exam tightens: to the fewest recorded runs any admitted skill fits, never lower than it was and never past its ceiling of three runs, so new skills stay learnable
