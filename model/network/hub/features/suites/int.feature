Feature: int

  Hologram computes with whole numbers only: what counts as floating point,
  the recorded exemptions and their verdict, the claim cap on exempt output,
  and each target's integer limit, read as plain text from the built model.

  @INT-01 @build
  Scenario: A float type, a float instruction and every relaxed vector instruction are float
    Given the model in app/src/IntegerOnly/
    When prism-code check has Lean's kernel prove IntegerOnly.Exempt.INT_01_a_float_constant_is_a_float
    Then prism-code build replays the hub vectors

  @INT-04 @build
  Scenario: The gate refuses a float no decided, keyed row covers
    Given the model in app/src/IntegerOnly/
    When prism-code check has Lean's kernel prove IntegerOnly.Exempt.INT_04_no_float_passes
    Then prism-code build replays the hub vectors

  @INT-05 @build
  Scenario: Nothing verified or certified rests on an exemption
    Given the model in app/src/IntegerOnly/
    When prism-code check has Lean's kernel prove IntegerOnly.Exempt.INT_05_every_row_reaches_translated_at_most
    Then prism-code build replays the hub vectors

  @INT-06 @build
  Scenario: Each target computes exactly or refuses at its integer limit
    Given the model in app/src/IntegerOnly/
    When prism-code check has Lean's kernel prove IntegerOnly.Exempt.INT_06_the_evaluator_is_exact_for_every_number
    Then prism-code build replays the hub vectors

  @INT-08 @build
  Scenario: The walk refuses a planted float in each instruction class and passes its whole-number twin
    Given the model in app/src/IntegerOnly/
    When prism-code check has Lean's kernel prove IntegerOnly.Walk.INT_08_the_load_float_twin_is_refused_naming_it
    Then prism-code build of model/foundation/integer-only replays the 31 walk vectors
