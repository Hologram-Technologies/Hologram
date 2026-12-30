Feature: wordmark

  The Hologram wordmark's type system in app/src/Brand.lex.tex, set on the
  proportions measured from the SpaceX reference. Every number the renderer
  draws comes from the model, and every rule below is proved.

  @BRD-01 @build
  Scenario: The proportions match the reference
    Given the model in app/src/Brand.lex.tex
    When prism-code check has Lean's kernel prove the reference theorems
    Then cap, bar, stem, width, radius and diagonal each equal the measurement within one unit

  @BRD-02 @build
  Scenario: One centre line, one curve weight, one slope
    Given the model in app/src/Brand.lex.tex
    When prism-code check has Lean's kernel prove the line theorems
    Then every bar, curve and diagonal is drawn from one rule

  @BRD-03 @build
  Scenario: Optical spacing within the reference
    Given the model in app/src/Brand.lex.tex
    When prism-code check has Lean's kernel prove the spacing theorems
    Then every gap is inside the measured range and the word spans exactly its letters and gaps

  @BRD-04 @build
  Scenario: One gesture at most
    Given the model in app/src/Brand.lex.tex
    When prism-code check has Lean's kernel prove the restraint theorems
    Then each option carries at most one gesture, and the pure option none

  @BRD-05 @build @rejects
  Scenario: An unknown request is refused
    Given the model in app/src/Brand.lex.tex
    When the request option 4 is sent
    Then the answer is unknown request: send spec, or option 0 to option 3

  @BRD-06 @build
  Scenario: One spacing table for every word
    Given the model in app/src/Brand.lex.tex
    When prism-code check has Lean's kernel prove the spacing-table theorems
    Then HOLOGRAM and HOLOHUB take every gap from one table by edge kind

  @BRD-07 @build
  Scenario: The model writes the paths
    Given the model in app/src/Brand.lex.tex
    When prism-code check has Lean's kernel prove the rounding theorem
    Then every diagonal point the model writes is within half a thousandth of exact

  @BRD-08 @build
  Scenario: The X profile objects fit their frames
    Given the model in app/src/Brand.lex.tex
    When prism-code check has Lean's kernel prove the X profile theorem
    Then the avatar's mark sits inside X's circle and the header's wordmark clears the avatar

  @BRD-09 @build
  Scenario: The README demo keeps its timing
    Given the model in app/src/Brand.lex.tex
    When prism-code check has Lean's kernel prove the demo timing theorem
    Then every line of both scenes appears in order inside the 20 second cycle and fits the card

  @BRD-10 @build
  Scenario: The LinkedIn cover keeps the glow on the O
    Given the model in app/src/Brand.lex.tex
    When prism-code check has Lean's kernel prove the LinkedIn cover theorem
    Then the glow sits on the centre of the second O, the wordmark is on whole pixels and it clears the logo square

  @BRD-11 @build
  Scenario: Every colour pair meets its stated contrast tier
    Given the model in app/src/Brand.lex.tex
    When prism-code check has Lean's kernel prove the sRGB table and contrast theorems
    Then 33 of the 42 pairs reach 4.5:1 and the other 9 reach 3:1 and stay below 4.5:1

  @BRD-12 @build
  Scenario: The scales rise on their grids
    Given the model in app/src/Brand.lex.tex
    When prism-code check has Lean's kernel prove the scales theorem
    Then spacing sits on the 4 px grid, type rises in even steps and radii rise

  @BRD-13 @build
  Scenario: The minimum sizes keep every stroke and dot visible
    Given the model in app/src/Brand.lex.tex
    When prism-code check has Lean's kernel prove the minimum size theorem
    Then the wordmark at 151 px and the logomark at 42 px keep every stroke and dot visible

  @BRD-19 @build
  Scenario: The banner's mark ripples outward at one speed
    Given the model in app/src/Brand.lex.tex
    When prism-code check has Lean's kernel prove the ripple theorem
    Then every dot's delay matches its distance from the centre and its peak never passes full ink

  @BRD-20 @build
  Scenario: The Telegram avatar loops inside the crop
    Given the model in app/src/Brand.lex.tex
    When prism-code check has Lean's kernel prove the Telegram avatar theorem
    Then every dot stays inside the circle and three waves fit inside Telegram's ten seconds

  @RDM-01 @build
  Scenario: The README is the brand model's
    Given the model in app/src/Readme.lex.tex
    When prism-code check has Lean's kernel prove the README line count
    Then the request "readme" answers the README's 119 lines, each ended by a newline

  @RDM-02 @build
  Scenario: A model prints its own register
    Given the model in app/src/Readme.lex.tex
    When prism-code check has Lean's kernel prove the row of a part not marked a host
    Then the row prints "Rules proved" and links the CONFORMANCE.md of its folder under model/

  @RDM-03 @build
  Scenario: Host code is shown as tested
    Given the model in app/src/Readme.lex.tex
    When prism-code check has Lean's kernel prove the row of a part marked a host
    Then the row prints "Tested" and links the README of its folder under hosts/

  @RDM-04 @build
  Scenario: SECURITY.md is the brand model's
    Given the model in app/src/Readme.lex.tex
    When prism-code check has Lean's kernel prove the security page's line count
    Then the request "security" answers the page's 26 lines, each ended by a newline

  @RDM-05 @build
  Scenario: CONTRIBUTING.md is the brand model's
    Given the model in app/src/Readme.lex.tex
    When prism-code check has Lean's kernel prove the contributing page's line count
    Then the request "contributing" answers the page's 71 lines, each ended by a newline
