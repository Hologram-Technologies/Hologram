# Kernel words

How the runtime kernel's rule-table words (HK-17 `blocking`, HK-18 `builtin`, HK-20 `resolve`, HK-41 `format`, HK-21 `tree`, HK-22
`install`) are written. HK-19 `semver` is written by hand.

A word starts as a rule table, `shell/test/specs/<word>.json` (schema `holospace/kernel-spec/1`): its fields and their
values, its outcomes, its rules in order (the first that matches answers), the answer when none does, and the
guarantees it must keep (`properties`: "always" or "never"). The same file is the reference the shell's tests read
again by hand, sharing no code with the kernel.

- `kgen.py <spec> <out-dir>` renders the word's model (`Holospace<Word>.lex.tex`: request parsing, one definition per
  rule, the judge, the answer) and its proofs (`Holospace<Word>Proofs.lex.tex`: each guarantee a theorem, proved by
  Lean's kernel with `linear_arithmetic`).
- `add_word.py <repo> <word> <after-module> "<statement>"` puts a rendered word into the runtime kernel: its import and
  route in `HolospaceRuntime.lex.tex`, its acceptance vectors, its modules in `lexlean.toml`, its row in
  `model/ids.toml` and its scenario in `features/suites/holospace.feature`.
- `cover_word.py <repo> <word>` keeps a word's acceptance vectors to a covering set: one request per rule that answers
  it first, every example, four malformed requests. A list of vectors nests one level per vector and LexLean reads at
  most 1,024 levels, so the kernel cannot carry every combination of every word. The theorems cover every request,
  and the shell's tests (`test/kernels.test.mjs`, `test/tree.test.mjs` and the like) hold the built kernel to the spec
  on every combination.
- `check.py` holds `kgen.py` to what it wrote: every rendered word, rendered again from its spec, must be the module
  in `runtime/app/src` byte for byte. Run it before trusting a change to `kgen.py`.

Then, in `runtime/`: `npx prism-code@0.11.9 build` (it re-locks the project, LexLean judging the lock, regenerates
`CONFORMANCE.md`, proves every theorem and replays every vector), `npx prism-code@0.11.9 verify`, and plant a defect
in one rule to see `check` refuse it by name. Pin the built holo in `shell/kernels/kernel.json`.

## Words written by hand in the agent kernel

Two words of the agent kernel are not rule tables: `hold` (HK-97, who holds the input of a terminal or the app's View)
and `budget` (HK-98, the day's stored budget and the cap on helpers). Their guarantee is about a sequence of acts, not
one request, so each is a small state machine proved as an invariant: one theorem that it holds in the initial state,
and one per action that the action keeps it (LexLean 1.2's form; every proof is `linear_arithmetic`).

- The source is the module itself: `agent/app/src/HolospaceHold.lex.tex` and `HolospaceBudget.lex.tex`, with their
  proofs beside them. `kgen.py` never renders them and `check.py` does not hold them.
- `shell/test/specs/hold.json` and `budget.json` (schema `holospace/kernel-machine/1`) list the module, its theorems,
  its registered refusals and its acceptance vectors. `agent_kernel.py` reads them (`HAND`) for the router, the
  vectors, `model/ids.toml` and the scenarios, exactly as it reads a rule table's.
- Every refusal is a row of its own in `model/ids.toml` with `failure` (the exact answer) and `negative`, a scenario
  tagged `@rejects`, and a vector answered with exactly that text. `agent_kernel.py` refuses to write a word whose
  registered refusal no vector answers.
- `shell/test/q-desk-kernel.test.mjs` holds each to a reference written again by hand, over every request of `hold`,
  600 requests of `budget` and the boundaries, and over sequences: every trace of six acts for `hold`, 40 traces of
  30 acts for `budget`.
- Each has a planted defect in `agent/model/brief.toml`; `npx prism-code@0.11.14 defects` in `agent/` catches it.

`roster` (HK-96) is a rule table like the others; `roster_spec.py` writes it, and its refusals are registered from the
same file.

These scripts decide nothing about a request: the kernel does. They are trusted only for reproducing, byte for byte,
the modules Lean's kernel then proves.

## The Electron app grant: seven words, one list of reasons

An Electron app running in a tab (`shell/electron/`) is held to its `hologram` grant by seven narrow rule-table words, HK-984 to HK-990:

| Word | What it decides |
|---|---|
| `appwindow` | windows |
| `appdialog` | dialogs |
| `appfile` | the person's files |
| `appfetch` | fetches |
| `appexternal` | links out |
| `appipc` | ipc channels |
| `appapi` | the features a browser cannot give |

`app_specs.py` writes their specs. It first checks every guarantee on every request of its word. It then checks that the host's dispatch (`shell/test/specs/app-dispatch.json`) followed by the seven words equals the one wide table on all 7,680 requests.

They began as one wide word, but its proofs did not finish within 20 minutes. `linear_arithmetic` splits every branch left in the goal, so its work grows with the product of the field sizes. The seven words proved in 6.5 minutes together with the rest of the runtime kernel.

A judge proved by `linear_arithmetic` holds at most twelve rules at LexLean 0.4.3: with thirteen or more, `repeat' split` leaves the nested `if` whole and `omega` refuses every guarantee, though `prism-code check` passes them (found on `appapi`, 2026-12-07, and reproduced in Lean 4.32.2: twelve rules prove, thirteen do not). So `appapi` keeps a rule for each of Electron's eight features and answers Tauri's seven by its default, which is the same answer; each of the fifteen still has its own guarantee.

Their answers come from one closed list, `HolospaceAppReasons.lex.tex`, written by hand. A spec that names it under `reasons` has `kgen.py` code each answer as that list does. `kgen.py` also proves, for each answer, a theorem (`<word>Agrees<Reason>Holds`) that the answer is the list's own code, so a word and the list cannot drift apart. `add_word.py` registers those theorems with the word's ID.

Planted defect, 2026-12-06: `appfile`'s first rule, "when path is escape then pathEscapesRoot", was made to answer `allow` in the rendered model, with the proofs untouched. `npx prism-code@0.11.14 check` in `runtime/` refused it with exit 1, 113 of 114 proved. It named `appfileInv003Holds` ("never when path is escape then allow") as `proof.rejected`, and HK-986 as `contract.theorem-unproved`. Restored, all 114 are proved, and `build` and `verify` replay 965 of 965 vectors.

The LexLean review of 2026-12-06 led to the following, as ruled by the coordinator:

- **Labels are the host's.** Each word's statement says which label the host gives it, and that the label is computed by `shell/electron/decide.mjs` in JavaScript, unproved. For files, that means `normalisePath` with the grant's roots and the person's picks.
- **Every request is carried.** Each word's spec asks for `"vectors": "all"` (read by `cover_word.py`), so the kernel carries every request of each word's finite domain as an acceptance vector, malformed ones too. `verify` therefore replays dispatch, decoding, judging and encoding on the whole domain.
- **One encoder.** Every word answers through `HolospaceAppReasons::appReasonEncode`, so the wire names are written once.
- **What the minimal grant reaches.** It is listed under each ID as the theorems whose conditions lie within the minimal facts.
- **Exact axioms.** The agreement theorems declare `axioms: []`, which is what Lean's kernel observes for them. prism-code 0.11.14 accepts fewer axioms than declared ("proved, on fewer axioms than declared"), but SPEC 0.4.3's policy is exact.

## The fleet kernel: machines and clusters

`fleet/` (made by `npx prism-code@latest init`, trimmed as `voice/` is) holds six rule-table words, HK-991 to HK-996: `profile` (a machine's bounds), `outbound` (where a guest may connect), `quota` (whether one more machine fits), `pull` (where a container image comes from), `workload` (what a container may ask of its node) and `share` (who may hold a workload's recipe or snapshot). `fleet_specs.py` writes their specs after checking every guarantee on every request, and `fleet_kernel.py` assembles the kernel; `check.py --kernel fleet` holds the rendered modules.

`profile` and `outbound` are specified in `docs/LINUX-DESKTOP-EXPLORATION.md`. `outbound` is that document's `egress`: the agent kernel's HK-23 already holds the word `egress`, and the shell routes on one flat list of words.

The labels are the host's: `shell/fleet.mjs` computes each from numbers, addresses and image references, in JavaScript, unproved; `shell/test/fleet.test.mjs` holds them to a reference written again by hand.

Planted defects, 2026-12-07: six, in `fleet/model/brief.toml`. `npx prism-code@0.11.14 defects` in `fleet/` caught all six, each by `contract.theorem-unproved`, `proof.rejected` and at least one acceptance vector.
