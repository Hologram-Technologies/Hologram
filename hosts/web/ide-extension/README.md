# Q (a VS Code web extension for Prism IDE; package `holospace-agent`)

The holospace's AI inside Prism IDE, with Cursor's interaction design (owner decision D12: a Holospace-owned
extension; its own dark look): the Agent panel, Tab, Edit Selection, and the review of an agent's change in the editor.
It draws and decides nothing. Every action goes to the holospace and is decided there by the agent kernel (LexLean,
proved by Lean's kernel): the model, egress and secret words for each model call, the tool word for each tool, the
hunk word (HK-60) for each Keep and Undo, the ghost word (HK-61) for each Tab suggestion.

| Surface | Keys (Windows / macOS) | What decides |
|---|---|---|
| Agent panel: modes Agent, Plan, Debug, Ask; model; @ context; / Prism commands; past chats; tool cards; Restore checkpoint; Keep all / Undo all | Ctrl+I / Cmd+I open, Shift+Tab mode, Ctrl+/ model, Enter send, Esc stop | model, tool (Ask and Plan only read), apply |
| Model picker: Auto, then every model granted in the holospace's AI settings (Claude by Anthropic, Featherless's open models, OpenAI, Gemini), offered again each time the panel shows; the one picked is the one called for that request, Ask or Agent, with its own key in the secret worker | Ctrl+/ / Cmd+/ in the panel, or its model menu | model (a name with no grant is refused before anything is sent) |
| @ context: files, lines of a file, folders, a symbol (where it is defined), Terminal (the holospace's last output), Problems, Git changes (the agent's branch) | @ in the composer | context, one item at a time |
| Add selection to a new chat (Cursor's Ctrl+L); with no selection the key toggles the panel | Ctrl+L / Cmd+L | context |
| Add selection to the open chat (Cursor's Ctrl+Shift+L); with no selection the key starts a new agent | Ctrl+Shift+L / Cmd+Shift+L | context |
| Cancel generation; next mode | Ctrl+Shift+Backspace / Cmd+Shift+Backspace; Ctrl+. / Cmd+. | nothing: the panel is told |
| AI settings: shown in the holospace's own page, where keys are typed; never in the IDE | Ctrl+Shift+J / Cmd+Shift+J | nothing crosses the channel (`ai.settings`) |
| Edit selection | Ctrl+K / Cmd+K with a selection | model, apply; lands on the branch for review |
| Review: a diff per file, Keep / Undo on every hunk, Keep File / Undo File, file counter | Ctrl+Shift+Y / Cmd+Y keep, Ctrl+N / Cmd+N undo, Ctrl+Enter keep file, Ctrl+Shift+Backspace undo file, Alt+Up/Down files | hunk (only the person; a file that moved is a conflict) |
| Tab ghost text; "Holo Tab" in the status bar to snooze | Tab accept, Esc dismiss | model, context, ghost (never for a moved document or cursor) |
| LexLean as you type: a `.lex.tex` module is read by the pinned LexLean a moment after the last keystroke, saved or not; what it refuses is in Problems and underlined, with what the code means; "LexLean" in the status bar says it reads, has problems, or is not here | none | nothing here: the holospace runs LexLean over the person's own files (`ai.check`); no model is called. LexLean's word is not a proof, and the status bar says so |
| Surface preview: a surface module (an interface as LexLean data, `hosts/web/surface.mjs`) drawn beside the editor, as Markdown's preview is, again at every keystroke, saved or not; half-typed text keeps the last good drawing; when Q changes a surface the preview opens beside and follows Q's branch as each patch lands, marked as not yet kept; a click on an element selects its record, ready for Add to Chat | Ctrl+K V / Cmd+K V, or the editor title's preview button | nothing here: the source rule decides Q's writes (`surface.patch` on its branch); the preview reads the branch (`ai.read`) |
| Tab's next edit: after an edit, where the same change goes next, marked "Tab to jump" | Tab jumps, Tab again accepts, Esc dismisses | model, context (the file, as the editor has it), ghost; a suggestion whose text is not in the file is dropped |

## What Prism IDE must give it (the loading contract)

1. Load this folder as a built-in web extension, by the BLAKE3 label of each file (as the IDE loads its own files),
   and show its view container in the secondary side bar (Cursor's place for the agent).
2. Register one command, `holospace.call(call, args)`, that sends `call` and `args` over `holospace-ide/1` to the
   holospace and resolves with its answer (or rejects with its typed error). The calls are `ai.chat`, `ai.run`,
   `ai.edit`, `ai.complete`, `ai.next`, `ai.ghost`, `ai.review`, `ai.hunk`, `ai.file`, `ai.read`, `ai.checkpoint`,
   `ai.checkpoints`, `ai.restore`, `ai.promote`, `ai.diff`, `ai.transcript`, `ai.check`, `ai.voice`, `ai.models` (`hosts/web/ide-bridge.mjs`).
3. Offer `holospace.call` to this extension only. The holospace answers the IDE as the person (its keys and clicks);
   an extension that could call it would act as the person, and the hunk word cannot tell them apart.
4. Forward progress: when the holospace sends `{ event: "ai", value }` on the channel, run this extension's command
   `holospace.event` with `value` (it carries `stream`, the request's id, and `kind`: `text`, `tool`, `calls`, or
   `voice` on stream 0, the voice loop's state and what it heard, docs/SPEECH-TO-SPEECH.md). The
   panel draws tool cards as they run and text as it arrives, once a frame.

Until Prism IDE does 1 to 3 (4 for streaming), the extension runs but says the agent is not here. Nothing in it reaches a key: the
channel carries none (keys are given in the shell's own AI settings, `agent-panel.mjs`).

## Known limits

- The extension's files come from PrismPM's pins, not from the holospace: the connect message does not name them yet.
- The extension host keeps only an error's name and message, so Prism IDE sends the holospace's code (such as
  `hunk.refused`) as the error's name.
- A command link in another extension's trusted markdown (`command:holospace.keepFile`) would run as the person when
  clicked, since a click passes through no extension host. Closing it needs Prism IDE to filter command links by the
  extension they came from.

## Tested

`test/ide-extension.test.mjs` (Node, a stand-in VS Code API wired to a real agent session over `ide-bridge.mjs`) and
`test/ide-panel.browser.test.mjs` (the panel in Chromium, Firefox and WebKit, under its own policy), and
`test/surface-preview.browser.test.mjs` (the surface preview's page in the three engines, under the policy extension.js gives it). Screenshots of the
panel: `docs/cursor-parity-screens/`.
