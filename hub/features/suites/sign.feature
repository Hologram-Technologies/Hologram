Feature: sign

  The device's one Prism ID key signs only listed actions, only for holohub's own pages, and only after the person's yes.

  @SIG-01 @build
  Scenario: Nothing is signed with the device key without the person's yes, given now or as their own standing grant
    Given the model in app/src/Accounts/
    When prism-code check has Lean's kernel prove Accounts.Sign.nothing_is_signed_without_the_persons_yes
    Then prism-code build replays terms.set with the person's yes, answered sign: do
    And without it, answered sign: ask the person

  @SIG-02 @build @rejects
  Scenario: Nothing is signed for a page that is not holohub
    Given the model in app/src/Accounts/
    When prism-code check has Lean's kernel prove Accounts.Sign.nothing_is_signed_for_a_page_that_is_not_holohub
    Then prism-code build replays q.grant.person from holohub, answered sign: do
    And from another page is answered sign: not a holohub page

  @SIG-03 @build @rejects
  Scenario: An action not on the list is never signed
    Given the model in app/src/Accounts/
    When prism-code check has Lean's kernel prove Accounts.Sign.an_action_not_listed_is_never_signed
    Then prism-code build replays each of the four listed actions, answered sign: do
    And an unlisted action is answered sign: not an action this key signs

  @SIG-04 @build
  Scenario: A standing grant signs only Q's own vault changes, never terms or a new grant
    Given the model in app/src/Accounts/
    When prism-code check has Lean's kernel prove Accounts.Sign.a_standing_grant_signs_only_qs_own_changes
    Then prism-code build replays q.change under the person's grant, answered sign: do
    And terms.set under the grant alone is answered sign: ask the person

  @SIG-05 @build
  Scenario: A device is linked or removed only on the person's own yes, never under Q's grant
    Given the model in app/src/Accounts/
    When prism-code check has Lean's kernel prove Accounts.Sign.a_device_is_linked_or_removed_only_on_the_persons_own_yes
    Then prism-code build replays device.link and device.remove with the person's yes, answered sign: do
    And under Q's grant alone, answered sign: ask the person

  @SIG-06 @build @rejects
  Scenario: A session step is signed unasked only while the passkey unlock holds
    Given the model in app/src/Accounts/
    When prism-code check has Lean's kernel prove Accounts.Sign.a_session_step_is_signed_unasked_only_while_the_passkey_unlock_holds
    Then prism-code build replays a session step from holohub while unlocked, answered sign: do
    And the same step while locked is answered sign: ask the person, and an unlock never signs terms, Q's changes or a device link
