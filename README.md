# Hologram

[![pages](https://github.com/Hologram-Technologies/Hologram/actions/workflows/pages.yml/badge.svg?branch=main)](https://github.com/Hologram-Technologies/Hologram/actions/workflows/pages.yml)
[![shell test](https://github.com/Hologram-Technologies/Hologram/actions/workflows/shell-test.yml/badge.svg?branch=main)](https://github.com/Hologram-Technologies/Hologram/actions/workflows/shell-test.yml)

Hologram is an open source development environment for building apps with AI agents. It runs in one browser tab.

You and your agents describe an app as a model in LexLean, a language whose claims can be proved. Lean's kernel, a small proof checker, then checks those proofs in the tab.

**Status:** early, not yet a product.

## Try it

Nothing to install.

1. Open [gethologram.ai/space.html](https://gethologram.ai/space.html) and choose **New Project**.
2. In the terminal, run `prism-code init` to write a starter app.
3. Run `prism-code check` to prove its one theorem in your tab.

## Why it is different

- **Agents write models, not code.** In a LexLean project, an agent may change only the model's files. That rule is itself proved.
- **Rules are proved.** Small LexLean programs, called kernels, decide what an app or an agent may do.
- **Names verify themselves.** Content is named by a hash of its bytes, called its κ. Bytes that do not match their name are refused.

## Check and build

Requires Node.js 22 or later.

```sh
npx prism-code@0.11.14 check   # prove every theorem
npx prism-code@0.11.14 build   # check, write the app, replay its examples
```

Run these at the root for the main kernel, or in another kernel's folder, such as `work/`, `runtime/` or `agent/`.

Test the browser code, called the shell:

```sh
cd shell
npm run collect   # fetch the test apps
npm test
```

## Limits today

- Much of Hologram's own code is still written by hand. The goal is to [generate all of it from LexLean models](GOVERNANCE.md#g1-hologram-is-written-in-lexlean).
- The kernels' rules are proved. That the shell follows them is tested, not proved.
- "Verified" means an app's bytes are intact and pass its own examples, not that its program is proved to follow its model.

See all [known limits](shell/README.md#known-limits).

## Documentation

| Read | For |
| --- | --- |
| [shell/README.md](shell/README.md) | The shell, its tests and measurements |
| [CONFORMANCE.md](CONFORMANCE.md) | What the main kernel proves |
| [docs/KERNEL-WORDS.md](docs/KERNEL-WORDS.md) | What the kernels decide |
| [docs/INDEX.md](docs/INDEX.md) | Every other document, by topic |
| [GOVERNANCE.md](GOVERNANCE.md) | Owner and project rules. The review process is NOT_ESTABLISHED. |

Some code and older documents use the former name, Holospace.

## Contributing

Read [CONTRIBUTING.md](.github/CONTRIBUTING.md), then [AGENTS.md](AGENTS.md), the rules for every change by a person or an agent. Report bugs in [issues](https://github.com/Hologram-Technologies/Hologram/issues).

## Security

The private reporting channel is NOT_ESTABLISHED. Do not put vulnerability details in an issue. See [SECURITY.md](SECURITY.md).

## Licence

[MIT](LICENSE-MIT) or [Apache-2.0](LICENSE-APACHE), at your option. Vendored parts keep their own licences.
