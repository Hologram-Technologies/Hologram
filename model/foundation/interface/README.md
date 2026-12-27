# UOR Prism template

The starting point for every Prism application: a repository whose every claim
is registered, specified as a scenario, and proved by Lean's kernel, all
checked by one command that runs in its own process.

```sh
npx prism-code@latest init my-app
cd my-app
npx prism-code check
npx prism-code build
```

`init` writes this template from the copy `prism-code` carries, each file
admitted by its BLAKE3 label, so it reads nothing from the network. `check` and
`build` need no container, toolchain, workflow or server.

A Prism application is modeled in [LexLean](https://github.com/UOR-Foundation/LexLean),
proved by Lean's kernel, and built by [`prism-code`](https://www.npmjs.com/package/prism-code)
into a holo: one content-addressed archive that holds the model, the
WebAssembly guest, its view and its acceptance vectors. Anyone can check a holo
before it runs, offline, with `prism-code verify`.

## What you get

| Feature | What it means |
| --- | --- |
| **One command** | `prism-code check` is the acceptance boundary, the same on every machine. `prism-code build` also writes the app and replays every acceptance vector. |
| **Claims you can audit** | `model/` registers every claim with an honesty level, and `CONFORMANCE.md` is generated from it. A claim without a scenario, or a `build` claim whose theorems Lean does not prove, fails `check`. |
| **Proof, not tests** | A `build` claim names the theorems of the model that prove it. `check` refuses the claim unless Lean's kernel proved each, within its declared axioms, in that same run. |
| **Typed refusals** | A registered failure names the exact refusal it answers, and `build` refuses it unless an acceptance vector answered with that refusal is replayed. |
| **A bound policy** | `template.lock` binds the universal policy files by BLAKE3 label, and `check` refuses one that changed. |

## The template is a Prism application

`app/` is the smallest Prism app that is still a whole one: one claim, one
scenario, one theorem and one acceptance vector. It answers every request with
the request itself, and Lean proves it does:

```
theorem answers_with_the_request : dispatch request = request
```

The claim is registered as `APP-01` in `model/ids.toml`, specified in
`features/suites/app.feature`, and replayed by `build` on the request `hello`.
Grow it into your app in the order `AGENTS.md` sets: a row, a scenario, then
the model, its theorem and its vectors.

The app is named `template` here. `prism-code init <name>` writes it with your
app's name instead, in the places [TEMPLATE-CONTRACT.md](TEMPLATE-CONTRACT.md)
lists, so `build` writes `<name>.holo` from the first run.

## Everyday commands

| Command | What it does |
| --- | --- |
| `prism-code check` | Checks the model, has Lean's kernel prove every theorem, and enforces R1 to R6 over the registers, the scenarios and `template.lock`. |
| `prism-code build` | Regenerates `CONFORMANCE.md` from `model/`, runs `check`, then writes the app under `app/.prism/build` and replays every acceptance vector. |
| `prism-code verify` | Checks a built app again: its archive, its world and its vectors. |

## Ranges in the surface rules

`takesKids` and `variantKnown` in `SurfaceRules.lex.tex` use ranges of numbers. If you insert, move or remove a
component or variant number, read both again.

`takesKids` says yes for: page to card-header (1 to 5), card-content to list-item (8 to 11),
form and label (13, 14), select (16), stat (19), alert (22), empty (25).

`variantKnown` says yes for no variant on every component, and for:

- card: default, muted (1, 2)
- button: default (1), destructive to brand (3 to 8)
- input: text to search (9 to 13)
- badge: default (1), destructive to brand (3 to 8), success, chip (14, 15)
- stat: default (1), destructive (3), brand (8), success (14)
- alert: default (1), destructive (3), success (14)

A wrong range changes an answer, and then the proof of the answer list fails. That guard is lost if someone
regenerates the list without reading what changed in it.

## Numbers past the last one listed

What fixes the answers: for the numbers listed, the complete list; for all other numbers, the statement that every answer
is given at listed numbers. Each rule first keeps its numbers to the last one listed (`SurfaceRulesLast::atMost`), and
then answers. Lean proves both, and that keeping a number twice is keeping it once.

It follows that a larger number gets the answer of the last one listed. That last step is the reader's: no single theorem
states it.

## For coding agents

[AGENTS.md](AGENTS.md) holds the rules R1 to R6 and the required order of work.
Read it first. Every refusal `check` reports names the rule it enforces.
`init` also writes the Prism skill into `.claude/skills/prism` and
`.agents/skills/prism`.

Repositories generated from this template are already Qortara-initialized; do
not re-append managed sections; keep `.qortara/` journals empty here. The kit
these files came from is pinned in
[docs/qortara-template-pin.json](docs/qortara-template-pin.json).

## Repository layout

| Path | Owner | Purpose |
| --- | --- | --- |
| `app/` | project | The Prism application: its LexLean model, the Foundation library it imports, and its project files. |
| `model/` | project | The claim, authority and ledger registers: the single source of every claim (R1). |
| `features/suites/` | project | One Gherkin scenario per registered ID (R3). |
| `CONFORMANCE.md` | generated | Written by `prism-code build`, never by hand. |
| `AGENTS.md`, `VERIFICATION.md`, `template-contract.json`, `template.lock` | universal policy | Bound by `template.lock`. Changes arrive only as a template release. |

[TEMPLATE-CONTRACT.md](TEMPLATE-CONTRACT.md) defines the inherited policy, the
`template/2` register and the lock. [VERIFICATION.md](VERIFICATION.md) defines
the acceptance boundary, and [TEMPLATE-VERIFICATION.md](TEMPLATE-VERIFICATION.md)
records this repository's planted defects.

Licensed under [Apache-2.0](LICENSE).
