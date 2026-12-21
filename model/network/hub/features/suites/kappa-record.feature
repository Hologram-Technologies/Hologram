Feature: kappa-record

  Records in one byte form: Node, Step, Claim, Key and Verdict, the key of a step, equivocation and conflict by key,
  the label recomputed from evidence, and a release as one root. The BLAKE3 of a record is found by the host; the model decides.

  @KRC-01 @build
  Scenario: The first Node is read; each malformed twin is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Record.KRC_01_a_node_in_its_one_byte_form_is_read
    Then prism-code build replays the hub vectors

  @KRC-01 @build
  Scenario: A Node counting more than 65,535 children is refused by name
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Record.KRC_01_a_node_counting_65536_children_is_refused_by_name
    Then prism-code build replays the hub vectors

  @KRC-01 @build
  Scenario: A Node whose size is not the sum of its children's is refused by name
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Record.KRC_01_a_node_whose_size_is_off_by_one_is_refused_by_name
    Then prism-code build replays the hub vectors

  @KRC-02 @build
  Scenario: The Step is read; the unknown scheme and the trailing byte are refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Record.KRC_02_a_step_in_its_one_byte_form_is_read
    Then prism-code build replays the hub vectors

  @KRC-03 @build
  Scenario: Equivocation and conflict are told apart by key
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Record.KRC_03_a_stored_step_whose_rerun_disagrees_stays_translated
    Then prism-code build replays the hub vectors

  @KRC-04 @build
  Scenario: A step's key ignores everything but by, from and fuel
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Record.KRC_04_a_steps_key_is_its_key_record_alone
    Then prism-code build replays the hub vectors

  @KRC-04 @build
  Scenario: A Key counting more than 65,535 inputs is refused by name
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Record.KRC_04_a_key_counting_65536_inputs_is_refused_by_name
    Then prism-code build replays the hub vectors

  @KRC-05 @build
  Scenario: The Claim and the Verdict are read in their one form
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Record.KRC_05_a_claim_in_its_one_byte_form_is_read
    Then prism-code build replays the hub vectors

  @KRC-06 @build
  Scenario: The label follows the evidence
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Record.KRC_06_an_accepted_proof_certifies
    Then prism-code build replays the hub vectors

  @KRC-07 @build
  Scenario: A tape reads as a Node
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Record.KRC_07_a_tape_is_a_node
    Then prism-code build replays the hub vectors

  @KRC-08 @build
  Scenario: A release root is a Node and its walk refuses a repeat
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Record.KRC_08_a_release_root_is_a_node
    Then prism-code build replays the hub vectors
