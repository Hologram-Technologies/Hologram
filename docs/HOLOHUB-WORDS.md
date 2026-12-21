# holohub.io in the reader's language

Branch claude/languages-087a0c. Code in `model/foundation/strings/`. Not pushed.

## The design

1. **Detect on the device.** The language is the first of `navigator.languages` the hub ships; the region comes from the same locale tag. No IP lookup, no server, nothing sent. A Traditional Chinese reader is not handed Simplified. The reader changes it with one click in the header; the choice is kept in `localStorage["holohub.lang"]`.
2. **A sentence is named by its English.** Each language is one table: the BLAKE3 of each English sentence, mapped to its translation. If an owner rewrites a sentence, its address changes and the old translation cannot attach to it: the page shows the new English, marked, until a translation for it is admitted. Each table is itself addressed: the page checks the table's bytes against the address the index names.
3. **The kernel admits each translation.** `model/foundation/strings/app` (LexLean, prism-code 0.11.14) judges one sentence: language, English, translation. It admits the translation only if all of these hold, and otherwise answers with the English and the reason: every `{slot}`, `**` and backtick survives as often as in the English; every fixed name survives (HoloHub, Prism ID, Hugging Face, IPFS, BLAKE3, LexLean, huggingface_hub, OpenAI); the language's glossary word for "vault" and "verified" is used; every figure survives exactly (no "30" turned into "3" or spelled out); a question stays a question and a statement, colon or ellipsis keeps its ending; a sentence that says not, no, never or without still says so in the language; Russian, Chinese, Japanese, Korean, Hindi and Arabic rows are written in their own script, and no other row is the English copied; length stays between a quarter and five times the English. Matching ignores letter case in Latin and Cyrillic. 11 of 11 theorems proved (each check is proved to block display when it fails), 36 of 36 vectors replayed, one refusal per check. On the first run these checks caught four real faults in agent drafts: Chinese "Not now" lost its negation, Chinese "Spaces" left in English, Arabic "could not be read" lost its negation, Arabic "1 year" lost its figure.
4. **Admission happens before shipping.** `model/foundation/strings/tools/admit.mjs` runs every drafted row through the kernel (about 4 ms each) and ships only what it admits. The page does no judging at view time.
5. **The page swaps and marks.** `services/strings/words.mjs` translates the screen records the site kernel returns, before anything is drawn. A sentence with no translation stays English, carries `lang="en"`, a dotted underline and a note. Numbers and dates use the browser's own Intl for the reader's locale. Arabic sets `dir="rtl"`; commands and identifiers stay left to right.

Proved (Lean's kernel): a shown translation kept its slots, marks, names and glossary word, and had a record; an unshipped language falls back; every sentence gets one of seven answers; a refused translation and English mode show the English; right to left is exactly Arabic. Tested (vectors): the byte scanning that computes those facts on real sentences. Not proved: number and date formatting, which is the browser's Intl (CLDR), imported, not restated.

## Strings

About 860 distinct sentences, roughly 3,800 English words:

| Surface | Source | Sentences |
| --- | --- | --- |
| Site: header, home, Models, model page, Spaces, Storage, Compute, Docs | hub `app/tools/site_spec.py` SCREENS | 505 (2,424 words); Docs 183 of them |
| Q's answers | holospace `qhub/tools/qhub_texts.py` | 49 (690 words), already in 12 languages |
| Q's panel labels | Q kernel's view word | 33 |
| Dashboard (wallet and Payments screens inside it) | `dashboard/app/src/Page.lex.tex`, `services/dashboard/web/dashboard.mjs` | about 190 plus 27, words mixed into markup |
| MyTerms | `model/foundation/legal/tools/gen_terms.py` | about 47 |
| Payments, account shell | `hosts/web/account.mjs` | about 24 |
| Compute router's own page | `inference-router/host/src/hub.html` | about 26 |

Error messages are inside those counts (the site's dialect errors are HTTP answers to tools and stay English).

## Languages and accuracy

Shipped in the demo (owner 2026-12-12: "use your eight", then Russian, Klingon, Hawaiian and Ukrainian added): Spanish, French, German, Brazilian Portuguese, Russian, Ukrainian, Simplified Chinese, Japanese, Hindi, Arabic, for the header, home, Models list, Storage and Q's panel (184 of 508 site and panel sentences each, all admitted). Hawaiian has 127 rows; the drafting agent left out 57 it could not write without coining words. Klingon (tlh, Okrand's Latin spelling) has 44 rows: the drafting agent left out every row it could not write from canon words rather than invent Klingon, so the rest shows in English, marked. Everything else falls back, marked. All drafts are machine drafts, not yet reviewed by native speakers. Owner 2026-12-12: they ship marked as drafts. In any translated language the picker carries a small dot, and its menu ends with "Machine translation, not yet reviewed." in that language (a catalogued sentence, judged by the kernel like the rest).

Recommended first wave, matching the twelve Q already reads: Spanish, Simplified Chinese, Portuguese (Brazil), French, German, Japanese, Hindi, Arabic; then Russian, Korean, Italian. Reason: the largest groups of people who build with open models and read the web in a language other than English, plus one right-to-left language to keep the layout honest.

How a translation is made and checked:

1. Machine draft, ahead of time, by an agent, from the catalogue only. No page or private text of a reader is ever sent anywhere.
2. The kernel admits it (slots, marks, names, glossary).
3. Back-translation: a second agent translates the draft back to English; a reviewer reads only the rows whose meaning moved.
4. Native-speaker review for the first-wave languages, reading in context on the local copy.
5. A row records its state (draft or reviewed); only the owner decides whether drafts ship marked or wait.

Glossary decisions so far: vault is bóveda, coffre, Tresor, cofre, caveau (as Q already says; cassaforte also accepted), хранилищ-, 保险库, 保管庫, 보관함, वॉल्ट, خزن with the plural خزائن. The kernel found that Q's Italian and Arabic disagreed with the first glossary; both now pass.

## Q

Q already reads twelve languages and answers in the one it was asked in. The page layer adds: Q's panel labels and suggestion chips from the same tables, so a chip is sent in the reader's language and Q answers in it. All 605 of Q's translated rows pass the kernel.

Without a model: every fixed answer, label, error and template, with names, numbers and money filled in. With a model: free-form replies and explaining text the page did not write (a model's own description). Any model use stays on the device or is opt-in, as Q's design already holds. Content the page shows from a source (model names, descriptions, file names) is not translated; it keeps its own language.

## Country

The locale's region (from `navigator.languages`) is used only to write numbers and dates. Where a rule depends on the country (tax, card rules, which payment methods are offered), the person states their billing country at checkout, it is kept on the device with their Prism ID, and the locale's region only pre-fills it. Nothing is inferred from an address.

## What each owner is asked

- **Holohub (site):** three lines in `web/hub.mjs` (screens through `words.screen`, `fill` through `words.fill`, dates in `words.locale`); a header slot for the picker; mark which leaves of SCREENS are words, so data is never translated; mark code and identifiers `dir="ltr"`; ship `services/strings/packs/` beside the site and name each table's address in the site model; let the header absorb longer words (Spanish already squeezes the search box).
- **Q in holohub:** take the page's `<html lang>` (and the `words:lang` event) as the language when the words of a question give none, and for the greeting; run the panel's own strings ("just now", times) through the view word; read "خزناتي" as "my vaults".
- **Dashboard and Payments:** separate words from markup in `Page.lex.tex` (a word table and markup templates), so a sentence has one address; format money as integer minor units with a currency code, never preformatted text.
- **MyTerms, Inference router, Storage:** export each screen's English as one record (key to sentence) and draw through `words.say`.

## End state, agreed with Holohub (2026-12-12)

- holohub's code moves into Hologram under hub/; its words live in model/network/hub/app/src/Site.lex.tex, the only source, pinned by κ.
- Each language is a LexLean module in services/holohub/app/src, keyed like the English screens, each row carrying the BLAKE3 of its English; the site model names each table by κ and the tables ship as blocks of the κ site object. The JSON tables here are a holding pattern until the keyed English table exists.
- The model answers a screen in a language; words.screen in the host is a stopgap.
- Host code, by design: number, date and money formatting through the browser's Intl, language detection from navigator.languages, and the stored choice.
- The picker slot, dir="ltr" on code and identifiers, and room for longer words belong in the site model's page markup.

## Stubbed or open

- Tables move to LexLean once Holohub's English lives in .lex.tex (agreed with Holohub 2026-12-12; repository is the owner's call): one module per language, keyed like the English table, each row carrying the BLAKE3 of the English it translates; the JSON tables become build output. Nothing here edits site_spec.py.

- The drafts are an agent's, not reviewed.
- Twelve languages have tables, 184 sentences each (Hawaiian 127, Klingon 44); none reviewed by a native speaker yet. They ship marked as drafts; reviewers and review budget are the owner's call.
- Ukrainian, like Spanish, squeezes the header search box: the page needs room for longer words.
- The demo patches hub.mjs and q.mjs in its local server; neither owner's code is changed.
- The catalogue is extracted by a heuristic from the site spec at hub 8c5286e; live holohub.io has sentences it does not list yet ("self-verifying", "Model families"), which stay English and unmarked.
- The "not translated yet" note is itself English.
- Q's `<NAME>` and `<AMOUNT>` slots are not checked by the kernel yet; `{n}` slots are.

## Instant switch, formatting, the Dashboard (2026-12-13)

- **One language at a time, switched in place.** Choosing a language redraws the whole page at once, with no reload: header, page, footer proof line, picker. The words kernel states the rule: `a_choice_takes_effect_at_once`, `an_unknown_choice_changes_nothing`, `one_language_at_a_time` (WORDS-13..15). Measured: English to French, Japanese, Arabic and Haitian in place, nothing left marked from the last language.
- **Formatting is the reader's own.** Counts in their own short form, never rounded up (3.2M, 3,2 M, 325万), decimals, dates, relative times, language names, money. A row may carry one form per plural category, each judged by the kernel on its own; the figure filled in picks the form.
- **HTML-safe rows.** A translation must keep `<`, `>` as often as the English and write every `&` as a well-formed entity (Dashboard text is escaped HTML).
- **Haitian Creole (ht)** added: 184 site rows.
- **Dashboard:** 473 English rows from `dashboard/app/src/Words.lex.tex`, drafted in 13 languages (`model/foundation/strings/dashboard/drafts/`), admitted by the kernel. `model/foundation/strings/tools/admit-dashboard.mjs` writes one LexLean module per language from them: `say_<key>`, `from_<key>` (BLAKE3 of the English it came from), and lookups `said0`, `madeFrom0`; these modules are generated and not kept in the repository. All 13 compiled when first written. Refused rows are names and code fragments (Prism ID, UTC, `height: 100%`), which stay English by design.
- **Q's panel** follows only once Q redraws on `words:lang` from its own table: Q's session owns that.

## The language choice is the model's (2026-12-13)

Owner, relayed by Master: "make sure the entire implention is 100% written in lexlean". The page's language is now decided by the words kernel (request "N"): the host reports the stored choice, the browser's preferred languages (language index, and whether its script is Traditional Chinese) and which tables ship; the kernel answers the index. Proved: a stored choice wins, an English preference gives English, an unshipped language is passed over, a shipped preference is taken, Traditional Chinese is never given Simplified (WORDS-16, WORDS-17). A switch asks the kernel too, so an unknown choice changes nothing. The page loads the kernel by URL and checks its identity before asking. 19 theorems, 52 vectors.

Still host code (branches counted the way model/network/hub/model/hosts.toml counts them): `services/strings/words.mjs` 98 (DOM marking and picker, table lookup by BLAKE3, plural pick, Intl formatting, fetch and verify), `model/foundation/strings/tools/serve.mjs` 10 (local test server only), `model/foundation/strings/tools/admit.mjs` 19 and `admit-dashboard.mjs` 17 (build tools). What removes them: tables as LexLean modules in model/network/hub/app answering a screen in a language (agreed end state), and the browser-dom and io-storage capabilities on the ledger's list.

## 39 languages, found automatically (2026-12-13)

- **Languages:** English plus es, fr, de, pt, it, ru, uk, zh, zh-Hant, ja, ko, hi, mr, bn, ta, te, ar, ur, fa, he, th, vi, id, fil, tr, pl, nl, sv, el, cs, ro, hu, sw, ha, am, ht, and the partial Hawaiian (192 rows, real words only) and Klingon (44). Every other table holds all 480 translatable rows; 28 code rows (HTTP methods, error codes, field names, commands) are names, shown as written in every language. Admitted: 480 of 480 everywhere except "Quarantined" kept as a code in zh, ja and hi.
- **Rules per script, in the kernel:** script by UTF-8 lead and second byte (Hebrew, Greek, Ethiopic, Bengali, Tamil, Telugu, Thai, Devanagari, Arabic script, CJK, Hangul, Cyrillic); right to left exactly ar, ur, fa, he (proved); Greek asks with `;`, Amharic ends with `።`, Thai has no full stop; negation words and glossary stems for every language, several accepted forms per stem.
- **Which language, without asking:** the kernel takes, in order, the reader's own choice, the browser's list, the machine's own language, then the place from the device's time zone (read on the device, sent nowhere; Asia/Tokyo gives Japanese, Europe/Warsaw Polish), and English last. A Taiwan, Hong Kong or Macau reader gets Traditional Chinese. Proved: a stored choice wins, a shipped preference is taken, an English preference gives English, an unknown place gives English, a known place gives its language.
- **Requests:** one byte each: J (74) judges a translation, N (78) chooses the language.
- **Kernel:** 22 theorems, 19 ids, 78 vectors.
- **Closed:** The Dashboard speaks all 39 languages; each new table admits 460 to 467 of 473 rows, and the refused rows are names kept in English. Persian negation is checked against whole negated forms (نمی, نیست, نشد, نکن, ندار and the like), not a bare prefix. The front heading reads purpose-first in ja, ko, hi, mr, bn, ta, te, tr, ur and am. The Greek question check no longer reads an HTML entity's closing semicolon as a question mark. Q's panel has its own words for the 25 new languages (claude/one-q).
- **Known gaps:** Telugu's negation marker లే also matches లేదా ("or"), and Swahili's hu- and si- match ordinary words, so those two checks are weak. Chinese keeps the English heading order, which reads naturally there.
