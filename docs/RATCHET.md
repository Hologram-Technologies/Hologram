# The ratchet: hand-written deciding code may only shrink

A decision that belongs to Hologram is meant to be a proved word of a model. Much of it is still hand-written.
The ratchet counts the hand-written remainder and refuses a change that makes it larger. It does not make the
count go down; it stops it going up, so every move of a decision into a model is kept.

A proposal. It runs in CI on this branch; whether it becomes a required check is the owner's decision.

## How the count is taken

`node tools/ratchet.mjs` reads every tracked file ending in `.mjs`, `.js`, `.cjs`, `.ts`, `.tsx`, `.rs` or `.py`,
except:

- `*.bundle.mjs` (written by `shell/bundle.mjs`), `vendor/` (other projects' code), `generated/` (projected
  from a model), `app/view/` (the template's view) and `.wrangler/` (a deploy tool's output);
- `test/`, `fixtures/`, `bench/` and `spike/`: tests, their inputs, measurements and trials.

In each file it blanks comments and the insides of string literals, then counts one decision for each:

| Language | Counted |
| --- | --- |
| JavaScript, TypeScript | `if`, `case`, `while`, `&&`, `\|\|`, `??`, and a `?` with a space on both sides (a ternary) |
| Rust | `if`, `match`, `while`, `&&`, `\|\|` |
| Python | `if`, `elif`, `while`, `and`, `or` |

Counts are summed by top-level folder (an area). Today, on the commit that adds the ratchet:

| Area | Decisions |
| --- | --- |
| `shell` | 18,599 |
| `desktop-tauri` | 228 |
| `tools` | 224 |
| `deploy` | 72 |
| `native` | 14 |
| `.github` | 4 |
| `mcp` | 3 |

406 files, 19,144 decisions. `node tools/ratchet.mjs --files` lists every file's count, largest first.

## What it refuses

The ceilings are in `tools/ratchet/ceilings.json`, one number an area, set to the counts above. The check
fails when:

1. an area's count is above its ceiling;
2. an area has counted code and no ceiling;
3. with `--base <ref>`, a ceiling is above that ref's, or an area is new since it. CI passes the pull
   request's base, so a pull request cannot raise a ceiling.

A change that adds a decision in an area passes only if it removes as many in the same area, or the
decision is moved into a model. `node tools/ratchet.mjs --lower` writes each ceiling down to today's count
and never raises one. A count below its ceiling passes: the ceiling is lowered by whoever next runs `--lower`.

## The gate, shown to fail

Before it reports, the gate checks itself in memory: a planted `if` with `&&` must count as two, words in a
comment or a string as none, a planted decision over a ceiling must be refused, an area with no ceiling must
be refused, generated and vendored files must not be counted, and its own source must be among the files
counted. If any of these fails it exits 2 and reports nothing.

Planted on this branch and restored:

- one line, `if (globalThis.x && globalThis.y) globalThis.z = 1;`, appended to `shell/desk.mjs`:
  `ratchet: shell decides in 18601 places, 2 over its ceiling of 18599.`
- the `mcp` ceiling raised from 3 to 9, with `--base`:
  `ratchet: the ceiling of mcp is raised from 3 to 9 since HEAD; a ceiling only goes down`

## What the count is, and is not

- It is a fixed rule over text, not a parse. A regular expression literal is read as code, so a `||` inside
  one counts. The count is the same on every machine for the same bytes, which is what a ratchet needs.
- It counts every branch in hand-written code, including code that moves bytes and decides nothing a person
  would call policy. It does not tell the two apart. A lower count is always less hand-written branching;
  it is not always one fewer policy decision.
- It does not count decisions inside the models, generated code, or tests.
- It does not see a decision moved between two files of one area, or one hidden in data (a table read at
  run time).

## What changes for everyone if it is required

Any pull request that adds a branch to hand-written code in an area, without removing one, fails this
check. That includes pull requests open today once they take main. There is no way to raise a ceiling from
a pull request; raising one means changing the workflow or the gate, in a change of its own. Open for the
owner: whether that is the intended strictness, or whether a ceiling may be raised by a named, reviewed
step; and whether areas should be finer than top-level folders, so one track's growth does not use another
track's room.
