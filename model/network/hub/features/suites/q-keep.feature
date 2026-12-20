Feature: q-keep

  How Q keeps, runs, names and publishes a skill: by one address, checked on every read.

  @QKP-01 @build
  Scenario: A skill's text is read only when its address checks
    Given the model in app/src/Skill/QKeep.lex.tex
    When prism-code check has Lean's kernel prove Skill.QKeep.QKP_01_a_text_whose_address_does_not_check_is_never_read
    Then prism-code build replays the hub vectors

  @QKP-02 @build
  Scenario: A skill is kept only when its address checks
    Given the model in app/src/Skill/QKeep.lex.tex
    When prism-code check has Lean's kernel prove Skill.QKeep.QKP_02_a_skill_is_kept_only_when_its_address_checks
    Then prism-code build replays the hub vectors

  @QKP-03 @build
  Scenario: Only a kept skill whose address checks runs
    Given the model in app/src/Skill/QKeep.lex.tex
    When prism-code check has Lean's kernel prove Skill.QKeep.QKP_03_only_a_kept_skill_whose_address_checks_runs
    Then prism-code build replays the hub vectors

  @QKP-04 @build
  Scenario: Only a kept skill is published
    Given the model in app/src/Skill/QKeep.lex.tex
    When prism-code check has Lean's kernel prove Skill.QKeep.QKP_04_only_a_kept_skill_is_published
    Then prism-code build replays the hub vectors

  @QKP-05 @build
  Scenario: An old skill record is converted once
    Given the model in app/src/Skill/QKeep.lex.tex
    When prism-code check has Lean's kernel prove Skill.QKeep.QKP_05_an_old_record_is_rewritten_only_when_the_model_admits_it
    Then prism-code build replays the hub vectors
