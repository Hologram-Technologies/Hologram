# holohub Dashboard

Usage, keys, files, limits, routing and credits for a holohub account, opened only with Prism ID.

Every screen and every change is decided by the app in `app/src` (LexLean), checked by Lean's kernel and built into one holo. The page in `web/` only loads that holo, unlocks Prism ID, fetches records and posts the changes the app names. What stays outside LexLean, and why, is listed at the top of `web/dashboard.mjs`.

Build and try it locally with made-up records:

    npx prism-code@0.11.14 build
    node test/serve.mjs 8790

then open http://127.0.0.1:8790/dashboard/. The test page uses a software passkey stand-in (`test/account-standin.mjs`); the real page uses `shell/account.mjs`.
