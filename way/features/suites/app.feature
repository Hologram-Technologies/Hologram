Feature: app

  The way kernel in app/: given a map of tickets as numbers, which ticket is
  takeable, which comes next, whether the map is clear, who may settle a ticket
  of a given kind, and whether a package may be used. Every answer is QWay's.

  @WAY-01 @build
  Scenario: A ticket is takeable only when it is open, unclaimed, in scope and every ticket blocking it is closed
    Given the model in app/src/QWay.lex.tex
    When prism-code check has Lean's kernel prove QWay.the_frontier_is_the_open_unblocked_unclaimed_tickets_in_scope, QWay.a_ticket_blocked_by_one_that_does_not_exist_is_not_takeable, QWay.a_closed_ticket_is_never_takeable, QWay.a_ticket_out_of_scope_is_never_takeable, QWay.closing_a_ticket_frees_what_it_blocked, QWay.the_next_ticket_is_the_first_on_the_frontier, QWay.an_empty_map_has_nothing_to_take
    Then a ticket is takeable only when it is open, unclaimed, in scope and every ticket blocking it is closed

  @WAY-02 @build
  Scenario: A map is clear when no ticket in scope is open
    Given the model in app/src/QWay.lex.tex
    When prism-code check has Lean's kernel prove QWay.the_way_is_clear_when_nothing_in_scope_is_open, QWay.an_empty_map_is_arrived
    Then a map is clear when no ticket in scope is open

  @WAY-03 @build
  Scenario: A grilling or a prototype ticket is settled only by the person
    Given the model in app/src/QWay.lex.tex
    When prism-code check has Lean's kernel prove QWay.a_ticket_for_the_person_is_settled_only_by_the_person, QWay.only_the_person_settles_a_grilling, QWay.only_the_person_settles_a_prototype, QWay.a_model_never_settles_a_grilling
    Then a grilling or a prototype ticket is settled only by the person

  @WAY-04 @build
  Scenario: A package may be used only when it is pinned, every gate passed, its use is permitted and the person said so; unknown never passes
    Given the model in app/src/QWay.lex.tex
    When prism-code check has Lean's kernel prove QWay.a_package_is_eligible_only_pinned_with_every_gate_passed_and_use_permitted, QWay.a_package_is_used_only_on_the_person_s_word, QWay.an_unknown_gate_never_passes, QWay.unknown_rights_are_never_eligible_whatever_the_pin, QWay.an_unpinned_package_is_never_eligible, QWay.no_package_is_used_without_the_person_s_word
    Then a package may be used only when it is pinned, every gate passed, its use is permitted and the person said so; unknown never passes

  @WAY-05 @build
  Scenario: The way word answers numbers with numbers, and an unknown question with nothing
    Given the model in app/src/QWay.lex.tex
    When prism-code check has Lean's kernel prove QWay.the_number_line_gives_next_count_arrived_and_the_frontier, QWay.the_number_line_asks_who_settles_and_which_package_may_be_used, QWay.an_unknown_word_answers_nothing
    Then the way word answers numbers with numbers, and an unknown question with nothing

  @WAY-06 @build @rejects
  Scenario: A request that is not numbers, has a number of more than 19 digits, or is longer than 4096 bytes is refused
    Given the model in app/src/App.lex.tex
    When prism-code check has Lean's kernel prove App.a_letter_is_refused, App.a_letter_after_numbers_is_refused, App.a_sign_is_refused, App.twenty_digits_are_refused
    Then the answer is "refused: ask way with its numbers"
    And prism-code build replays the requests x and 1 -2 0, each answered with that refusal
