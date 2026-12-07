# A kernel in Prism shape: the runtime kernel as the pattern

A kernel that is only rule tables says what each word decides. It does not say who the kernel is for, what
things it handles, or who could make it decide wrongly. Prism shape adds those as models, proved like the words.
The runtime kernel (`runtime/`) is the first kernel written this way. Other kernels follow it.

## What the runtime kernel has

One door: `dispatch(value: Bytes): Bytes` in `runtime/app/src/HolospaceRuntime.lex.tex`. It reads the first
field as a word, hands the rest to that word's module, and answers `invalid` for anything else.

Four model files beside the words, in `runtime/app/src/`:

| File | Says | Theorem |
| --- | --- | --- |
| `Architecture.lex.tex` | Who cares (stakeholders), about what (concerns), and the parts (components) | `every_concern_names_a_stakeholder` |
| `Design.lex.tex` | The things (request, word, fields, answer, refusal), the processes that change them (read, route, decide), the links between them, the route table (one number a word, 0 for refused) and the request bound (112 bytes) | `every_link_joins_two_things` |
| `Security.lex.tex` | What is worth protecting (assets), who could make the kernel decide wrongly (threats), and for each threat the control that answers it | `unknown_route_refused`, `known_route_kept`, `oversize_request_refused`, `every_threat_names_an_asset` |
| `Features.lex.tex` | One feature a word: its route, its claim in `model/ids.toml`, and the module that proves it | `every_route_has_one_feature` |

Two claims in `runtime/model/ids.toml` name these theorems: HK-1031 (the refusals) and HK-1032 (the four
models agree with each other).

## What is proved, and what is not

Proved by Lean's kernel, for every number: a route number outside 1 to 14 is refused; a route number inside
is kept; a length over 112 is not admitted. Also proved: the cross-references between the four files hold.

Not proved: that the byte router `route` and the length test in `dispatch` are the same decisions as
`Design::routeOf` and `Design::requestAdmitted`. The router compares bytes, and `prism-code` 0.11.14 does not
prove theorems that reach equality of `Bytes`. Today that agreement is held by replayed acceptance vectors
(for example `route own present current` and a 113-byte request are both answered `invalid`). Closing it
means the router calling the proved gate; that change waits until the open change to the same router lands.

Not modelled: the holo being replaced. The shell holds each holo to its pin before any ask; `Security.lex.tex`
lists it as a threat answered outside the model.

## What another kernel changes to follow it

1. Add `Architecture`, `Design`, `Security` and `Features` to its `app/src/`, with the same record shapes.
   Define the records in the kernel's own files: 0.11.14 ships no shared module for them.
2. In `Design`, give each word of its router one route number, 0 for refused, and state the request bound its
   `dispatch` uses.
3. In `Security`, state `unknown_route_refused` and `known_route_kept` over that table, a bound theorem if
   the door has a bound, and one threat for each way a caller could draw a wrong answer. A threat the model
   cannot answer is still listed, with where it is answered.
4. In `Features`, one record a word, naming its route and its claim.
5. Add the four files to `entrypoints` in `app/lexlean.toml` (kept sorted), run `prism-code lock`, and
   register the claims in `model/ids.toml` with scenarios in `features/suites/`. The refusal row carries
   `failure` and `negative`, and a vector answered with exactly that text must already be replayed.
6. Derive with `node tools/derive.mjs --base origin/main`. Nothing derived is edited by hand.

A kernel whose router is rendered by a script (`agent`, `voice`, `net`, `fleet`, `names`) should render the
route table in `Design` and the records in `Features` from the same word list, so the list is written once.
The runtime kernel's four files are written by hand, and its list is still written twice (the router and
`Design`); `every_route_has_one_feature` fails if `Design` and `Features` disagree, and nothing yet fails if
the router gains a word that `Design` lacks.

## What the pinned tools needed

Met while writing these files with `prism-code` 0.11.14 (LexLean 0.4.3, language 1.2):

- `\title` must be a phrase the `prism.arch` lexicon defines; these files use "architecture view".
- A constructor of an inductive is written `(ctor Kind.name)`; a structure field takes the inductive's bare name.
- A `linear_arithmetic` proof lists its definitions sorted, names from other modules first. A `simplify`
  proof lists its own module's names first, then the others. Either refuses a list in another order.
- An expression wrapped in a second pair of parentheses is refused.
- The lexicon's records (`Foundation.Arch`) are named by its entries but not shipped as a module.

## The gate, shown to fail

Planted in a scratch project holding these four files: `routeKnown` in `Design.lex.tex` changed to admit one
number past the table (`code <=? ((routeCount) + 1)`). Command: `npx prism-code@0.11.14 check --json`.
Answer: `proof.rejected`, `unknown_route_refused: not proved: no proof found`, 7 of 8 theorems. Restored:
8 of 8.
