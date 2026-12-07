Feature: observer

  Hologram's one observer, in app/: what it may be asked, that asking changes nothing a participant
  experiences, and that its record is bounded. The shell's observer (shell/observer.mjs) is held to this
  model by shell/test/observer.test.mjs.

  @OBS-01 @build
  Scenario: Observing changes nothing a participant experiences: after any observation the experience is what it was
    Given the model in app/src/Observer.lex.tex
    When prism-code check has Lean's kernel prove Observer.observing_never_changes_what_a_participant_experiences
    Then model/ids.toml names it for this claim, and it is not unproved

  @OBS-02 @build @rejects
  Scenario: The observer answers two verbs, perceive and journey, and refuses every other as read-only
    Given the model in app/src/Observer.lex.tex
    When prism-code check has Lean's kernel prove Observer.any_other_verb_is_refused
    Then the answer to any other request is exactly: read-only
    And prism-code build replays an acceptance vector answered with that text

  @OBS-03 @build
  Scenario: The record never holds more than 256 observations
    Given the model in app/src/Observer.lex.tex
    When prism-code check has Lean's kernel prove Observer.the_record_stays_within_its_bound
    Then model/ids.toml names it for this claim, and it is not unproved

  @OBS-04 @build
  Scenario: Two addresses of different kinds are never taken as the same, whatever their values
    Given the model in app/src/Observer.lex.tex
    When prism-code check has Lean's kernel prove Observer.addresses_of_different_kinds_are_never_the_same
    Then model/ids.toml names it for this claim, and it is not unproved
