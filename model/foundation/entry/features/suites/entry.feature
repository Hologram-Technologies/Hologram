Feature: entry

  The Prism application in app/ of this folder: the agents' entry of gethologram.ai and holohub.io. One request is a
  served path, such as hologram/llms.txt, and the answer is that file's bytes. The site build runs the built holo
  once per file and serves exactly what it answers.

  @AE-01 @build
  Scenario: gethologram.ai and holohub.io share one entry: each llms.txt ends in the same body and each mcp.json in the same tail, and only the opening names the site
    Given the model in app/src/EntryProofs.lex.tex
    When prism-code check proves its theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved

  @AE-02 @open
  Scenario: The launch page and the stores file are the model's answers, the page's text is fixed by the model's fourteen lines and by nothing else, and each build replays two new vectors: the stores path answers its 32 bytes, and the request `scan hologram/telegram.html`, which is not a path the entry lists, answers `none`: the model's own search of the page for twenty listed strings. The page itself has no vector and is not replayed. None of this is a theorem: this prover does not cover equality over bytes
    Given the model in app/src/LaunchDoor.lex.tex and the acceptance vectors in app/src/App.lex.tex
    When prism-code build replays the two new vectors
    Then each answer is the bytes the vector states
    And this is replay, not proof: how a browser behaves is not shown, and the loader and its pin file stand behind the signed release
