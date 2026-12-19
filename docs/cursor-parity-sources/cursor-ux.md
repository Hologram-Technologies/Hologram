# Cursor / Grok Build: interaction design reference

Research date 2026-12-01. Read-only. Every fact carries a source URL.

Confidence tags: [DOC] is official docs or changelog. [FORUM] is a Cursor forum post (user report or staff reply). [3P] is a third-party page. [UNVERIFIED] is my recollection from older Cursor versions, not confirmed in a fetched source this session.

Source caveats. All cursor.com/docs URLs now 308-redirect to docs.grok.com/build/agents-window/... The new docs are thin on UI detail: no screenshots described, few exact labels. The Wayback Machine could not be reached, so older docs.cursor.com pages (which redirect to cursor.com/docs) could not be read. Visual design (colors, radii, type scale) is not documented anywhere I could reach.

Product shape today. Two windows: the Editor Window (classic VS Code fork, "Open IDE"/"Open Editor Window") and the Agents Window (agent-first workspace, "Open Agents Window", since 3.0, Apr 2 2026). Both coexist. [DOC] https://docs.grok.com/build/agents-window/agent/agents-window, https://cursor.com/changelog/3-0, [FORUM] https://forum.cursor.com/t/when-using-agents-window-should-approve-undo-diffs-be-visible-and-actionable-in-the-files-tab-and-other-questions/160526

---

## 1. Agent / chat panel

### Placement
- In the Editor Window the Agent is a "sidepane" toggled by Cmd/Ctrl+I (also Cmd+L, Cmd+K). [DOC] https://docs.grok.com/build/agents-window/agent/overview, https://docs.grok.com/build/agents-window/reference/keyboard-shortcuts
- Cmd/Ctrl+E toggles "Agent layout" (agent-centric layout vs editor layout). [DOC] keyboard-shortcuts page above. Historically Cmd+E opened the Background Agent control panel (1.0). [DOC] https://cursor.com/changelog/1-0
- 2.0 introduced an agent layout with "a sidebar for your agents and plans". [DOC] https://cursor.com/changelog/2-0
- Agents Window: left sidebar lists repos and chats, one collapsible section per folder, a "Home" section for chats with no project, a filter menu with "Include Archived"; archive is soft delete. Sections are grouped by git remote (`org/repo`) or folder name. [FORUM] thread 160526 above, https://forum.cursor.com/t/agents-window-no-longer-splits-changes-by-repository-in-multi-repo-workspaces/166770
- Agents Window right/side panel hosts tabs for terminal, browser, source control (Changes), Files, and Canvases. [DOC] https://cursor.com/changelog/page/10 (Canvases entry), [FORUM] thread 160526
- Tiled layout (3.1): split into panes, drag agents into tiles, expand a pane, layout persists. [DOC] https://cursor.com/changelog/3-1
- Agent Tabs (3.0): several chats side-by-side or in a grid. [DOC] https://cursor.com/changelog/3-0
- Pinned chats at top of agent sidebar (2.2). [DOC] https://cursor.com/changelog/2-2
- Mapping to VS Code: Editor Window sidepane = a webview in the secondary side bar; Agents Window sidebar = a tree view/webview in the primary side bar. The secondary-side-bar placement is my inference, not documented.

### Header / tabs / history
- New chat Cmd+N or Cmd+R; new chat tab Cmd+T; previous/next chat Cmd+[ / Cmd+]; close chat Cmd+W. [DOC] keyboard-shortcuts page.
- Side chats: `/side` or `/btw`, or the plus button at the top of the chat panel; own transcript; can be @-mentioned from the main thread. [DOC] https://docs.grok.com/build/agents-window/agent/overview
- Conversation search Cmd+K in Agents Window (command palette); find in conversation Cmd+F. [DOC] same page.
- "Scroll to bottom" button appears when panel content overflows. [DOC] https://cursor.com/changelog/3-0
- Fork a chat from an earlier message to shorten it. [DOC] https://docs.grok.com/build/agents-window/help/ai-features/agent

### Mode selector
- Modes: Agent (edits), Ask (read-only), Plan (edits only after plan approval), Debug (runtime evidence, adds logs). [DOC] https://docs.grok.com/build/agents-window/help/ai-features/agent, https://cursor.com/changelog/2-2
- Switch: Shift+Tab cycles from the input; mode picker dropdown in the panel; "Mode Menu" Cmd+. ; each mode starts a fresh context window. [DOC] same + keyboard-shortcuts page.
- Plan Mode may be suggested automatically when the prompt looks complex. [DOC] https://docs.grok.com/build/agents-window/agent/plan-mode
- Custom modes: removed in 2.1, reintroduced as skills-run-as-mode; a skill entry has "Use as Mode" or Alt+Enter; mode badge styled by `icon` and `color` frontmatter. [DOC] https://cursor.com/changelog/2-1, https://docs.grok.com/build/agents-window/agent/prompting

### Model picker
- Dropdown "at the top of the chat input"; Cmd+/ cycles models; Cmd+Opt+/ model toggle. [DOC] https://docs.grok.com/build/agents-window/agent/prompting, keyboard-shortcuts page.
- Older layout (my recollection): mode and model pickers sat at the bottom-left of the input box as small text dropdowns. [UNVERIFIED]

### Input box
- Multi-line composer. Enter = queue message while agent runs (default send when idle); Cmd+Enter = force send now; Escape unfocuses. [DOC] keyboard-shortcuts page, model/foundation/agent/overview.
- `@` opens mention menu: Files & Folders (type `/` after a folder to drill in), `@Terminals`, `@Chats` (past chats), `@Commit (Diff of Working State)`, `@Branch (Diff with Main)`, `@Browser`. [DOC] https://docs.grok.com/build/agents-window/agent/prompting
- Removed in 2.0: @Definitions, @Web, @Link, @Recent Changes, @Linter Errors. [DOC] https://cursor.com/changelog/2-0
- Files and folders render inline as pills inside the input (2.0). [DOC] https://cursor.com/changelog/2-0
- `/` opens the model/foundation/skill/command menu; Enter attaches the skill to one message (it "fades" as the conversation moves on). [DOC] prompting page.
- `#` and `+` menus: not documented anywhere I found. [UNVERIFIED]
- Images: drag-and-drop or paste (Cmd+V). Cmd+V of copied code adds it as reference context; Cmd+Shift+V pastes as plain text. Cmd+Shift+L adds editor selection as context; Cmd+L adds selection to a new chat. [DOC] prompting + keyboard-shortcuts pages.
- Context ring next to the input shows window fullness; click opens a breakdown tray (System prompt, Tools, Rules, Skills, MCP, Subagents, Summarized conversation, Conversation); hover highlights a category. [DOC] prompting page.
- Mic icon for dictation (Cmd+Shift+Space; Ctrl+M hold in Agents Window with waveform, timer, cancel/confirm). Waveform button "Start voice chat" beside Send, shown only when idle and input empty. [DOC] prompting page, https://cursor.com/changelog/3-1, https://cursor.com/changelog (Nov 6 2026 entry)
- Prompt autocomplete: suggestions from recent changes, Tab to accept (1.7). [DOC] https://cursor.com/changelog/1-7
- Send/Stop: a Stop button halts the agent; Cmd+Shift+Backspace cancels generation. [DOC] https://docs.grok.com/build/agents-window/help/ai-features/agent, keyboard-shortcuts page. Send and Stop occupy the same slot (recollection). [UNVERIFIED]

### Queued messages
- Queued messages appear in order below the active task; drag to reorder; "Send now" or Enter twice steers the active run; Tab queues a steering message for after the turn. [DOC] https://docs.grok.com/build/agents-window/agent/overview, https://cursor.com/changelog/1-2

### Message rendering
- Tool calls in chat are collapsible (1.0). Markdown tables and Mermaid render inline. [DOC] https://cursor.com/changelog/1-0
- Thinking blocks expand/collapse, including while streaming. [DOC] https://cursor.com/changelog/3-0
- Compact mode hides tool icons, collapses diffs by default, auto-hides input when idle. [3P summary of changelog via search; not opened directly]
- Exact tool-card labels ("Read file", "Edited", "Ran command", "Thought for Ns"): not found in any fetched source. Forum posts name tools Shell, Read, StrReplace. [UNVERIFIED]
- To-dos: structured list with dependencies, appears in chat, updates live, items checked off automatically; selected to-dos can be sent to new agents. Users report the list renders inline and request a floating pane. [DOC] https://cursor.com/changelog/1-2, https://cursor.com/changelog/2-2, [FORUM] https://forum.cursor.com/t/render-todo-progress-widget-as-a-floating-side-pane-instead-of-inline/163630
- Plans: editable plan document, clarifying-question UI, Cmd+F searches plan, Mermaid in plans, saved to disk ("Save to workspace" moves it), click to build. Plan tabs behave like file tabs (3.1). [DOC] plan-mode page, https://cursor.com/changelog/2-1, https://cursor.com/changelog/2-2, https://cursor.com/changelog/3-1
- Code blocks: Copy is present. The Apply button on chat code blocks (play-style button top-right) was intentionally removed from Ask mode per staff. [FORUM] https://forum.cursor.com/t/no-more-apply-in-ask-mode/148263
- Generated images shown inline. [DOC] model/foundation/agent/overview.

### Checkpoints
- Checkpoints appear in the chat timeline; clicking one previews files at that point. "Restore Checkpoint" on previous requests (bottom-right of a hovered message); restoring reverts files only, keeps messages. [DOC] https://docs.grok.com/build/agents-window/agent/overview, https://docs.grok.com/build/agents-window/help/ai-features/agent

---

## 2. Diff review

### Editor Window (per-change)
- Agent writes to disk immediately; review is an overlay. "Keep" does not apply, it clears the overlay. [FORUM staff] https://forum.cursor.com/t/keep-file-undo-file-prompt-keeps-appearing-on-manually-edited-files/152661
- Inline red/green diff in the editor plus red/green gutter markers. [FORUM] same thread; thread 160526.
- Per change: Keep / Undo. Per file: "Keep File" / "Undo File" with a file counter ("1 of 8 Files" reported). Global: "Keep All" / "Undo All", hidden when only one file changed; also "Review Next File". [FORUM staff] https://forum.cursor.com/t/per-change-keep-undo-buttons-missing-after-agent-edits-only-undo-all-available/158983, https://forum.cursor.com/t/cursor-undo-all-and-keep-all-buttons-disappeared/152781, https://forum.cursor.com/t/persistent-keep-all-changes-review-next-file-bar-in-the-editor-cannot-be-dismissed-it-returns-after-accepting-new-agent-diffs-3-29-15/177925
- Placement setting "Settings > Layout > Review Control Location": floating bar at the bottom next to the code ("like before") or "Island at the top right" near breadcrumbs. [FORUM staff] https://forum.cursor.com/t/agent-multi-file-review-controls-appear-in-the-editor-tab-breadcrumb-area-i-want-the-bottom-undo-keep-style-back-or-a-setting-to-choose/155718
- Pending changes stay in review across follow-up turns. [FORUM staff, via search summary]
- Accept/reject buttons on a hunk show keycap labels Cmd+Y (accept) and Cmd+N (reject). [FORUM] https://forum.cursor.com/t/command-n-command-y-buttons/148729
- Accept all Cmd+Enter; reject all Cmd+Shift+Backspace. [DOC] keyboard-shortcuts page. Cmd+Backspace (without Shift) is not in the current table. [UNVERIFIED]
- Users report accept/reject shortcuts apply top-to-bottom and the viewport does not scroll to the next hunk. [FORUM] https://forum.cursor.com/t/what-is-the-keyboard-shortcut-for-navigating-the-changes-applied/14641
- Toggle: Settings > Agents > Inline Diffs (off = auto-keep, no review UI); Inline Diff Mode: Unified option. [FORUM staff]

### Review pane / Agents Window
- Review pane lists changed files; clicking jumps to that file's diff; "commit & push" button in pane; "Find Issues" runs AI review that flags issues line by line in the sidepanel. [DOC] https://cursor.com/changelog/2-1, https://docs.grok.com/build/agents-window/learn/reviewing-testing
- Agents Window: Review button opens file-level diffs with stage / unstage / revert in a dedicated diff tab; Changes tab shows a file tree; per-change Keep/Undo not available there; "Diff View" toggle. Jump from diff to the exact file line (3.1). [FORUM staff] thread 160526, [DOC] https://cursor.com/changelog/3-1
- `/agent-review` or Source Control tab runs Agent Review (Quick / Deep). [DOC] https://docs.grok.com/build/agents-window/agent/agent-review

---

## 3. Inline edit (Cmd+K), retired

- Retired: "Cmd/Ctrl+K used to open inline edit, which has been replaced by this workflow"; Cmd+K now sends the selection to Agent. [DOC] https://docs.grok.com/build/agents-window/help/ai-features/agent
- Terminal notice: "Cmd+K Has Been Retired. Select code and press Cmd+L to add it to Agent." Staff confirmed removal around Oct 26 2026. I could not confirm the version number 3.28. [FORUM] https://forum.cursor.com/t/cmd-k-has-been-retired-from-terminal/176251
- As it was: a "Prompt Bar" opened in the editor at the selection; @ symbols supported; no selection = generate at cursor, selection = edit in place; Enter on a follow-up regenerates; Opt/Alt+Enter = quick question, then "do it" to apply. [3P mirror of old docs] https://cursor-docs.apifox.cn/%E6%A6%82%E8%BF%B0-6358301m0
- Introduced as an in-editor "sticky" UI in 0.2.39. [DOC] https://cursor.com/changelog/0-2-39 (via search snippet)
- Result shown as inline red/green diff with accept/reject (Cmd+Y / Cmd+N style). Cmd+Shift+Enter edit full file and Cmd+L send to chat. [UNVERIFIED]
- Terminal Cmd+K: prompt bar at the bottom of the terminal; generates a command; Cmd+Enter runs it, Escape accepts without running. [DOC via search snippet] https://docs.cursor.com/cmdk/terminal-cmdk (now redirects; not readable)

---

## 4. Tab

- Grey ghost text ahead of the cursor; multi-line edits, imports, coordinated edits. [DOC] https://docs.grok.com/build/agents-window/help/ai-features/tab
- Tab accepts; Tab again jumps to the predicted next edit; Esc rejects; typing dismisses; Cmd+Right accepts word by word. [DOC] same.
- Cross-file: "a portal window appears at the bottom of the editor". [DOC] same.
- In-file jump indicator labelled "TAB to jump here" (users asked to remove it). Exact visual not documented. [FORUM] https://forum.cursor.com/t/please-remove-tab-to-jump-here/95764
- Edits to existing code shown as a side diff popup to the right of the line (red removed / green added). [UNVERIFIED]
- Status bar item "Tab" bottom-right: Snooze, Disable globally, Disable for specific extensions. Keybinding id label "Accept Cursor Tab Suggestions". [DOC] tab page.

---

## 5. Terminal approvals and feedback

- Run modes in Settings > Agents > Approvals & Execution: Auto-review (default; allowlist, then sandbox, then LLM classifier), Allowlist, Run Everything. Before 3.5: Run in Sandbox, Ask Every Time, Run Everything. [DOC] https://docs.grok.com/build/agents-window/agent/security/run-modes, https://docs.grok.com/build/agents-window/help/ai-features/terminal
- Approval card: shows command (or full path plus reason for out-of-workspace reads); buttons reported as Skip / Run / Add to allowlist, sometimes "Run once" / "Allowlist" / "Skip"; out-of-workspace read card has "Allow". [DOC] run-modes page (Allow only), [FORUM] https://forum.cursor.com/t/granular-approval-options-for-terminal-commands-and-mcp-tool-calls/163631, https://forum.cursor.com/t/no-option-for-allow-on-terminal-commands/151839
- System notifications carry approve/reject actions for terminal and MCP requests. [DOC] https://cursor.com/changelog/2-2
- Blocked commands can be retried with approval; sandbox failures can be rerun outside sandbox. [DOC] run-modes page.
- Inline terminal output is shown in chat (Powerlevel10k themes can garble it; `CURSOR_AGENT` env var). [DOC] https://docs.grok.com/build/agents-window/agent/tools/terminal
- How lint errors feed back: @Linter Errors was removed in 2.0; no current doc describes automatic lint feedback. [DOC] https://cursor.com/changelog/2-0; rest [UNVERIFIED]
- Merge conflicts: "Resolve in Chat" button. [DOC] https://cursor.com/changelog/1-2

---

## 6. Settings for models and keys

- Separate "Grok Build Settings" (Cmd+Shift+J), distinct from VS Code settings (Cmd+,). [DOC] keyboard-shortcuts page.
- Models section: one text field per provider (OpenAI, Anthropic, Google, Azure, AWS Bedrock), paste key, click Save; models then appear in the picker; bad key = requests fail. [DOC] https://docs.grok.com/build/agents-window/help/models-and-usage/api-keys
- Older UI: "+ Add model" with model ID, "Override OpenAI Base URL" toggle (global), Verify button. [3P] https://ngrok.com/docs/ai-gateway/agents/cursor, [FORUM] https://forum.cursor.com/t/no-verify-button-when-setting-custom-openai-api-key-in-settings-models/140843
- Settings were redesigned Apr 2026 with personal and team sections split. [DOC] https://cursor.com/changelog/page/10

---

## 7. Visual style

- Built-in themes include "Cursor Dark", plus "Default Dark Modern" and "Default Light Modern"; "Auto Detect Color Scheme" follows OS. [DOC] https://docs.grok.com/build/agents-window/help/customization/themes.md
- Fonts: VS Code font settings; nothing Cursor-specific documented. [DOC] same.
- Accent color, corner radius, type scale, density, iconography, animation: not documented in any source I reached. [UNVERIFIED]
- Recollection only: neutral near-black greys, low-contrast borders, small (about 12-13px) UI text, rounded corners on cards and input, monochrome line icons, minimal motion (shimmer on in-progress tool labels). Verify against screenshots before relying on it. [UNVERIFIED]
- Recommendation: use VS Code theme tokens (`--vscode-*`) and codicons so the extension inherits the user's theme; that is also what Cursor does for its editor surfaces.

---

## 8. Keyboard shortcuts (current docs)

Source unless noted: https://docs.grok.com/build/agents-window/reference/keyboard-shortcuts

| Action | Mac | Win/Linux |
|---|---|---|
| Toggle sidepanel (Agent) | Cmd+I (also Cmd+L, Cmd+K) | Ctrl+I |
| Add selection to new chat | Cmd+L / Cmd+K | Ctrl+L / Ctrl+K |
| Add selection to current chat | Cmd+Shift+L | Ctrl+Shift+L |
| Toggle Agent layout | Cmd+E | Ctrl+E |
| Mode menu | Cmd+. | Ctrl+. |
| Rotate modes | Shift+Tab | Shift+Tab |
| Cycle models | Cmd+/ | Ctrl+/ |
| Model toggle | Cmd+Opt+/ | Ctrl+Alt+/ |
| Product settings | Cmd+Shift+J | Ctrl+Shift+J |
| Voice dictation | Cmd+Shift+Space | Ctrl+Shift+Space |
| Queue / send | Enter | Enter |
| Force send | Cmd+Enter | Ctrl+Enter |
| Cancel generation | Cmd+Shift+Backspace | Ctrl+Shift+Backspace |
| Accept all changes | Cmd+Enter | Ctrl+Enter |
| Reject all changes | Cmd+Shift+Backspace | Ctrl+Shift+Backspace |
| Accept / reject hunk | Cmd+Y / Cmd+N (button keycaps, [FORUM] 148729) | Ctrl+Y / Ctrl+N [UNVERIFIED on Windows] |
| Paste as context / as text | Cmd+V / Cmd+Shift+V | Ctrl+V / Ctrl+Shift+V |
| Cycle to next message | Tab | Tab |
| New chat / new tab | Cmd+N or Cmd+R / Cmd+T | Ctrl+N or Ctrl+R / Ctrl+T |
| Prev / next chat | Cmd+[ / Cmd+] | Ctrl+[ / Ctrl+] |
| Close chat | Cmd+W | Ctrl+W |
| Find in conversation | Cmd+F | Ctrl+F |
| Tab accept / word | Tab / Cmd+Right | Tab / Ctrl+Right |
| Tab reject | Esc | Esc |
| Design Mode (Agents Window) | Cmd+Shift+D | n/a in source |
| Hold-to-talk (Agents Window) | Ctrl+M | Ctrl+M |
| Inline edit (retired) | Cmd+K; Opt+Enter quick question | Ctrl+K; Alt+Enter |
| Terminal Cmd+K (retired) | Cmd+K; Cmd+Enter run; Esc accept | Ctrl+K |

Note the overloads: Cmd+Enter means force-send in the input and accept-all in a diff; Cmd+Shift+Backspace means cancel and reject-all. Focus decides.

---

## Not verified (open questions)

- Exact tool-card labels and icons, thinking indicator copy, empty-state copy.
- `#` and `+` input menus.
- Side-diff popup styling for Tab edits.
- Any color, radius, spacing or animation values.
- The precise version that retired inline edit (user says 3.28; forum dates it to about Oct 26 2026).
- Older docs.cursor.com pages (review, checkpoints, planning, terminal Cmd+K) now redirect and the Wayback Machine was unreachable.


---

## 9. Recorded from the installed app (2026-12-03)

Seen on the owner's own installed copy (it calls itself Grok Build), on Windows, on a free plan, with no project open. Looked at and clicked only: nothing was typed, so no prompt was sent, no project opened and no command palette shown. [APP] marks a fact read off the screen that day. No screenshot is kept in this repository: each shows the account it was taken on.

Not seen, because each needs a project or typed input: tool cards, the approval card, the review controls on a changed file, the `@` and `/` menus, a running agent, the queue, the context ring, Tab's ghost text.

### Start view, with nothing open
- A mark and the name, a plan line with an upgrade link, and four cards in two rows: Open project, Clone repo, Connect via SSH, Connect GitHub (the last filled white, with an arrow for a link that leaves the app). With the agent panel open and the view narrower, three cards in one row. [APP]
- Title bar: menu (File, Edit, Selection, View, Go, Run, Terminal, Help); a sidebar toggle; back and forward; a search field in the middle showing the app's name; then an Upgrade link, a plus, a panel toggle, the agents toggle and a gear. [APP]
- Status bar, left: remote indicator, errors and warnings. Right: a Tab item, "Tab Stats: 0/0 (0%)", "Agent Stats: 0/0 (0%)", "No commit scored", a bell. [APP]

### The agent panel
- It opens on the right as a tab of an editor group, titled "New Agent" with a close cross. The header's right end has a plus (new agent tab), a clock (history), a "..." menu and a panel toggle. The title bar's toggle is labelled "Toggle Agents (Ctrl+Alt+J)". [APP]
- In a new agent the composer is at the top of the panel, not docked to its foot: a rounded box with the placeholder "Plan, Build, / for skills, @ for context". Along its foot: a mode pill at the left (an infinity sign, "Agent", a chevron), the model beside it, and at the right a paperclip and a filled round microphone button. No send button is shown while the box is empty. Where the box sits once a thread exists was not seen. [APP]
- Mode menu, in this order: Agent (shown with "Ctrl+I", ticked), Plan, Debug, Multitask, Ask. Each has its own icon. "Multitask" is not on any docs page read. [APP]
- Model: on a free plan the pill shows one model with a lock, and opening it shows an upgrade card. Its tooltip: "Switch Model (Ctrl+/) · Cycle Effort (Ctrl+Alt+/)". [APP]
- History (the clock): a "Search Agents..." field, "No matching agents", and an "Archived" row that expands. [APP]
- The "..." menu: Open Browser; Export Transcript, Copy Request ID, Give Feedback; Agent Settings; Show Opened Editors; Close All (Ctrl+M W), Close Saved (Ctrl+M U); Enable Preview Editors (ticked); Lock Group; Configure Editors; Configure Icon Visibility. The second half is the workbench's own editor-group menu: the agent is an editor tab. [APP]

### Settings ("Grok Build Settings", a tab in the editor area; the gear, or Ctrl+Shift+J)
- Left column: the account, a search field ("Search settings Ctrl+F"), then General, VS Code Settings (a link out); Plan & Usage, Agents, Cloud Agents, Models, Voice, Source Control; Customize (a link out), Browser & Network, Code Intelligence, Beta; Docs (a link out). A banner says plugins, MCPs, skills and rules have moved to Customize. [APP]
- General: Account, an upgrade row; Preferences (Editor Settings, Keyboard Shortcuts, Import Settings from VS Code, Reset "Don't Ask Again" Dialogs); Layout (Window Layout: switch between Agent and Editor default layouts). The rest of General was not scrolled. [APP]
- Agents, by group:
  - Conversation: Text Size; Submit with Ctrl + Enter (off: Enter submits); Default Model; New Messages (what a message sent while the agent works does: "Steer" by default); Manually Sent Messages from Queue ("Steer"); Code Block Word Wrap; Agent Autocomplete (on); Auto-Approve Mode Transitions (off: it asks first, and goes ahead if unanswered in 15 seconds).
  - Third-Party Imports: Include Third-Party Plugins, Skills, and Other Configs (on).
  - Context and Tools: Web Search Tool (on); Auto-Accept Web Search (off); Web Fetch Tool (on); Wait for MCP Authentication (on).
  - Execution and Approvals: Run Mode ("Auto-Review" by default: a classifier decides each action, allowlists still respected); Read Access ("System"); File-Deletion Protection (off); External-File Protection (on); Allowlist Options (Shell, MCP, Fetch and Read allowlists).
  - Applying Changes: Inline Diffs (on); Jump to Next Diff on Accept (on; it names Ctrl+Y as the accept key); Auto Format on Agent Finish (off).
  - Terminal and Editing: Legacy Terminal Tool (off); Toolbar on Selection (on: an Add to Chat button when code is selected); Themed Diff Backgrounds (on); Terminal Hint (off). The rest was not scrolled. [APP]
- Models: "Choose which models appear in the model picker"; Task Models (Explore Subagent Model); Projects (Coordinator effort); then a searchable list of models, each with a switch. [APP]
- Source Control: Pull Requests (Review Provider, PR Link Destination, Manage Origin Settings); Agent Review (Start Agent Review on Commit, off; Include Submodules; Include Untracked Files; Default Approach, "Quick"); Attribution (Commit Attribution, on). [APP]
- Code Intelligence: Tab (the Tab switch, on; Partial Accepts, off, "Accept the next word of a suggestion via Ctrl+RightArrow"; Suggestions While Commenting, on; Whitespace-Only Suggestions, off; Imports, off; Ignored Files, glob patterns); Codebase (Ignore Files in .cursorignore, with an Edit button; Index Repositories for Instant Grep, on, "All data is stored locally"). [APP]
- Browser & Network: Browser Automation ("Browser Tab"); Browser Protection (off); Open Local Links in the app's browser (on); Network (HTTP Compatibility Mode, Required Domains, Network Diagnostics). [APP]

### Where Holo Build differs from what was seen (to decide or to fix)

| Seen in the app | Holo Build today | What to do |
|---|---|---|
| New agent: the composer at the top of the panel | docked to the panel's foot, and a browser test holds it there "as Cursor lays it out" | see where the box sits once a thread exists (needs a prompt typed), then match both states |
| Placeholder "Plan, Build, / for skills, @ for context" | "Plan, @ for context, / for commands" | own words are right (D17); the order of the hints can follow |
| Modes: Agent, Plan, Debug, Multitask, Ask | Agent, Plan, Debug, Ask | Multitask is parallel agents, which Holo Build has as a tool and not as a mode: an owner's call |
| The agent is an editor tab titled "New Agent", with plus, history and "..." | a view in the secondary side bar, with past chats listed in it | chat tabs (plan step 1.14) should be this: a tab per agent, a plus, a history popup with search and Archived |
| Toggle Agents is Ctrl+Alt+J; Ctrl+I is shown against Agent mode | Ctrl+I toggles the panel | bind both; the docs' table says Ctrl+I, the app's own tooltip says Ctrl+Alt+J |
| Model pill tooltip: Switch Model (Ctrl+/), Cycle Effort (Ctrl+Alt+/) | Ctrl+/ in the panel; no effort | effort is a provider setting Holo Build does not carry |
| Settings: General, Plan & Usage, Agents, Cloud Agents, Models, Voice, Source Control, Customize, Browser & Network, Code Intelligence, Beta | Models, Agents, Customize, Publishing (pull request #50) | #50 has Agents after Models; the app has Agents first. Reorder. Plan & Usage, Cloud Agents and Voice have nothing here |
| Run Mode default "Auto-Review", by a classifier | "ask" by default; no classifier, by design | keep: a proved word decides. Say so beside the control |
| New Messages default "Steer" | Enter sends; no queue | plan step 1.11, after the `steer` word |
| Jump to Next Diff on Accept; accept is Ctrl+Y | Keep is Ctrl+Shift+Y on Windows (the browser keeps Ctrl+Y for redo), Cmd+Y on a Mac | Q6 |
| Tab: Partial Accepts off by default (Ctrl+RightArrow); Ignored Files by glob | not built | map rows 13 and 15 |
| Start view: Open project, Clone repo, Connect via SSH, Connect GitHub | Open folder, New app, Terminal, Ask the agent | keep: New app is the point of Holo Build, and SSH is not a browser's to offer |
| Status bar: Tab, Tab Stats, Agent Stats, a commit score | Holo Tab, and now LexLean (#42) | stats are the vendor's telemetry (none here, D16); the LexLean verdict takes that place |


---

## 10. The Agents Window, recorded from the installed app (2026-12-03)

The app has two windows. Section 9 is the editor. This is the other one, which the owner showed as what they see and asked to have matched: an agent-first window, with a link at its top right ("IDE", with an arrow) that brings the editor forward. Looked at and clicked only; nothing was typed and no question in a chat was answered. [APP] as in section 9. No screenshot is kept.

### Home ("New Chat")
- Menu: File, Edit, View, Help. No Selection, Go, Run or Terminal menus: this window is not an editor. [APP]
- Left sidebar, top: a sidebar toggle and a search; back and forward. Then three rows: New Chat (Ctrl+N on hover), Automations, Customize. [APP]
- Then "Repositories", with a filter and a new-folder button, and under it the places chats belong to: "No Repo" (a house icon) holding chats that belong to no project. Each chat is a row with a state dot, its title and its age ("1d"); on hover, a pin and an archive button. [APP]
- Sidebar foot: a "Getting Started" card with a count and one next step; then the person's name, an update button and a gear. [APP]
- Centre, in the middle of the window: two small pickers on one line, then the composer, then one suggestion chip.
  - Picker 1, "Start from scratch": a search ("Search repos, cloud environments..."), Recents (Start from scratch, ticked), Workspaces (This PC, Remote, each opening further), and "Use Existing...". [APP]
  - Picker 2, "This PC": "Run on": This PC (ticked), Remote Machine. [APP]
  - Composer: placeholder "Plan, Build, / for skills, @ for context"; at its foot a round plus at the left, and at the right the model (locked on a free plan), a microphone, and a round voice button. No mode pill here: the mode is chosen from the plus. [APP]
  - The plus opens a list with a search ("Search skills, context, chats..."): Plan (Generate an implementation plan), Debug (Pinpoint the root cause of an issue), Multitask (Orchestrate multiple subagents in parallel), Ask (Answer questions without making edits); then Attach, and MCP (opening further). Each mode has its own coloured icon. [APP]
  - Chip under the composer: "Plan New Idea" with Shift+Tab beside it. [APP]
- Foot of the centre: an offer to import conversations from another agent tool. [APP]
- Top right: "IDE" with an arrow, a "..." menu, a panel toggle. The IDE link brought the editor window forward; with no project it showed the editor's start view. [APP]

### A chat
- The chat's title sits at the top left as a tab, with an icon for where it runs. [APP]
- The person's message is a bubble at the right. The agent's reply is plain text at the left, under a dim line "Thought 8s". Work it did shows as dim one-line summaries that expand: "Explored 3 searches", "Asking questions". Under a reply: thumbs up, thumbs down, copy, fork, and its age. [APP]
- A question from the agent is a card above the composer, titled "Questions", with a minimise button: the question, lettered choices (A, B, C; one marked "(Recommended)", the last "Other..."), a pager ("1 of 2"), and Skip and Next. While it is up, the composer's placeholder reads "Add more optional details...". [APP]
- In a chat the composer is at the foot, with the run-on picker under it. [APP]
- Right column, "On Home": Files, Terminal, Browser, Canvas, Side Chat. Clicking Files opened a right-hand pane with tabs (Files, and a plus that added a Browser tab), an expand button and a panel toggle. Files: a search ("Files, Folders..."), Browse Files, New File, Recents. Browser: back, forward, reload, an address field, Recents. [APP]
- The chat's "..." menu: Split Down (Ctrl+Shift+D), Split Right (Ctrl+D); Pin, Rename, Mark as Unread; Fork, Move to; Copy; Archive (Ctrl+Shift+E). [APP]

### Automations and Customize
- Automations: on a free plan, an upgrade card (always-on cloud agents; run on a schedule or from chat tools and pull requests). [APP]
- Customize: a search ("Search Plugins, Skills, MCPs..."), "Browse Marketplace", a scope picker (the person), and tabs: Plugins, MCPs, Skills, Subagents, Rules, Commands, Hooks. Empty Plugins says what a plugin bundles and offers Add and Documentation. [APP]

### What this is in Holospace

| The Agents Window | In Holospace | State |
|---|---|---|
| The window itself: sidebar of chats by project, composer in the middle, IDE link at the top right | the shell's own page (`space.html`) is the home, and Holo Build, the editor, is what "IDE" opens. The agent's session already lives in the shell's page; only its drawing lives in the editor's extension today | not built: decision D12 put the agent's interface in the editor's extension, so this needs the owner's word (Q22) |
| "Start from scratch" | a new Prism app: `prism-code init`'s template, byte for byte, then the agent edits its LexLean model. This is where "start with one sentence" and the Prism SDK meet | init in the tab is built; the picker is not |
| "Use Existing..." | Open folder: a project already in this browser, or a folder the person opens. In a project whose files are code the agent only reads (Q1) | opening is built |
| "Run on: This PC / Remote Machine" | this tab, or one of the person's other devices (a signed capsule, HK-34) | both built; the picker is not |
| Repositories and their chats | projects (holospaces) and each one's agent sessions, which are already kept by label | sessions are kept; no list across projects |
| Modes from the plus: Plan, Debug, Multitask, Ask | the same four modes as effect classes, with Multitask as parallel agents on branches of their own | modes and parallel agents are built; Multitask is not a mode yet |
| The Questions card | what an agent needs the person to decide: a guarantee's wording, a register row to accept (Q19b), a run to approve. Lettered choices, one recommended, Skip and Next | approvals are built as a card; questions are not |
| "Thought", "Explored 3 searches" | tool calls as collapsed one-line summaries | built as tool cards; the summaries' wording differs |
| Files, Terminal, Browser, Canvas, Side Chat | the workspace's files, the holospace's terminal, the app's own View, a Prism app's page, a side session | files, terminal and View exist in the page; the tabbed pane and side chat do not |
| Customize: Plugins, MCPs, Skills, Subagents, Rules, Commands, Hooks | plan step 2.1 and 2.2 (the `extend` word); MCP servers are in the AI settings today | MCP servers built; the rest Phase 2 |
| Automations | out of scope: a closed tab does nothing | by decision |
