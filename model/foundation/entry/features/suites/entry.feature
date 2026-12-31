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

  @AE-03 @build
  Scenario: gethologram.ai and holohub.io draw one mark: each front page takes its circles from the model's one list of dots, and only whether a circle carries its size's class differs
    Given the model in app/src/Sites.lex.tex and app/src/EntryProofs.lex.tex
    When prism-code check proves its theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved

  @AE-04 @open
  Scenario: The two sites' front pages are the model's answers. Each committed page is compared with its answer byte for byte. The rest of a page's text, with the scripts inside it, is carried by the model as text: nothing is proved about it
    Given the model in app/src/Sites.lex.tex
    When pages.yml asks the built holo for each page
    Then the committed page is that answer, byte for byte, or the run is refused

  @AE-05 @open
  Scenario: gethologram.ai's sitemap.xml and 404.html are the model's answers. Each build replays those two paths. The sitemap names the home page, agent.html, llms.txt and mcp.json, and no project page. None of this is a theorem: this prover does not cover equality over bytes
    Given the model in app/src/HologramEntry.lex.tex and the acceptance vectors in app/src/App.lex.tex
    When prism-code build replays the sitemap and 404 vectors
    Then each answer is the bytes the vector states
    And this is replay, not proof: how a browser or a crawler reads the files is not shown

  @AE-06 @build
  Scenario: The rule: saving the recovery kit, a save that fails, a closed page and no answer all keep the kit in the browser, whoever acts. Only the person showing the same file again lets it go: an agent never does, and a different file never does. The page's script is written by hand and is tested, not proved.
    Given the model in app/src/Kit.lex.tex and app/src/KitProofs.lex.tex
    When prism-code check proves its theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
