# The view rule, as a LexLean model

`ViewRule.lex.tex` is the rule that says which view an object gets first, from two facts about its bytes: their kind
(image, audio, video, json, feed, text, other) and the structured content they carry (article, dataset, list, images,
records, none). It was written and built by the Generator session on 2026-12-07 in a scratch project with
prism-code 0.11.14: 4 of 4 theorems proved by Lean's kernel, 11 of 11 vectors. `view-table.json` is every one of the
42 cells, each answered by the built holo (its label is in the file).

It is not built in this repository and has no pin here: `shell/test/view-rule.test.mjs` holds `viewsFor` in
`shell/views.mjs` to the table, cell by cell, and lists the cells where the code differs and why. The proved
sentences: unknown bytes get no view; audio and video get only the player; only audio and video get the player;
JSON or text with no structured data gets no view.

Where the code is ahead of the model, by the owner's later direction: plain text that is neither markup nor JSON is
shown as text, and a SPARQL result is a table. The model has neither yet.
