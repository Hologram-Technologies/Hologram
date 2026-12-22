Feature: kappa-choose

  The rules that choose between deriving a result, fetching it and looking it up: by known cost, only where the
  placement policy allows, and never past a kappa that differs. Rules only: nothing is fetched or looked up by them.
  Costs, the network and hashing are the host's to find out and are facts here.

  @SPC-24 @build
  Scenario: A result is derived, fetched or looked up by the least known cost, and at equal cost it is derived
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Choose.SPC_24_the_choice_never_costs_more_than_deriving
    And prism-code check has Lean's kernel prove Kappa.Choose.SPC_24_the_choice_never_costs_more_than_an_open_fetch
    And prism-code check has Lean's kernel prove Kappa.Choose.SPC_24_the_choice_never_costs_more_than_an_open_lookup
    And prism-code check has Lean's kernel prove Kappa.Choose.SPC_24_nothing_is_fetched_unless_fetching_is_open
    And prism-code check has Lean's kernel prove Kappa.Choose.SPC_24_nothing_is_looked_up_unless_the_lookup_is_open
    And prism-code check has Lean's kernel prove Kappa.Choose.SPC_24_with_no_known_cost_of_deriving_it_derives
    And prism-code check has Lean's kernel prove Kappa.Choose.SPC_24_a_cheaper_open_fetch_is_chosen
    And prism-code check has Lean's kernel prove Kappa.Choose.SPC_24_a_cheaper_open_lookup_is_chosen
    And prism-code check has Lean's kernel prove Kappa.Choose.SPC_24_at_equal_cost_it_derives
    Then prism-code build replays the hub vectors

  @SPC-25 @build
  Scenario: A fetch is open only where the placement policy allows the ask (SPC-10), the result is more than a hint (KRC-06) and its cost is known
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Choose.SPC_25_nothing_is_fetched_where_the_placement_policy_refuses
    And prism-code check has Lean's kernel prove Kappa.Choose.SPC_25_a_result_that_is_only_a_hint_is_derived_not_fetched
    And prism-code check has Lean's kernel prove Kappa.Choose.SPC_25_a_cost_that_is_not_known_opens_nothing
    And prism-code check has Lean's kernel prove Kappa.Choose.SPC_25_only_a_public_result_is_looked_up_outside
    And prism-code check has Lean's kernel prove Kappa.Choose.SPC_25_nothing_is_looked_up_outside_without_the_internet_yes
    And prism-code check has Lean's kernel prove Kappa.Choose.SPC_25_a_result_of_a_private_input_is_never_looked_up_outside
    And prism-code check has Lean's kernel prove Kappa.Choose.SPC_25_this_device_looks_nothing_up_outside
    And prism-code check has Lean's kernel prove Kappa.Choose.SPC_25_private_cloud_fetches_from_the_persons_own_devices
    And prism-code check has Lean's kernel prove Kappa.Choose.SPC_25_private_cloud_looks_up_a_public_result_with_the_yes
    Then prism-code build replays the hub vectors

  @SPC-26 @build
  Scenario: Bytes whose kappa is not the one asked for are refused and the result is derived
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Choose.SPC_26_bytes_with_another_kappa_are_refused
    And prism-code check has Lean's kernel prove Kappa.Choose.SPC_26_a_kappa_cut_short_is_refused
    And prism-code check has Lean's kernel prove Kappa.Choose.SPC_26_the_bytes_asked_for_are_taken
    And prism-code check has Lean's kernel prove Kappa.Choose.SPC_26_bytes_not_taken_are_never_used
    And prism-code check has Lean's kernel prove Kappa.Choose.SPC_26_a_refused_fetch_ends_in_deriving
    And prism-code check has Lean's kernel prove Kappa.Choose.SPC_26_the_path_is_not_in_the_key
    Then prism-code build replays the hub vectors

  @SPC-27 @build
  Scenario: The cost rule passes its test only on a recorded trace where it beats always deriving and always fetching by a set margin
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Choose.SPC_27_the_test_never_passes_unless_it_beats_always_deriving_by_the_margin
    And prism-code check has Lean's kernel prove Kappa.Choose.SPC_27_the_test_never_passes_unless_it_beats_always_fetching_by_the_margin
    And prism-code check has Lean's kernel prove Kappa.Choose.SPC_27_the_test_never_passes_with_no_margin_set
    And prism-code check has Lean's kernel prove Kappa.Choose.SPC_27_an_empty_trace_never_passes
    And prism-code check has Lean's kernel prove Kappa.Choose.SPC_27_a_trace_that_beats_both_by_the_margin_passes
    And prism-code check has Lean's kernel prove Kappa.Choose.SPC_27_a_trace_that_misses_the_margin_fails
    And prism-code check has Lean's kernel prove Kappa.Choose.SPC_27_a_fetch_that_failed_counts_what_it_cost
    Then prism-code build replays the hub vectors
