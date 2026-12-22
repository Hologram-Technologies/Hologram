Feature: hci

  Hologram HCI's backup target (written by the HCI session): what the S3 endpoint under an unchanged Longhorn accepts, signs, serves, deletes and places. The decisions only; the host that carries the bytes is not here yet.

  @HCI-01 @build
  Scenario: A backup block is accepted only when its bytes are its name and its size is within the cap
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.BackupTarget.HCI_01_a_block_whose_bytes_are_not_its_name_is_refused
    Then prism-code build replays the hub vectors

  @HCI-02 @build
  Scenario: A backup is never signed while its record is unreadable or a listed block is missing
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.BackupTarget.HCI_02_an_unreadable_record_is_never_signed
    Then prism-code build replays the hub vectors

  @HCI-03 @build
  Scenario: A backup is signed only when every block it lists is held and at least as many storage backends as asked for hold it; what each backend holds is told to the rule, not proved
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.BackupTarget.HCI_03_a_signed_backup_holds_every_listed_block
    Then prism-code build replays the hub vectors

  @HCI-04 @build
  Scenario: A lock file is never part of the signed backup history
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.BackupTarget.HCI_04_a_lock_is_never_part_of_the_signed_history
    Then prism-code build replays the hub vectors

  @HCI-05 @build
  Scenario: A block a kept backup reaches is never deleted
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.BackupTarget.HCI_05_a_block_a_kept_backup_reaches_is_never_deleted
    Then prism-code build replays the hub vectors

  @HCI-06 @build
  Scenario: A damaged object is answered as an error, never as bytes
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.BackupTarget.HCI_06_a_damaged_object_is_an_error_never_bytes
    Then prism-code build replays the hub vectors

  @HCI-07 @build
  Scenario: No byte goes to a storage backend whose terms fail, or to a paid one without approval
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.BackupTarget.HCI_07_no_byte_goes_to_a_paid_backend_without_approval
    Then prism-code build replays the hub vectors

  @HCI-08 @build
  Scenario: Both S3 list forms are served, and no other
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.BackupTarget.HCI_08_both_list_forms_are_served_and_no_other
    Then prism-code build replays the hub vectors

  @HCI-09 @build
  Scenario: A backup lock expires 150 counted ticks after it was last written; its age reaches the model as ticks and never as two clock readings
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.BackupTarget.HCI_09_a_lock_expires_after_150_seconds
    Then prism-code build replays the hub vectors

  @HCI-10 @build
  Scenario: Each of the 47 Harvester resource kinds belongs to exactly one API group, and no other number is a kind
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Kinds.HCI_10_every_kind_belongs_to_one_group_and_no_other_number_is_a_kind
    Then prism-code build replays the hub vectors

  @HCI-11 @build
  Scenario: Attached beside Harvester, Hologram writes no Harvester kind
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Kinds.HCI_11_attached_beside_harvester_hologram_writes_no_harvester_kind
    Then prism-code build replays the hub vectors

  @HCI-12 @build
  Scenario: A number that is no kind is never written
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Kinds.HCI_12_a_number_that_is_no_kind_is_never_written
    Then prism-code build replays the hub vectors

  @HCI-13 @build
  Scenario: A kind has exactly one controller: Harvester's until its wave, then Hologram's
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Kinds.HCI_13_a_kind_has_exactly_one_controller_harvester_until_its_wave_then_hologram
    Then prism-code build replays the hub vectors

  @HCI-14 @build
  Scenario: At the last wave Hologram controls every group from its first kind to its last
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Kinds.HCI_14_at_the_last_wave_hologram_controls_each_group_from_first_kind_to_last
    Then prism-code build replays the hub vectors

  @HCI-15 @build
  Scenario: An object already up to date is not written again
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Kinds.HCI_15_an_object_already_up_to_date_is_not_written_again
    Then prism-code build replays the hub vectors

  @HCI-16 @build
  Scenario: An object being deleted is finalized, never reconciled
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Kinds.HCI_16_an_object_being_deleted_is_finalized_never_reconciled
    Then prism-code build replays the hub vectors

  @HCI-17 @build
  Scenario: Each kind's name is Harvester's own, checked at the first and last kind of every API group
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Names.HCI_17_row_1_is_named_VirtualMachineImage
    Then prism-code build replays the hub vectors

  @HCI-18 @build
  Scenario: Each kind is served in Harvester's API group and version
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Names.HCI_18_row_1_is_in_harvesterhci_io_v1beta1
    Then prism-code build replays the hub vectors

  @HCI-19 @build
  Scenario: Two kinds share the name IPPool and are told apart by their group
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Names.HCI_19_two_kinds_share_the_name_ippool
    Then prism-code build replays the hub vectors

  @HCI-20 @build
  Scenario: A number that is no kind has no name and no group
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Names.HCI_20_a_number_that_is_no_kind_has_no_name
    Then prism-code build replays the hub vectors

  @HCI-21 @build
  Scenario: A key pair is admitted only with a public key that parses, and refused in Harvester's words
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Admission.HCI_21_a_key_pair_with_no_public_key_is_refused_first
    Then prism-code build replays the hub vectors

  @HCI-22 @build
  Scenario: A version's checksum, when given, must be SHA-512
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Admission.HCI_22_a_version_with_no_checksum_is_admitted
    Then prism-code build replays the hub vectors

  @HCI-23 @build
  Scenario: An upgrade log is refused in Harvester's order of checks, and its upgrade name never changes
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Admission.HCI_23_an_upgrade_log_not_from_the_controller_is_refused_first
    Then prism-code build replays the hub vectors

  @HCI-24 @build
  Scenario: A support bundle names only namespaces that exist, and its spec never changes
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Admission.HCI_24_a_support_bundle_naming_a_missing_namespace_is_refused
    Then prism-code build replays the hub vectors

  @HCI-25 @build
  Scenario: An image's display name is a label value, required, unique in its namespace, and never changes
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Image.HCI_25_an_image_name_that_is_no_label_value_is_refused_first
    Then prism-code build replays the hub vectors

  @HCI-26 @build
  Scenario: An image has a URL exactly when its source type is download or restore, and the URL parses
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Image.HCI_26_only_download_and_restore_need_a_url
    Then prism-code build replays the hub vectors

  @HCI-27 @build
  Scenario: A clone's security parameters are refused in Harvester's order of checks
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Image.HCI_27_only_a_clone_has_its_security_parameters_checked
    Then prism-code build replays the hub vectors

  @HCI-28 @build
  Scenario: An export names a volume the user may read and that exists, and is not in use on the CDI backend
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Image.HCI_28_only_an_export_has_its_volume_checked
    Then prism-code build replays the hub vectors

  @HCI-29 @build
  Scenario: An image's storage class names agree at creation and never change once set
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Image.HCI_29_two_storage_class_names_on_a_new_image_must_agree
    Then prism-code build replays the hub vectors

  @HCI-30 @build
  Scenario: A new image is checked in Harvester's order for its backend
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Image.HCI_30_a_refused_display_name_is_answered_first_on_both_backends
    Then prism-code build replays the hub vectors

  @HCI-31 @build
  Scenario: An image update is refused in Harvester's order for its backend, in Harvester's words
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Image.HCI_31_changed_storage_class_parameters_are_refused_first_on_a_backing_image
    Then prism-code build replays the hub vectors

  @HCI-32 @build
  Scenario: An image in use by a template version, a volume or a backup is not deleted
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Image.HCI_32_an_image_with_no_storage_class_yet_is_always_deletable
    Then prism-code build replays the hub vectors

  @HCI-33 @build
  Scenario: The settings Harvester checks at admission are rows in one table, under Harvester's own names
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Settings.HCI_33_setting_1_is_vm_force_reset_policy
    Then prism-code build replays the hub vectors

  @HCI-34 @build
  Scenario: Each setting is checked on exactly the operations Harvester registers a check for
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Settings.HCI_34_twenty_nine_settings_are_checked_on_create
    Then prism-code build replays the hub vectors

  @HCI-35 @build
  Scenario: A setting with no check for the operation is admitted, and a checked one answers with its check's refusal
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Settings.HCI_35_a_setting_outside_the_table_is_admitted_on_every_operation
    Then prism-code build replays the hub vectors

  @HCI-36 @build
  Scenario: A setting's default is checked before its value, an empty one is admitted, and the refused side is named
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Settings.HCI_36_the_default_is_checked_before_the_value
    Then prism-code build replays the hub vectors

  @HCI-37 @build
  Scenario: Four settings take a number that is never negative, each refused in Harvester's words
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Settings.HCI_37_a_value_that_is_no_number_is_refused_first
    Then prism-code build replays the hub vectors

  @HCI-38 @build
  Scenario: The kubeconfig token lifetime is a number from zero to one hundred years of minutes
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Settings.HCI_38_a_token_lifetime_over_one_hundred_years_is_refused
    Then prism-code build replays the hub vectors

  @HCI-39 @build
  Scenario: The maximum hot-plug ratio is a number from 1 to 20
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Settings.HCI_39_the_hotplug_ratio_is_from_one_to_twenty
    Then prism-code build replays the hub vectors

  @HCI-40 @build
  Scenario: Certificates rotate when expiring within 1 to 8759 hours
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Settings.HCI_40_certificates_rotate_between_one_hour_and_one_hour_short_of_a_year
    Then prism-code build replays the hub vectors

  @HCI-41 @build
  Scenario: Overcommit is JSON with CPU, memory and storage each at least 100 percent, checked in that order
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Settings.HCI_41_overcommit_is_never_under_one_hundred_percent_cpu_first
    Then prism-code build replays the hub vectors

  @HCI-42 @build
  Scenario: A support bundle file name is a DNS label
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Settings.HCI_42_a_support_bundle_file_name_is_a_dns_label
    Then prism-code build replays the hub vectors

  @HCI-43 @build
  Scenario: A disk is extents of 262144 bytes under an index of one to three levels of 4096, its size a multiple of 4096
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Disk.HCI_43_an_extent_is_one_block_of_262144_bytes
    Then prism-code build replays the hub vectors

  @HCI-44 @build
  Scenario: A ranged read fetches only the extents it covers, and an extent never written reads as zero
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Disk.HCI_44_an_offset_finds_its_extent_and_its_slot_at_each_level
    Then prism-code build replays the hub vectors

  @HCI-45 @build
  Scenario: Every disk block is its address, of a known kind and shape, or it is refused by name
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Disk.HCI_45_a_block_that_is_not_its_address_is_refused_first
    Then prism-code build replays the hub vectors

  @HCI-46 @build
  Scenario: A changed extent rewrites at most its index path and the snapshot record
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Disk.HCI_46_one_changed_extent_rewrites_at_most_its_path_and_the_record
    Then prism-code build replays the hub vectors

  @HCI-47 @build
  Scenario: A disk's head is signed by its owner, moves only from its predecessor, and freezes on rival successors
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Disk.HCI_47_an_unsigned_head_is_refused_first
    Then prism-code build replays the hub vectors

  @HCI-48 @build
  Scenario: A clone shares the snapshot and never the head, and a restore yields exactly the snapshot
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Disk.HCI_48_a_clone_shares_the_snapshot_and_never_the_head
    Then prism-code build replays the hub vectors

  @HCI-49 @build
  Scenario: No block counted as reached by a kept snapshot or a head is released; the counts are told to the rule, and backups, copies and a read under way are not in it
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Disk.HCI_49_a_block_that_is_reached_is_never_released
    Then prism-code build replays the hub vectors

  @HCI-50 @build
  Scenario: A private disk is sealed on the device before it is addressed
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Disk.HCI_50_a_private_disk_is_sealed_on_the_device_before_it_is_addressed
    Then prism-code build replays the hub vectors

  @HCI-51 @build
  Scenario: Hologram HCI's words are reached through one route, first byte 0xF0, by a table of concern and word; a request is answered only at its row's exact length
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Route.HCI_51_a_word_is_answered_only_at_its_rows_length
    Then prism-code build replays the hub vectors

  @HCI-52 @build
  Scenario: The route's second byte names the concern, 1 Names, 2 Admission, 3 Image, 4 Settings, 5 BackupTarget, 6 Kinds, 7 Disk, 8 Policy, 9 Machine, 10 Step, 11 Review, 12 S3, 13 Upgrade, 14 Net, 15 Registry, 16 Signing, 17 Observation, 18 Status, 19 Refusal, 20 Hook, 21 Unpack; zero and any other have no row and are refused as malformed
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Route.HCI_52_concern_zero_has_no_row
    Then prism-code build replays the hub vectors

  @HCI-53 @build
  Scenario: Hologram HCI meets the unchanged stack at seven named sockets and no other
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Sockets.HCI_53_there_are_seven_sockets_and_no_eighth
    Then prism-code build replays the hub vectors

  @HCI-54 @build
  Scenario: The container registry socket serves only a pinned digest whose bytes are both its address and its digest, and guarantees supply only with fallback off; whether the bytes match is told to the rule, not proved
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Sockets.HCI_54_a_digest_outside_the_pinned_set_is_refused
    Then prism-code build replays the hub vectors

  @HCI-55 @build
  Scenario: The machine image source serves only a catalogued image, answers 200 or 206, and answers an error and never bytes for an image with a damaged block
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Sockets.HCI_55_an_image_outside_the_catalogue_is_refused
    Then prism-code build replays the hub vectors

  @HCI-56 @build
  Scenario: A rule with no signature check is a ValidatingAdmissionPolicy; only a signature check uses a hook, which fails closed on judge objects alone and refuses a change the person did not sign
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Sockets.HCI_56_a_rule_with_no_signature_check_is_a_policy_object
    Then prism-code build replays the hub vectors

  @HCI-57 @build
  Scenario: A second Addon with the same chart and a changed chart name are refused, and attaching is one action
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Sockets.HCI_57_a_second_addon_with_the_same_chart_is_refused
    Then prism-code build replays the hub vectors

  @HCI-58 @build
  Scenario: A third-party storage driver is admitted only with its profile annotation, its csi-driver-config entry, online expansion, snapshots, clones and shared access; Harvester's own backup works only on Longhorn V1
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Sockets.HCI_58_a_driver_without_the_profile_annotation_is_refused_first
    Then prism-code build replays the hub vectors

  @HCI-59 @build
  Scenario: Installer presets apply only when a cluster is created, and the configuration is served only when it is its address
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Sockets.HCI_59_presets_apply_only_when_a_cluster_is_created
    Then prism-code build replays the hub vectors

  @HCI-60 @build
  Scenario: Hologram HCI's admission rules that need no signature check are generated from the model as ValidatingAdmissionPolicy objects, eighteen so far, none under a Harvester name
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Policy.HCI_60_there_are_eighteen_policies_and_no_nineteenth
    Then prism-code build replays the hub vectors

  @HCI-61 @build
  Scenario: Each generated policy refuses with the message the admission model states, so the object and the rule cannot drift apart
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Policy.HCI_61_policy_1_refuses_in_harvesters_words
    Then prism-code build replays the hub vectors

  @HCI-62 @build
  Scenario: A word whose answer is long text answers two length bytes, big-endian, then the text; only a word its row marks long does, and today those are the policy manifest, the kind definition, the machine, the machine a step creates, the admission review answer and the object listing
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Route.HCI_62_only_the_manifest_and_definition_words_answer_long_text
    Then prism-code build replays the hub vectors

  @HCI-63 @build
  Scenario: Each of Harvester's forty-seven kinds is generated from the model as a CustomResourceDefinition under its own group, version and names, and no other kind is
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Crd.HCI_63_harvesters_forty_seven_kinds_are_defined_and_no_other
    Then prism-code build replays the hub vectors

  @HCI-64 @build
  Scenario: Each generated definition of a core kind carries the scope, short names and status subresource Harvester v1.9.1 gives that kind; it accepts any object fields, and names the fields our admission rules read; that those fields are the ones the rules read is tested by examples, not proved
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Crd.HCI_64_a_setting_is_cluster_scoped
    Then prism-code build replays the hub vectors

  @HCI-65 @build
  Scenario: Each generated definition of the other twenty-nine kinds carries the plural, scope, short names and status subresource that the component Harvester v1.9.1 pins gives that kind
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Crd.HCI_65_a_vlan_status_is_vlanstatuses
    Then prism-code build replays the hub vectors

  @HCI-66 @build
  Scenario: A load balancer is defined at both versions Harvester serves it, v1beta1 stored and v1alpha1 served and marked deprecated, and no other kind has an older version
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Crd.HCI_66_only_a_load_balancer_is_also_served_at_a_deprecated_older_version
    Then prism-code build replays the hub vectors

  @HCI-67 @build
  Scenario: The six settings with a plain number range each have a generated policy for that setting alone, on create and update, over both its default and its value, which refuses what is no whole number and then what is out of range
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Policy.HCI_67_policy_13_refuses_out_of_range_with_the_settings_message
    Then prism-code build replays the hub vectors

  @HCI-68 @build
  Scenario: Where a machine's description leaves them out, a CD-ROM is put on SATA, a hot-plugged disk on SCSI and any other disk on virtio, and the management network is masqueraded and any other bridged, as Harvester's Terraform provider does
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Machine.HCI_68_a_cdrom_is_on_sata
    Then prism-code build replays the hub vectors

  @HCI-69 @build
  Scenario: A machine with no name, no processor, secure boot without EFI, no disk or no network is refused under its own name before anything is written
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Machine.HCI_69_a_whole_machine_is_not_refused
    Then prism-code build replays the hub vectors

  @HCI-70 @build
  Scenario: A machine is created, and a policy changed, only by a step the one session chain accepts; Q never changes a policy, and a private machine is never placed on a foreign site; otherwise no object is written
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Step.HCI_70_a_machine_comes_only_from_a_step_the_session_accepts
    Then prism-code build replays the hub vectors

  @HCI-71 @build
  Scenario: An address range that shares any address with a range already taken, or that ends before it starts, is refused
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Step.HCI_71_ranges_that_share_one_address_overlap
    Then prism-code build replays the hub vectors

  @HCI-72 @build
  Scenario: Live admission allows every write to an object that is not Hologram HCI's own, and changes its own only with the person's signed step, never by Q
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Review.HCI_72_a_write_by_kubectl_terraform_or_rancher_is_allowed
    Then prism-code build replays the hub vectors

  @HCI-73 @build
  Scenario: The storage endpoint tells the listings, object requests and part uploads Longhorn and Harvester send apart, and refuses every other request
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.S3.HCI_73_a_request_the_endpoint_does_not_serve_is_refused
    Then prism-code build replays the hub vectors

  @HCI-74 @build
  Scenario: For each of the eighteen policies, the claim that its rule admits what it must refuse is stated and proved false
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Policy.HCI_74_policy_1_never_admits_a_key_pair_with_no_key
    Then prism-code build replays the hub vectors

  @HCI-75 @build
  Scenario: That a definition is written for a kind outside the table, or that a kind other than a load balancer is served at an older version, is stated and proved false
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Crd.HCI_75_no_definition_is_written_for_a_kind_outside_the_table
    Then prism-code build replays the hub vectors

  @HCI-76 @build
  Scenario: An upgrade starts only by the person's accepted step, to the next minor version or a later patch, when every node holds every artifact and its earlier image, and every running machine can move or has a signed shutdown step
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Upgrade.HCI_76_an_upgrade_starts_only_by_an_accepted_step
    Then prism-code build replays the hub vectors

  @HCI-77 @build
  Scenario: During an upgrade one node changes at a time, none after a failure, and only a node that holds every artifact and its earlier image and has no machine left that cannot move
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Upgrade.HCI_77_one_node_changes_at_a_time_and_none_after_a_failure
    Then prism-code build replays the hub vectors

  @HCI-78 @build
  Scenario: A node takes the new image only when it is healthy on it; otherwise it returns to its earlier image
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Upgrade.HCI_78_only_a_healthy_node_takes_the_new_image
    Then prism-code build replays the hub vectors

  @HCI-79 @build
  Scenario: An HTTP message is read only when its head ends within 16 KiB, every line holds, it has exactly one length, no transfer encoding, and a body of that length within the limit; that the bytes of a message are read into those facts is tested by examples, not proved
    Given the model in app/src/Net/
    When prism-code check has Lean's kernel prove Net.Http.HCI_79_a_body_has_exactly_one_length
    Then prism-code build replays the hub vectors

  @HCI-80 @build
  Scenario: A block is asked for only on this computer, and only of a source known to ask nobody unless the block is known to be public; the caller states both facts (the device's disclosure record whether the block is public, its settings whether the source asks nobody), and anything but a plain yes counts as no
    Given the model in app/src/Net/
    When prism-code check has Lean's kernel prove Net.Fetch.HCI_80_nothing_is_asked_away_from_this_computer
    Then prism-code build replays the hub vectors

  @HCI-81 @build
  Scenario: A fetched block is kept only when its answer is complete and served and its address is the one asked for; a source that never answers is given up
    Given the model in app/src/Net/
    When prism-code check has Lean's kernel prove Net.Fetch.HCI_81_a_block_is_kept_only_under_its_own_address
    Then prism-code build replays the hub vectors

  @HCI-82 @build
  Scenario: The image registry only reads: a request that writes, deletes or names no known operation is refused; that a request line is read into its operation is tested by examples, not proved
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Registry.HCI_82_a_request_that_writes_is_never_served
    Then prism-code build replays the hub vectors

  @HCI-83 @build
  Scenario: An image is served only when the catalogue lists it, it is held and its bytes have the digest asked for or pinned; the digest is computed by the model's evaluator, not proved
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Registry.HCI_83_an_image_outside_the_catalogue_is_never_served
    Then prism-code build replays the hub vectors

  @HCI-84 @build
  Scenario: An S3 request is accepted only when its form, key, scope, signed headers, time, body digest and signature all hold, whatever its region is, and a bare plus in its query is refused; the model writes the text to sign and never receives the key; that this text follows AWS Signature Version 4 and that its SHA-256 is right are tested by examples, the four AWS publishes for S3 among them, not proved
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Signing.HCI_84_a_request_is_accepted_only_with_every_part_of_its_signature
    Then prism-code build replays the hub vectors

  @HCI-85 @build
  Scenario: A signed request more than fifteen minutes older or newer than the clock is refused
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Signing.HCI_85_a_request_older_or_newer_than_fifteen_minutes_is_refused
    Then prism-code build replays the hub vectors

  @HCI-86 @build
  Scenario: A write by an outside tool is recorded only when it was allowed, says who did what, and follows the last record and names it, a first record naming none; a record never moves the rules; that the review is read into those facts, and that for a secret the record leaves out the address of the value, are tested by examples, not proved
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Observation.HCI_86_a_write_is_recorded_only_when_it_was_allowed_and_follows_the_last_record
    Then prism-code build replays the hub vectors

  @HCI-87 @build
  Scenario: A change without a step to one of Hologram's own admission rules, which Kubernetes asks no webhook about, is always reported; that such a rule is recognised by its resource and its name is tested by examples, not proved
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Observation.HCI_87_an_own_rule_changed_without_a_step_is_always_reported
    Then prism-code build replays the hub vectors

  @HCI-88 @build
  Scenario: Ready is said only when something is ready and nothing is not ready or unknown; not ready is never hidden; that an object's conditions are read into those counts is tested by examples, not proved
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Status.HCI_88_ready_is_said_only_when_something_is_ready_and_nothing_else_is_said
    Then prism-code build replays the hub vectors

  @HCI-89 @build
  Scenario: The status of many is their counts and the worst of them, and the status of none is unknown; that a list is read into its parts is tested by examples, not proved
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Status.HCI_89_no_parts_is_unknown
    Then prism-code build replays the hub vectors

  @HCI-90 @build
  Scenario: Every refusal number an HCI rule gives of its own has exactly one name and one sentence, in one table; that the table lists every number the rules give was checked by reading them, and that no sentence is empty is tested by examples; neither is proved
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Refusal.HCI_90_every_refusal_number_has_exactly_one_name_and_sentence
    Then prism-code build replays the hub vectors

  @HCI-91 @build
  Scenario: The webhook configuration for Hologram's own objects fails closed and answers within the time Kubernetes allows; that its text asks only about objects whose own name begins with hologram-hci-, that a request which names no object is judged by the object's own name and left alone when that has none, and that no text is written without a certificate are tested by examples, not proved
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Hook.HCI_91_the_hook_answers_within_the_time_kubernetes_allows
    Then prism-code build replays the hub vectors

  @HCI-92 @build
  Scenario: For any bytes and any limit, the gzip and lz4 readers never accept more bytes than the limit; that such a file is read into its bytes is tested by examples made with the reference tools, not proved, and the checksums inside it are not checked, because a block is checked against its own name
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Unpack.HCI_92_gzip_never_gives_more_than_the_limit
    Then prism-code build replays the hub vectors

  @HCI-105 @build
  Scenario: A Harvester VirtualMachine (KubeVirt v1.4.0's VirtualMachine shape, as JSON) is read back into the machine description by the same JSON reader the hub already has, and writing it again gives the same bytes; a list of more than 64 items, or a document that is not a kubevirt.io/v1 VirtualMachine, refuses the read and writes nothing, as machine.name, and so does a description the machine rules refuse. The round trip is tested by examples, since reading text is an edge no theorem reaches
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.MachineRead.HCI_105_a_machine_with_no_name_is_refused_as_machine_name, Hci.MachineRead.HCI_105_a_refused_read_writes_nothing, Hci.MachineRead.HCI_105_a_whole_read_writes_its_description
    Then prism-code build replays the hub vectors

  @HCI-93 @build
  Scenario: One ARM64 machine on a hypervisor is laid out in whole 4 KB pages: the interrupt controller, then one 512-byte slot per virtio device, then RAM, nothing overlapping and all inside a 40-bit address space; a taken map has RAM no larger than the room allowed, no guest page lies outside that RAM, and no device lies in it. Proved for every size, core count and device index
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Hardware.HCI_93_the_interrupt_controller_ends_before_the_devices
    Then prism-code build replays the hub vectors

  @HCI-94 @build
  Scenario: The guest sees only the four published virtio devices: a disk (2), the console (3), a network link (1) and entropy (4); any other kind is refused by name, and each device has its own slot and interrupt
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Hardware.HCI_94_a_disk_console_network_and_entropy_are_the_published_virtio_devices
    Then prism-code build replays the hub vectors

  @HCI-95 @build
  Scenario: A kernel, first-start disk or firmware loads only when the model itself compares the κ the description names with the BLAKE3 the host computed of the bytes (Foundation.Text::sameBytes on two 32-byte addresses: 1 same, 2 differ, 0 either missing or not 32 bytes); differ or missing refuses, by name, and a part never loads unchecked. A taken kernel sits in RAM and ends before the device tree, which ends RAM; the first core starts at the kernel with the tree's place in x0. The device tree's bytes are the model's output alone, and one whole tree is pinned byte for byte. Facts, not text, from docs.kernel.org arch/arm64/booting and virt/kvm/api (kernel 7.4.0-rc7), the Linux devicetree bindings for gic-v3, the arch timer, psci and virtio-mmio (master, read 18 Dec 2026), include/uapi/linux/kvm.h (master, 18 Dec 2026), the devicetree specification v0.4 and virtio 1.2 (OASIS)
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Hardware.HCI_95_only_a_part_known_to_be_its_address_loads
    Then prism-code build replays the hub vectors

  @HCI-96 @build
  Scenario: Each reason the hypervisor stops the guest has one decision and one name: a device access in a slot is answered, a wake-up or an interrupted run continues, sleep saves, power-off ends, and any other stop, named or unknown, halts the machine and keeps its record. Proved: the run continues only when woken or interrupted, and an unknown stop never continues
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Hardware.HCI_96_the_run_continues_only_when_woken_or_interrupted
    Then prism-code build replays the hub vectors

  @HCI-104 @build
  Scenario: A machine description runs on this hypervisor only with cores at most the host's limit, read from Hci.Machine's description; more are refused by name. The first example description asks 4 cores (read from Hci.Machine::example1, not proved: a theorem over it would reach its text) and 4 cores are proved to run here. Unknown device kinds are refused by HCI-101 against this host's four kinds, not here
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Hardware.HCI_104_more_cores_than_the_host_runs_are_refused
    Then prism-code build replays the hub vectors

  @HCI-109 @build
  Scenario: A machine record names, by κ, its Harvester machine description, the image config it came from and its initial ramdisk, so the KubeVirt description stays as Harvester writes it. The record's κ is the κ of that record's bytes; it changes when the record changes and is never the machine's name
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.MachineRecord.HCI_109_the_record_names_its_initrd, Hci.MachineRecord.HCI_109_the_record_names_its_manifest, Hci.MachineRecord.HCI_109_the_record_names_its_image_config
    Then prism-code build replays the hub vectors

  @HCI-110 @build
  Scenario: A machine record names, by κ, the tape its outside inputs come from (time, randomness, device input and network replies), so a run is a function of the record; the tape is a Node record as KRC-01 and KRC-07 name it, and another record kind, or bytes that are no record, is not a tape
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.MachineRecord.HCI_110_the_record_names_its_tape, Hci.MachineRecord.HCI_110_a_node_is_a_tape, Hci.MachineRecord.HCI_110_a_step_record_is_not_a_tape, Hci.MachineRecord.HCI_110_bytes_that_are_no_record_are_not_a_tape
    Then prism-code build replays the hub vectors

  @HCI-111 @build
  Scenario: A machine record names its guest kind, which picks the boundary: 1 a machine with devices (any KubeVirt guest), 2 the engine's own kernel, which gets a file tree by κ and held objects with no devices; a missing or unknown kind does not hold
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.MachineRecord.HCI_111_the_record_names_its_guest_kind, Hci.MachineRecord.HCI_111_a_missing_guest_kind_does_not_hold, Hci.MachineRecord.HCI_111_a_machine_with_devices_holds, Hci.MachineRecord.HCI_111_the_engines_own_kernel_holds, Hci.MachineRecord.HCI_111_an_unknown_guest_kind_does_not_hold
    Then prism-code build replays the hub vectors

  @HCI-113 @build
  Scenario: A machine reaches the open internet only by the signed yes of the person it belongs to, checked by the yes rule and held in its record; another person's click, an agent's answer, no question asked and a missing yes all leave it off
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.MachineRecord.HCI_113_the_persons_own_yes_opens_the_internet, Hci.MachineRecord.HCI_113_another_persons_click_leaves_it_off, Hci.MachineRecord.HCI_113_an_agents_answer_leaves_it_off, Hci.MachineRecord.HCI_113_unasked_leaves_it_off, Hci.MachineRecord.HCI_113_a_missing_yes_counts_as_off, Hci.MachineRecord.HCI_113_the_record_holds_the_checked_yes
    Then prism-code build replays the hub vectors

  @HCI-114 @build
  Scenario: A machine resumes only as the guest kind its saved state was made under; another kind, or a missing one, is refused as machine.guest-mismatch (203)
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.MachineRecord.HCI_114_the_same_guest_resumes, Hci.MachineRecord.HCI_114_the_engines_own_kernel_resumes_as_itself, Hci.MachineRecord.HCI_114_another_guest_is_refused, Hci.MachineRecord.HCI_114_a_missing_guest_never_permits
    Then prism-code build replays the hub vectors

  @HCI-115 @build
  Scenario: A machine record names by κ the Key record of the boot Step it starts from, so the kernel and every other input that Key lists are part of the record's κ; none is a named value, so a machine nobody published a description or an image config for says none in both and is whole only with a boot; a record made without the field reads as boot none and keeps its bytes and its κ
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.MachineRecord.HCI_115_the_record_names_its_boot, Hci.MachineRecord.HCI_115_a_record_made_without_a_boot_names_none, Hci.MachineRecord.HCI_115_none_in_both_with_a_boot_is_whole, Hci.MachineRecord.HCI_115_none_in_both_with_no_boot_is_refused, Hci.MachineRecord.HCI_115_a_described_machine_with_no_boot_is_whole
    Then prism-code build replays the hub vectors

  @HCI-124 @build
  Scenario: In a guest with a PC's address map, an address belongs to one device or to nobody: seven windows of 512 bytes from 0xD0000000, one a device, then the 32 bytes of the interrupt chip at 0xFEC00000. The ARM64 machine has another map (HCI-93). The rule is evaluated at each of the 3,584 addresses of the windows and the 32 of the chip, and gives that device and that offset; for every other address it is proved that it is nobody's. Read, not proved: that the definition which walks a range tries every address in it, and that the windows, the chip and the rest are together every address. Left out: the length of an access, so one that starts in a window and runs past its end is not refused here
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Address.HCI_124_each_of_the_512_addresses_of_the_first_window_is_checked, Hci.Address.HCI_124_each_of_the_512_addresses_of_the_second_window_is_checked, Hci.Address.HCI_124_each_of_the_512_addresses_of_the_third_window_is_checked, Hci.Address.HCI_124_each_of_the_512_addresses_of_the_fourth_window_is_checked, Hci.Address.HCI_124_each_of_the_512_addresses_of_the_fifth_window_is_checked, Hci.Address.HCI_124_each_of_the_512_addresses_of_the_sixth_window_is_checked, Hci.Address.HCI_124_each_of_the_512_addresses_of_the_seventh_window_is_checked, Hci.Address.HCI_124_each_of_the_32_addresses_of_the_interrupt_chip_is_checked, Hci.Address.HCI_124_the_check_answers_0_when_one_device_is_wrong, Hci.Address.HCI_124_the_check_answers_0_when_one_offset_is_wrong, Hci.Address.HCI_124_an_address_outside_every_window_is_nobodys, Hci.Address.HCI_124_the_seven_windows_start_512_bytes_apart, Hci.Address.HCI_124_one_byte_past_each_edge_is_nobodys
    Then prism-code build replays the hub vectors

  @HCI-125 @build
  Scenario: In a guest with a PC's address map, memory runs from 0 to at most 3 GiB and what is past that continues at 4 GiB. A range of guest addresses is accepted only when all of it is memory, and then its place lies inside the machine's memory; the gap below 4 GiB is never memory, the two parts never share a place, and no byte of memory is a device's. Proved for every size, address and length
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Address.HCI_125_an_accepted_range_lies_inside_memory, Hci.Address.HCI_125_no_accepted_range_touches_the_gap_below_4_gib, Hci.Address.HCI_125_a_range_in_memory_is_accepted, Hci.Address.HCI_125_the_two_parts_never_share_a_place, Hci.Address.HCI_125_no_byte_of_memory_is_a_devices, Hci.Address.HCI_125_eight_gib_continues_above_4_gib, Hci.Address.HCI_125_the_last_byte_is_accepted_and_the_next_is_not
    Then prism-code build replays the hub vectors

  @HCI-116 @build
  Scenario: A disk root is a Node of type disk: its size is a size HCI-43 allows, its blocks are 262144 bytes, and it has as many links as the top of HCI-43's index has for that size. Bytes that are not their address are refused as disk.block, another record or type as disk.kind, a wrong size, block or number of links as disk.shape. Told to the rule: whether the bytes match the address, and what the record says
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Disk.HCI_116_bytes_that_are_not_their_address_are_refused_first, Hci.Disk.HCI_116_another_type_is_refused, Hci.Disk.HCI_116_another_record_is_refused, Hci.Disk.HCI_116_163840_places_have_40_links, Hci.Disk.HCI_116_a_wrong_size_or_block_is_refused
    Then prism-code build replays the hub vectors

  @HCI-117 @build
  Scenario: A place that no write and no image covers reads as zeros, and its zero block has its own length: 262144 bytes, or for the last place of a disk the length of that place, so a disk has at most two zero blocks. A named object that is missing is refused as disk.missing and a damaged one as HCI-45's disk.block; a named place never reads as zeros. Told to the rule: whether the object is held and whether its bytes match
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Disk.HCI_117_a_place_is_whole_or_the_last, Hci.Disk.HCI_117_a_disk_of_266240_bytes_has_two_lengths, Hci.Disk.HCI_117_a_missing_object_is_refused, Hci.Disk.HCI_117_a_missing_or_damaged_object_is_never_accepted, Hci.Disk.HCI_117_a_named_place_never_reads_as_zeros
    Then prism-code build replays the hub vectors

  @HCI-118 @build
  Scenario: Bytes reach the guest only when the device holds them in memory, has checked them there, and has checked them against what the current state names at that place; a place that nothing covers gives zeros. The rule is asked at every read, so bytes read again from a file are checked again. Told to the rule: these facts. Read, not proved: that a host asks this rule at every read
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Disk.HCI_118_bytes_not_held_in_memory_never_reach_the_guest, Hci.Disk.HCI_118_bytes_not_checked_never_reach_the_guest, Hci.Disk.HCI_118_bytes_checked_against_an_older_state_never_reach_the_guest, Hci.Disk.HCI_118_checked_bytes_and_zeros_do_reach_the_guest
    Then prism-code build replays the hub vectors

  @HCI-119 @build
  Scenario: A write changes only the bytes of its own range: a byte before it or after it stays as it was, and a byte in it is the new one. A write smaller than a piece is laid over old bytes only when they were checked. A place whose write failed is refused until a whole write replaces it, and counts as unsaved until then (HCI-120). A write past the end is HCI-44's refusal
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Disk.HCI_119_a_byte_before_the_write_stays, Hci.Disk.HCI_119_a_byte_after_the_write_stays, Hci.Disk.HCI_119_a_byte_in_the_write_is_the_new_one, Hci.Disk.HCI_119_a_small_write_needs_checked_old_bytes, Hci.Disk.HCI_119_a_failed_place_needs_a_whole_write, Hci.Disk.HCI_119_a_write_past_the_end_is_refused
    Then prism-code build replays the hub vectors

  @HCI-120 @build
  Scenario: For a machine whose disk can be opened without its memory: a flush is answered as done only when nothing is unsaved, or when all four steps of HCI-121 lasted for what it took, and never while a place whose write failed is not replaced. Otherwise it is refused as disk.unsaved. What is unsaved is counted in writes answered, not in places. After a save that lasted it is what was unsaved less the writes the flush took, so a write answered during the save is not forgotten; after one that failed nothing is taken away, so the next flush saves it or is refused too. A change holds at most 65533 pieces beside the state before it and its list of places, so n pieces take k changes and at most n + 2k + 1 saves; with nothing new a flush writes nothing. Told to the rule: how many steps lasted, and the counts. A power cut is not modelled
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Disk.HCI_120_a_flush_with_writes_unsaved_is_never_done_before_all_four_steps, Hci.Disk.HCI_120_a_flush_is_never_done_over_a_failed_place, Hci.Disk.HCI_120_a_write_answered_during_the_save_stays_unsaved, Hci.Disk.HCI_120_after_a_failed_save_everything_is_still_unsaved, Hci.Disk.HCI_120_with_nothing_new_a_flush_writes_nothing, Hci.Disk.HCI_120_the_most_saves_for_1_and_65533_and_65534_pieces, Hci.Disk.HCI_120_a_full_change_fits_one_record, Hci.Disk.HCI_120_the_changes_hold_every_piece
    Then prism-code build replays the hub vectors

  @HCI-121 @build
  Scenario: A new state is saved in four steps, in one order: 0 pieces or blocks, 1 lists of places or tables, 2 the change or root, 3 the mark or head, which is replaced whole and never written over in place. A step is started only when every step before it is in lasting storage. A stop before the last step leaves the old state, a stop during it the old or the new one, and after it the new one; no stop leaves another state. Nothing the old mark reaches is released before the new mark is in lasting storage, and then only by HCI-49. Told to the rule: how many steps lasted, and whether the next was started. Read, not proved: that a mark replaced whole is found old or new and never torn; a torn one is refused by HCI-122
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Disk.HCI_121_a_step_waits_for_every_step_before_it, Hci.Disk.HCI_121_before_the_last_step_only_the_old_state_opens, Hci.Disk.HCI_121_during_the_last_step_the_old_or_the_new_state_opens, Hci.Disk.HCI_121_after_the_last_step_the_old_state_never_opens, Hci.Disk.HCI_121_there_is_always_a_state_to_open, Hci.Disk.HCI_121_nothing_old_is_released_before_the_new_mark, Hci.Disk.HCI_121_nothing_a_snapshot_still_reaches_is_released
    Then prism-code build replays the hub vectors

  @HCI-122 @build
  Scenario: A machine starts for the first time only when its mark, naming its image, is in lasting storage; so from then on a mark that is not found or cannot be read is always refused as disk.mark, and never answered with the image. After a stop the disk opens at the state its mark names, and only when that state and every state on the way back is held and is its address, and the way ends at the state the signed head names or, with no head yet, at this machine's image. A missing state is refused as disk.missing, a damaged one as HCI-45's disk.block, a way that ends elsewhere as disk.mark; and after a refusal nothing is deleted. A machine made before there were marks gets one before anything else: from the disk its last sleep holds, and that sleep stays in place, or naming its image when it never slept. Told to the rule: all of these facts; the walk is host code. Not seen: an older mark put back
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Disk.HCI_122_no_first_start_before_the_mark_lasts, Hci.Disk.HCI_122_no_mark_is_always_refused, Hci.Disk.HCI_122_a_missing_state_on_the_way_is_refused, Hci.Disk.HCI_122_a_damaged_state_on_the_way_is_never_opened, Hci.Disk.HCI_122_a_way_that_ends_elsewhere_is_refused, Hci.Disk.HCI_122_after_a_refusal_nothing_is_deleted, Hci.Disk.HCI_122_a_lost_mark_is_never_made_again, Hci.Disk.HCI_122_an_older_machines_mark_names_its_last_sleeps_disk, Hci.Disk.HCI_122_an_older_machines_last_sleep_is_kept, Hci.Disk.HCI_122_an_older_machine_that_never_slept_gets_its_image
    Then prism-code build replays the hub vectors

  @HCI-123 @build
  Scenario: A sleep is recorded only after the disk's state is saved, the mark names it, and the record names that same state. Kept memory is woken only when its record names exactly the state the disk opens at; otherwise the wake is refused as disk.wake. A cold start on the opened state is always allowed, whatever the record names. Told to the rule: these facts. This does not say that a wake after a restart of the PC is safe
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.Disk.HCI_123_no_sleep_is_recorded_before_the_disk_is_saved, Hci.Disk.HCI_123_no_sleep_is_recorded_before_the_mark_names_its_state, Hci.Disk.HCI_123_no_sleep_record_names_another_state, Hci.Disk.HCI_123_older_memory_is_never_woken_on_a_newer_disk, Hci.Disk.HCI_123_memory_of_the_opened_state_may_be_woken, Hci.Disk.HCI_123_a_cold_start_on_the_opened_state_is_always_allowed, Hci.Disk.HCI_123_no_cold_start_on_a_disk_that_was_refused
    Then prism-code build replays the hub vectors

  @HCI-127 @build
  Scenario: A machine's name is the κ of its birth object, written once when the machine is made and carried unchanged by every record change; a new birth object is a new machine, never a rename. A record without a name still reads and shows, keeps its bytes and its κ, and is refused only to start or to change, as machine.unnamed, until it is given one. Told to the rule: the name, as κ text. Read, not proved: that the name is the κ of the birth object, and that two machines never share one, which rests on the 32 fresh bytes in each birth object and on BLAKE3 having no collision. The birth object is private; only its κ is shown. Limits: nothing keeps a birth object but the record's κ text, so no sweep may be pointed at machine records until a record's κ fields are links
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.MachineRecord.HCI_127_the_record_carries_the_name_it_is_given, Hci.MachineRecord.HCI_127_a_record_made_without_a_name_names_none, Hci.MachineRecord.HCI_127_a_boot_change_keeps_the_name, Hci.MachineRecord.HCI_127_naming_keeps_every_other_field, Hci.MachineRecord.HCI_127_a_record_without_a_name_is_refused_to_start_or_change, Hci.MachineRecord.HCI_127_a_named_record_is_not_refused, Hci.MachineRecord.HCI_127_a_record_without_a_name_still_reads_whole, Hci.MachineRecord.HCI_127_the_refusal_is_named
    Then prism-code build replays the hub vectors

  @HCI-98 @build
  Scenario: A machine starts from its description only on the platform the description names (amd64 or arm64, the architecture names KubeVirt uses), and its boot disk's image counts as the release's head only when Kappa.Object's one address check finds both the same 32 bytes; anything else is refused as machine.platform-mismatch, and on its platform the start answers as the machine rules do. Left out: whether the platform handed in for this host or engine is true, and the description's sealed setup data, which a later row adds
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.MachineStart.HCI_98_a_start_goes_on_only_on_the_platform_the_description_names
    And prism-code check has Lean's kernel prove Hci.MachineStart.HCI_98_a_platform_matches_only_when_both_are_named_and_equal
    And prism-code check has Lean's kernel prove Hci.MachineStart.HCI_98_on_its_platform_the_start_answers_as_the_machine_rules_do
    And prism-code check has Lean's kernel prove Hci.MachineStart.HCI_98_an_arm64_image_on_an_amd64_host_is_refused
    And prism-code check has Lean's kernel prove Hci.MachineStart.HCI_98_a_description_with_no_platform_is_refused
    And prism-code check has Lean's kernel prove Hci.MachineStart.HCI_98_an_arm64_image_on_an_arm64_engine_goes_on
    And prism-code check has Lean's kernel prove Hci.MachineStart.HCI_98_platform_1_is_named_amd64_as_kubevirt_names_it
    And prism-code check has Lean's kernel prove Hci.MachineStart.HCI_98_platform_2_is_named_arm64_as_kubevirt_names_it
    Then prism-code build replays the hub vectors

  @HCI-100 @build
  Scenario: A machine starts from its description only when its memory is a whole number of 2 MB units, at least one, read from the description's size in Mi or Gi (the numbers, units and answers are proved; reading the size's text is not); anything else, an unknown unit or no size included, is refused as machine.memory-not-whole-2mb. Left out: whether the host has that memory free, which Kappa.Device's rows decide
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.MachineStart.HCI_100_a_start_goes_on_only_with_memory_in_whole_2mb_units
    And prism-code check has Lean's kernel prove Hci.MachineStart.HCI_100_with_memory_in_whole_2mb_units_the_start_answers_as_its_rules_do
    And prism-code check has Lean's kernel prove Hci.MachineStart.HCI_100_4_gi_is_4096_mib
    And prism-code check has Lean's kernel prove Hci.MachineStart.HCI_100_2048_mi_is_2048_mib
    And prism-code check has Lean's kernel prove Hci.MachineStart.HCI_100_a_size_in_an_unknown_unit_is_no_memory
    And prism-code check has Lean's kernel prove Hci.MachineStart.HCI_100_4_gi_goes_on
    And prism-code check has Lean's kernel prove Hci.MachineStart.HCI_100_3_mi_is_refused
    And prism-code check has Lean's kernel prove Hci.MachineStart.HCI_100_no_memory_is_refused
    Then prism-code build replays the hub vectors

  @HCI-101 @build
  Scenario: A machine's devices are given to the engine in one order: its disks in description order, then the console, then its named links, then the entropy device. A disk not on the virtio bus, a link that is unnamed or not virtio, or any input device is of a kind not on that list and refuses the start as machine.device-kind-unknown, and the refusal names the first such device by its kind (disk, link or input) and its place in its own list, so the person can remove it
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.MachineStart.HCI_101_a_device_of_an_unknown_kind_refuses_the_start
    And prism-code check has Lean's kernel prove Hci.MachineStart.HCI_101_with_every_device_known_the_start_answers_as_its_rules_do
    And prism-code check has Lean's kernel prove Hci.MachineStart.HCI_101_the_disks_come_first_in_description_order
    And prism-code check has Lean's kernel prove Hci.MachineStart.HCI_101_the_console_comes_right_after_the_disks
    And prism-code check has Lean's kernel prove Hci.MachineStart.HCI_101_the_named_links_come_after_the_console
    And prism-code check has Lean's kernel prove Hci.MachineStart.HCI_101_the_entropy_device_comes_last
    And prism-code check has Lean's kernel prove Hci.MachineStart.HCI_101_two_disks_and_one_link_are_disk_disk_console_link_entropy
    And prism-code check has Lean's kernel prove Hci.MachineStart.HCI_101_nothing_follows_the_entropy_device
    And prism-code check has Lean's kernel prove Hci.MachineStart.HCI_101_an_unknown_disk_is_named_first
    And prism-code check has Lean's kernel prove Hci.MachineStart.HCI_101_an_unknown_link_is_named_when_every_disk_is_known
    And prism-code check has Lean's kernel prove Hci.MachineStart.HCI_101_an_input_is_named_when_every_disk_and_link_is_known
    And prism-code check has Lean's kernel prove Hci.MachineStart.HCI_101_nothing_is_named_when_every_device_is_known
    And prism-code check has Lean's kernel prove Hci.MachineStart.HCI_101_the_named_place_is_the_unknown_disks_place
    And prism-code check has Lean's kernel prove Hci.MachineStart.HCI_101_the_second_disk_unknown_is_named_disk_2
    And prism-code check has Lean's kernel prove Hci.MachineStart.HCI_101_kind_1_is_named_disk
    And prism-code check has Lean's kernel prove Hci.MachineStart.HCI_101_kind_3_is_named_link
    And prism-code check has Lean's kernel prove Hci.MachineStart.HCI_101_kind_5_is_named_input
    Then prism-code build replays the hub vectors

  @HCI-102 @build
  Scenario: A machine's boot arguments are optional: when none are told the console is the board's serial port (console=ttyAMA0), and arguments told are taken as told, console=hvc0 included. Left out: what the guest's kernel does with them
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.MachineStart.HCI_102_boot_arguments_told_are_taken_as_told
    And prism-code check has Lean's kernel prove Hci.MachineStart.HCI_102_with_none_told_the_default_is_used
    And prism-code check has Lean's kernel prove Hci.MachineStart.HCI_102_the_default_is_the_serial_port_ttyAMA0
    Then prism-code build replays the hub vectors

  @HCI-103 @build
  Scenario: A machine starts from its description only with one block plan per disk, each whole as Kappa.Container's isWhole decides: every place of the plan held by a block whose address is its place's; anything else is refused as machine.disk-plan-not-whole. Left out: fetching what is missing, which the pull plan does, and reading the plan from the disk's head, which Kappa.Record will do
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.MachineStart.HCI_103_a_disk_plan_not_whole_refuses_the_start
    And prism-code check has Lean's kernel prove Hci.MachineStart.HCI_103_with_every_disk_plan_whole_the_start_answers_as_its_rules_do
    And prism-code check has Lean's kernel prove Hci.MachineStart.HCI_103_a_disk_whose_three_blocks_are_all_held_goes_on
    And prism-code check has Lean's kernel prove Hci.MachineStart.HCI_103_a_disk_missing_a_block_is_refused
    And prism-code check has Lean's kernel prove Hci.MachineStart.HCI_103_one_disk_missing_a_block_refuses_though_the_other_is_whole
    And prism-code check has Lean's kernel prove Hci.MachineStart.HCI_103_a_disk_plan_of_no_blocks_is_refused
    Then prism-code build replays the hub vectors

  @HCI-106 @build
  Scenario: A KubeVirt description from Harvester is converted on one yes: a disk on the sata bus moves to virtio and a USB tablet input is removed, every change listed in order with its kind and place for the person to see; a converted description has nothing left to change. A start from a description goes on only when the κ of the description running is the κ the person approved; otherwise it is refused as machine.approved-not-running (201). Left out: how the yes is asked
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.MachineRead.HCI_106_a_sata_bus_becomes_virtio
    And prism-code check has Lean's kernel prove Hci.MachineRead.HCI_106_a_virtio_bus_stays_as_it_is
    And prism-code check has Lean's kernel prove Hci.MachineRead.HCI_106_a_usb_tablet_is_removed
    And prism-code check has Lean's kernel prove Hci.MachineRead.HCI_106_a_tablet_on_another_bus_is_kept
    And prism-code check has Lean's kernel prove Hci.MachineRead.HCI_106_a_sata_disk_and_a_usb_tablet_are_two_changes_listed_in_order
    And prism-code check has Lean's kernel prove Hci.MachineRead.HCI_106_a_converted_machine_has_nothing_left_to_change
    And prism-code check has Lean's kernel prove Hci.MachineStart.HCI_106_a_start_whose_running_description_is_not_the_approved_one_is_refused
    And prism-code check has Lean's kernel prove Hci.MachineStart.HCI_106_with_the_approved_description_the_start_answers_as_its_rules_do

  @HCI-107 @build
  Scenario: A machine's link carries its VLAN as a whole number: 0 is untagged and 1 to 4094 are tagged; a link past 4094 refuses the start as machine.vlan-out-of-range (206). A NetworkAttachmentDefinition maps a name to a link and its VLAN; the link itself is Network's row. Left out: reading the NetworkAttachmentDefinition's CNI text
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.MachineStart.HCI_107_a_vlan_past_4094_is_refused
    And prism-code check has Lean's kernel prove Hci.MachineStart.HCI_107_untagged_or_a_vlan_up_to_4094_answers_as_its_rules_do
    And prism-code check has Lean's kernel prove Hci.MachineStart.HCI_107_vlan_4094_is_accepted
    And prism-code check has Lean's kernel prove Hci.MachineStart.HCI_107_vlan_4095_is_refused

  @HCI-108 @build
  Scenario: A machine record names by κ its first-boot seed (cloud-init NoCloud user data and network data), sealed as private; only the seed's κ is ever in a public record. The seed goes in only at a fresh start: a resume runs from its record, and a seed handed to a resume is refused as machine.seed-on-resume (205)
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.MachineRecord.HCI_108_a_seed_handed_to_a_resume_is_refused
    And prism-code check has Lean's kernel prove Hci.MachineRecord.HCI_108_a_fresh_start_takes_its_seed
    And prism-code check has Lean's kernel prove Hci.MachineRecord.HCI_108_a_resume_with_no_seed_answers_as_its_rules_do
    And prism-code check has Lean's kernel prove Hci.MachineRecord.HCI_108_a_fresh_start_with_a_32_byte_seed_goes_on
    And prism-code check has Lean's kernel prove Hci.MachineRecord.HCI_108_the_same_seed_handed_to_a_resume_is_refused
