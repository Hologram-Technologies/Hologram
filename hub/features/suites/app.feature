Feature: app

  The admission record: what must hold before an app is drawn, and what is refused, by name. Signatures,
  kappa values, the holo's verdict and the contract check's result are found by the host and handed in; the
  model decides.

  @APP-01 @build
  Scenario: An admission record that is not well formed is refused before anything else is read
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.App.APP_01_a_record_that_is_not_well_formed_is_refused_first
    Then prism-code build replays the hub vectors

  @APP-02 @build
  Scenario: An unsigned admission record is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.App.APP_02_an_unsigned_record_is_refused
    Then prism-code build replays the hub vectors

  @APP-03 @build
  Scenario: An admission record is accepted only from the person's own signer
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.App.APP_03_a_record_another_signer_made_is_refused
    Then prism-code build replays the hub vectors

  @APP-04 @build
  Scenario: An admission record older than the one held is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.App.APP_04_a_record_older_than_the_one_held_is_refused
    Then prism-code build replays the hub vectors

  @APP-05 @build
  Scenario: A removed app is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.App.APP_05_a_removed_app_is_refused
    Then prism-code build replays the hub vectors

  @APP-06 @build
  Scenario: An app is admitted only when its holo is the one the record names
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.App.APP_06_a_holo_that_is_not_the_one_named_is_refused
    Then prism-code build replays the hub vectors

  @APP-07 @build
  Scenario: An app is admitted only when its holo verified
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.App.APP_07_a_holo_that_did_not_verify_is_refused
    Then prism-code build replays the hub vectors

  @APP-08 @build
  Scenario: An app is admitted only when the record names its register, the contract check over that register passed, and the holo was built from the folder that holds it
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.App.APP_08_a_record_naming_no_register_is_refused
    Then prism-code build replays the hub vectors

  @APP-09 @build
  Scenario: An app is admitted only when what it asks for is within the grant
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.App.APP_09_asks_beyond_the_grant_are_refused
    Then prism-code build replays the hub vectors

  @APP-10 @build
  Scenario: A projection, when one exists, must match; an app with none yet is still admitted
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.App.APP_10_a_projection_that_does_not_match_is_refused
    Then prism-code build replays the hub vectors

  @APP-11 @build
  Scenario: A record that fails a check is refused whatever else holds, and one passing every check is admitted with either of the two projections tried
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.App.APP_11_a_record_passing_every_check_is_admitted
    And prism-code check has Lean's kernel prove Kappa.App.APP_11_a_record_passing_every_check_is_admitted_with_the_other_projection
    And prism-code check has Lean's kernel prove Kappa.App.APP_11_a_record_malformed_is_refused_whatever_else_holds
    And prism-code check has Lean's kernel prove Kappa.App.APP_11_a_record_unsigned_is_refused_whatever_else_holds
    And prism-code check has Lean's kernel prove Kappa.App.APP_11_a_record_not_signed_by_a_person_is_refused_whatever_else_holds
    And prism-code check has Lean's kernel prove Kappa.App.APP_11_a_record_stale_is_refused_whatever_else_holds
    And prism-code check has Lean's kernel prove Kappa.App.APP_11_a_record_removed_is_refused_whatever_else_holds
    And prism-code check has Lean's kernel prove Kappa.App.APP_11_a_record_with_no_holo_named_is_refused_whatever_else_holds
    And prism-code check has Lean's kernel prove Kappa.App.APP_11_a_record_with_a_holo_not_verified_is_refused_whatever_else_holds
    And prism-code check has Lean's kernel prove Kappa.App.APP_11_a_record_with_no_register_named_is_refused_whatever_else_holds
    And prism-code check has Lean's kernel prove Kappa.App.APP_11_a_record_whose_contract_did_not_pass_is_refused_whatever_else_holds
    And prism-code check has Lean's kernel prove Kappa.App.APP_11_a_record_whose_register_is_outside_its_folder_is_refused_whatever_else_holds
    And prism-code check has Lean's kernel prove Kappa.App.APP_11_a_record_asking_beyond_its_grant_is_refused_whatever_else_holds
    Then prism-code build replays the hub vectors

  @APP-12 @build
  Scenario: A view call is answered only for an admitted app that asked for it
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.App.APP_12_a_call_the_app_did_not_ask_for_is_never_answered
    Then prism-code build replays the hub vectors

  @APP-13 @build
  Scenario: A record may lower a bound and never raise it
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.App.APP_13_a_bound_above_the_default_is_refused
    And prism-code check has Lean's kernel prove Kappa.App.APP_13_every_bound_above_the_limit_is_refused
    And prism-code check has Lean's kernel prove Kappa.App.APP_13_every_bound_at_or_under_the_limit_is_taken
    Then prism-code build replays the hub vectors

  @APP-14 @build
  Scenario: Each of the eleven refusals has one name
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.App.APP_14_refusal_101_is_named_malformed
    Then prism-code build replays the hub vectors
