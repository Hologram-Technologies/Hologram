Feature: screen

  Hologram's screen update is an addressed record: model k, previous update k
  (none for the first), sequence number, and root node k. The canonical encoding
  is holospace/structure/1 JSON. Page nodes keep that profile. The address is
  blake3: plus hex of BLAKE3 of those exact bytes. Collision resistance is
  assumed, not proved: a k shows the bytes are unchanged, not that a result is
  correct. The page's current code comes from an uncertified build.

  @SCREEN-01 @build
  Scenario: Two update records with the same fields have the same canonical encoding. The encoding is holospace/structure/1 JSON of model, previous, root and seq. Page nodes keep that same profile. This does not claim that a BLAKE3 address determines the fields: collision resistance is assumed, not proved.
    Given the model in app/src/ScreenUpdate.lex.tex
    When prism-code check has Lean's kernel prove ScreenUpdateProofs.two_records_with_the_same_fields_have_the_same_encoding
    Then two records with the same fields have the same encoding
    And prism-code build replays the first update's facts, answered accept

  @SCREEN-02 @build
  Scenario: An accepted later update has the next sequence number. The predecessor check, when it holds, names the last accepted update's k.
    Given the model in app/src/ScreenUpdate.lex.tex
    When prism-code check has Lean's kernel prove ScreenUpdateProofs.an_accepted_later_update_has_the_next_sequence and ScreenUpdateProofs.a_later_sequence_that_is_not_the_next_is_not_ok
    Then an accepted later update has the next sequence number
    And prism-code build replays a later update with the next sequence, answered accept

  @SCREEN-03 @build
  Scenario: The first update with sequence 0 and no predecessor is accepted; a first update that names a predecessor, or whose sequence is not 0, is refused.
    Given the model in app/src/ScreenUpdate.lex.tex
    When prism-code check has Lean's kernel prove the first-update theorems
    Then the first update rule holds
    And prism-code build replays the first update's facts, answered accept

  @SCREEN-04 @build @rejects
  Scenario: A repeated update is refused.
    Given the model in app/src/ScreenUpdate.lex.tex
    When prism-code check has Lean's kernel prove ScreenUpdateProofs.a_repeated_update_is_refused
    Then a repeated update is refused
    And prism-code build replays a repeated update, answered repeated

  @SCREEN-05 @build @rejects
  Scenario: A wrong predecessor is refused when the model fact holds.
    Given the model in app/src/ScreenUpdate.lex.tex
    When prism-code check has Lean's kernel prove ScreenUpdateProofs.a_wrong_predecessor_is_refused
    Then a wrong predecessor is refused
    And prism-code build replays a wrong predecessor, answered wrong predecessor

  @SCREEN-06 @build @rejects
  Scenario: A sequence gap is refused when the model and predecessor facts hold.
    Given the model in app/src/ScreenUpdate.lex.tex
    When prism-code check has Lean's kernel prove ScreenUpdateProofs.a_sequence_gap_is_refused
    Then a sequence gap is refused
    And prism-code build replays a sequence gap, answered sequence gap

  @SCREEN-07 @build @rejects
  Scenario: A wrong model is refused.
    Given the model in app/src/ScreenUpdate.lex.tex
    When prism-code check has Lean's kernel prove ScreenUpdateProofs.a_wrong_model_is_refused
    Then a wrong model is refused
    And prism-code build replays a wrong model, answered wrong model

  @SCREEN-08 @build
  Scenario: The fact rule is its complete list of answers for the numbers listed (has last, same model, predecessor ok, sequence ok, repeated: each 0 or 1; 32 cases), and answers every other number from the last one listed. The list does not cover every update record: addresses are not enumerated.
    Given the model in app/src/ScreenUpdateAnswers.lex.tex
    When prism-code check has Lean's kernel prove the answer-list theorems
    Then the shipped list is those 32 answers
    And prism-code build replays the first update's facts, answered accept

  @SCREEN-09 @build @rejects
  Scenario: A request that is not five bytes is refused.
    Given the model in app/src/App.lex.tex
    When prism-code check has Lean's kernel prove ScreenUpdateProofs.a_repeated_update_is_refused
    Then a request of another length is refused
    And prism-code build replays a four-byte request, answered refused: a request is five bytes: has last, same model, predecessor ok, sequence ok, repeated
