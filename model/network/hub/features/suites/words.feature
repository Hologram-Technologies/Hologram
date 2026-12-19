Feature: words

  The repository's layout, the move list the scripted move applies, and the words
  a person reads, each read as plain text from the built model.

  @LAY-01 @build
  Scenario: Nothing is moved out of a folder that serves it, and the project and host folders move whole in one run
    Given the model in app/src/Words/
    When prism-code check has Lean's kernel prove Words.Layout.LAY_01_nothing_moves_out_of_a_folder_that_serves_it
    Then prism-code build replays the hub vectors

  @LAY-02 @build
  Scenario: The top of the repository names a fixed list of entries and the model four groups
    Given the model in app/src/Words/
    When prism-code check has Lean's kernel prove Words.Layout.LAY_02_the_top_of_the_repository_names_this_many_entries
    Then prism-code build replays the hub vectors

  @LAY-03 @build
  Scenario: The layout and the term list are read as plain text from the built model
    Given the model in app/src/Words/
    When prism-code check has Lean's kernel prove Words.Route.LAY_03_and_the_folder_moves_are_the_layout_rows
    Then prism-code build replays the hub vectors

  @TRM-01 @build
  Scenario: The words a person reads are one list
    Given the model in app/src/Words/
    When prism-code check has Lean's kernel prove Words.Terms.TRM_01_the_term_list_has_this_many_words
    Then prism-code build replays the hub vectors
