Feature: app

  How Hologram draws a screen, in app/: the grid of tiles, the drawer, the sharpness, how many tiles are kept,
  and a screen's layers clipped and marked hidden, answered by the app's one entry as the scene word.

  @SCENE-01 @build
  Scenario: How a screen is drawn from tiles is decided by a model: the screen is cut into tiles 64 on a side, rounded up, a GPU is used whenever there is one, a late frame lowers sharpness one step and never under half, a quick one raises it, and the store keeps at least two screens of tiles
    Given the model in app/src/Scene.lex.tex
    When prism-code check has Lean's kernel prove its 10 theorems
    Then the scene word's answer is the model's numbers
    And prism-code build replays an ask answered with the model's numbers

  @SCENE-02 @build @rejects
  Scenario: A scene ask that is not its numbers is refused with the words to ask with its numbers
    Given the model in app/src/Scene.lex.tex
    When prism-code check has Lean's kernel prove App.a_scene_ask_that_is_not_its_numbers_is_refused
    Then the answer to a scene ask that is not its numbers is exactly: refused: ask scene with its numbers
    And prism-code build replays an acceptance vector answered with that text

  @SCENE-03 @build
  Scenario: A scene of layers is decided by a model: each layer is clipped to the screen, a layer off the screen is empty, and a layer wholly behind one solid layer in front is marked hidden; a layer covered only by several others together is still shown
    Given the model in app/src/Scene.lex.tex
    When prism-code check has Lean's kernel prove its 7 theorems of layers
    Then the scene word's answer to a list of layers is the model's numbers
    And prism-code build replays an ask answered with the model's numbers

  @SCENE-04 @build
  Scenario: How a window is divided is a value the model holds: a short list of splits, each of a region already made, gives regions that share their edges and none of which is empty, and a change of one split's share is taken only when the result is sound
    Given the model in app/src/Panes.lex.tex
    When prism-code check has Lean's kernel prove its 12 theorems
    Then the layout word's answer is the splits as they are after the change and the regions they give
    And prism-code build replays an ask answered with the model's numbers

  @SCENE-05 @build @rejects
  Scenario: A layout ask that is not its sound numbers is refused with the words to ask with its sound numbers
    Given the model in app/src/Panes.lex.tex
    When prism-code check has Lean's kernel prove App.a_layout_ask_that_is_not_its_sound_numbers_is_refused
    Then the answer to a layout ask that is not its sound numbers is exactly: refused: ask layout with its sound numbers
    And prism-code build replays an acceptance vector answered with that text
