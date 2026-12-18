Feature: app

  The skill kernel in app/: whether a skill record is admitted, given the device's
  tool table and fixed phrases as numbers. Every answer is QSkill's.

  @SKILL-01 @build
  Scenario: A record is admitted only when every tool it calls is in the table, every hole a call uses is bound by its words, it has at least one call, and its words take no fixed phrase
    Given the model in app/src/Skill/QSkill.lex.tex
    When prism-code check has Lean's kernel prove Skill.QSkill.a_received_record_is_admitted_only_whole, Skill.QSkill.a_record_with_no_calls_is_never_admitted
    Then a record is admitted only when every tool it calls is in the table, every hole a call uses is bound by its words, it has at least one call, and its words take no fixed phrase

  @SKILL-02 @build
  Scenario: A skill's calls are made from its words alone: a hole is a whole value, and no call reads another call's output
    Given the model in app/src/Skill/QSkill.lex.tex
    When prism-code check has Lean's kernel prove Skill.QSkill.a_skill_s_calls_are_made_from_its_words_alone, Skill.QSkill.a_hole_in_one_argument_never_reaches_a_fixed_one, Skill.QSkill.a_read_then_a_fetch_of_what_was_read_makes_nothing
    Then a skill's calls are made from its words alone: a hole is a whole value, and no call reads another call's output

  @SKILL-03 @build
  Scenario: Two runs of one shape make one skill, and only where their words differ; a value that changes without the words, another tool, another shape, or one run twice make none
    Given the model in app/src/Skill/QSkill.lex.tex
    When prism-code check has Lean's kernel prove Skill.QSkill.two_opens_that_differ_in_one_word_make_one_skill, Skill.QSkill.the_skill_answers_its_own_traces, Skill.QSkill.words_the_skill_does_not_fit_give_no_calls, Skill.QSkill.a_value_not_from_the_words_makes_nothing, Skill.QSkill.a_tool_outside_the_table_makes_nothing, Skill.QSkill.two_traces_of_different_shape_make_nothing, Skill.QSkill.the_same_trace_twice_makes_nothing, Skill.QSkill.a_skill_that_would_shadow_a_fixed_phrase_is_not_admitted, Skill.QSkill.an_empty_trace_makes_nothing, Skill.QSkill.no_words_fit_a_skill_with_no_words
    Then two runs of one shape make one skill, and only where their words differ; a value that changes without the words, another tool, another shape, or one run twice make none

  @SKILL-04 @build
  Scenario: A skill that only reads runs unseen; one with an act, or a tool not known to read, never does, each act of one from a model, an agent or untrusted text asks, a hole in a write target is confirmed, and a skill runs with the least of its runs' callers
    Given the model in app/src/Skill/QSkill.lex.tex
    When prism-code check has Lean's kernel prove Skill.QSkill.a_read_skill_runs_unseen_whatever_runs_it_came_from_and_an_act_skill_never_does, Skill.QSkill.every_act_of_a_skill_from_a_model_an_agent_or_untrusted_text_asks, Skill.QSkill.a_hole_in_a_write_target_is_confirmed_by_the_person, Skill.QSkill.a_skill_runs_with_the_least_of_its_two_callers, Skill.QSkill.a_caller_is_never_raised_by_the_other, Skill.QSkill.a_skill_with_an_act_is_act_class, Skill.QSkill.a_tool_not_known_to_read_is_an_act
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

  @SKILL-08 @build
  Scenario: A skill has at least one fixed word and every blank is used by one of its calls, whether made from two runs or received; a blank stands where the typed words of two runs differ, and a word that differs only in case makes none; at run time a blank carries the word as typed, fixed words are compared in their folded form, and a request runs a skill only when every fixed word matches and it has as many words
    Given the model in app/src/Skill/QSkill.lex.tex
    When prism-code check has Lean's kernel prove Skill.QSkill.a_skill_with_no_fixed_word_is_not_admitted, Skill.QSkill.a_blank_that_no_call_uses_is_not_admitted, Skill.QSkill.a_fixed_word_and_every_blank_used_is_still_admitted, Skill.QSkill.a_blank_carries_the_word_as_typed, Skill.QSkill.a_request_one_word_apart_runs_nothing, Skill.QSkill.a_pattern_with_no_words_is_never_sound, Skill.QSkill.a_capital_shared_by_both_runs_stays_a_fixed_word_compared_folded, Skill.QSkill.a_word_that_differs_only_in_case_between_runs_makes_nothing
    Then a skill has at least one fixed word and every blank is used by one of its calls, whether made from two runs or received; a blank stands where the typed words of two runs differ, and a word that differs only in case makes none; at run time a blank carries the word as typed, fixed words are compared in their folded form, and a request runs a skill only when every fixed word matches and it has as many words
