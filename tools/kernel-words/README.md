# Kernel words

How the runtime kernel's rule-table words (HK-17 `blocking`, HK-18 `builtin`, HK-20 `resolve`, HK-41 `format`, HK-21 `tree`, HK-22
`install`) are written. HK-19 `semver` is written by hand.

A word starts as a rule table, `hosts/web/test/specs/<word>.json` (schema `holospace/kernel-spec/1`): its fields and their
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
  in `model/compute/runtime/app/src` byte for byte. Run it before trusting a change to `kgen.py`.

Then, in `runtime/`: `npx prism-code@0.11.9 build` (it re-locks the project, LexLean judging the lock, regenerates
`CONFORMANCE.md`, proves every theorem and replays every vector), `npx prism-code@0.11.9 verify`, and plant a defect
in one rule to see `check` refuse it by name. Pin the built holo in `hosts/web/kernels/kernel.json`.

## Words written by hand in the agent kernel

Four words of the agent kernel are not rule tables. `standing` (HK-1062) compares two labels, and `terms` (HK-1071) reads which
of six skills for the person's terms some words ask for; each is written by hand in its own module, with its theorems
listed in its spec. `terms` has no reference test yet. The other two are `hold` (HK-97, who holds the input of a terminal or the app's View)
and `budget` (HK-98, the day's stored budget and the cap on helpers). Their guarantee is about a sequence of acts, not
one request, so each of these two is a small state machine proved as an invariant: one theorem that it holds in the initial state,
and one per action that the action keeps it (LexLean 1.2's form; every proof is `linear_arithmetic`).

- The source is the module itself: `model/foundation/agent/app/src/HolospaceHold.lex.tex` and `HolospaceBudget.lex.tex`, with their
  proofs beside them. `kgen.py` never renders them and `check.py` does not hold them.
- `hosts/web/test/specs/hold.json` and `budget.json` (schema `holospace/kernel-machine/1`) list the module, its theorems,
  its registered refusals and its acceptance vectors. `agent_kernel.py` reads them (`HAND`) for the router, the
  vectors, `model/ids.toml` and the scenarios, exactly as it reads a rule table's.
- Every refusal is a row of its own in `model/ids.toml` with `failure` (the exact answer) and `negative`, a scenario
  tagged `@rejects`, and a vector answered with exactly that text. `agent_kernel.py` refuses to write a word whose
  registered refusal no vector answers.
- `hosts/web/test/q-desk-kernel.test.mjs` holds each to a reference written again by hand, over every request of `hold`,
  600 requests of `budget` and the boundaries, and over sequences: every trace of six acts for `hold`, 40 traces of
  30 acts for `budget`.
- Each has a planted defect in `model/foundation/agent/model/brief.toml`; `npx prism-code@0.11.14 defects` in `agent/` catches it.

`roster` (HK-96) is a rule table like the others; `roster_spec.py` writes it, and its refusals are registered from the
same file.

## The names kernel: a name from the internet, bound to bytes

`names/` is an on-demand kernel of three words, HK-1001 to HK-1009 (`names_specs.py` writes the tables,
`names_kernel.py` assembles the kernel):

- `bind` (HK-1001, a rule table): whether a name may be bound to bytes, and as what. Its refusals are registered one
  by one: `mismatch`, `host`, `form`, `absent`, `integrity` (HK-1002 to HK-1006). The shell names them `name.<answer>`.
- `kind` (HK-1007, a rule table): what kind of name a text is, from the facts read off its bytes.
- `name` (HK-1008, hand-written: `model/network/names/app/src/HolospaceName.lex.tex`): reads a pasted text's bytes into those facts,
  asks `kind`, and answers the kind with the name's parts cut out. Its theorems are stated over `nameJudge`, not over
  bytes: LexLean 0.4.3 cannot put `prim equal` over Bytes to Lean's kernel. `hosts/web/test/names.test.mjs` holds it to a
  reference written again by hand.
- Six planted defects in `model/network/names/model/brief.toml`; `npx prism-code@0.11.14 defects` in `names/` catches them.

These scripts decide nothing about a request: the kernel does. They are trusted only for reproducing, byte for byte,
the modules Lean's kernel then proves.

## The Electron app grant: seven words, one list of reasons

An Electron app running in a tab (`hosts/web/electron/`) is held to its `hologram` grant by seven narrow rule-table words, HK-984 to HK-990:

| Word | What it decides |
|---|---|
| `appwindow` | windows |
| `appdialog` | dialogs |
| `appfile` | the person's files |
| `appfetch` | fetches |
| `appexternal` | links out |
| `appipc` | ipc channels |
| `appapi` | the features a browser cannot give |

`app_specs.py` writes their specs. It first checks every guarantee on every request of its word. It then checks that the host's dispatch (`hosts/web/test/specs/app-dispatch.json`) followed by the seven words equals the one wide table on all 7,680 requests.

They began as one wide word, but its proofs did not finish within 20 minutes. `linear_arithmetic` splits every branch left in the goal, so its work grows with the product of the field sizes. The seven words proved in 6.5 minutes together with the rest of the runtime kernel.

A judge proved by `linear_arithmetic` holds at most twelve rules at LexLean 0.4.3: with thirteen or more, `repeat' split` leaves the nested `if` whole and `omega` refuses every guarantee, though `prism-code check` passes them (found on `appapi`, 2026-12-07, and reproduced in Lean 4.32.2: twelve rules prove, thirteen do not). So `appapi` keeps a rule for each of Electron's eight features and answers Tauri's seven by its default, which is the same answer; each of the fifteen still has its own guarantee.

Their answers come from one closed list, `HolospaceAppReasons.lex.tex`, written by hand. A spec that names it under `reasons` has `kgen.py` code each answer as that list does. `kgen.py` also proves, for each answer, a theorem (`<word>Agrees<Reason>Holds`) that the answer is the list's own code, so a word and the list cannot drift apart. `add_word.py` registers those theorems with the word's ID.

Planted defect, 2026-12-06: `appfile`'s first rule, "when path is escape then pathEscapesRoot", was made to answer `allow` in the rendered model, with the proofs untouched. `npx prism-code@0.11.14 check` in `runtime/` refused it with exit 1, 113 of 114 proved. It named `appfileInv003Holds` ("never when path is escape then allow") as `proof.rejected`, and HK-986 as `contract.theorem-unproved`. Restored, all 114 are proved, and `build` and `verify` replay 965 of 965 vectors.

The LexLean review of 2026-12-06 led to the following, as ruled by the coordinator:

- **Labels are the host's.** Each word's statement says which label the host gives it, and that the label is computed by `hosts/web/electron/decide.mjs` in JavaScript, unproved. For files, that means `normalisePath` with the grant's roots and the person's picks.
- **Every request is carried.** Each word's spec asks for `"vectors": "all"` (read by `cover_word.py`), so the kernel carries every request of each word's finite domain as an acceptance vector, malformed ones too. `verify` therefore replays dispatch, decoding, judging and encoding on the whole domain.
- **One encoder.** Every word answers through `HolospaceAppReasons::appReasonEncode`, so the wire names are written once.
- **What the minimal grant reaches.** It is listed under each ID as the theorems whose conditions lie within the minimal facts.
- **Exact axioms.** The agreement theorems declare `axioms: []`, which is what Lean's kernel observes for them. prism-code 0.11.14 accepts fewer axioms than declared ("proved, on fewer axioms than declared"), but SPEC 0.4.3's policy is exact.

## The fleet kernel: machines and clusters

`fleet/` (made by `npx prism-code@latest init`, trimmed as `voice/` is) holds eleven rule-table words, HK-991 to HK-1000 and HK-1041 (`attach`, whether a volume is given to a machine; the fleet kernel holds HK-1041 to HK-1049 for its next words): `profile` (a machine's bounds), `outbound` (where a guest may connect), `quota` (whether one more machine fits), `pull` (where a container image comes from), `workload` (what a container may ask of its node), `share` (who may hold a workload's recipe or snapshot) `join` (whether a machine becomes a node of a cluster) and `scale` (whether a pool of nodes grows or shrinks by one). `fleet_specs.py` writes their specs after checking every guarantee on every request, and `fleet_kernel.py` assembles the kernel; `check.py --kernel fleet` holds the rendered modules.

`profile` and `outbound` are specified in `docs/LINUX-DESKTOP-EXPLORATION.md`. `outbound` is that document's `egress`: the agent kernel's HK-23 already holds the word `egress`, and the shell routes on one flat list of words.

The labels are the host's: `hosts/web/fleet.mjs` computes each from numbers, addresses and image references, in JavaScript, unproved; `hosts/web/test/fleet.test.mjs` holds them to a reference written again by hand.

Planted defects, 2026-12-07: six, in `model/network/fleet/model/brief.toml`. `npx prism-code@0.11.14 defects` in `fleet/` caught all six, each by `contract.theorem-unproved`, `proof.rejected` and at least one acceptance vector.

Two more words were added for the unified design (`docs/OBJECT-INTERNET.md`). `same` (HK-1010) is the five-answer
check of arXiv 2610.24916, Algorithm 1: whether bytes are the data a published structural address names. `ready`
(HK-1021) is the Object Internet's DataFacts triad: whether a binding is authentic, current and authorized now. Both
are rule tables in `names_specs.py`, rendered by `kgen.py` and proved by Lean's kernel like `bind` and `kind`. The
structural address itself is computed by `hosts/web/structure.mjs`; the words are told what it found.

`say` (HK-1022) is the text of the names page's result panel: `names_say.py` holds the table of lines, renders the
model and one theorem a line, and lists the word in `hosts/web/test/specs/say.json`. Run it before `names_specs.py` and
`names_kernel.py`. The page asks `say <key>` and places the answer.
