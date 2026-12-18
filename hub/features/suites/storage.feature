Feature: storage

  The storage holder's decisions (written by Storage): what a paid receipt keeps, where bytes may go, and how a failed placement is explained.

  @STO-01 @build @rejects
  Scenario: A receipt never keeps new bytes beyond what it paid for; a block it already counted is kept without paying again
    Given the model in app/src/Storage/
    When prism-code check has Lean's kernel prove Storage.Holder.STO_01_a_receipt_pays_for_no_byte_past_its_sum
    Then prism-code build replays the storage vectors

  @STO-02 @build
  Scenario: A block already counted costs nothing again
    Given the model in app/src/Storage/
    When prism-code check has Lean's kernel prove Storage.Holder.STO_02_a_block_already_counted_costs_nothing_again
    Then prism-code build replays the storage vectors

  @STO-03 @build
  Scenario: No new byte is kept without payment
    Given the model in app/src/Storage/
    When prism-code check has Lean's kernel prove Storage.Holder.STO_03_a_receipt_of_nothing_pays_for_nothing
    Then prism-code build replays the storage vectors

  @STO-04 @build
  Scenario: No byte goes to a store the terms do not pass
    Given the model in app/src/Storage/
    When prism-code check has Lean's kernel prove Storage.Holder.STO_04_no_byte_goes_to_a_store_the_terms_do_not_pass
    Then prism-code build replays the storage vectors

  @STO-05 @build
  Scenario: Enough holders sign, whatever else refused
    Given the model in app/src/Storage/
    When prism-code check has Lean's kernel prove Storage.Holder.STO_05_enough_holders_sign_whatever_else_refused
    Then prism-code build replays the storage vectors

  @STO-06 @build @rejects
  Scenario: A store asking to be paid is reported first
    Given the model in app/src/Storage/
    When prism-code check has Lean's kernel prove Storage.Holder.STO_06_a_store_asking_to_be_paid_is_reported_first
    Then prism-code build replays the storage vectors

  @STO-07 @build @rejects
  Scenario: Terms are reported when agreement would have been enough
    Given the model in app/src/Storage/
    When prism-code check has Lean's kernel prove Storage.Holder.STO_07_terms_are_reported_when_agreement_would_have_been_enough
    Then prism-code build replays the storage vectors

  @STO-08 @build @rejects
  Scenario: Otherwise, too few stores held it
    Given the model in app/src/Storage/
    When prism-code check has Lean's kernel prove Storage.Holder.STO_08_otherwise_too_few_stores_held_it
    Then prism-code build replays the storage vectors
