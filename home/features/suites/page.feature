Feature: page

  Hologram's home page is drawn from the model in app/src/Page. These are the rules the page keeps, each proved
  by Lean's kernel for every input, not tried on examples.

  @PAGE-01 @build
  Scenario: A story shows its source's own picture first, a made tile only when there is none, and every picture has alternative text
    Given the model in app/src/Page
    When prism-code check has Lean's kernel prove Home.Page.Model.the_sources_own_picture_is_always_the_one_shown, Home.Page.Model.a_picture_of_a_named_subject_is_shown_before_a_made_tile, Home.Page.Model.a_made_tile_is_shown_only_when_there_is_no_picture and Home.Page.Content.every_picture_here_has_alternative_text
    Then the rule holds for every input the model allows

  @PAGE-02 @build
  Scenario: What the page reads itself is drawn with a label, and what it may not read is never shown as labelled
    Given the model in app/src/Page
    When prism-code check has Lean's kernel prove Home.Page.Model.what_the_page_cannot_read_is_never_shown_as_labelled, Home.Page.Model.what_the_page_reads_itself_is_always_labelled, Home.Page.Model.what_the_page_may_read_is_drawn_with_a_label, Home.Page.Model.what_the_page_may_not_read_is_drawn_with_no_label, Home.Page.Model.bytes_the_page_may_read_always_get_a_label and Home.Page.Model.bytes_the_page_may_not_read_never_get_a_label
    Then the rule holds for every input the model allows

  @PAGE-03 @build
  Scenario: An order above the market's highest leverage, below the venue's least, above the person's own limit, or reducing more than is held is never passed
    Given the model in app/src/Page
    When prism-code check has Lean's kernel prove Home.Page.Model.an_order_above_the_markets_highest_leverage_is_never_passed, Home.Page.Model.an_order_smaller_than_the_least_the_venue_takes_is_never_passed, Home.Page.Model.an_order_larger_than_the_persons_own_limit_is_never_passed and Home.Page.Model.a_reduce_only_order_larger_than_what_is_held_is_never_passed
    Then the rule holds for every input the model allows

  @PAGE-04 @build
  Scenario: A film tall enough is kept, a taller one is taken while none is tall enough, and a frame has room for every line asked for
    Given the model in app/src/Page
    When prism-code check has Lean's kernel prove Home.Page.Model.a_film_tall_enough_is_never_swapped_for_one_too_small, Home.Page.Model.while_no_film_is_tall_enough_a_taller_one_is_always_taken, Home.Page.Model.a_film_is_never_swapped_for_one_of_the_same_height, Home.Page.Model.a_film_is_never_asked_for_more_lines_than_it_offers, Home.Page.Model.a_film_is_asked_for_every_line_the_screen_has_or_for_all_it_offers, Home.Page.Model.a_film_frame_always_has_room_for_every_line_asked_for and Home.Page.Model.a_film_frame_is_never_laid_out_smaller_than_it_is_shown
    Then the rule holds for every input the model allows

  @PAGE-05 @build
  Scenario: The opening film plays on a first visit only, and starts with sound
    Given the model in app/src/Page
    When prism-code check has Lean's kernel prove Home.Page.Model.a_returning_person_is_never_played_the_opening_film, Home.Page.Model.a_first_visit_is_always_played_the_opening_film and Home.Page.Model.the_opening_film_always_starts_with_sound
    Then the rule holds for every input the model allows

  @PAGE-06 @build
  Scenario: A price's heat is one of five, a larger move is never drawn cooler, and a tile is one, two or three wide
    Given the model in app/src/Page
    When prism-code check has Lean's kernel prove Home.Page.Model.a_calmer_kind_of_price_is_never_scaled_down, Home.Page.Model.the_heat_of_a_price_is_always_one_of_five, Home.Page.Model.a_larger_move_is_never_drawn_cooler, Home.Page.Model.a_move_under_half_a_percent_is_drawn_neutral and Home.Page.Model.a_tile_is_one_two_or_three_wide
    Then the rule holds for every input the model allows

  @PAGE-07 @build
  Scenario: Headlines are counted as one story only when two different outlets share enough of both
    Given the model in app/src/Page
    When prism-code check has Lean's kernel prove Home.Page.Model.two_headlines_from_one_outlet_are_never_counted_as_two_sources, Home.Page.Model.headlines_sharing_fewer_than_three_words_are_never_one_story, Home.Page.Model.headlines_sharing_under_half_the_shorter_one_are_never_one_story, Home.Page.Model.headlines_sharing_under_a_third_of_the_longer_one_are_never_one_story and Home.Page.Model.two_outlets_sharing_enough_of_both_headlines_are_one_story
    Then the rule holds for every input the model allows

  @PAGE-08 @build
  Scenario: A story is shown whole whenever a way to its whole text exists, and as a summary only when none does
    Given the model in app/src/Page
    When prism-code check has Lean's kernel prove Home.Page.Model.a_story_whose_text_can_be_read_is_always_shown_whole_here, Home.Page.Model.inside_hologram_a_story_is_never_left_as_a_summary, Home.Page.Model.an_outlet_that_allows_its_page_to_be_framed_is_never_left_as_a_summary and Home.Page.Model.a_summary_alone_is_shown_only_when_no_way_to_the_whole_story_exists
    Then the rule holds for every input the model allows

  @PAGE-09 @build
  Scenario: Opening opens the item asked for, back closes whatever is open, and a framed bar has no field of its own
    Given the model in app/src/Page
    When prism-code check has Lean's kernel prove Home.Page.Model.back_closes_whatever_is_open, Home.Page.Model.opening_opens_the_item_asked_for, Home.Page.Model.the_fresh_desk_after_back_has_nothing_open, Home.Page.Model.the_fresh_desk_opens_the_item_asked_for, Home.Page.Model.a_framed_bar_here_has_no_field_of_its_own and Home.Page.Model.an_unframed_bar_here_keeps_its_field
    Then the rule holds for every input the model allows

  @PAGE-10 @build
  Scenario: The lead story shown always exists, and next and previous never point past the last one
    Given the model in app/src/Page
    When prism-code check has Lean's kernel prove Home.Page.Model.the_lead_story_shown_is_always_one_that_exists, Home.Page.Model.next_never_points_past_the_last_lead_story and Home.Page.Model.previous_never_points_past_the_last_lead_story
    Then the rule holds for every input the model allows

  @PAGE-11 @build
  Scenario: Columns and cards never leave the grid, the three home columns fill a wide row exactly, and headings never skip a level
    Given the model in app/src/Page
    When prism-code check has Lean's kernel prove Home.Page.Model.the_three_home_columns_fill_a_wide_row_exactly, Home.Page.Model.no_home_column_is_wider_than_the_grid, Home.Page.Model.on_a_wide_page_the_centre_is_to_a_rail_as_eight_is_to_five, Home.Page.Model.a_card_is_never_wider_than_the_grid, Home.Page.Model.lead_and_live_fill_their_rows_exactly, Home.Page.Model.every_column_has_at_least_eighty_pixels, Home.Page.Model.one_level_deeper_never_skips_a_heading_level and Home.Page.Model.the_form_is_always_one_of_five
    Then the rule holds for every input the model allows

  @PAGE-12 @build
  Scenario: The chosen tab, source and category tone always exist, and the live window never reads past its last item or draws more than twenty-four
    Given the model in app/src/Page
    When prism-code check has Lean's kernel prove Home.Page.Model.a_category_label_always_has_one_of_nine_tones, Home.Page.Model.a_chosen_source_is_always_one_of_nine, Home.Page.Model.never_more_than_twenty_four_outside_items_are_drawn, Home.Page.Model.the_window_never_reads_past_the_last_item and Home.Page.Model.the_chosen_tab_always_exists
    Then the rule holds for every input the model allows

  @PAGE-13 @build
  Scenario: The clock stays inside one day: the hour is below twenty-four and the minute below sixty
    Given the model in app/src/Page
    When prism-code check has Lean's kernel prove Home.Page.Model.the_clock_stays_inside_one_day, Home.Page.Model.a_shown_hour_is_below_twenty_four and Home.Page.Model.a_shown_minute_is_below_sixty
    Then the rule holds for every input the model allows

  @PAGE-14 @build
  Scenario: Every source, request and story link names only a granted host
    Given the model in app/src/Page
    When prism-code check has Lean's kernel prove Home.Page.Model.every_source_reads_only_a_granted_host, Home.Page.Model.every_request_reads_only_a_granted_host and Home.Page.Content.every_story_here_links_to_one_of_the_two_granted_hosts
    Then the rule holds for every input the model allows

  @PAGE-15 @open
  Scenario: The live list has one row for each item
    Given the model in app/src/Page
    When the page draws the live list from a list of items
    Then the rows are counted against the items, and the count is reported, not claimed: its proof is by induction, which prism-code 0.11.14 does not check, so the theorem is not stated in this copy of the model
