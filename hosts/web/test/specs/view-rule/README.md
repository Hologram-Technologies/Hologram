# The view rule, as a LexLean model

`ViewRule.lex.tex` is the rule that says which view an object gets first, from five facts about its bytes: their kind
(image, audio, video, json, feed, text, other), the structured content they declare (article, dataset, list, images,
records, sparql, none; a JSON value, or a page's JSON-LD block), whether they are plain text, whether a page's head
states a title, and whether the page has a body. This is its third version, written and built by the Generator
session on 2026-12-07 in a scratch project with prism-code 0.11.14: 10 of 10 theorems proved by Lean's kernel, 15 of
15 vectors. `view-table.json` is every one of the 392 cells, each answered by the built holo (its label is in the
file).

It is not built in this repository and has no pin here: `hosts/web/test/view-rule.test.mjs` holds `viewsFor` in
`hosts/web/views.mjs` to the table for the 33 cells that bytes can produce. The code gives the model's view in all 33.

The proved sentences: unknown bytes get no view; audio and video get only the player; only audio and video get the
player; JSON with no structured data gets no view; the text view goes only to plain text; text that is not plain,
declares nothing and states no title gets no view; the preview goes only to a page that states a title and declares
nothing; the preview never goes to plain text or to any other kind; declared content wins over the preview; a page's
body never selects a view.

## What changed from version 2, and whose words it is

Version 2 proved "publisher markup never selects a view" and "text that is not plain gets no view". The code did not
meet the first in eight cells (it reads JSON-LD out of a page), and the preview broke the second. Version 3 replaces
them: what a page declares in its head (JSON-LD, a title) may select a view; its body, layout and script never do.
That is a change of rule, not a weaker proof. The owner said "Yes, build it" to reading any webpage's bytes; the split
of the facts and the wording of each rule are the names session's proposal, not the owner's.

## What the model does not cover

Which bytes count as an image, sound or video is decided by first-byte detection (`imageType`, `mediaType` in
`hosts/web/views-feed.mjs`), and whether a page states a title by `previewOf` there. That is hand-written code outside the
model: no theorem covers it. The test pins that an SVG's `<title>` is not a stated title.
