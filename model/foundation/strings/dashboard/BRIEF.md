# Brief for translating the Dashboard table

Input: `model/foundation/strings/dashboard/en.json`; its `rows` map a key to an English sentence from holohub.io's account dashboard (usage, billing, wallet, API keys, providers, machines, buckets, logs).
Output: `model/foundation/strings/dashboard/drafts/<code>.json` = `{"_about": "...", "rows": {key: translation}}`, the same keys, UTF-8. It must parse as JSON. Touch no other file.

A LexLean kernel refuses any row that breaks one of these rules; the page then shows the English, marked.
1. Keep `{n}`-style slots, `**`, backticks and `<NAME>`-style inserts exactly as often as in the English.
2. The text is already-escaped HTML. Keep every entity well formed (`&rsquo;`, `&rarr;`, `&rsaquo;`, `&middot;`, `&amp;`...). Never write a raw `&`, `<` or `>`. You may drop an entity the language does not need, such as an apostrophe; a new one must be written as an entity too.
3. Fixed names stay verbatim: HoloHub, holohub, Hologram, Prism ID, Hugging Face, IPFS, BLAKE3, LexLean, huggingface_hub, OpenAI, Q, GitHub, Stripe, USDC, USD, API, UTC, S3, R2, B2, JSON, URL, SDK, CLI.
4. Figures stay ASCII digits, exactly as in the English.
5. A question stays a question. A sentence ending in `.`, `:` or `…` keeps that ending (`。` for Japanese and Chinese, `।` or `.` for Hindi). Labels without final punctuation get none.
6. If the English says not, n't, no, never, nothing, none, without or cannot, the translation must say so with the language's own negation.
7. Use the language's own script: Russian and Ukrainian Cyrillic, Chinese, Japanese, Hindi Devanagari, Arabic. A one-word product label is transliterated or translated, never left in English.
8. For sentences of 24 or more characters, the length stays between a quarter and five times the English, measured in UTF-8 bytes.
9. Glossary: "vault" and "verify/verified" use the words given in your task.

Style: a concise software interface, in the polite form usual for the language. Buttons are short imperatives or nouns. Money, token and request terms follow the language's usual software usage.
