# Grok Build's agent window, as observed

Looked at on the owner's machine on 2026-12-03, at the owner's invitation, by clicking through its start screen. Nothing was sent to its agent and no setting was changed. It is the reference for how the Holo Build home (`shell/agents.html`) should feel. What is below is what was on screen, not what its documentation says.

## The window

Two columns. A sidebar about 280 px wide, and the chat in the rest.

**Sidebar, top to bottom**

- A row of small icons: hide the sidebar, search, back, forward.
- Three rows: New Chat (the one that is lit when a new chat is open), Automations, Customize.
- A heading, Repositories, with two icons at its right: filter, and add a folder.
- Under it, groups: "No Repo" first, then each chat as one line with a coloured dot for its state, its title cut with an ellipsis, and its age at the right ("2d").
- At the bottom: a small Getting Started card with a count ("2/3") and one button, then the person's picture and name with a gear at the right.

**Top right of the chat column:** `IDE ↗`, a `…` menu, and a toggle for a right-hand panel.

## A new chat

No headline. The composer sits a little above the middle of the column, about 660 px wide, and everything else is empty.

- **Above the composer, left:** two quiet text pickers, `Start from scratch ⌄` and `This PC ⌄` (with a small laptop icon).
- **The composer:** one rounded box. Placeholder: "Plan, Build, / for skills, @ for context".
  - Bottom left: a round `+`.
  - Bottom right: the model's name with a lock when more models need a paid plan, a microphone, and a round white button with a waveform (voice mode). No send button is shown while the box is empty.
- **Under the composer, left:** one chip, `Plan New Idea ⇧Tab`.
- **Bottom of the column:** one quiet promotion line (import conversations from another tool).

## The pickers and menus

Each is a popover anchored under what was pressed, not a native select.

- **Start from scratch:** a search field ("Search repos, cloud environments…"), then "Recents" (Start from scratch, ticked), then "Workspaces" (This PC ›, Remote ›), then "Use Existing… ›". A `›` opens a second level.
- **This PC:** a heading "Run on", then This PC (ticked) and Remote Machine ›.
- **`+`:** opens a wide panel under the composer with a search field ("Search skills, context, chats…"), then the modes, each with an icon in its own colour and one line of what it does: Plan (generate an implementation plan), Debug (pinpoint the root cause of an issue), Multitask (orchestrate multiple subagents in parallel), Ask (answer questions without making edits). Then Attach, and MCP ›.
- **A mode, once chosen,** is a small coloured chip inside the composer beside the `+`, with an × to remove it, and the placeholder changes to suit it ("Coordinate tasks" for Multitask). With no chip the composer is in its default mode, which has no name on screen.
- **The model's name:** on a free plan, a small card saying more models need a paid plan, with one button.

## What differs in the Holo Build home today

| Grok Build | Holo Build home | To do |
|---|---|---|
| No headline over an empty chat | "What do you want to build?" | The owner's choice; the headline was asked for earlier |
| Pickers are popovers with search and a second level | Native selects | Plan step 1.18b |
| Modes live behind `+`, shown as a removable chip; the default mode is unnamed | A mode button ("Agent ⌄") always shown | Move modes behind `+`, chip when not the default |
| `+` also holds Attach and MCP, with one search over skills, context and chats | `@`, a globe and an image button, each its own icon | Fold into the `+` panel |
| One chip under the composer for the most likely next mode (`Plan New Idea ⇧Tab`) | None | Add |
| Microphone and a voice-mode button at the right of the composer | The microphone is in pull request #62 | With #62 |
| Sidebar: search, back and forward, Automations, a filter, chat rows with a state dot and an age, the person's row with a gear | New chat, Customize, Projects | Plan step 1.18b |
| A right-hand panel toggle | None | Not planned |
| "Run on": This PC, Remote Machine | "This tab" only | Waits on the device picker (the capsules exist) |

Not seen, so not described: a chat in progress, the review of changes, Customize's pages, Automations, and the IDE window beyond its start screen (Open project, Clone repo, Connect via SSH, Connect GitHub).
