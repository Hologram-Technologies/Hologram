Feature: unlock

  Each device unlocks the dashboard with its own passkey, checked by the frame and decided by the rules app.

  @PSK-01 @build @rejects
  Scenario: Only this device's passkey, with the person present, unlocks
    Given the model in app/src/Accounts/
    When prism-code check has Lean's kernel prove Accounts.Unlock.only_this_devices_passkey_with_the_person_present_unlocks
    Then prism-code build replays a verified signature over a fresh challenge with the person present, answered unlock: open
    And any one of them missing is answered unlock: refuse
