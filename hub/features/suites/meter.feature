Feature: meter

  A seller that prices each request by its size: the price is exactly size times rate, for a size the seller sells.

  @MET-01 @build @rejects
  Scenario: A priced request costs exactly its size times the rate
    Given the model in app/src/Accounts/
    When prism-code check has Lean's kernel prove Accounts.Meter.a_priced_request_costs_exactly_its_size_times_the_rate
    Then prism-code build replays 1000 bytes at 2 each priced at 2000, answered meter: priced
    And 1000 bytes priced at 2001 is answered meter: not the rate

  @MET-02 @build @rejects
  Scenario: Nothing is priced past the seller's largest size
    Given the model in app/src/Accounts/
    When prism-code check has Lean's kernel prove Accounts.Meter.nothing_is_priced_past_the_largest_size
    Then prism-code build replays the largest size, answered meter: priced
    And one byte more is answered meter: past the largest size

  @MET-03 @build @rejects
  Scenario: An empty request is never priced
    Given the model in app/src/Accounts/
    When prism-code check has Lean's kernel prove Accounts.Meter.an_empty_request_is_never_priced
    Then prism-code build replays one byte, answered meter: priced
    And zero bytes is answered meter: nothing to price
