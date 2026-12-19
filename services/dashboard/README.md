# holohub Dashboard

Usage, keys, files, limits, routing and credits for a holohub account, opened only with Prism ID.

Every screen and every change is decided by the Dashboard concern of holohub's one LexLean project, `model/network/hub/app/src/Dashboard/` (modules `Dashboard.*`), checked by Lean's kernel and built into the hub's one holo. Its scenarios are in `model/network/hub/features/suites/dashboard.feature` and its IDs (DSH) in `model/network/hub/model/ids.toml`, which the project's keeper maintains. The page in `web/` only loads that holo, unlocks Prism ID, fetches records and posts the changes the app names. What stays outside LexLean, and why, is listed at the top of `web/dashboard.mjs`.

Build the hub project (in `model/network/hub/app`, by its keeper's turn), then try it locally with made-up records:

    node test/serve.mjs 8790

then open http://127.0.0.1:8790/dashboard/. The test page uses a software passkey stand-in (`test/account-standin.mjs`); the real page uses `hosts/web/account.mjs`.
