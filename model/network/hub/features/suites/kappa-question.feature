Feature: kappa-question

  Why Linux stopped, asked as one question whichever runner it runs on, and answered by the kernel alone.
  The runners do not ask it yet.

  @KN-56 @build
  Scenario: A stopped machine runs again only on the kernel's answer
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Question.KN_56_a_runner_never_answers_its_own_question
    And prism-code check has Lean's kernel prove Kappa.Question.KN_56_an_unknown_kind_never_runs_on
    And prism-code check has Lean's kernel prove Kappa.Question.KN_56_an_unlisted_windows_number_is_unknown
    And prism-code check has Lean's kernel prove Kappa.Question.KN_56_an_unlisted_linux_number_is_unknown
    And prism-code check has Lean's kernel prove Kappa.Question.KN_56_a_question_is_answered_once
    And prism-code check has Lean's kernel prove Kappa.Question.KN_56_only_the_kernels_answer_runs_the_machine_again
    And prism-code check has Lean's kernel prove Kappa.Question.KN_56_a_known_access_is_answered_and_runs_on
    And prism-code check has Lean's kernel prove Kappa.Question.KN_56_an_access_that_is_not_known_never_runs_on
    And prism-code check has Lean's kernel prove Kappa.Question.KN_56_the_arm_answers_are_the_ones_hci_96_decides
    And prism-code check has Lean's kernel prove Kappa.Question.KN_56_number_8_waits_on_windows_and_fails_on_linux
    Then prism-code build replays the hub vectors
