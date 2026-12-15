# Hologram

[![pages](https://github.com/Hologram-Technologies/Hologram/actions/workflows/pages.yml/badge.svg?branch=main)](https://github.com/Hologram-Technologies/Hologram/actions/workflows/pages.yml)
[![shell test](https://github.com/Hologram-Technologies/Hologram/actions/workflows/shell-test.yml/badge.svg?branch=main)](https://github.com/Hologram-Technologies/Hologram/actions/workflows/shell-test.yml)

Hologram is a development environment, built for AI agents, that runs in one browser tab. You describe an app as a model in LexLean, a language whose claims can be proved, and Lean's kernel, a small program that checks proofs, checks them in the tab.

It is early, and not a product yet.

## Try it

Nothing to install.

1. Open <https://gethologram.ai/space.html> and choose New Project.
2. Open the terminal and type `prism-code init`. This writes a starter app.
3. Type `prism-code check`. Lean's kernel proves the app's one theorem in your tab.

## Why it is different

- **Agents write the model, not the code.** In a LexLean project, an agent may change only the model's files. That rule is itself proved.
- **Rules are proved.** What an app or an agent may do is decided by small LexLean programs, called kernels.
- **Names verify themselves.** Content is named by a hash of its bytes, called its κ. Bytes that do not match their name are refused.

## Check and build

You need Node.js 22 or later. At the root:

```
npx prism-code@0.11.14 check
npx prism-code@0.11.14 build
```

`check` proves the main kernel's theorems. `build` also writes the app and replays its examples. The other kernels, such as `work/`, `runtime/` and `agent/`, take the same commands in their own folders.

To test the browser code:

```
cd shell
npm run collect
npm test
```

## Status

Works today: creating, checking and building an app in the tab. Tests run in Chromium, Firefox and WebKit.

Not yet:

- Much of Hologram's own code is still written by hand. The goal is to generate all of it from LexLean models ([rule G1](GOVERNANCE.md#g1-hologram-is-written-in-lexlean)).
- The kernels' rules are proved. That the browser code follows them is tested, not proved.
- A "Verified" app has intact bytes that pass their own examples. It does not mean the program is proved to follow its model.

More in [known limits](shell/README.md#known-limits).

## Where to go next

- [shell/README.md](shell/README.md): the browser code, its tests and measurements.
- [CONFORMANCE.md](CONFORMANCE.md): what the main kernel proves.
- [docs/KERNEL-WORDS.md](docs/KERNEL-WORDS.md): what the kernels decide.
- [AGENTS.md](AGENTS.md): read this before changing anything.

Older documents and parts of the code call Hologram "Holospace".

## Security, governance, licence

There is no private channel for reporting vulnerabilities yet: [SECURITY.md](SECURITY.md) records it as NOT_ESTABLISHED. Do not put vulnerability details in an issue. [GOVERNANCE.md](GOVERNANCE.md) names the owner and the rules; the review process is also NOT_ESTABLISHED.

Licensed under MIT or Apache-2.0, at your option. See [LICENSE](LICENSE). Vendored parts keep their own licences.
