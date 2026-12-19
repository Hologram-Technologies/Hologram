Feature: hub-source

  The hub takes a model from a source slot only when the slot is vetted, held and asked for, and its free choice keeps the answers it gave before.

  @SRC-01 @build
  Scenario: A source slot the hub picks holds its copy and has not failed, and unless the runner asks, it is vetted. Left out: whether the vetted mark and the copy record are true, which the facts hand in
    Given the model in app/src/Hub/
    When prism-code check has Lean's kernel prove Hub.Proofs.Source.vettedHolds0
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.vettedHolds1
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.vettedHolds2
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.vettedHolds3
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.vettedHoldsHigh
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.soundHolds0
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.soundHolds1
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.soundHolds2
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.soundHolds3
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.soundHoldsHigh
    Then the statement holds for every record of facts

  @SRC-02 @build
  Scenario: A source slot that is not vetted is picked only when the request names the object by its address. Left out: that the address names the right object, which the reader's own check decides
    Given the model in app/src/Hub/
    When prism-code check has Lean's kernel prove Hub.Proofs.Source.addressedHolds0
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.addressedHolds1
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.addressedHolds2
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.addressedHolds3
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.addressedHoldsHigh
    Then the statement holds for every record of facts

  @SRC-03 @build
  Scenario: The source guard answers only the slot asked for, or none: a slot past the four answers none; with no pin it gives the asked slot whenever that slot is eligible; with a pin it gives only the pinned slot, and selection with a pin gives that slot. Left out: who sets the pin, which the person's own setting decides
    Given the model in app/src/Hub/
    When prism-code check has Lean's kernel prove Hub.Proofs.Source.guardedIsRow0
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.guardedIsRow1
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.guardedIsRow2
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.guardedIsRow3
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.guardedRefusesHigh
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.guardHolds0
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.guardHolds1
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.guardHolds2
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.guardHolds3
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.guardHoldsHigh
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.keepsHolds0
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.keepsHolds1
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.keepsHolds2
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.keepsHolds3
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.keepsHoldsHigh
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.pinSentHolds0
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.pinSentHolds1
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.pinSentHolds2
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.pinSentHolds3
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.pinSentHoldsHigh
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.selectGives0Pinned
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.guardPasses0
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.selectGives1Pinned
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.guardPasses1
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.selectGives2Pinned
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.guardPasses2
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.selectGives3Pinned
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.guardPasses3
    Then the statement holds for every record of facts

  @SRC-04 @build
  Scenario: With no pin and no slot asked, the hub picks the first usable source slot, else the first eligible one, else none, and these are the answers it gave before the guard. Left out: what makes a slot usable or eligible, which the facts hand in
    Given the model in app/src/Hub/
    When prism-code check has Lean's kernel prove Hub.Proofs.Source.selectFreeIsChain
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.freeStep0
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.freeArm0
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.freeStep1
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.freeArm1
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.freeStep2
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.freeArm2
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.freeStep3
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.freeArm3
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.freeStep4
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.freeArm4
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.freeStep5
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.freeArm5
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.freeStep6
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.freeArm6
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.freeStep7
    And prism-code check has Lean's kernel prove Hub.Proofs.Source.freeArm7
    Then the statement holds for every record of facts
