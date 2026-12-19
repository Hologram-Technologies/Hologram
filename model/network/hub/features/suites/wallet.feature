Feature: wallet

  What the wallet itself holds before money moves, on top of the payment rules: the asker's cap, the funds,
  the daily limit counting money held in sessions, the person's yes when asked for, and when idle sessions close.

  @WAL-01 @build @rejects
  Scenario: Money never moves above the cap the asking page or agent set
    Given the model in app/src/Accounts/
    When prism-code check has Lean's kernel prove Accounts.Wallet.money_never_moves_above_the_askers_cap
    Then prism-code build replays 0.01 under a cap of 0.01, answered wallet: pay
    And 0.01 under a cap of 0.009999 is answered wallet: price above the asker's cap

  @WAL-02 @build @rejects
  Scenario: Money never moves without the funds to pay it
    Given the model in app/src/Accounts/
    When prism-code check has Lean's kernel prove Accounts.Wallet.money_never_moves_without_the_funds
    Then prism-code build replays 0.105 with 0.105 in the wallet, answered wallet: pay
    And 0.105 with 0.104999 is answered wallet: add funds first

  @WAL-03 @build @rejects
  Scenario: Money held in open sessions counts against the daily limit
    Given the model in app/src/Accounts/
    When prism-code check has Lean's kernel prove Accounts.Wallet.money_held_in_sessions_counts_against_the_daily_limit
    Then prism-code build replays 4.00 spent, 0.90 held and 0.10 to pay under a 5.00 limit, answered wallet: pay
    And 0.91 held there is answered wallet: past the daily limit

  @WAL-04 @build
  Scenario: When the asker or its rules want the person's yes, it is never skipped
    Given the model in app/src/Accounts/
    When prism-code check has Lean's kernel prove Accounts.Wallet.an_asked_for_yes_is_never_skipped
    Then prism-code build replays a payment Q asks to confirm, answered wallet: ask the person

  @WAL-05 @build
  Scenario: A session used in the last half hour stays open
    Given the model in app/src/Accounts/
    When prism-code check has Lean's kernel prove Accounts.Wallet.a_session_used_in_the_last_half_hour_stays_open
    Then prism-code build replays a session used 1799 seconds ago, answered session: keep
    And one used 1800 seconds ago is answered session: close
