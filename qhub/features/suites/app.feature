Feature: app

  Q on holohub.io: what the person asked, whether Q may do it at the level and limits they signed with
  their Prism ID, and the words Q answers with. Every answer is the model's.

  @Q-01 @build
  Scenario: A question never changes anything
    Given the model in app/src/QHub.lex.tex
    When prism-code check has Lean's kernel prove QHubProofs.a_question_never_changes_anything
    Then a question never changes anything

  @Q-02 @build
  Scenario: Q acts only for a signed Prism ID, at the level that Prism ID set: nothing below write, and no deletion below own
    Given the model in app/src/QHub.lex.tex
    When prism-code check has Lean's kernel prove QHubProofs.nothing_acts_without_a_signed_prism_id, QHubProofs.nothing_acts_below_the_write_level, QHubProofs.deleting_needs_the_own_level
    Then q acts only for a signed Prism ID, at the level that Prism ID set: nothing below write, and no deletion below own

  @Q-03 @build
  Scenario: Q spends without asking only within the person's limit, never on words from untrusted text, and a draft or a deletion waits for the person's own yes
    Given the model in app/src/QHub.lex.tex
    When prism-code check has Lean's kernel prove QHubProofs.nothing_spends_past_the_limit_without_a_yes, QHubProofs.words_from_untrusted_text_never_act_unasked, QHubProofs.a_draft_or_a_deletion_waits_for_the_person
    Then q spends without asking only within the person's limit, never on words from untrusted text, and a draft or a deletion waits for the person's own yes

  @Q-04 @build
  Scenario: An agent gets the same levels as a person, and on its own acts only to spend within its limit at the own level
    Given the model in app/src/QHub.lex.tex
    When prism-code check has Lean's kernel prove QHubProofs.an_agent_acts_alone_only_to_spend_within_its_limit
    Then an agent gets the same levels as a person, and on its own acts only to spend within its limit at the own level

  @Q-05 @open
  Scenario: What the person asked is read from their words by the model, with no AI model; the words Q answers with and the change record a Prism ID signs are the model's bytes; a question on any page is answered and a deletion at the write level is refused as above it; tested by acceptance vectors, not proved
    Given the acceptance vectors in app/src/App.lex.tex
    When prism-code build replays them
    Then each answer is the bytes the model gives

  @Q-06 @build @rejects
  Scenario: A request to Q that is not a line of numbers, a new line, then the words is refused
    Given the model in app/src/App.lex.tex
    When a request is sent that is not a line of numbers, a new line, then the words
    Then Q answers "refused: a request to Q is a line of numbers, a new line, then the words"
