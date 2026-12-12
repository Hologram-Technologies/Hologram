# shared/: a shared space, slice 0

Draft. Not registered, not derived, not wired to any page of the shell yet. Nothing here is signed or sealed.

What it is: the state of a space that several parties share, computed as a function of the set of its entries.

| File | What it is |
|---|---|
| `words.mjs` | Draft rule tables in the form of `test/specs/*.json`: `may`, `land`, `seat`. `decide` asks `may` then `land`; `judge` reads a table; `broken` checks a table's guarantees on every request. |
| `rules.mjs` | The answers `decide` and the seat operations use: code LexLean projected from the model in `lexlean/`, read by its BLAKE3 address. |
| `lexlean/` | `space.lex.tex`, the model of the tables `may`, `land`, `seat` and `give`; its projection, named by its BLAKE3; `runtime.mjs`, LexLean's ts-std runtime. |
| `fold.mjs` | The entry's bytes (a stand-in for the room's event), the log's order (depth, then address), and `fold`: entries to state. Removal wins over what the remover had not seen. |
| `ops.mjs` | What each operation does: tasks and their fields, records with versions (a fork is kept, never merged), pins, claims, proposals and their answers, things and their seats, lending to one's agent. |
| `replica.mjs` | One device's entries and state; `receive`, `write`, `pull`. Entries waiting for their parents are counted as they arrive, within a limit per author and in all. |
| `checkpoint.mjs` | "At these heads the state is this address"; a late joiner starts from it and holds nothing from before. |
| `space-link.mjs` | A space carried by `device-sync.mjs`: each end says its newest entries, the other asks for each one it lacks with `want(label)`. |
| `board.mjs`, `board-view.mjs`, `board-worker.mjs`, `board-host.mjs`, `board.html`, `board-boot.mjs` | A task board for one space, as its own page talking to its parent by posts. The replica and fold run in a worker; the page draws plain snapshots as text. |

Test: `node --test test/shared.test.mjs`.

Stand-ins, each to be replaced: the entry format (the room's event); `proof` and `sealed` (facts the caller supplies).

Known limits: the fold recomputes from the start or from a checkpoint on every change, so a checkpoint every few hundred entries is required; ancestors are kept as a set per entry; only the space's first author admits and removes; text is a field, last in the log's order wins, the other change stays listed; a missing chain of entries is asked for one parent at a time.
