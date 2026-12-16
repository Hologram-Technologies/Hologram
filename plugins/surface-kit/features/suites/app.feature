Feature: app

  surface-kit, a Q plugin: a Prism app whose model answers its manifest and
  its tools. Hologram installs it only as a verified holo, by the person's yes,
  and calls its tools through its dispatch.

  @KIT-01 @build
  Scenario: The plugin's manifest is the model's own answer to manifest, and no tool it offers reaches the network
    Given the model in app/src/SurfaceKit/Plugin.lex.tex
    When prism-code check has Lean's kernel prove SurfaceKit.Plugin.no_tool_reaches_the_network
    Then every tool the manifest lists is read or write
    And prism-code build replays the request manifest, answered with the manifest

  @KIT-02 @build @rejects
  Scenario: A request for a tool the plugin does not offer, or without an id and a text, is answered invalid
    Given the model in app/src/SurfaceKit/Plugin.lex.tex
    When prism-code check has Lean's kernel prove SurfaceKit.Plugin.an_unknown_tool_is_refused
    Then kit.paint x y is answered invalid
    And prism-code build replays kit.card habits, answered invalid
