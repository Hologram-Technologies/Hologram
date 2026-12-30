Feature: kappa-module

  A module's interface and a release, each a Node of Kappa.Record with its type named by the BLAKE3 of the type's name.
  The host hands in, in the release's order, each interface Node's bytes, their address and the places of the modules it imports; the model checks each place and does not search for it.

  @KN-38 @build
  Scenario: an interface in its form is read
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Module.KN_38_an_interface_in_its_form_is_read
    Then prism-code build replays the hub vectors

  @KN-38 @build
  Scenario: and is 118 bytes with no module needs
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Module.KN_38_and_is_118_bytes_with_no_module_needs
    Then prism-code build replays the hub vectors

  @KN-38 @build
  Scenario: an interface with two needs in order is read
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Module.KN_38_an_interface_with_two_needs_in_order_is_read
    Then prism-code build replays the hub vectors

  @KN-38 @build
  Scenario: and is 182 bytes
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Module.KN_38_and_is_182_bytes
    Then prism-code build replays the hub vectors

  @KN-38 @build
  Scenario: its contract is its first child
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Module.KN_38_its_contract_is_its_first_child
    Then prism-code build replays the hub vectors

  @KN-38 @build
  Scenario: needs out of order are refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Module.KN_38_needs_out_of_order_are_refused
    Then prism-code build replays the hub vectors

  @KN-38 @build
  Scenario: a need listed twice is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Module.KN_38_a_need_listed_twice_is_refused
    Then prism-code build replays the hub vectors

  @KN-38 @build
  Scenario: an interface with one child is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Module.KN_38_an_interface_with_one_child_is_refused
    Then prism-code build replays the hub vectors

  @KN-38 @build
  Scenario: a blocked interface is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Module.KN_38_a_blocked_interface_is_refused
    Then prism-code build replays the hub vectors

  @KN-38 @build
  Scenario: a node of another type is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Module.KN_38_a_node_of_another_type_is_refused
    Then prism-code build replays the hub vectors

  @KN-38 @build
  Scenario: bytes that are no record are refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Module.KN_38_bytes_that_are_no_record_are_refused
    Then prism-code build replays the hub vectors

  @KN-38 @build
  Scenario: another need gives other bytes
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Module.KN_38_another_need_gives_other_bytes
    Then prism-code build replays the hub vectors

  @KN-39 @build
  Scenario: a release pairing two modules with their interfaces is read
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Module.KN_39_a_release_pairing_two_modules_with_their_interfaces_is_read
    Then prism-code build replays the hub vectors

  @KN-39 @build
  Scenario: and is 182 bytes
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Module.KN_39_and_is_182_bytes
    Then prism-code build replays the hub vectors

  @KN-39 @build
  Scenario: the interfaces themselves need no order
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Module.KN_39_the_interfaces_themselves_need_no_order
    Then prism-code build replays the hub vectors

  @KN-39 @build
  Scenario: modules out of order are refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Module.KN_39_modules_out_of_order_are_refused
    Then prism-code build replays the hub vectors

  @KN-39 @build
  Scenario: a module listed twice is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Module.KN_39_a_module_listed_twice_is_refused
    Then prism-code build replays the hub vectors

  @KN-39 @build
  Scenario: a module without its interface is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Module.KN_39_a_module_without_its_interface_is_refused
    Then prism-code build replays the hub vectors

  @KN-39 @build
  Scenario: a release over no modules is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Module.KN_39_a_release_over_no_modules_is_refused
    Then prism-code build replays the hub vectors

  @KN-39 @build
  Scenario: an interface is not a release
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Module.KN_39_an_interface_is_not_a_release
    Then prism-code build replays the hub vectors

  @KN-39 @build
  Scenario: a release holding every needed module is walked
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Module.KN_39_a_release_holding_every_needed_module_is_walked
    Then prism-code build replays the hub vectors

  @KN-39 @build
  Scenario: a release lacking a needed module is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Module.KN_39_a_release_lacking_a_needed_module_is_refused
    Then prism-code build replays the hub vectors

  @KN-39 @build
  Scenario: an import with a contract the module does not name is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Module.KN_39_an_import_with_a_contract_the_module_does_not_name_is_refused
    Then prism-code build replays the hub vectors

  @KN-39 @build
  Scenario: a module whose interface is not found is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Module.KN_39_a_module_whose_interface_is_not_found_is_refused
    Then prism-code build replays the hub vectors

  @KN-39 @build
  Scenario: a module two others need is walked once
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Module.KN_39_a_module_two_others_need_is_walked_once
    Then prism-code build replays the hub vectors

  @KN-39 @build
  Scenario: a module whose stated need no import offers is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Module.KN_39_a_module_whose_stated_need_no_import_offers_is_refused
    Then prism-code build replays the hub vectors

  @KN-39 @build
  Scenario: and one of two stated needs left unmet is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Module.KN_39_and_one_of_two_stated_needs_left_unmet_is_refused
    Then prism-code build replays the hub vectors

  @KN-39 @build
  Scenario: an import whose interface changed but not its contract still fits
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Module.KN_39_an_import_whose_interface_changed_but_not_its_contract_still_fits
    Then prism-code build replays the hub vectors

  @KN-39 @build
  Scenario: the closure of bytes that are no release is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Module.KN_39_the_closure_of_bytes_that_are_no_release_is_refused
    Then prism-code build replays the hub vectors

  @KN-40 @build
  Scenario: needs that name nothing are ready
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Module.KN_40_needs_that_name_nothing_are_ready
    Then prism-code build replays the hub vectors

  @KN-40 @build
  Scenario: a straight line of needs is accepted
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Module.KN_40_a_straight_line_of_needs_is_accepted
    Then prism-code build replays the hub vectors

  @KN-40 @build
  Scenario: a longer straight line of needs is accepted
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Module.KN_40_a_longer_straight_line_of_needs_is_accepted
    Then prism-code build replays the hub vectors

  @KN-40 @build
  Scenario: a self-need is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Module.KN_40_a_self_need_is_refused
    Then prism-code build replays the hub vectors

  @KN-40 @build
  Scenario: a two-module cycle is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Module.KN_40_a_two_module_cycle_is_refused
    Then prism-code build replays the hub vectors

  @KN-40 @build
  Scenario: a longer cycle is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Module.KN_40_a_longer_cycle_is_refused
    Then prism-code build replays the hub vectors

  @KN-40 @build
  Scenario: the closure walk still accepts a self-need
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Module.KN_40_the_closure_walk_still_accepts_a_self_need
    Then prism-code build replays the hub vectors

  @KN-40 @build
  Scenario: the closure walk still accepts a two-module cycle
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Module.KN_40_the_closure_walk_still_accepts_a_two_module_cycle
    Then prism-code build replays the hub vectors

  @KN-40 @build
  Scenario: a missing need keeps the closure refusal
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Module.KN_40_a_missing_need_keeps_the_closure_refusal
    Then prism-code build replays the hub vectors

  @KN-40 @build
  Scenario: the peel bound is the number of modules
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Module.KN_40_the_peel_bound_is_the_number_of_modules
    Then prism-code build replays the hub vectors
