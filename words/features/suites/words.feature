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
  Scenario: Arabic, Urdu, Persian and Hebrew, and only they, are laid out right to left
    Given language 11
    When prism-code check has Lean's kernel prove WordsProofs.right_to_left_exactly_the_right_to_left_scripts
    Then the answer's direction is 1

  @WORDS-09 @build @rejects
  Scenario: A request that is not a language, a length and the sentences is refused
    Given the request "one\nTwo"
    When prism-code build replays it
    Then the answer is 6 0 and nothing else

  @WORDS-10 @build
  Scenario: A translation is shown only when it keeps every figure of the English and asks only when the English asks
    Given a Spanish "Last 30 days" written "Últimos 3 días", and "Nothing matches that." written as a question
    When prism-code check has Lean's kernel prove WordsProofs.translation_keeps_figures_and_sentence_kind
    Then both show the English, answered 7 and 8

  @WORDS-11 @build
  Scenario: A translation of a sentence that says not, no, never or without is shown only when it says so too
    Given "Do not use them." translated without a negation
    When prism-code check has Lean's kernel prove WordsProofs.translation_keeps_negation
    Then the English is shown, answered 9

  @WORDS-12 @build
  Scenario: A translation is shown only when it is written in its language's script and its length is in bounds
    Given a Chinese or Russian row left in English, and a Spanish row cut to two characters
    When prism-code check has Lean's kernel prove WordsProofs.translation_in_the_language_script_and_length
    Then the English is shown, answered 10 and 11

  @WORDS-13 @build
  Scenario: Choosing a shipped language changes the page's language at once
    Given a page in English and a reader who picks Arabic
    When prism-code check has Lean's kernel prove WordsProofs.a_choice_takes_effect_at_once
    Then the page is Arabic with no reload, header, page, footer and Q's panel alike

  @WORDS-14 @build
  Scenario: Choosing a language the hub does not ship leaves the page as it was
    Given a page in French and a choice of a language with no table
    When prism-code check has Lean's kernel prove WordsProofs.an_unknown_choice_changes_nothing
    Then the page stays French

  @WORDS-15 @build
  Scenario: Every sentence on the page is in the chosen language or in English, marked; never a third language
    Given a reader who switched from Japanese to Hindi
    When prism-code check has Lean's kernel prove WordsProofs.one_language_at_a_time
    Then no Japanese sentence is left on the page

  @WORDS-16 @build
  Scenario: The model picks the page's language: a stored choice wins, else the first preferred language that ships, else English
    Given a browser that prefers Korean, then German, and no stored choice
    When prism-code check has Lean's kernel prove the choice theorems
    Then the page is German; with Haitian stored it is Haitian

  @WORDS-17 @build
  Scenario: A reader of Traditional Chinese is never given the Simplified table
    Given a browser that prefers zh-HK
    When prism-code check has Lean's kernel prove WordsProofs.traditional_chinese_is_not_given_simplified
    Then the page is English

  @WORDS-18 @build
  Scenario: A reader of Traditional Chinese gets the Traditional table when it ships
    Given a browser that prefers zh-TW and a shipped zh-Hant table
    When prism-code check has Lean's kernel prove WordsProofs.traditional_chinese_gets_the_traditional_table
    Then the page is in Traditional Chinese

  @WORDS-19 @build
  Scenario: With no choice and no usable preference, the device's own time zone picks the language when it ships, else English
    Given a browser with no language preference in time zone Asia/Tokyo
    When prism-code check has Lean's kernel prove the location theorems
    Then the page is Japanese; in America/New_York it is English
