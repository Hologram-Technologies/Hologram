Feature: q

  Q, Hologram's agent, the same on holohub.io and in the Hologram app: what the person asked, whether Q may do it
  on the one permission ladder and the limits they signed with their Prism ID, and the words Q answers with.
  Every answer is the model's.

  @Q-01 @build
  Scenario: A question never changes anything
    Given the model in app/src/HolospaceQ.lex.tex
    When prism-code check has Lean's kernel prove HolospaceQProofs.a_question_never_changes_anything
    Then a question never changes anything

  @Q-02 @build
  Scenario: Q acts only for a signed Prism ID, and at the read level only reads
    Given the model in app/src/HolospaceQ.lex.tex
    When prism-code check has Lean's kernel prove HolospaceQProofs.nothing_acts_without_a_signed_prism_id, HolospaceQProofs.nothing_acts_below_the_write_level
    Then q acts only for a signed Prism ID, and at the read level only reads

  @Q-03 @build
  Scenario: At the write level Q changes or spends only on the person's own yes
    Given the model in app/src/HolospaceQ.lex.tex
    When prism-code check has Lean's kernel prove HolospaceQProofs.the_write_level_acts_only_on_the_persons_yes
    Then at the write level Q changes or spends only on the person's own yes

  @Q-04 @build
  Scenario: At the own level Q spends without asking only within the person's limit, and never acts unasked on words from untrusted text
    Given the model in app/src/HolospaceQ.lex.tex
    When prism-code check has Lean's kernel prove HolospaceQProofs.nothing_spends_past_the_limit_without_a_yes, HolospaceQProofs.words_from_untrusted_text_never_act_unasked
    Then at the own level Q spends without asking only within the person's limit, and never acts unasked on words from untrusted text

  @Q-05 @open
  Scenario: What the person asked is read from their words by the model, with no AI model; the words Q answers with and the change record a Prism ID signs are the model's bytes; a question on any page is answered and a deletion at the write level waits for the person's yes; tested by acceptance vectors, not proved
    Given the acceptance vectors in app/src/HolospaceQText.lex.tex
    When prism-code build replays them
    Then each answer is the bytes the model gives

  @Q-06 @build @rejects
  Scenario: A request to Q that is not a line of numbers, a new line, then the words is refused
    Given the model in app/src/HolospaceQText.lex.tex
    When a request is sent that is not a line of numbers, a new line, then the words
    Then Q answers "refused: a request to Q is a line of numbers, a new line, then the words"
