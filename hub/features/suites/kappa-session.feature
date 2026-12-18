Feature: kappa-session

  One session model for Hologram: a session is a chain of kappa-addressed steps, not state a server holds.
  Payments' vouchers, Q's change records and MyTerms' terms are each a step on it. Signatures and kappa values
  are checked by the host and handed in; the model decides.

  @KSN-01 @build @rejects
  Scenario: A step is taken only on the current head, so a replayed or forked step is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Session.a_step_not_extending_the_head_is_never_accepted
    Then prism-code build replays the session vectors, one answered step: does not extend the head

  @KSN-02 @build @rejects
  Scenario: An accepted step is exactly the next sequence after the head
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Session.an_accepted_step_is_exactly_one_above_the_head
    Then prism-code build replays the session vectors, one answered step: not the next sequence

  @KSN-03 @build @rejects
  Scenario: A step runs only on its session's runtime
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Session.a_step_of_another_runtime_is_never_accepted
    Then prism-code build replays the session vectors, one answered step: another runtime

  @KSN-04 @build @rejects
  Scenario: Every accepted step is signed
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Session.an_unsigned_step_is_never_accepted
    Then prism-code build replays the session vectors, one answered step: unsigned

  @KSN-05 @build @rejects
  Scenario: Revoking a grant refuses that key's next step, whatever keys it can still derive
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Session.a_step_without_a_live_grant_is_never_accepted
    Then prism-code build replays the session vectors, one answered step: grant revoked

  @KSN-06 @build @rejects
  Scenario: Downgrading a grant refuses any next step that needs more, so Q moved from Own to Read cannot write
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Session.a_step_needing_more_than_its_grant_is_never_accepted
    Then prism-code build replays the session vectors, one answered step: grant too low

  @KSN-07 @build @rejects
  Scenario: Only a signed owner changes a grant
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Session.only_a_signed_owner_changes_a_grant
    Then prism-code build replays the session vectors, one answered grant: only an owner changes grants

  @KSN-08 @build @rejects
  Scenario: Only a signed pointer at a higher sequence, naming an accepted step, replaces the agreed head (Storage's pointer rule)
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Session.only_a_higher_signed_head_replaces_the_agreed_head
    Then prism-code build replays the session vectors, one answered head: fork at the same sequence

  @KSN-09 @build @rejects
  Scenario: A private block is addressed only by the kappa of its sealed bytes, never of its plaintext
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Session.a_private_block_is_addressed_only_by_its_sealed_bytes
    Then prism-code build replays the session vectors, one answered private: addressed by its plaintext

  @KSN-10 @build @rejects
  Scenario: A session step's bytes are at most 4 KiB, so Storage's HPF2 padding (Rules.padTo) stores every step at the same size; the session adds no padding of its own
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Session.a_private_step_fits_the_smallest_padding_class
    Then prism-code build replays the session vectors, one answered private: a step is larger than 4 KiB

  @KSN-11 @build
  Scenario: Per-session keys protect earlier steps from a later key's leak, and nothing from a leak of the starting secret
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Session.a_device_never_holds_a_chain_key_older_than_the_head
    Then prism-code build replays the session vectors

  @KSN-12 @build @rejects
  Scenario: Order comes from the chain, never a clock; the daily limit reads the time it is handed
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Session.order_comes_from_the_chain_never_the_clock
    Then prism-code build replays the session vectors, one answered daily: past the daily limit

  @KSN-13 @build @rejects
  Scenario: Only a step in the chain is undone, and a payment is refunded rather than undone
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Session.only_a_step_in_the_chain_is_undone_and_never_a_payment
    Then prism-code build replays the session vectors, one answered undo: a payment is refunded, not undone

  @KSN-14 @build
  Scenario: A Payments voucher is a session step, so a replayed voucher never charges twice
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Session.a_replayed_voucher_step_never_charges_twice
    Then prism-code build replays the session vectors

  @KSN-15 @build @rejects
  Scenario: A MyTerms step needs an Own grant and live terms
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Session.expired_terms_take_no_step
    Then prism-code build replays the session vectors, one answered step: terms expired

  @KSN-16 @build @rejects
  Scenario: A link code is used once, so a replayed link request is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Session.a_link_code_is_used_once
    Then prism-code build replays the session vectors, one answered link: code already used

  @KSN-17 @build @rejects
  Scenario: An expired link code is refused; the host reads the time, the model never does
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Session.an_expired_link_code_is_refused
    Then prism-code build replays the session vectors, one answered link: code expired

  @KSN-18 @build @rejects
  Scenario: Only the device that read the code, showing the same confirmation code, is linked
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Session.a_device_that_did_not_read_the_code_is_refused
    Then prism-code build replays the session vectors, one answered link: codes do not match

  @KSN-19 @build @rejects
  Scenario: No device is linked without the person's Allow on the accounts frame, from a holohub origin
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Session.no_link_without_the_persons_allow
    Then prism-code build replays the session vectors, one answered link: not allowed by the person

  @KSN-20 @build @rejects
  Scenario: A new device gets the approving device's level by default, lower if the person chooses, never more
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Session.a_new_device_never_holds_more_than_the_approving_device
    Then prism-code build replays the session vectors, one answered link: no level to give

  @KSN-21 @build @rejects
  Scenario: A recovery device is never linked by code; recovery is by the printed paper alone
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Session.a_recovery_device_is_never_linked_by_code
    Then prism-code build replays the session vectors, one answered link: a recovery device is never linked by code

  @KSN-22 @build @rejects
  Scenario: A device is removed only with the person's Allow, never itself or the last one, and its next step is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Session.a_device_is_removed_only_with_the_persons_allow_and_never_the_last
    Then prism-code build replays the session vectors, one answered remove: the last device

  @KSN-23 @build @rejects
  Scenario: A device with no local copy rebuilds the agreed head from the private store alone
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Session.a_store_rebuilds_only_a_signed_head_with_every_step_to_it
    Then prism-code build replays the session vectors, one answered rebuild: steps missing from the store

  @KSN-24 @build
  Scenario: Concurrent edits merge item by item, the same whichever device syncs first, and lose no edit
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Session.a_merge_is_the_same_whichever_device_syncs_first
    Then prism-code build replays the session vectors

  @KSN-25 @build @rejects
  Scenario: A merge never silently picks one of two edits to the same item: the person chooses, and the merge step names the other branch
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Session.a_merge_never_silently_picks_one_of_two_edits
    Then prism-code build replays the session vectors, one answered merge: ask the person

  @KSN-26 @build @rejects
  Scenario: A head becomes the agreed head only when at least two stores other than this device hold every block of it
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Session.a_head_is_agreed_only_when_two_other_stores_on_two_providers_hold_it
    Then prism-code build replays the session vectors, one answered place: too few stores hold it

  @KSN-27 @build @rejects
  Scenario: The copies of an agreed head sit with at least two providers, so losing any one company or server loses nothing
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Session.losing_any_one_provider_leaves_a_copy
    Then prism-code build replays the session vectors, one answered place: copies on one provider

  @KSN-28 @build @rejects
  Scenario: Either device may show the link code, and the link rules hold in both directions; no device approves its own link
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Session.a_device_never_approves_its_own_link
    Then prism-code build replays the session vectors, one answered link: a device cannot approve itself

  @KSN-29 @build @rejects
  Scenario: When the new device shows the code, both devices allow: the trusted device's Allow and the new device's own
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Session.when_the_new_device_shows_the_code_both_devices_allow
    Then prism-code build replays the session vectors, one answered link: the new device did not allow

  @KSN-30 @build @rejects
  Scenario: A printed recovery paper is made only with the person's Allow on the accounts frame's own sheet
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Session.a_recovery_paper_is_made_only_with_allow_on_the_frames_sheet
    Then prism-code build replays the session vectors, one answered recovery: not allowed by the person

  @KSN-31 @build @rejects
  Scenario: Recovery needs this person's unused paper, so reusing a paper is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Session.recovery_needs_this_persons_unused_current_paper
    Then prism-code build replays the session vectors, one answered recovery: paper already used

  @KSN-32 @build @rejects
  Scenario: Only the newest paper works: a used paper is spent, and a replaced or revoked one is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Session.a_paper_is_spent_once_used
    Then prism-code build replays the session vectors, one answered recovery: paper replaced or revoked

  @KSN-33 @build @rejects
  Scenario: Recovery adds a fresh device at the person's level, no more, and revokes every other device
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Session.a_recovered_device_gets_the_persons_level_and_no_more
    Then prism-code build replays the session vectors, one answered recovery: no level to restore

  @KSN-34 @build @rejects
  Scenario: The sealed recovery share is found by a name from the paper alone, addressed by its sealed bytes and placed like a head
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Session.a_recovery_share_is_sealed_found_by_its_paper_and_placed
    Then prism-code build replays the session vectors, one answered share: addressed by its plaintext

  @KSN-35 @build @rejects
  Scenario: A Dashboard setting becomes a step only for a known item and value, and the model gives back the step's input bytes
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Session.only_a_known_setting_with_a_known_value_is_a_step
    Then prism-code build replays the session vectors, one answered settings: not a known setting or value

  @KSN-36 @build @rejects
  Scenario: Q never signs a rule step: the part that improves never touches the part that judges
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Session.a_rule_step_q_signs_is_never_accepted
    Then prism-code build replays the session vectors, one answered step: Q never signs a rule step

  @KSN-37 @build @rejects
  Scenario: A rule step comes only from the person, or from the verifier when it only tightens the rules
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Session.a_rule_step_comes_only_from_the_person_or_the_verifier
    Then prism-code build replays the session vectors, one answered step: the verifier only tightens the rules

  @KSN-38 @build @rejects
  Scenario: A step is a skill step or a rule step, and nothing else is accepted
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Session.a_step_of_no_known_kind_or_signer_is_never_accepted
    Then prism-code build replays the session vectors, one answered step: neither a skill step nor a rule step

  @KSN-39 @build @rejects
  Scenario: A step's signer is the person, Q or the verifier, and no other is accepted
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Session.a_step_of_no_known_kind_or_signer_is_never_accepted
    Then prism-code build replays the session vectors, one answered step: not a known signer

  @KSN-40 @build
  Scenario: Step kinds only add refusals: every earlier step rule still holds for skill and rule steps
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Session.step_kinds_keep_every_step_rule
    Then prism-code build replays the session vectors

  @KSN-41 @build @rejects
  Scenario: A model revision is accepted only as an accepted rule step whose record follows the running model
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Session.a_model_revision_is_an_accepted_rule_step_on_the_running_model
    Then prism-code build replays the session vectors, one answered revision: does not follow the running model

  @KSN-42 @build @rejects
  Scenario: A model revision whose record does not match its address is refused
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Session.a_model_revision_is_an_accepted_rule_step_on_the_running_model
    Then prism-code build replays the session vectors, one answered revision: record does not match its address

  @KSN-43 @build @rejects
  Scenario: A model revision is always a rule step, so Q never publishes one
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Session.a_model_revision_is_an_accepted_rule_step_on_the_running_model
    Then prism-code build replays the session vectors, one answered revision: a model revision is a rule step

  @KSN-44 @build @rejects
  Scenario: A generation is served only after it verifies
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Session.a_generation_is_served_only_verified_agreed_and_bound
    Then prism-code build replays the session vectors, one answered activation: keep serving; not verified

  @KSN-45 @build @rejects
  Scenario: A generation is served only when the agreed model revision lists it among its artifacts
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Session.a_generation_is_served_only_verified_agreed_and_bound
    Then prism-code build replays the session vectors, one answered activation: keep serving; not bound to the model revision

  @KSN-46 @build @rejects
  Scenario: A generation is served only from an agreed model revision
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Session.a_generation_is_served_only_verified_agreed_and_bound
    Then prism-code build replays the session vectors, one answered activation: keep serving; revision not agreed

  @KSN-47 @build
  Scenario: A failed activation keeps the serving generation, and each request finishes on the generation that admitted it
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Session.a_failed_activation_keeps_the_serving_generation
    Then prism-code build replays the session vectors

  @KSN-48 @build
  Scenario: Keeping an app is its own kind of step and never passes as a skill or a rule
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Session.a_keep_of_an_app_never_goes_through_the_skill_door
    Then prism-code build replays the session vectors

  @KSN-49 @build
  Scenario: An act that asks is accepted only from a key at Own; one that can be fully undone needs Write
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Session.an_act_that_asks_is_never_accepted_from_a_key_below_own, Kappa.Session.q_at_write_keeps_an_act_that_can_be_undone, Kappa.Session.q_at_write_is_refused_an_act_that_asks
    Then prism-code build replays the session vectors

  @KSN-50 @build
  Scenario: An act of no known class is never accepted
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Session.an_act_of_no_known_class_is_never_accepted, Kappa.Session.an_app_step_of_no_known_class_answers_17
    Then prism-code build replays the session vectors

  @KSN-51 @build
  Scenario: An app step keeps every step rule and is signed by the person or by Q
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Session.app_steps_keep_every_step_rule, Kappa.Session.an_accepted_app_step_is_signed_by_the_person_or_by_q, Kappa.Session.the_verifier_keeps_no_app
    Then prism-code build replays the session vectors

  @KSN-52 @build
  Scenario: A request counts as a person's only with a person's PrismID and a click or a sentence that Hologram's own page saw; without them, or with a key that is not known, it counts as outside text
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Session.KSN_52_only_a_persons_key_with_a_click_or_a_sentence_counts_as_a_person, Kappa.Session.KSN_52_a_persons_key_with_no_click_and_no_sentence_counts_as_outside_text, Kappa.Session.KSN_52_a_key_that_is_not_known_counts_as_outside_text
    Then prism-code build replays the session vectors

  @KSN-53 @build
  Scenario: An agent's PrismID never counts as a person's, and with a click or a sentence it counts as outside text
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Session.KSN_53_an_agents_key_never_counts_as_a_person, Kappa.Session.KSN_53_an_agents_key_with_a_click_or_a_sentence_counts_as_outside_text
    Then prism-code build replays the session vectors

  @KSN-54 @build
  Scenario: Who asks is always a person, an agent or outside text, with one example each
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Session.KSN_54_who_asks_is_a_person_an_agent_or_outside_text, Kappa.Session.KSN_54_a_persons_key_with_a_click_is_a_person, Kappa.Session.KSN_54_a_persons_key_with_a_sentence_is_a_person, Kappa.Session.KSN_54_an_agents_key_is_an_agent, Kappa.Session.KSN_54_no_key_is_outside_text
    Then prism-code build replays the session vectors

  @KSN-55 @build
  Scenario: The same asker means the same PrismID, and an asker that is not known is the same as nobody
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Session.KSN_55_the_same_asker_has_the_same_prismid, Kappa.Session.KSN_55_an_asker_that_is_not_known_is_the_same_as_nobody, Kappa.Session.KSN_55_one_prismid_is_one_asker, Kappa.Session.KSN_55_two_prismids_are_two_askers
    Then prism-code build replays the session vectors
