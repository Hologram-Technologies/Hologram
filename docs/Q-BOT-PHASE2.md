# Q's computer: Phase 2 of the Q bot brief

Written 2026-12-05. Executes Phase 2 of `docs/prompts/Q-BOT-PROMPT.md`, built on Phase 1 (`docs/Q-BOT-PHASE1.md`).
*Measured* means run here; *not verified* means not checked.

## 1. The result

Q has a Linux computer in the tab: Debian 13 (x86-64, Linux 6.12, systemd) on Hologram's own emulator, one per person,
shared by their agents (B5), woken by name on first use (B6). In the home (`agents.html`):

- **`machine.run`**: a command in, `{ stdout, stderr, exit_code }` out, not text read off a terminal. `exit 7` comes back
  as 7, standard error apart from standard output.
- **`machine.look`** and **`machine.input`**: the screen (an image where the machine has a display; Debian's console as
  text) and keys, text and a click.
- **The Computer tab** in the existing right panel, in the Terminal tab's form: one hold line with Take over or Hand
  back, the console with Q's commands on it marked `Q#` and what came back, one line to type. It says it is one computer
  for the person and their agents and not a wall between them (B5, threat model). It holds the person's yes, "Let Q use
  it", and taking it back.
- **Take-over**: the person's line, or a press of Take over, takes the computer; from then Q's commands and keys are
  refused by the hold word until the person hands it back.
- **Sleep and wake**: unused for two minutes (or on "Sleep now") the machine sleeps by name; it wakes on use, as it was,
  after a reload too.
- **κ pieces**: every 4 KiB piece of every machine is kept once in the browser, by its BLAKE3 label; a wake fetches only
  pieces the browser has never held.

## 2. Decisions and the kernel

- **The `tool` word (HK-27) gains a class and a field**, not a new word (brief 10: prefer a field). Effect `machine`;
  field `machine`: whether the person gave this caller their Linux machine. Rules: a machine call with no machine given
  or over a read grant is `effectBeyondGrant`; a tainted session uses the machine only on the person's fresh yes. Five
  more theorems (`toolInv014Holds` to `toolInv018Holds`, `linear_arithmetic`), five more examples.
- **`prism-code build`** in `agent/` (0.11.14): 277 of 277 theorems proved, 516 of 516 vectors; `verify` passes.
- **Planted defect** in `agent/model/brief.toml`: "A caller the person never gave the Linux machine uses it" (rule 12
  answers ok). `prism-code defects`: 10 of 10 caught; this one by `contract.theorem-unproved HK-27`, `proof.rejected`
  and 2 acceptance vectors.
- **The exec word (HK-30)** decides each `machine.run` as it decides `run_command`: the person's run mode, whether the
  command reaches the network (apt, curl, wget, pip, npm, git clone and the like), and the session's taint. A command
  in the machine is inside the machine, whatever paths it names.
- **The hold word (HK-97)**, unchanged: a third surface, `machine`, held once for the page (the computer is the
  person's, whichever project is open).
- **Taint (HK-31)**: a look at the screen taints the session (a screen may show a web page); so does a command that
  reached the network.
- **Deny by default**: the machine is given only by the person's settings on the home (`machine: true`, checked by
  `agent-grants.mjs`), read at each turn. Named agents and helpers inherit Q's, never more.
- **Words** on screen are Hologram's model's: 21 new records in `ui/app/src/AgentDesk.lex.tex` (`prism-code build` in
  `ui/`: 3 of 3 theorems, 1 of 1 vector), projected by `ui-sync.mjs`.
- **`/workspace` is Q's computer's own folder (decision B16)**: kept by its sleep, and the IDE shows it as its own
  workspace (`machine-workspace.mjs`, both ways, on its two-second timer). Each agent works in a folder of its own under
  it, Q in `/workspace` itself. A file the machine writes into a Prism project there is put to the `source` word
  (HK-71) with a new principal, `machine`, which it always answers `outside`: the file stays in the machine and the IDE
  says, in the desk's words, "Linux files stay in Q's computer; move one into the project from the IDE." A project
  changes only through Q's branch (LexLean, kept after `lexlean_check`) or the person's own hand. Two more theorems
  (`sourceInv009Holds`, `sourceInv010Holds`), a refusal row `HK-711` with its `@rejects` scenario and vector, and a
  planted defect (rule 1 answers `write`). The agent kernel then: 279 of 279 theorems, 518 of 518 vectors. B16 was
  chosen by an agent at the owner's direction ("proceed with optimal answer making sure it aligns with prism and lexlean
  spec"); the owner did not name the option. It is recorded in `docs/qortara/governance-actions/q-bot-decisions.json`
  and section 13 of the brief, not verified by the Qortara runtime.
- **One machine for the origin's pages**: the machine's worker is a module `SharedWorker` named by the published
  machine's label (`holospace-machine blake3:…`), so Q's tools and the Computer tab in the home, and the IDE's terminal
  in `space.html` (Holo Linux's app, `os=debian`), drive one Debian. A page that opens it while it runs joins it and is
  given what its console printed lately. Each command Q runs is shown on every view of the console as `Q# <command>`,
  then what came back and `(exit n)`. The person typing in any view tells every page, and the home's hold word gives
  them the machine. The IDE wakes the person's own sleep of it, as the home does. Where the browser gives no module
  shared worker (WebKit here), each page runs a machine of its own, and the IDE's is not Q's.

## 3. How it is built

| File | What |
| --- | --- |
| `shell/machine-tasks.mjs` | The task runner. The page writes `/workspace/.hs-tasks/<id>.cmd` (and `.cwd`); a bash loop in the guest runs it in a session of its own, stdout to `.out`, stderr to `.err`, the exit status to `.exit`, written last and whole; `.kill` ends the process group. The page reads and removes them. Hologram-compute's own convention (CC-53). |
| `shell/machine-worker.mjs` | Writes the runner into the shared folder at each wake and starts it in the hidden line that already sets the guest's clock, so the Debian image is not rebuilt. `sleep()` suspends by name. |
| `shell/machine-store.mjs` | The browser's pieces, by label: two files in the origin's private file system (OPFS), opened with synchronous access handles in the worker, written 1,024 pieces at a time. |
| `shell/machine-pieces.mjs` | Every piece the browser holds is taken from the store, every piece fetched is kept there; of a pack only the runs the store lacks are fetched (Range), or the whole pack when it lacks most; the hot pack overlaps the emulator's load; before a sleep, the disk blocks the store lacks are fetched in parallel. |
| `shell/agent-machine.mjs` | Q's computer: wake, run, look, input, sleep when idle, wake on use; the sleeping machine's manifest kept in the holospace's store under the person's tag. The three tools' body. |
| `shell/agent-tools.mjs`, `agent-hold.mjs`, `agent-session.mjs`, `agent-host.mjs`, `agents.mjs`, `agents-aside.mjs` | The tools offered, decided and followed by the panel. |

The emulator's checks are the label checks: it takes a piece only if its bytes are the BLAKE3 digest it asked for
(`resumeLazy`, `providePage`), so a piece read back from the store is checked as one fetched is.

## 4. Measurements

Machine: AMD Ryzen AI Max 390, 28 GB, Windows 11 Home; Chromium 141.0.7390.37, Firefox 142.0.1, WebKit 26.0
(Playwright 1.56.1). Debian served from the owner's Storj folder. One run each unless said.

MEASUREMENTS_TABLE

Against section 7.5 (provisional budgets, B7):

BUDGETS_TABLE

## 5. Not done, and why

- **`apt install` from the network (item 5, the `reach` word in `machine-net.mjs`)**: not built. Without the router
  extension the guest's `apt-get update` still answers 502. So "Q installs a package" of the brief's acceptance is not
  met; Q runs a script instead.
- **Cold wake is slower than `space.html`'s**: the runner's first start reaches parts of the guest the published warm
  pack does not hold, each fetched by a synchronous request. The fix is to record the runner's start into the warm pack
  at the next build of the image (`shell/machine/build-x64.mjs`), not done here.
- **The first sleep in a browser fetches the disk blocks it never read** (about 300 MB for Debian), because the
  emulator's named suspend reads every block its sink does not hold, and the sink cannot ask the page. The fix belongs
  in hologram-compute (a `suspendNamedTo` that asks whether the page already holds a label). Here they are fetched in
  parallel into the store before the suspend, once per browser.
- **WebKit cannot sleep**: Playwright's WebKit 26.0 on Windows has no private file system for a worker
  (`navigator.storage.getDirectory` is undefined), so it keeps no pieces. The machine stays awake there and the tab
  says why; the test holds it to that. Whether that ships is the owner's decision.
- **The desktop** (`debian-desktop`) is not wired as Q's computer, and its first minutes are not recorded into its
  packs: both need the image rebuilt and released. `machine.look` and `machine.input` are written for a display and
  tested only on the console.
- **Fetch once across machines** follows from the store being keyed by label alone, but was not measured with the
  desktop.
- **The machine's sources**: `shell/machine/sources.json` still names the IPFS gateways, which fail on the owner's
  network. The test uses the owner's Storj folder through `?kappa=`. Adding it to `sources.json` is the owner's call.
- **Licence notice (B15)**: not drafted in this phase.
