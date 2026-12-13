Feature: kappa-session

  One session model for Hologram: a session is a chain of kappa-addressed steps, not state a server holds.
  Payments' vouchers, Q's change records and MyTerms' terms are each a step on it. Signatures and kappa values
  are checked by the host and handed in; the model decides.

  @KSN-01 @build @rejects
  Scenario: A step is taken only on the current head, so a replayed or forked step is refused
    Given the model in app/src/Hub/
    When prism-code check has Lean's kernel prove Hub.Session.a_step_not_extending_the_head_is_never_accepted
    Then prism-code build replays the session vectors, one answered step: does not extend the head

  @KSN-02 @build @rejects
  Scenario: An accepted step is exactly the next sequence after the head
    Given the model in app/src/Hub/
    When prism-code check has Lean's kernel prove Hub.Session.an_accepted_step_is_exactly_one_above_the_head
    Then prism-code build replays the session vectors, one answered step: not the next sequence

  @KSN-03 @build @rejects
  Scenario: A step runs only on its session's runtime
    Given the model in app/src/Hub/
    When prism-code check has Lean's kernel prove Hub.Session.a_step_of_another_runtime_is_never_accepted
    Then prism-code build replays the session vectors, one answered step: another runtime

  @KSN-04 @build @rejects
  Scenario: Every accepted step is signed
    Given the model in app/src/Hub/
    When prism-code check has Lean's kernel prove Hub.Session.an_unsigned_step_is_never_accepted
    Then prism-code build replays the session vectors, one answered step: unsigned

  @KSN-05 @build @rejects
  Scenario: Revoking a grant refuses that key's next step, whatever keys it can still derive
    Given the model in app/src/Hub/
    When prism-code check has Lean's kernel prove Hub.Session.a_step_without_a_live_grant_is_never_accepted
    Then prism-code build replays the session vectors, one answered step: grant revoked

  @KSN-06 @build @rejects
  Scenario: Downgrading a grant refuses any next step that needs more, so Q moved from Own to Read cannot write
    Given the model in app/src/Hub/
    When prism-code check has Lean's kernel prove Hub.Session.a_step_needing_more_than_its_grant_is_never_accepted
    Then prism-code build replays the session vectors, one answered step: grant too low

  @KSN-07 @build @rejects
  Scenario: Only a signed owner changes a grant
    Given the model in app/src/Hub/
    When prism-code check has Lean's kernel prove Hub.Session.only_a_signed_owner_changes_a_grant
    Then prism-code build replays the session vectors, one answered grant: only an owner changes grants

  @KSN-08 @build @rejects
  Scenario: Only a signed pointer at a higher sequence, naming an accepted step, replaces the agreed head (Storage's pointer rule)
    Given the model in app/src/Hub/
    When prism-code check has Lean's kernel prove Hub.Session.only_a_higher_signed_head_replaces_the_agreed_head
    Then prism-code build replays the session vectors, one answered head: fork at the same sequence

  @KSN-09 @build @rejects
  Scenario: A private block is addressed only by the kappa of its sealed bytes, never of its plaintext
    Given the model in app/src/Hub/
    When prism-code check has Lean's kernel prove Hub.Session.a_private_block_is_addressed_only_by_its_sealed_bytes
    Then prism-code build replays the session vectors, one answered private: addressed by its plaintext

  @KSN-10 @build @rejects
  Scenario: A private block is 4, 16 or 64 KiB, padded to the smallest size that holds it
    Given the model in app/src/Hub/
    When prism-code check has Lean's kernel prove Hub.Session.a_private_block_is_one_of_the_fixed_sizes
    Then prism-code build replays the session vectors, one answered private: not a fixed size

  @KSN-11 @build
  Scenario: Per-session keys protect earlier steps from a later key's leak, and nothing from a leak of the starting secret
    Given the model in app/src/Hub/
    When prism-code check has Lean's kernel prove Hub.Session.a_device_never_holds_a_chain_key_older_than_the_head
    Then prism-code build replays the session vectors

  @KSN-12 @build @rejects
  Scenario: Order comes from the chain, never a clock; the daily limit reads the time it is handed
    Given the model in app/src/Hub/
    When prism-code check has Lean's kernel prove Hub.Session.order_comes_from_the_chain_never_the_clock
    Then prism-code build replays the session vectors, one answered daily: past the daily limit

  @KSN-13 @build @rejects
  Scenario: Only a step in the chain is undone, and a payment is refunded rather than undone
    Given the model in app/src/Hub/
    When prism-code check has Lean's kernel prove Hub.Session.only_a_step_in_the_chain_is_undone_and_never_a_payment
    Then prism-code build replays the session vectors, one answered undo: a payment is refunded, not undone

  @KSN-14 @build
  Scenario: A Payments voucher is a session step, so a replayed voucher never charges twice
    Given the model in app/src/Hub/
    When prism-code check has Lean's kernel prove Hub.Session.a_replayed_voucher_step_never_charges_twice
    Then prism-code build replays the session vectors

  @KSN-15 @build @rejects
  Scenario: A MyTerms step needs an Own grant and live terms
    Given the model in app/src/Hub/
    When prism-code check has Lean's kernel prove Hub.Session.expired_terms_take_no_step
    Then prism-code build replays the session vectors, one answered step: terms expired
