Feature: backdrop

  The holohub.io backdrop: its clip catalogue, the kappa verdict on every clip, and the page code it prints.

  @BD-01 @build
  Scenario: The backdrop cross-fades its two videos over one second
    Given the model in app/src/Hub/Backdrop.lex.tex
    When prism-code check has Lean's kernel prove Hub.Backdrop.BD_01_the_cross_fade_is_one_second
    Then the backdrop cross-fades its two videos over one second

  @BD-02 @build
  Scenario: Reduced motion, save-data and low memory show the poster and never play
    Given the model in app/src/Hub/Backdrop.lex.tex
    When prism-code check has Lean's kernel prove Hub.Backdrop.BD_02_reduced_motion_never_plays
    Then reduced motion, save-data and low memory show the poster and never play

  @BD-03 @build
  Scenario: The default is the original 4K clip, played from its source
    Given the model in app/src/Hub/Backdrop.lex.tex
    When prism-code check has Lean's kernel prove Hub.Backdrop.BD_06_the_default_is_the_4k_original
    Then the default is the original 4K clip, played from its source

  @BD-04 @build @rejects
  Scenario: A clip whose bytes do not hash to its kappa is refused
    Given the model in app/src/Hub/Backdrop.lex.tex
    When prism-code check has Lean's kernel prove Hub.Backdrop.BD_08_bytes_that_hash_to_the_kappa_are_accepted
    Then a clip whose bytes do not hash to its kappa is refused

  @BD-05 @build
  Scenario: The default plays from half-second pieces of its original, each checked against its kappa
    Given the model in app/src/Hub/Backdrop.lex.tex
    When prism-code check has Lean's kernel prove Hub.Backdrop.BD_11_the_pieces_cover_the_whole_clip
    Then the default plays from half-second pieces of its original, each checked against its kappa
