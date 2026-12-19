Feature: kappa-share

  A Linux machine reads Hologram objects as read-only files /k/<kappa> over 9P2000.L. Each request is answered from
  facts: the fid table, the name, the placement answer and the one reader's blocks (Kappa.Container::isWhole). Left out:
  parsing and writing the 9p frames, the fid table's truth, and the bytes a read returns. Nothing asks these rules yet.

  @KSH-01 @build
  Scenario: Only version 9P2000.L is spoken
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Share.KSH_01_version_9p2000_l_is_the_one_spoken
    And prism-code check has Lean's kernel prove Kappa.Share.KSH_01_any_other_version_is_refused
    Then prism-code build replays the hub vectors

  @KSH-02 @build
  Scenario: An attach takes only a free fid
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Share.KSH_02_an_attach_takes_a_free_fid
    And prism-code check has Lean's kernel prove Kappa.Share.KSH_02_an_attach_never_takes_a_fid_in_use
    Then prism-code build replays the hub vectors

  @KSH-03 @build
  Scenario: A walk reaches the k folder or an object the one reader holds whole and its place allows, from a known fid to a free one
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Share.KSH_03_a_walk_from_an_unknown_fid_is_refused
    And prism-code check has Lean's kernel prove Kappa.Share.KSH_03_a_walk_never_takes_a_new_fid_in_use
    And prism-code check has Lean's kernel prove Kappa.Share.KSH_03_the_k_folder_is_walked_to
    And prism-code check has Lean's kernel prove Kappa.Share.KSH_03_a_name_that_is_not_a_kappa_is_not_found
    And prism-code check has Lean's kernel prove Kappa.Share.KSH_03_an_object_its_place_does_not_allow_is_refused
    And prism-code check has Lean's kernel prove Kappa.Share.KSH_03_an_object_the_reader_does_not_hold_whole_is_not_found
    And prism-code check has Lean's kernel prove Kappa.Share.KSH_03_an_object_the_reader_holds_whole_is_walked_to
    Then prism-code build replays the hub vectors

  @KSH-04 @build
  Scenario: Getattr answers only a known fid
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Share.KSH_04_getattr_answers_a_known_fid
    And prism-code check has Lean's kernel prove Kappa.Share.KSH_04_getattr_refuses_an_unknown_fid
    Then prism-code build replays the hub vectors

  @KSH-05 @build
  Scenario: An open is taken only read-only: writing, creating or truncating is refused EROFS
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Share.KSH_05_a_read_only_open_is_taken
    And prism-code check has Lean's kernel prove Kappa.Share.KSH_05_an_open_for_writing_is_refused_read_only
    And prism-code check has Lean's kernel prove Kappa.Share.KSH_05_an_open_that_creates_is_refused_read_only
    And prism-code check has Lean's kernel prove Kappa.Share.KSH_05_an_open_that_truncates_is_refused_read_only
    And prism-code check has Lean's kernel prove Kappa.Share.KSH_05_an_open_of_an_unknown_fid_is_refused
    Then prism-code build replays the hub vectors

  @KSH-06 @build
  Scenario: A read is served only from an opened fid and only when the one reader holds the object whole; otherwise an I/O error, never bytes
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Share.KSH_06_a_read_of_an_unopened_fid_is_refused
    And prism-code check has Lean's kernel prove Kappa.Share.KSH_06_a_read_is_served_only_when_the_reader_holds_the_object_whole
    And prism-code check has Lean's kernel prove Kappa.Share.KSH_06_a_read_of_an_object_not_whole_is_an_io_error_never_bytes
    And prism-code check has Lean's kernel prove Kappa.Share.KSH_06_a_read_of_an_object_of_no_blocks_is_an_io_error
    Then prism-code build replays the hub vectors

  @KSH-07 @build
  Scenario: Clunk answers only a known fid
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Share.KSH_07_clunk_answers_a_known_fid
    And prism-code check has Lean's kernel prove Kappa.Share.KSH_07_clunk_refuses_an_unknown_fid
    Then prism-code build replays the hub vectors

  @KSH-08 @build
  Scenario: Readdir is a read kind and answers only a known fid
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Share.KSH_08_readdir_is_a_read_kind
    And prism-code check has Lean's kernel prove Kappa.Share.KSH_08_readdir_refuses_an_unknown_fid
    Then prism-code build replays the hub vectors

  @KSH-09 @build
  Scenario: Every write kind is refused EROFS, and a kind neither read nor write is not supported
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Share.KSH_09_every_write_kind_is_refused_read_only
    And prism-code check has Lean's kernel prove Kappa.Share.KSH_09_a_kind_neither_read_nor_write_is_not_supported
    Then prism-code build replays the hub vectors

  @KSH-10 @build
  Scenario: Each 9p frame is read and answered in bytes
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Share.KSH_10_the_version_handshake_is_answered_with_9p2000_l
    And prism-code check has Lean's kernel prove Kappa.Share.KSH_10_another_version_is_answered_unknown
    And prism-code check has Lean's kernel prove Kappa.Share.KSH_10_a_clunk_of_a_known_fid_is_answered
    And prism-code check has Lean's kernel prove Kappa.Share.KSH_10_a_clunk_of_an_unknown_fid_is_bad_fid
    And prism-code check has Lean's kernel prove Kappa.Share.KSH_10_a_write_frame_is_answered_read_only
    And prism-code check has Lean's kernel prove Kappa.Share.KSH_10_a_frame_whose_size_is_wrong_is_invalid
    Then prism-code build replays the hub vectors

  @KSH-11 @build
  Scenario: The read kinds are answered in full from the facts the host gives
    Given the model in app/src/Kappa/
    When prism-code check has Lean's kernel prove Kappa.Share.KSH_11_an_attach_is_answered_with_the_root_folder
    And prism-code check has Lean's kernel prove Kappa.Share.KSH_11_an_attach_on_a_fid_in_use_is_bad_fid
    And prism-code check has Lean's kernel prove Kappa.Share.KSH_11_a_walk_that_names_nothing_clones_the_fid
    And prism-code check has Lean's kernel prove Kappa.Share.KSH_11_a_walk_from_the_root_to_k_answers_the_k_folder
    And prism-code check has Lean's kernel prove Kappa.Share.KSH_11_a_walk_from_k_to_a_whole_object_answers_its_file
    And prism-code check has Lean's kernel prove Kappa.Share.KSH_11_a_walk_from_the_root_through_k_to_a_whole_object_answers_both
    And prism-code check has Lean's kernel prove Kappa.Share.KSH_11_a_walk_to_an_object_its_place_does_not_allow_is_refused
    And prism-code check has Lean's kernel prove Kappa.Share.KSH_11_a_walk_to_an_object_not_held_whole_is_not_found
    And prism-code check has Lean's kernel prove Kappa.Share.KSH_11_k_is_found_only_in_the_root
    And prism-code check has Lean's kernel prove Kappa.Share.KSH_11_an_object_is_found_only_in_k
    And prism-code check has Lean's kernel prove Kappa.Share.KSH_11_a_walk_deeper_than_k_and_an_object_is_not_found
    And prism-code check has Lean's kernel prove Kappa.Share.KSH_11_getattr_of_an_object_answers_a_read_only_file_of_its_size
    And prism-code check has Lean's kernel prove Kappa.Share.KSH_11_getattr_of_the_root_answers_a_read_only_folder
    And prism-code check has Lean's kernel prove Kappa.Share.KSH_11_a_read_only_open_answers_the_file_and_no_io_unit
    And prism-code check has Lean's kernel prove Kappa.Share.KSH_11_an_open_for_writing_stays_read_only
    And prism-code check has Lean's kernel prove Kappa.Share.KSH_11_a_read_of_a_whole_object_answers_its_bytes
    And prism-code check has Lean's kernel prove Kappa.Share.KSH_11_a_read_answers_the_bytes_from_its_offset
    And prism-code check has Lean's kernel prove Kappa.Share.KSH_11_a_read_at_the_end_answers_no_bytes
    And prism-code check has Lean's kernel prove Kappa.Share.KSH_11_a_read_past_the_end_answers_no_bytes
    And prism-code check has Lean's kernel prove Kappa.Share.KSH_11_a_read_of_an_object_not_whole_is_an_io_error
    And prism-code check has Lean's kernel prove Kappa.Share.KSH_11_a_read_of_a_fid_not_opened_is_bad_fid
    And prism-code check has Lean's kernel prove Kappa.Share.KSH_11_a_read_of_a_folder_is_refused_as_a_folder
    And prism-code check has Lean's kernel prove Kappa.Share.KSH_11_a_folder_lists_nothing_since_objects_are_named_by_address
    Then prism-code build replays the hub vectors
