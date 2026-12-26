Feature: skills

  Q operates the wallet with skills written in LexLean: Read reads, Write acts on the person's yes, Own acts alone within the person's policy, and only the person ever loosens it.

  @QAG-01 @build @rejects
  Scenario: Q switched off, or at Read, never changes or spends anything in the wallet
    Given the model in app/src/Skills/
    When prism-code check has Lean's kernel prove Skills.Wallet.q_switched_off_never_acts
    Then prism-code build replays one of balance at Read, answered q: done
    And a payment at Read is answered q: above your level for Q

  @QAG-02 @build @rejects
  Scenario: Q never acts on the wallet without the device's Prism ID
    Given the model in app/src/Skills/
    When prism-code check has Lean's kernel prove Skills.Wallet.q_never_acts_without_prism_id
    Then prism-code build replays a payment at Own with Prism ID, answered q: done
    And without it, answered q: sign in with Prism ID

  @QAG-03 @build @rejects
  Scenario: No payment Q makes passes the person's policy: its per-payment, daily and per-seller limits, its allowed sellers, or a policy that is off
    Given the model in app/src/Skills/
    When prism-code check has Lean's kernel prove Skills.Wallet.no_q_spend_passes_the_persons_policy
    Then prism-code build replays a payment at Own within the policy, answered q: done
    And past the daily limit, past the per-payment limit, or to a seller the policy does not allow, answered q: refused by your policy, even with the person's yes

  @QAG-04 @build
  Scenario: Q never skips the person's ask: a payment the policy would ask about waits for the person's yes, even at Own
    Given the model in app/src/Skills/
    When prism-code check has Lean's kernel prove Skills.Wallet.q_never_skips_the_persons_ask
    Then prism-code build replays a payment above the ask threshold with the person's yes, answered q: done
    And without it, at Own, answered q: ask the person

  @QAG-05 @build
  Scenario: Words from untrusted content never change or spend anything in the wallet without the person's yes
    Given the model in app/src/Skills/
    When prism-code check has Lean's kernel prove Skills.Wallet.untrusted_words_never_move_the_wallet_unasked
    Then prism-code build replays a session closed at Own, answered q: done
    And a card top-up from untrusted words, answered q: ask the person

  @QAG-06 @build @rejects
  Scenario: Q never loosens the person's limits, allows a seller or adds a way to spend, at any level or with any yes; only the person does, on their dashboard
    Given the model in app/src/Skills/
    When prism-code check has Lean's kernel prove Skills.Wallet.q_never_loosens_the_persons_limits
    Then prism-code build replays a session closed at Own, answered q: done
    And loosening a limit with the person's yes is answered q: only you can, on your dashboard

  @QAG-07 @build @rejects
  Scenario: A skill the wallet does not list never acts
    Given the model in app/src/Skills/
    When prism-code check has Lean's kernel prove Skills.Wallet.an_unknown_skill_never_acts
    Then prism-code build replays skill 1, balance, answered q: done
    And skill 0 and skill 22 are answered q: not a wallet skill

  @QAG-08 @build
  Scenario: Q never makes a wallet or shows or exports a seed, at any level or with any yes; only the person does, on their dashboard
    Given the model in app/src/Skills/
    When prism-code check has Lean's kernel prove Skills.Wallet.q_never_makes_a_wallet_or_shows_a_seed
    Then prism-code build replays an address viewed at Read, answered q: done
    And making a wallet or exporting a seed, at Own with the person's yes, is answered q: only you can, on your dashboard

  @QAG-09 @build
  Scenario: A send is never answered done unless the rule is told the person said yes, even at Own. That the yes is fresh, and given for this amount and this receiver, is not in the rule: the host must establish it, and no page offers a send yet.
    Given the model in app/src/Skills/
    When prism-code check has Lean's kernel prove Skills.Wallet.a_send_never_goes_without_the_persons_yes
    Then prism-code build replays a send at Own with the person's yes, answered q: done
    And without it, at Own, answered q: ask the person
