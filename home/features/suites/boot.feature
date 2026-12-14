Feature: boot

  Hologram's homepage boots like an operating system: a Plymouth splash whose step follows the browser checks, then
  the greeter. This model decides the step the splash may show and when the greeter may appear.

  @HOME-01 @build
  Scenario: The splash never shows a step ahead of the checks done, of the steps the clock allows, or past the last step
    Given the model in app/src/Home/Boot.lex.tex
    When prism-code check has Lean's kernel prove Home.BootProofs.never_ahead_of_the_checks, Home.BootProofs.never_ahead_of_the_clock and Home.BootProofs.never_past_the_last_step
    Then the step is at most the checks done, the steps allowed and the checks in all
    And prism-code build replays 3 done, 10 allowed, 11 in all, answered step 3, no greeter

  @HOME-02 @build
  Scenario: The greeter appears only after every check has answered and the clock allows the last step
    Given the model in app/src/Home/Boot.lex.tex
    When prism-code check has Lean's kernel prove Home.BootProofs.greeter_only_after_every_check
    Then the greeter is shown only when the checks done are the checks in all and the clock allows the last step
    And prism-code build replays 11 done, 5 allowed, 11 in all, answered step 5, no greeter

  @HOME-03 @build @rejects
  Scenario: A request that is not three bytes is refused
    Given the model in app/src/Home/Boot.lex.tex
    When the request is two bytes
    Then the answer is the refusal that names the three bytes a request is

  @HOME-04 @build @rejects
  Scenario: A boot of no checks, or of more than sixteen, is refused
    Given the model in app/src/Home/Boot.lex.tex
    When the checks in all are 0 or 17
    Then the answer is the refusal that names 1 to 16
