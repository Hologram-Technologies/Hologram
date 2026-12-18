Feature: kappa-release

  When a release, or a step back to an earlier one, may be published. Whether the signatures hold, the files have their
  addresses, the history follows and the tests passed is found by the host and handed in; the model decides. Left out:
  whether those facts are true, how it is shown that an older release can read newer data, and a page still open on the
  newer release. Nothing asks this rule yet.

  @RLS-01 @build
  Scenario: Only a release or a step back is published
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Release.RLS_01_only_a_release_or_a_step_back_is_published
    Then prism-code build replays the hub vectors

  @RLS-02 @build
  Scenario: Nothing is published unless every file is held under its own address
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Release.RLS_02_nothing_is_published_unless_every_file_is_held_under_its_own_address
    Then prism-code build replays the hub vectors

  @RLS-03 @build
  Scenario: Nothing is published that does not follow from the signed history
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Release.RLS_03_nothing_is_published_outside_the_signed_history
    Then prism-code build replays the hub vectors

  @RLS-04 @build
  Scenario: The release number always rises, also for a step back
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Release.RLS_04_the_number_always_rises_also_for_a_step_back
    Then prism-code build replays the hub vectors

  @RLS-05 @build
  Scenario: Nothing is published without enough signatures, and a key set that needs none publishes nothing
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Release.RLS_05_nothing_is_published_without_enough_signatures
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_05_a_key_set_that_needs_no_signature_publishes_nothing
    Then prism-code build replays the hub vectors

  @RLS-06 @build
  Scenario: A withdrawn release is never published
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Release.RLS_06_a_withdrawn_release_is_never_published
    Then prism-code build replays the hub vectors

  @RLS-07 @build
  Scenario: A new release is published only when its tests passed
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Release.RLS_07_a_new_release_is_published_only_when_its_tests_passed
    Then prism-code build replays the hub vectors

  @RLS-08 @build
  Scenario: A step back names only a release that was published before
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Release.RLS_08_a_step_back_names_only_what_was_published_before
    Then prism-code build replays the hub vectors

  @RLS-09 @build
  Scenario: The answer is always publish, or a refusal with a name
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Release.RLS_09_the_answer_is_publish_or_a_named_refusal
    Then prism-code build replays the hub vectors

  @RLS-10 @build
  Scenario: One example each: a tested and signed release and a step back are published; a step back with too few signatures, played again, never published, withdrawn or unable to read newer data is refused, and so is a release that leaves out a withdrawn one
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Release.RLS_10_a_tested_release_signed_by_two_of_two_is_published
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_10_a_step_back_to_a_published_release_is_published
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_10_a_step_back_with_one_of_two_signatures_is_refused
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_10_the_old_signed_step_played_again_is_refused
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_10_a_step_back_to_a_release_never_published_is_refused
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_10_a_step_back_to_a_withdrawn_release_is_refused
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_10_a_step_back_that_cannot_read_newer_data_is_refused
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_10_a_release_that_leaves_out_a_withdrawn_one_is_refused
    Then prism-code build replays the hub vectors

  @RLS-11 @build
  Scenario: Each refusal has its own name
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Release.RLS_11_refusal_161_is_named_kind
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_11_refusal_162_is_named_files
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_11_refusal_163_is_named_history
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_11_refusal_164_is_named_not_newer
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_11_refusal_165_is_named_unsigned
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_11_refusal_166_is_named_withdrawn
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_11_refusal_167_is_named_untested
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_11_refusal_168_is_named_never_published
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_11_refusal_169_is_named_data
    And prism-code check has Lean's kernel prove Kappa.Release.RLS_11_refusal_170_is_named_withdrawn_dropped
    Then prism-code build replays the hub vectors

  @RLS-12 @build
  Scenario: A step back is published only when the older release can read what the newer one saved
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Release.RLS_12_a_step_back_is_published_only_when_it_can_read_what_the_newer_release_saved
    Then prism-code build replays the hub vectors

  @RLS-13 @build
  Scenario: A release once withdrawn stays on the list of withdrawn releases
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Release.RLS_13_a_release_once_withdrawn_stays_on_the_list
    Then prism-code build replays the hub vectors
