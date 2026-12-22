Feature: oci

  An OCI image as Hologram takes it: the decisions that refuse a wrong digest, a missing layer, an unchecked image, an unsigned conversion, a partial check, a layer no named host can unpack, and an image over its size caps. Fetching and checking each block is the hub reader (Hub.HolospaceHubBlock), not repeated here. The decisions only; the host that carries and hashes the bytes is not here yet.

  @OCI-01 @build
  Scenario: An image named by a tag with no pinned digest is refused first
    Given the model in app/src/Oci/
    When prism-code check has Lean's kernel prove Oci.Image.OCI_01_a_tag_with_no_digest_is_refused_first
    Then prism-code build replays the hub vectors

  @OCI-02 @build
  Scenario: A manifest that is not well formed is refused
    Given the model in app/src/Oci/
    When prism-code check has Lean's kernel prove Oci.Image.OCI_02_a_manifest_that_is_not_well_formed_is_refused
    Then prism-code build replays the hub vectors

  @OCI-03 @build
  Scenario: A manifest whose bytes are not its digest is refused; whether the bytes match is told to the rule, not proved
    Given the model in app/src/Oci/
    When prism-code check has Lean's kernel prove Oci.Image.OCI_03_a_manifest_whose_bytes_are_not_its_digest_is_refused
    Then prism-code build replays the hub vectors

  @OCI-04 @build
  Scenario: An image with no build the machine runs is refused, and of the builds it has WebAssembly is chosen first, then linux/amd64, then linux/riscv64
    Given the model in app/src/Oci/
    When prism-code check has Lean's kernel prove Oci.Image.OCI_04_an_image_with_no_build_the_machine_runs_is_refused
    And prism-code check has Lean's kernel prove Oci.Image.OCI_04_a_webassembly_build_is_chosen_first
    And prism-code check has Lean's kernel prove Oci.Image.OCI_04_amd64_is_chosen_before_riscv64
    And prism-code check has Lean's kernel prove Oci.Image.OCI_04_riscv64_is_chosen_when_amd64_is_absent
    Then prism-code build replays the hub vectors

  @OCI-05 @build
  Scenario: A config whose bytes are not its digest is refused; whether the bytes match is told to the rule, not proved
    Given the model in app/src/Oci/
    When prism-code check has Lean's kernel prove Oci.Image.OCI_05_a_config_whose_bytes_are_not_its_digest_is_refused
    Then prism-code build replays the hub vectors

  @OCI-06 @build
  Scenario: A manifest that names no layer is refused, and in the example named one whose layer count differs from its config is refused
    Given the model in app/src/Oci/
    When prism-code check has Lean's kernel prove Oci.Image.OCI_06_a_manifest_naming_no_layer_is_refused
    And prism-code check has Lean's kernel prove Oci.Image.OCI_06_layers_and_config_must_name_the_same_count
    Then prism-code build replays the hub vectors

  @OCI-07 @build
  Scenario: A missing layer is refused first
    Given the model in app/src/Oci/
    When prism-code check has Lean's kernel prove Oci.Image.OCI_07_a_missing_layer_is_refused_first
    Then prism-code build replays the hub vectors

  @OCI-08 @build
  Scenario: A layer of the wrong size is refused
    Given the model in app/src/Oci/
    When prism-code check has Lean's kernel prove Oci.Image.OCI_08_a_layer_of_the_wrong_size_is_refused
    Then prism-code build replays the hub vectors

  @OCI-09 @build
  Scenario: A layer whose bytes are not its digest is refused; whether the bytes match is told to the rule, not proved
    Given the model in app/src/Oci/
    When prism-code check has Lean's kernel prove Oci.Image.OCI_09_a_layer_whose_bytes_are_not_its_digest_is_refused
    Then prism-code build replays the hub vectors

  @OCI-10 @build
  Scenario: A layer in a form that cannot be unpacked is refused
    Given the model in app/src/Oci/
    When prism-code check has Lean's kernel prove Oci.Image.OCI_10_a_layer_in_a_form_that_cannot_be_unpacked_is_refused
    Then prism-code build replays the hub vectors

  @OCI-11 @build
  Scenario: An unpacked layer that is not the config's diff_id is refused
    Given the model in app/src/Oci/
    When prism-code check has Lean's kernel prove Oci.Image.OCI_11_an_unpacked_layer_that_is_not_the_configs_diff_id_is_refused
    Then prism-code build replays the hub vectors

  @OCI-12 @build
  Scenario: In the example named, stored blocks that are not the recorded label are refused, and a layer that passes every check is accepted
    Given the model in app/src/Oci/
    When prism-code check has Lean's kernel prove Oci.Image.OCI_12_stored_blocks_that_are_not_the_recorded_kappa_are_refused
    And prism-code check has Lean's kernel prove Oci.Image.OCI_12_a_layer_passing_every_check_is_accepted
    Then prism-code build replays the hub vectors

  @OCI-13 @build
  Scenario: In the examples named, a refused manifest, one refused layer or a layer not yet checked refuses the whole image
    Given the model in app/src/Oci/
    When prism-code check has Lean's kernel prove Oci.Image.OCI_13_a_refused_manifest_refuses_the_image_whatever_its_layers
    And prism-code check has Lean's kernel prove Oci.Image.OCI_13_one_refused_layer_refuses_the_image_by_that_layers_name
    And prism-code check has Lean's kernel prove Oci.Image.OCI_13_an_image_with_a_layer_not_yet_checked_is_refused_as_missing
    And prism-code check has Lean's kernel prove Oci.Image.OCI_13_an_image_with_every_layer_checked_is_accepted
    Then prism-code build replays the hub vectors

  @OCI-15 @build
  Scenario: In the examples named, an image is shown as what was checked: not checked, digest checked, digest and signature checked, or refused
    Given the model in app/src/Oci/
    When prism-code check has Lean's kernel prove Oci.Image.OCI_15_an_image_that_was_not_checked_is_shown_as_not_checked
    And prism-code check has Lean's kernel prove Oci.Image.OCI_15_a_checked_image_with_no_signature_reads_digest_checked
    And prism-code check has Lean's kernel prove Oci.Image.OCI_15_a_signature_is_named_only_when_it_was_checked
    And prism-code check has Lean's kernel prove Oci.Image.OCI_15_a_refused_image_is_shown_as_refused
    And prism-code check has Lean's kernel prove Oci.Image.OCI_15_a_refused_image_is_never_drawn
    Then prism-code build replays the hub vectors

  @OCI-16 @build
  Scenario: The two refusals named here, a missing layer and a wrong digest, each have their own name
    Given the model in app/src/Oci/
    When prism-code check has Lean's kernel prove Oci.Image.OCI_16_refusal_7_is_named_missing
    And prism-code check has Lean's kernel prove Oci.Image.OCI_16_refusal_9_is_named_digest
    Then prism-code build replays the hub vectors

  @OCI-17 @build
  Scenario: In the examples named, a conversion is accepted only when redone here or signed by a signer the policy names
    Given the model in app/src/Oci/
    When prism-code check has Lean's kernel prove Oci.Image.OCI_17_a_conversion_with_no_signature_that_was_not_redone_here_is_refused
    And prism-code check has Lean's kernel prove Oci.Image.OCI_17_a_conversion_signed_by_a_signer_the_policy_does_not_name_is_refused
    And prism-code check has Lean's kernel prove Oci.Image.OCI_17_a_conversion_redone_here_needs_no_signature
    And prism-code check has Lean's kernel prove Oci.Image.OCI_17_a_conversion_of_a_refused_image_is_refused_by_the_images_name
    Then prism-code build replays the hub vectors

  @OCI-18 @build
  Scenario: In the examples named, a converted image never reads digest checked
    Given the model in app/src/Oci/
    When prism-code check has Lean's kernel prove Oci.Image.OCI_18_a_signed_conversion_reads_converted_by_signer_and_never_digest_checked
    And prism-code check has Lean's kernel prove Oci.Image.OCI_18_a_conversion_redone_here_reads_converted_here
    And prism-code check has Lean's kernel prove Oci.Image.OCI_18_an_unsigned_conversion_is_never_drawn
    Then prism-code build replays the hub vectors

  @OCI-19 @build
  Scenario: A failed block refuses the image whoever signed it, and in the examples named an unfinished check is accepted only when a signer the policy names vouches for it
    Given the model in app/src/Oci/
    When prism-code check has Lean's kernel prove Oci.Image.OCI_19_a_failed_block_refuses_the_image_whoever_signed
    And prism-code check has Lean's kernel prove Oci.Image.OCI_19_an_unsigned_record_with_a_block_not_yet_passed_is_refused
    And prism-code check has Lean's kernel prove Oci.Image.OCI_19_an_incomplete_record_from_a_signer_the_policy_does_not_name_is_refused
    And prism-code check has Lean's kernel prove Oci.Image.OCI_19_an_incomplete_record_from_a_named_signer_is_accepted
    Then prism-code build replays the hub vectors

  @OCI-20 @build
  Scenario: In the examples named, only the last block passing reads digest checked
    Given the model in app/src/Oci/
    When prism-code check has Lean's kernel prove Oci.Image.OCI_20_an_incomplete_check_never_reads_digest_checked
    And prism-code check has Lean's kernel prove Oci.Image.OCI_20_an_unsigned_incomplete_check_reads_in_progress
    And prism-code check has Lean's kernel prove Oci.Image.OCI_20_only_the_last_block_passing_reads_digest_checked
    And prism-code check has Lean's kernel prove Oci.Image.OCI_20_a_failed_block_reads_refused
    Then prism-code build replays the hub vectors

  @OCI-22 @build
  Scenario: A gzip or zstd layer is refused by name where the host has no unpacker for it, and a plain tar layer needs none
    Given the model in app/src/Oci/
    When prism-code check has Lean's kernel prove Oci.Image.OCI_22_a_gzip_layer_is_unpacked_only_by_the_named_host
    And prism-code check has Lean's kernel prove Oci.Image.OCI_22_a_zstd_layer_where_the_engine_has_no_zstd_is_refused_by_name
    And prism-code check has Lean's kernel prove Oci.Image.OCI_22_a_plain_tar_layer_needs_no_unpacker
    And prism-code check has Lean's kernel prove Oci.Image.OCI_22_a_layer_in_an_unknown_form_is_refused_as_media
    Then prism-code build replays the hub vectors

  @OCI-23 @build
  Scenario: In the example named, an image over its cap of blocks or of bytes is refused, and one at its caps is let through
    Given the model in app/src/Oci/
    When prism-code check has Lean's kernel prove Oci.Image.OCI_23_an_image_naming_more_blocks_than_its_cap_is_refused
    And prism-code check has Lean's kernel prove Oci.Image.OCI_23_an_image_naming_more_bytes_than_its_cap_is_refused
    And prism-code check has Lean's kernel prove Oci.Image.OCI_23_an_image_at_its_caps_is_let_through
    Then prism-code build replays the hub vectors

  @OCI-24 @build
  Scenario: A block already kept is never fetched again, and a peer is asked before the registry
    Given the model in app/src/Oci/
    When prism-code check has Lean's kernel prove Oci.Image.OCI_24_a_block_already_kept_is_never_fetched_again
    And prism-code check has Lean's kernel prove Oci.Image.OCI_24_a_peer_is_asked_before_the_registry
    And prism-code check has Lean's kernel prove Oci.Image.OCI_24_the_registry_is_asked_only_when_no_copy_and_no_peer_has_it
    Then prism-code build replays the hub vectors

  @OCI-25 @build
  Scenario: A tag becomes a digest only by the person's pin, the registry or, in the examples named, a named signer's index; a peer alone and two sources that disagree are refused
    Given the model in app/src/Oci/
    When prism-code check has Lean's kernel prove Oci.Image.OCI_25_a_pinned_digest_is_trusted_and_nothing_else_is_asked
    And prism-code check has Lean's kernel prove Oci.Image.OCI_25_a_tag_resolved_by_a_peer_alone_is_refused
    And prism-code check has Lean's kernel prove Oci.Image.OCI_25_two_sources_that_disagree_are_refused
    And prism-code check has Lean's kernel prove Oci.Image.OCI_25_an_index_from_a_signer_the_policy_does_not_name_is_refused
    And prism-code check has Lean's kernel prove Oci.Image.OCI_25_the_record_names_which_resolution_was_trusted
    Then prism-code build replays the hub vectors

  @OCI-27 @build
  Scenario: An image with one layer refused for its digest never runs, whatever the permissions say
    Given the model in app/src/Oci/
    When prism-code check has Lean's kernel prove Oci.Image.OCI_27_an_image_with_one_refused_layer_never_runs
    Then prism-code build replays the hub vectors

  @OCI-31 @build
  Scenario: A request by sha256 digest and a request by kappa are answered with the same bytes
    Given the model in app/src/Oci/
    When prism-code check has Lean's kernel prove Oci.Wire.OCI_31_by_sha256_or_by_kappa_the_same_bytes
    And prism-code check has Lean's kernel prove Oci.Wire.OCI_31_a_recorded_object_is_found_by_its_sha256_digest
    And prism-code check has Lean's kernel prove Oci.Wire.OCI_31_a_recorded_object_is_found_by_its_kappa
    Then prism-code build replays the hub vectors

  @OCI-32 @build
  Scenario: A push records both addresses the host computes from the whole bytes
    Given the model in app/src/Oci/
    When prism-code check has Lean's kernel prove Oci.Wire.OCI_32_a_recorded_push_holds_the_computed_addresses
    And prism-code check has Lean's kernel prove Oci.Wire.OCI_32_a_kappa_only_push_records_its_computed_sha256_digest
    And prism-code check has Lean's kernel prove Oci.Wire.OCI_32_a_kappa_only_push_records_its_kappa
    And prism-code check has Lean's kernel prove Oci.Wire.OCI_32_a_push_naming_neither_is_recorded_with_both
    Then prism-code build replays the hub vectors

  @OCI-33 @build
  Scenario: On a push, bytes that are not their stated sha256 digest are refused and nothing is recorded
    Given the model in app/src/Oci/
    When prism-code check has Lean's kernel prove Oci.Wire.OCI_33_a_wrong_sha256_digest_is_refused
    And prism-code check has Lean's kernel prove Oci.Wire.OCI_33_a_wrong_sha256_digest_is_refused_in_the_example
    And prism-code check has Lean's kernel prove Oci.Wire.OCI_33_a_refused_sha256_digest_records_nothing
    Then prism-code build replays the hub vectors

  @OCI-34 @build
  Scenario: On a push, a stated kappa that is not BLAKE3 of the whole bytes is refused and nothing is recorded
    Given the model in app/src/Oci/
    When prism-code check has Lean's kernel prove Oci.Wire.OCI_34_a_wrong_kappa_is_refused
    And prism-code check has Lean's kernel prove Oci.Wire.OCI_34_a_wrong_kappa_is_refused_in_the_example
    And prism-code check has Lean's kernel prove Oci.Wire.OCI_34_a_refused_kappa_records_nothing
    And prism-code check has Lean's kernel prove Oci.Wire.OCI_34_a_right_kappa_with_the_right_digest_is_recorded
    Then prism-code build replays the hub vectors

  @OCI-35 @build
  Scenario: An answer by sha256 digest names that digest, never the kappa
    Given the model in app/src/Oci/
    When prism-code check has Lean's kernel prove Oci.Wire.OCI_35_an_answer_by_sha256_names_the_sha256_digest
    Then prism-code build replays the hub vectors

  @OCI-36 @build
  Scenario: An answer by kappa names that kappa, never the sha256 digest
    Given the model in app/src/Oci/
    When prism-code check has Lean's kernel prove Oci.Wire.OCI_36_an_answer_by_kappa_names_the_kappa
    Then prism-code build replays the hub vectors

  @OCI-37 @build
  Scenario: An address nothing was recorded under is not found
    Given the model in app/src/Oci/
    When prism-code check has Lean's kernel prove Oci.Wire.OCI_37_an_unrecorded_sha256_digest_is_not_found
    And prism-code check has Lean's kernel prove Oci.Wire.OCI_37_an_unrecorded_kappa_is_not_found
    And prism-code check has Lean's kernel prove Oci.Wire.OCI_37_a_kappa_asked_as_a_sha256_digest_is_not_found
    Then prism-code build replays the hub vectors

  @OCI-38 @build
  Scenario: An address recorded for other bytes is refused
    Given the model in app/src/Oci/
    When prism-code check has Lean's kernel prove Oci.Wire.OCI_38_a_sha256_digest_recorded_for_other_bytes_is_refused
    And prism-code check has Lean's kernel prove Oci.Wire.OCI_38_a_kappa_recorded_for_other_bytes_is_refused
    And prism-code check has Lean's kernel prove Oci.Wire.OCI_38_a_refused_address_records_nothing
    Then prism-code build replays the hub vectors

  @OCI-39 @build
  Scenario: A push of bytes already held is accepted and records nothing new
    Given the model in app/src/Oci/
    When prism-code check has Lean's kernel prove Oci.Wire.OCI_39_a_push_of_bytes_already_held_is_accepted
    And prism-code check has Lean's kernel prove Oci.Wire.OCI_39_a_push_of_bytes_already_held_records_nothing_new
    And prism-code check has Lean's kernel prove Oci.Wire.OCI_39_a_wrong_digest_is_refused_even_for_held_bytes
    Then prism-code build replays the hub vectors
