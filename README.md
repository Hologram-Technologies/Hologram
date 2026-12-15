# Hologram

[![pages](https://github.com/Hologram-Technologies/Hologram/actions/workflows/pages.yml/badge.svg?branch=main)](https://github.com/Hologram-Technologies/Hologram/actions/workflows/pages.yml)
[![shell test](https://github.com/Hologram-Technologies/Hologram/actions/workflows/shell-test.yml/badge.svg?branch=main)](https://github.com/Hologram-Technologies/Hologram/actions/workflows/shell-test.yml)

**Self-verifying neural computer for humans and agents.**

Hologram is designed to bring two ideas together:

- **[Neural computer](https://metauto.ai/neuralcomputer/):** abilities are installed in the computer itself, stay there and can be used again.
- **[Model-centric runtime](https://ieeexplore.ieee.org/document/5741250):** software runs from models that can be read and changed while it runs.

It joins them with one rule: everything is a projection of a single model, Hologram, and is named by its content.

- **Self-verifying.** Content is named by a hash of its bytes, its κ, so anyone can check it. Rules are proved by [Lean](https://lean-lang.org)'s kernel, a small proof checker.
- **Self-improving.** Q, the built-in agent, can turn work it has finished into a skill it uses again.
- **Sovereign.** It runs in your browser tab. Q calls only the models you allow.

## Try it

Nothing to install.

1. Open [gethologram.ai/space.html](https://gethologram.ai/space.html) and choose **New Project**.
2. In the terminal, run `prism-code init` to write a starter app.
3. Run `prism-code check` to prove its one theorem in your tab.

## How it works

1. **Describe.** You or an agent write a model in LexLean, a language whose claims can be proved.
2. **Prove.** Lean's kernel checks every theorem.
3. **Project.** The app is built from the model.
4. **Run.** The app opens by its κ. Bytes that do not match are refused.

## Status

Early, not yet a product.

- Hologram is not itself a neural network. It calls AI models, and separate rules decide what they may do.
- The single model is the goal. Today there are several, and much of Hologram's own code is [still written by hand](GOVERNANCE.md#g1-hologram-is-written-in-lexlean).
- The rules are proved. That the browser code follows them is tested, not proved.
- "Verified" means an app's bytes are intact and pass its own examples, not that its program is proved to follow its model.

See all [known limits](shell/README.md#known-limits).

## Check and build

Requires Node.js 22 or later. Run at the root:

```sh
npx prism-code@0.11.14 check   # prove every theorem
npx prism-code@0.11.14 build   # check, write the app, replay its examples
```

Test the browser code:

```sh
cd shell
npm run collect   # fetch the test apps
npm test
```

## Built on UOR Foundation

Hologram builds on open source work by the [UOR Foundation](https://uor.foundation) (Universal Object Reference), on [GitHub](https://github.com/UOR-Foundation):

- [LexLean](https://github.com/UOR-Foundation/lexlean): the language and compiler for models
- [PrismPM](https://github.com/UOR-Foundation/prismpm): the toolchain behind `prism-code`
- [kappa-registry](https://github.com/UOR-Foundation/kappa-registry): the storage layout Hologram follows

## Learn more

- [Documents by topic](docs/INDEX.md)
- [What is proved](CONFORMANCE.md)
- [The browser code](shell/README.md)
- [Contributing](.github/CONTRIBUTING.md), and the [rules for every change](AGENTS.md)
- [Governance](GOVERNANCE.md): the review process is NOT_ESTABLISHED

Some code and older documents use the former name, Holospace.

## Security

The private reporting channel is NOT_ESTABLISHED. Do not put vulnerability details in an issue. See [SECURITY.md](SECURITY.md).

## Licence

[MIT](LICENSE-MIT) or [Apache-2.0](LICENSE-APACHE), at your option. Vendored parts keep their own licences.
