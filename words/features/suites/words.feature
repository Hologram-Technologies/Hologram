Feature: words

  holohub.io in the reader's language. The kernel judges one sentence at a time: a
  translation is shown only when it keeps what the English must keep; otherwise the
  English is shown and the answer says why, so the page can mark it.

  @WORDS-01 @build
  Scenario: A translation is shown only when it keeps every placeholder, bold mark and code mark of the English, each as often
    Given A Spanish sentence for "{n} files" that drops {n}
    When prism-code check has Lean's kernel prove WordsProofs.translation_keeps_slots
    Then the English "{n} files" is shown, answered 2

  @WORDS-02 @build
  Scenario: A translation is shown only when it keeps every fixed name and the language's glossary word
    Given A Spanish sentence that writes Prism ID as "ID de Prism"
    When prism-code check has Lean's kernel prove WordsProofs.translation_keeps_names_and_glossary
    Then the English is shown, answered 3

  @WORDS-03 @build
  Scenario: A sentence with no translation in the language is shown in English
    Given no Spanish sentence for "Storage providers"
    When prism-code check has Lean's kernel prove WordsProofs.translation_needs_a_record
    Then the English is shown, answered 1

  @WORDS-04 @build
  Scenario: A language the hub does not ship is answered in English
    Given language 12, which is not shipped
    When prism-code check has Lean's kernel prove WordsProofs.unknown_language_falls_back
    Then the English is shown, answered 5

  @WORDS-05 @build
  Scenario: Every sentence gets one of the seven answers
    Given any language and any facts
    When prism-code check has Lean's kernel prove WordsProofs.every_sentence_has_an_answer
    Then the answer is between 0 and 6

  @WORDS-06 @build
  Scenario: When a translation is refused, the English is what is shown
    Given any answer other than 0
    When prism-code check has Lean's kernel prove WordsProofs.refused_translation_shows_english
    Then the shown sentence is the English

  @WORDS-07 @build
  Scenario: In English the English is shown, whatever the table holds
    Given language 0 with any table
    When prism-code check has Lean's kernel prove WordsProofs.english_shows_english
    Then the shown sentence is the English

  @WORDS-08 @build
  Scenario: Arabic, and only Arabic of the shipped languages, is laid out right to left
    Given language 11
    When prism-code check has Lean's kernel prove WordsProofs.right_to_left_exactly_arabic
    Then the answer's direction is 1

  @WORDS-09 @build @rejects
  Scenario: A request that is not a language, a length and the sentences is refused
    Given the request "one\nTwo"
    When prism-code build replays it
    Then the answer is 6 0 and nothing else
