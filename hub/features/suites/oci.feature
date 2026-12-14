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
  Scenario: A manifest whose bytes are not its digest is refused
    Given the model in app/src/Oci/
    When prism-code check has Lean's kernel prove Oci.Image.OCI_03_a_manifest_whose_bytes_are_not_its_digest_is_refused
    Then prism-code build replays the hub vectors

  @OCI-04 @build
  Scenario: An image with no build the machine runs is refused, and the build chosen is the fastest the machine runs
    Given the model in app/src/Oci/
    When prism-code check has Lean's kernel prove Oci.Image.OCI_04_an_image_with_no_build_the_machine_runs_is_refused
    Then prism-code build replays the hub vectors

  @OCI-05 @build
  Scenario: A config whose bytes are not its digest is refused
    Given the model in app/src/Oci/
    When prism-code check has Lean's kernel prove Oci.Image.OCI_05_a_config_whose_bytes_are_not_its_digest_is_refused
    Then prism-code build replays the hub vectors

  @OCI-06 @build
  Scenario: A manifest whose layer list is empty or disagrees with the config is refused
    Given the model in app/src/Oci/
    When prism-code check has Lean's kernel prove Oci.Image.OCI_06_a_manifest_naming_no_layer_is_refused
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
  Scenario: A layer whose bytes are not its digest is refused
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
  Scenario: Stored blocks that are not the recorded label are refused
    Given the model in app/src/Oci/
    When prism-code check has Lean's kernel prove Oci.Image.OCI_12_stored_blocks_that_are_not_the_recorded_kappa_are_refused
    Then prism-code build replays the hub vectors

  @OCI-13 @build
  Scenario: One refused or unchecked layer refuses the whole image
    Given the model in app/src/Oci/
    When prism-code check has Lean's kernel prove Oci.Image.OCI_13_a_refused_manifest_refuses_the_image_whatever_its_layers
    Then prism-code build replays the hub vectors

  @OCI-14 @build
  Scenario: An image that was not checked never runs
    Given the model in app/src/Oci/
    When prism-code check has Lean's kernel prove Oci.Image.OCI_14_an_image_that_was_not_checked_never_runs
    Then prism-code build replays the hub vectors

  @OCI-15 @build
  Scenario: An image is shown as what was checked: not checked, digest checked, digest and signature checked, or refused
    Given the model in app/src/Oci/
    When prism-code check has Lean's kernel prove Oci.Image.OCI_15_an_image_that_was_not_checked_is_shown_as_not_checked
    Then prism-code build replays the hub vectors

  @OCI-16 @build
  Scenario: Every refusal has one dotted name under oci
    Given the model in app/src/Oci/
    When prism-code check has Lean's kernel prove Oci.Image.OCI_16_refusal_7_is_named_missing
    Then prism-code build replays the hub vectors

  @OCI-17 @build
  Scenario: A conversion is believed only when redone here or signed by a signer the policy names
    Given the model in app/src/Oci/
    When prism-code check has Lean's kernel prove Oci.Image.OCI_17_a_conversion_with_no_signature_that_was_not_redone_here_is_refused
    Then prism-code build replays the hub vectors

  @OCI-18 @build
  Scenario: A converted image never reads digest checked
    Given the model in app/src/Oci/
    When prism-code check has Lean's kernel prove Oci.Image.OCI_18_a_signed_conversion_reads_converted_by_signer_and_never_digest_checked
    Then prism-code build replays the hub vectors

  @OCI-19 @build
  Scenario: A partial digest check starts nothing unless a named signer vouches, and a failed block refuses the image and stops its machine
    Given the model in app/src/Oci/
    When prism-code check has Lean's kernel prove Oci.Image.OCI_19_a_failed_block_refuses_the_image_whoever_signed
    Then prism-code build replays the hub vectors

  @OCI-20 @build
  Scenario: Only the last block passing reads digest checked
    Given the model in app/src/Oci/
    When prism-code check has Lean's kernel prove Oci.Image.OCI_20_an_incomplete_check_never_reads_digest_checked
    Then prism-code build replays the hub vectors

  @OCI-21 @build
  Scenario: An image that needs control of the host is refused
    Given the model in app/src/Oci/
    When prism-code check has Lean's kernel prove Oci.Image.OCI_21_an_image_that_needs_the_host_is_refused
    Then prism-code build replays the hub vectors

  @OCI-22 @build
  Scenario: A layer is unpacked only by a named host, and a zstd layer where the engine has none is refused by name
    Given the model in app/src/Oci/
    When prism-code check has Lean's kernel prove Oci.Image.OCI_22_a_gzip_layer_is_unpacked_only_by_the_named_host
    Then prism-code build replays the hub vectors

  @OCI-23 @build
  Scenario: An image naming more blocks or more bytes than its caps is refused before anything is fetched
    Given the model in app/src/Oci/
    When prism-code check has Lean's kernel prove Oci.Image.OCI_23_an_image_naming_more_blocks_than_its_cap_is_refused
    Then prism-code build replays the hub vectors

  @OCI-24 @build
  Scenario: A block already kept is never fetched again, and a peer is asked before the registry
    Given the model in app/src/Oci/
    When prism-code check has Lean's kernel prove Oci.Image.OCI_24_a_block_already_kept_is_never_fetched_again
    Then prism-code build replays the hub vectors

  @OCI-25 @build
  Scenario: A tag becomes a digest only by the person's pin, the registry or a named signer's index; a peer alone or two sources that disagree are refused, and the record names which was trusted
    Given the model in app/src/Oci/
    When prism-code check has Lean's kernel prove Oci.Image.OCI_25_a_pinned_digest_is_trusted_and_nothing_else_is_asked
    Then prism-code build replays the hub vectors

  @OCI-26 @build
  Scenario: An image record is kind 0xF1 with its reference and manifest digest, and each layer entry has its digest, block list and size
    Given the model in app/src/Oci/
    When prism-code check has Lean's kernel prove Oci.Image.OCI_26_an_image_record_holds_kind_byte_0xF1
    Then prism-code build replays the hub vectors
