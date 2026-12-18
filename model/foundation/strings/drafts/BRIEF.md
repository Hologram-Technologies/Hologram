# Brief for translating holohub.io

Input: `model/foundation/strings/drafts/_rows.json`. Its `rows` field lists the site's 508 English sentences. Names are left out because they stay as written. To see where a sentence appears, look it up in `model/foundation/strings/catalogue/en.json`: `sources.<area>[].at` names the page and the element.
Output: `model/foundation/strings/drafts/<code>.json`, shaped as `{"_about": "...", "<English>": "<translation>", ...}` and keyed by the exact English. It must be UTF-8 and must parse as JSON. If the file already exists, keep its rows unchanged and add the missing ones. Touch no other file.

The words kernel, written in LexLean, refuses any row that breaks one of the rules below. A refused row is shown in English, marked.
1. Keep `{n}`-style slots, `**`, backticks and `<NAME>`-style inserts. Each must appear exactly as often as in the English.
2. Keep any HTML entity well formed. Never add a raw `<` or `>`.
3. These fixed names stay verbatim: HoloHub, holohub, Hologram, Prism ID, Hugging Face, IPFS, BLAKE3, LexLean, huggingface_hub, OpenAI, Q, GitHub, Stripe, USDC, USD, API, UTC, CLI, SDK, URL, JSON. The kernel also checks every name in `model/foundation/strings/catalogue/names.json`.
4. Figures stay as ASCII digits, exactly as in the English.
5. Sentence kind:
   - A question stays a question.
   - A sentence that ends in `.`, `:` or `…` keeps that ending.
   - Allowed stand-ins for the full stop: `。`, `।` (Bengali, Hindi, Marathi may also use `.`), `۔` (Urdu), `።` (Amharic).
   - Thai drops the full stop.
   - Greek may end a question with `;`.
   - Labels without final punctuation get none.
6. If the English says not, n't, no, never, nothing, none, without or cannot, the translation must say so with the language's own negation word. The kernel looks for the negation words listed in your task.
7. Use the language's own script. A one-word label is translated or transliterated, never left in English. In Latin-script languages, a multi-word row must differ from the English.
8. For sentences of 24 or more characters, the length must stay between a quarter of the English and five times it, measured in UTF-8 bytes.
9. Glossary: "vault" and "verify/verified" must use the stems given in your task.

Plural forms (optional): when a row has `{n}` and the noun changes with the number, the value may be an object with one form per plural category of the language, `{"one": "...", "few": "...", "many": "...", "other": "..."}`. `other` is required, and every form follows the rules above.

Style:
- Write a concise software interface, in the polite form usual for the language.
- Buttons are short imperatives or nouns.
- Use the terms usual in that language's software (model, dataset, token, bucket, storage).
- Keep it accurate: when unsure of a technical term, prefer the established loanword over an invented one.
- Set `_about` to: "Machine draft for holohub.io in <Language>, written by an agent on 2026-12-13. Not reviewed by a native speaker. Each row is admitted only if the words kernel accepts it."
