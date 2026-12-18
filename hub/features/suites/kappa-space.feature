Feature: kappa-space

  Who may say yes, and the right a yes gives. A yes comes from the person the agent acts for, as Session found out
  who asks; an agent holds at most what that person lent it, until an end. Which key signed, and whether Hologram's
  own page saw the click or the sentence, are the door's to find out and are facts here.

  @SPC-01 @build
  Scenario: A yes counts only from the person the agent acts for: never from an agent's key, never from the agent's own PrismID, never from another person, and never when no person is known
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Space.SPC_01_a_yes_counts_only_from_a_person, Kappa.Space.SPC_01_a_yes_counts_only_from_the_person_the_agent_acts_for, Kappa.Space.SPC_01_an_agents_key_never_says_yes, Kappa.Space.SPC_01_the_agents_own_prismid_never_says_yes, Kappa.Space.SPC_01_with_no_person_known_no_yes_counts
    Then prism-code build replays the hub vectors

  @SPC-02 @build
  Scenario: A yes always counts or is refused with its reason, with one example each
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Space.SPC_02_a_yes_counts_or_is_refused_with_its_reason, Kappa.Space.SPC_02_the_persons_own_click_is_a_yes, Kappa.Space.SPC_02_an_agents_answer_is_refused, Kappa.Space.SPC_02_another_persons_click_is_refused, Kappa.Space.SPC_02_outside_text_is_refused
    Then prism-code build replays the hub vectors

  @SPC-03 @build
  Scenario: An agent holds at most what its person holds and at most what it was lent, and nothing after the end or when no end is known
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Space.SPC_03_an_agent_never_holds_more_than_its_person, Kappa.Space.SPC_03_an_agent_never_holds_more_than_it_was_lent, Kappa.Space.SPC_03_an_agent_holds_nothing_after_the_end, Kappa.Space.SPC_03_an_agent_holds_nothing_when_no_end_is_known, Kappa.Space.SPC_03_a_person_who_may_write_lends_reading_until_the_end
    Then prism-code build replays the hub vectors
