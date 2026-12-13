Feature: sponsor

  The free allowance holohub funds so a first-time visitor's reply streams at
  once. The host asks two questions: may this reply be sponsored, and may this
  child key be cut from the sponsor key. A sponsored reply never reaches the
  person's wallet. Keys in tests are stand-ins.

  @SPN-01 @build @rejects
  Scenario: A reply holohub sponsors never passes the visitor's free allowance
    Given the model in app/src/Accounts/
    When prism-code check has Lean's kernel prove Accounts.Sponsor.no_sponsored_reply_passes_the_visitor_allowance
    Then prism-code build replays a first reply costing 200 of an allowance of 1000, answered sponsor: grant
    And a reply past the allowance is answered sponsor: refuse allowance

  @SPN-02 @build @rejects
  Scenario: Replies holohub sponsors never pass the day's sponsor pool
    Given the model in app/src/Accounts/
    When prism-code check has Lean's kernel prove Accounts.Sponsor.no_sponsored_reply_passes_the_daily_pool
    Then prism-code build replays a reply that would pass the day's pool, answered sponsor: refuse pool

  @SPN-03 @build @rejects
  Scenario: A visitor asking faster than the per-minute limit is not sponsored
    Given the model in app/src/Accounts/
    When prism-code check has Lean's kernel prove Accounts.Sponsor.no_sponsored_reply_passes_the_rate_limit
    Then prism-code build replays a seventh request in a minute with a limit of six, answered sponsor: refuse rate

  @SPN-04 @build @rejects
  Scenario: A visitor whose Prism ID signature did not verify is never sponsored
    Given the model in app/src/Accounts/
    When prism-code check has Lean's kernel prove Accounts.Sponsor.an_unverified_visitor_is_never_sponsored
    Then prism-code build replays a request whose visitor signature did not verify, answered sponsor: refuse unverified

  @SPN-05 @build @rejects
  Scenario: A child key cut from the sponsor key holds no more than the visitor has left, no more than the largest key, and lives no longer than the longest life; a spent allowance issues none
    Given the model in app/src/Accounts/
    When prism-code check has Lean's kernel prove Accounts.Sponsor.a_child_key_never_holds_more_than_the_visitor_has_left, Accounts.Sponsor.a_child_key_never_passes_the_largest_key, Accounts.Sponsor.a_child_key_never_outlives_the_longest_life, Accounts.Sponsor.a_spent_allowance_issues_no_key
    Then prism-code build replays a key of 800 for a visitor with 800 left, answered key: issue
    And a key of 801 is answered key: refuse

  @SPN-06 @build
  Scenario: A reply holohub sponsors is routed as sponsored, whatever the person's wallet would answer
    Given the model in app/src/Accounts/
    When prism-code check has Lean's kernel prove Accounts.Route.a_sponsored_reply_never_reaches_the_wallet
    Then a grant routes the reply as sponsored for every wallet answer
