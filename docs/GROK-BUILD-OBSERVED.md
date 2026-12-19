# Grok Build's agent window, as observed

Looked at on the owner's machine on 2026-12-03, at the owner's invitation, by clicking through its start screen. Nothing was sent to its agent and no setting was changed. It is the reference for how the Holo Build home (`hosts/web/agents.html`) should feel. What is below is what was on screen, not what its documentation says.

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

## The left bar, item by item (second look, with the owner's screenshots)

| Item | What it does, as seen |
|---|---|
| Hide sidebar (icon) | Collapses the left bar |
| Search (icon) | A palette in the middle of the window: "Search chats, files, and actions…", tabs All, Chats, Files. Sections: Chats (each with its state dot and age); Agent (Go Back `Alt ←`, Go Forward `Alt →`, New Agent `Ctrl N`, Dictate `Ctrl Shift .`, Pin / Unpin Agent); Mode (Plan Mode, Agent Mode, Ask Mode, more below) |
| Back, Forward (icons) | Move between the chats visited, like a browser |
| New Chat | The empty chat. Hovering shows its key, `Ctrl+N` |
| Automations | A page: "Automate repetitive tasks with always-on agents…". On a free plan it is one card asking to upgrade (cloud agents on a schedule, or started from Slack, Linear and pull requests) |
| Customize | A page: a search ("Search Plugins, Skills, MCPs…"), Browse Marketplace, a picker for whose settings these are (the person, or a team), then tabs: Plugins, MCPs, Skills, Subagents, Rules, Commands, Hooks. Each tab is a list with Add and Documentation; empty, it says what the thing is in one line |
| Repositories (heading) | Groups the chats. Two icons: a filter menu, and add a folder |
| The filter menu | Grouping (by Repository, ›), Ordering ›, Show ›; then Filters: Status ›, PR ›, Environment ›, Source ›, Archived; then Mark All as Read |
| No Repo | The group for chats that belong to no repository |
| A chat row | A dot coloured by state, the title, the age |
| Getting Started | A card with a count and the next step as one button |
| The person | Picture and name; a gear for settings |

## The right panel

A toggle at the top right opens a panel that takes about two fifths of the window; the chat keeps the rest. Beside the toggle is an expand control (the panel alone, full width).

- **Empty, it offers five cards:** File, Pull Requests, Terminal, Browser, Canvas.
- **It has tabs,** with a `+` to add another. Each card opens as a tab; several of the same kind can be open (two Browser tabs in the owner's screenshot).
- **Browser tab:** back, forward, reload, an address field ("Search or enter URL"), a `…` menu; empty, a search field and Recents (two links to the product's own pages).
- Not opened here: File, Pull Requests, Terminal, Canvas.

## What Holo Build has for each, today

| Grok Build | Holo Build | State |
|---|---|---|
| Search palette over chats, files and actions | None on the home | To build |
| Back and forward between chats | None | To build |
| New Chat, `Ctrl+N` | New chat (no key on the home) | Key waits on Q6 |
| Automations | None; a browser tab cannot run while it is closed | Not planned as such: another device can run a task (capsules) |
| Customize: Plugins, MCPs, Skills, Subagents, Rules, Commands, Hooks | Customize opens the AI settings (keys, models, MCP servers, what the agent may do). Rules and commands are files of the project | Tabs to build: plan steps 2.1, 2.2 |
| Filter menu: grouping, ordering, status, archived | Projects in the order last used | To build with the chat list (1.18b) |
| Chat rows with a state dot | Chat rows with an age, no state | To build |
| Right panel: File | The editor is behind the IDE link, in its own tab | To build as a panel: a file of the project, read only, with its LexLean diagnostics |
| Right panel: Terminal | The page's terminal exists in the editor (`space.html`) | To bring into the home's panel |
| Right panel: Browser | The app's own View exists in the editor | To build: the View of the project's app, which is what `drive` (HK-80) may act on; an arbitrary site cannot be driven from a page |
| Right panel: Pull Requests | None | Plan step 2.5, waits on Q8 |
| Right panel: Canvas | None | Not planned; unknown what it holds |

One thing changed on screen while looking that I did not knowingly cause: the model's label read "Grok 4.7" with a lock at first and "Grok 4.7 Medium" with a blue dot at the end. I opened that picker once (it showed only an upgrade card) and closed it.
