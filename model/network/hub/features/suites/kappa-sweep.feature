Feature: kappa-sweep

  When a stored object may be deleted: only when no namespace reaches it, by name or through links.
  The host hands in the namespaces, the links, the list of kept objects and whether the first two were read whole; the model checks the list and does not build it.

  @KN-42 @build
  Scenario: an object two links from a root is reached
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Sweep.KN_42_an_object_two_links_from_a_root_is_reached
    Then prism-code build replays the hub vectors

  @KN-42 @build
  Scenario: and is kept
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Sweep.KN_42_and_is_kept
    Then prism-code build replays the hub vectors

  @KN-42 @build
  Scenario: an orphan that differs from it in the last byte is deleted
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Sweep.KN_42_an_orphan_that_differs_from_it_in_the_last_byte_is_deleted
    Then prism-code build replays the hub vectors

  @KN-42 @build
  Scenario: a careless rule with a list from one namespace does harm
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Sweep.KN_42_a_careless_rule_with_a_list_from_one_namespace_does_harm
    Then prism-code build replays the hub vectors

  @KN-42 @build
  Scenario: this rule with the same list does none
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Sweep.KN_42_this_rule_with_the_same_list_does_none
    Then prism-code build replays the hub vectors

  @KN-42 @build
  Scenario: the orphan stays when the namespaces are not read whole
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Sweep.KN_42_the_orphan_stays_when_the_namespaces_are_not_read_whole
    Then prism-code build replays the hub vectors

  @KN-42 @build
  Scenario: the orphan stays when the links are not read whole
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Sweep.KN_42_the_orphan_stays_when_the_links_are_not_read_whole
    Then prism-code build replays the hub vectors

  @KN-42 @build
  Scenario: namespaces not read whole delete nothing
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Sweep.KN_42_namespaces_not_read_whole_delete_nothing
    Then prism-code build replays the hub vectors

  @KN-42 @build
  Scenario: links not read whole delete nothing namespaces read
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Sweep.KN_42_links_not_read_whole_delete_nothing_namespaces_read
    Then prism-code build replays the hub vectors

  @KN-42 @build
  Scenario: links not read whole delete nothing namespaces not read
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Sweep.KN_42_links_not_read_whole_delete_nothing_namespaces_not_read
    Then prism-code build replays the hub vectors
