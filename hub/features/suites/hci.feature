Feature: hci

  Hologram HCI's backup target (written by the HCI session): what the S3 endpoint under an unchanged Longhorn accepts, signs, serves, deletes and places. The decisions only; the host that carries the bytes is not here yet.

  @HCI-BT-01 @build
  Scenario: A backup block is accepted only when its bytes are its name and its size is within the cap
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.BackupTarget.HCI_BT_01_a_block_whose_bytes_are_not_its_name_is_refused
    Then prism-code build replays the hub vectors

  @HCI-BT-02 @build
  Scenario: A backup is never signed while its record is unreadable or a listed block is missing
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.BackupTarget.HCI_BT_02_an_unreadable_record_is_never_signed
    Then prism-code build replays the hub vectors

  @HCI-BT-03 @build
  Scenario: A backup is signed only when enough storage backends hold every block
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.BackupTarget.HCI_BT_03_a_backup_on_too_few_backends_is_never_signed
    Then prism-code build replays the hub vectors

  @HCI-BT-04 @build
  Scenario: A lock file is never part of the signed backup history
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.BackupTarget.HCI_BT_04_a_lock_is_never_part_of_the_signed_history
    Then prism-code build replays the hub vectors

  @HCI-BT-05 @build
  Scenario: A block a kept backup reaches is never deleted
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.BackupTarget.HCI_BT_05_a_block_a_kept_backup_reaches_is_never_deleted
    Then prism-code build replays the hub vectors

  @HCI-BT-06 @build
  Scenario: A damaged object is answered as an error, never as bytes
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.BackupTarget.HCI_BT_06_a_damaged_object_is_an_error_never_bytes
    Then prism-code build replays the hub vectors

  @HCI-BT-07 @build
  Scenario: No byte goes to a storage backend whose terms fail, or to a paid one without approval
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.BackupTarget.HCI_BT_07_no_byte_goes_to_a_paid_backend_without_approval
    Then prism-code build replays the hub vectors

  @HCI-BT-08 @build
  Scenario: Both S3 list forms are served, and no other
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.BackupTarget.HCI_BT_08_both_list_forms_are_served_and_no_other
    Then prism-code build replays the hub vectors

  @HCI-BT-09 @build
  Scenario: A backup lock expires 150 seconds after it was last written
    Given the model in app/src/Hci/
    When prism-code check has Lean's kernel prove Hci.BackupTarget.HCI_BT_09_a_lock_expires_after_150_seconds
    Then prism-code build replays the hub vectors
