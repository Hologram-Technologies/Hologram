Feature: entry

  The Prism application in app/ of this folder: the agents' entry of gethologram.ai and holohub.io. One request is a
  served path, such as hologram/llms.txt, and the answer is that file's bytes. The site build runs the built holo
  once per file and serves exactly what it answers.

  @AE-01 @build
  Scenario: gethologram.ai and holohub.io share one entry: each llms.txt ends in the same body and each mcp.json in the same tail, and only the opening names the site
    Given the model in app/src/EntryProofs.lex.tex
    When prism-code check proves its theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved

  @AE-02 @build
  Scenario: The launch page's text is fixed by the model and holds none of twenty listed strings; it reads one value by name; the stores file holds one store
    Given the model in app/src/LaunchDoorProofs.lex.tex
    When prism-code check proves its theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And this fixes the bytes only: how a browser behaves is not proved, and the loader and its pin file stand behind the signed release
