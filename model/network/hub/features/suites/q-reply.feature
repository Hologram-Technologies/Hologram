Feature: q-reply

  When Q replies in a Telegram chat, and with what: only in a named chat, only what a kept skill printed, within the hour's ceilings.

  @QRP-01 @build
  Scenario: Q is silent in every chat not named in its reply rule
    Given the model in app/src/Skill/QReply.lex.tex
    When prism-code check has Lean's kernel prove Skill.QReply.QRP_01_outside_a_named_chat_q_is_silent
    Then prism-code build replays the hub vectors

  @QRP-02 @build
  Scenario: A reply is exactly the bytes a kept answering skill printed
    Given the model in app/src/Skill/QReply.lex.tex
    When prism-code check has Lean's kernel prove Skill.QReply.QRP_02_a_reply_is_exactly_the_skills_printed_bytes
    Then prism-code build replays the hub vectors

  @QRP-03 @build
  Scenario: No reply to a message already answered, or at a ceiling
    Given the model in app/src/Skill/QReply.lex.tex
    When prism-code check has Lean's kernel prove Skill.QReply.QRP_03_no_reply_when_answered_or_at_a_ceiling
    Then prism-code build replays the hub vectors

  @QRP-04 @build
  Scenario: No kept skill matching means silence
    Given the model in app/src/Skill/QReply.lex.tex
    When prism-code check has Lean's kernel prove Skill.QReply.QRP_04_no_kept_skill_means_silent
    Then prism-code build replays the hub vectors

  @QRP-05 @build
  Scenario: An act on the never-list is asked of the owner
    Given the model in app/src/Skill/QReply.lex.tex
    When prism-code check has Lean's kernel prove Skill.QReply.QRP_05_a_never_list_act_asks
    Then prism-code build replays the hub vectors

  @QRP-06 @build
  Scenario: A reply holds no scanned link except a gethologram.ai object address
    Given the model in app/src/Skill/QReply.lex.tex
    When prism-code check has Lean's kernel prove Skill.QReply.QRP_06_a_reply_carries_no_scanned_link_but_a_gethologram_address
    Then prism-code build replays the hub vectors

  @QRP-07 @build
  Scenario: Unprompted, Q posts only its fixed introduction and welcome
    Given the model in app/src/Skill/QReply.lex.tex
    When prism-code check has Lean's kernel prove Skill.QReply.QRP_07_q_posts_unprompted_only_its_introduction_and_welcome
    Then prism-code build replays the hub vectors
