Feature: kappa-made

  When a stored result may be used instead of making it again. Whether the program, the input, the app, the person and
  the address match is found by the host and handed in; the model decides. Left out: whether those facts are true, who
  may store a result, and when a stored one is thrown away. The host also says whether a step has effects: a command
  that reads the clock or random numbers has. A result made at an agent's request is the agent's, not the person's.
  Nothing asks this rule yet.

  @MDE-01 @build
  Scenario: A stored result is used only when the program, the input and the result's own address all match
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Made.MDE_01_a_stored_output_is_used_only_when_the_maker_matches
    And prism-code check has Lean's kernel prove Kappa.Made.MDE_01_a_stored_output_is_used_only_when_the_input_matches
    And prism-code check has Lean's kernel prove Kappa.Made.MDE_01_a_stored_output_is_used_only_when_the_output_matches
    And prism-code check has Lean's kernel prove Kappa.Made.MDE_01_a_matching_output_made_here_is_used
    Then prism-code build replays the hub vectors

  @MDE-02 @build
  Scenario: A check is never answered from a stored result
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Made.MDE_02_a_verify_is_never_reused
    Then prism-code build replays the hub vectors

  @MDE-03 @build
  Scenario: A step that changes something outside is never answered from a stored result; only a making without effects, or a suggestion, is
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Made.MDE_03_a_step_with_effects_is_never_reused
    And prism-code check has Lean's kernel prove Kappa.Made.MDE_03_only_a_pure_making_or_a_suggestion_is_reused
    Then prism-code build replays the hub vectors

  @MDE-04 @build
  Scenario: One known wrong result bars the program that made it, and nothing stored by a barred program is used
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Made.MDE_04_a_barred_maker_is_never_used
    And prism-code check has Lean's kernel prove Kappa.Made.MDE_04_one_known_wrong_output_bars_a_maker
    And prism-code check has Lean's kernel prove Kappa.Made.MDE_04_a_maker_with_no_known_wrong_output_is_not_barred
    Then prism-code build replays the hub vectors

  @MDE-05 @build
  Scenario: A suggestion is used again only on the device that made it
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Made.MDE_05_a_suggestion_is_reused_only_where_it_was_made
    And prism-code check has Lean's kernel prove Kappa.Made.MDE_05_a_suggestion_from_the_persons_other_device_is_refused
    Then prism-code build replays the hub vectors

  @MDE-06 @build
  Scenario: A stored result is used only when it was made on this device or signed by the person's own device
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Made.MDE_06_an_entry_is_used_only_when_made_here_or_signed_by_the_persons_device
    And prism-code check has Lean's kernel prove Kappa.Made.MDE_06_an_entry_signed_by_the_persons_device_is_used
    And prism-code check has Lean's kernel prove Kappa.Made.MDE_06_a_peers_unsigned_entry_is_refused
    Then prism-code build replays the hub vectors

  @MDE-07 @build
  Scenario: When program, input, app and person match, a making whose stored address differs is refused by name
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Made.MDE_07_a_stored_output_with_another_address_is_refused_by_name
    Then prism-code build replays the hub vectors

  @MDE-08 @build
  Scenario: For a making by a program that is not barred, a result of another program or for another input counts as missing, not as a refusal
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Made.MDE_08_another_maker_is_a_miss_not_a_refusal
    And prism-code check has Lean's kernel prove Kappa.Made.MDE_08_another_input_is_a_miss_not_a_refusal
    Then prism-code build replays the hub vectors

  @MDE-09 @build
  Scenario: A record made from private input leaves only sealed and only to a place the person's chain names: their own device or a provider they named with a signed step
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Made.MDE_09_a_record_from_private_input_leaves_only_sealed
    And prism-code check has Lean's kernel prove Kappa.Made.MDE_09_a_record_from_private_input_leaves_only_to_a_place_the_persons_chain_names
    And prism-code check has Lean's kernel prove Kappa.Made.MDE_09_a_record_from_public_input_may_leave
    And prism-code check has Lean's kernel prove Kappa.Made.MDE_09_an_unsealed_private_record_is_refused
    Then prism-code build replays the hub vectors

  @MDE-10 @build
  Scenario: A suggestion that was not checked has no effect
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Made.MDE_10_an_unchecked_suggestion_has_no_effect
    And prism-code check has Lean's kernel prove Kappa.Made.MDE_10_a_checked_suggestion_may_act
    Then prism-code build replays the hub vectors

  @MDE-11 @build
  Scenario: The answer is always use, make again, or a refusal with a name; in the example named, a kind that is not known is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Made.MDE_11_the_reuse_decision_answers_use_make_again_or_a_named_refusal
    And prism-code check has Lean's kernel prove Kappa.Made.MDE_11_an_unknown_kind_is_refused
    Then prism-code build replays the hub vectors

  @MDE-12 @build
  Scenario: Each refusal has its own name
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Made.MDE_12_refusal_151_is_named_maker_barred
    And prism-code check has Lean's kernel prove Kappa.Made.MDE_12_refusal_152_is_named_verify_again
    And prism-code check has Lean's kernel prove Kappa.Made.MDE_12_refusal_153_is_named_has_effects
    And prism-code check has Lean's kernel prove Kappa.Made.MDE_12_refusal_154_is_named_kind
    And prism-code check has Lean's kernel prove Kappa.Made.MDE_12_refusal_155_is_named_output
    And prism-code check has Lean's kernel prove Kappa.Made.MDE_12_refusal_156_is_named_suggestion_elsewhere
    And prism-code check has Lean's kernel prove Kappa.Made.MDE_12_refusal_157_is_named_unvouched
    And prism-code check has Lean's kernel prove Kappa.Made.MDE_12_refusal_158_is_named_private
    And prism-code check has Lean's kernel prove Kappa.Made.MDE_12_refusal_159_is_named_unchecked
    Then prism-code build replays the hub vectors

  @MDE-13 @build
  Scenario: A stored result is used only in the app and for the person it was made for; for anyone else it counts as missing, unless the program that made it is barred
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Made.MDE_13_a_stored_output_is_used_only_in_the_app_and_for_the_person_it_was_made_for
    And prism-code check has Lean's kernel prove Kappa.Made.MDE_13_anothers_stored_output_is_made_again_unless_its_maker_is_barred
    And prism-code check has Lean's kernel prove Kappa.Made.MDE_13_anothers_stored_making_answers_as_if_it_were_not_there
    And prism-code check has Lean's kernel prove Kappa.Made.MDE_13_anothers_stored_suggestion_answers_as_if_it_were_not_there
    Then prism-code build replays the hub vectors

  @MDE-14 @build
  Scenario: What a person's devices made leaves only sealed and only to a place the person's chain names (their own device or a provider they named with a signed step), whatever it was made from; it is judged as private by the one leaving rule
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Made.MDE_14_what_a_device_made_leaves_only_sealed
    And prism-code check has Lean's kernel prove Kappa.Made.MDE_14_what_a_device_made_leaves_only_to_a_place_the_persons_chain_names
    And prism-code check has Lean's kernel prove Kappa.Made.MDE_14_what_a_device_made_is_judged_as_private_by_the_one_leaving_rule
    And prism-code check has Lean's kernel prove Kappa.Made.MDE_14_a_sealed_result_to_a_place_the_persons_chain_names_leaves
    And prism-code check has Lean's kernel prove Kappa.Made.MDE_14_an_unsealed_result_is_refused
    And prism-code check has Lean's kernel prove Kappa.Made.MDE_14_a_result_whose_sealing_nobody_stated_is_refused
    And prism-code check has Lean's kernel prove Kappa.Made.MDE_14_a_sealed_result_to_another_device_is_refused
    Then prism-code build replays the hub vectors
