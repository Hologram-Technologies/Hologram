# The view rule, as a LexLean model

`ViewRule.lex.tex` is the rule that says which view an object gets first, from four facts about its bytes: their kind
(image, audio, video, json, feed, text, other), the structured content they declare (article, dataset, list, images,
records, sparql, none), whether they are plain text, and whether they carry a publisher's page markup. This is its
second version, written and built by the Generator session on 2026-12-07 in a scratch project with prism-code
0.11.14: 7 of 7 theorems proved by Lean's kernel, 12 of 12 vectors. `view-table.json` is every one of the 196 cells,
each answered by the built holo (its label is in the file).

It is not built in this repository and has no pin here: `shell/test/view-rule.test.mjs` holds `viewsFor` in
`shell/views.mjs` to the table for the 24 cells the code can be given.

The proved sentences: unknown bytes get no view; audio and video get only the player; only audio and video get the
player; JSON with no structured data gets no view; text that is not plain gets no view; the text view goes only to
plain text; publisher markup never selects a view.

## Where the code does not meet the model

Eight cells: text whose markup carries JSON-LD of an article, a dataset, a list or images. The code reads the JSON-LD
out of the page and gives a reader, a table, a feed or a gallery; the model gives no view, or the text view for plain
text. The last sentence above is proved of the model, not of the page. The test holds these eight as they are, so the
difference cannot grow unseen. Whether the code or the rule changes is not decided.

One more place the code is ahead of the model: an HTML page that states a title and declares no structured data gets
a view called preview, read from its head only (`previewOf` in `shell/views-feed.mjs`). The model has no such view. A
test names it; a third version of the model has been asked of the Generator session.

## What the model does not cover

Which bytes count as an image, sound or video is decided by first-byte detection (`imageType`, `mediaType` in
`shell/views-feed.mjs`). That is hand-written code outside the model: no theorem covers it.
