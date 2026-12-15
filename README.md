# Hologram

[![pages](https://github.com/Hologram-Technologies/Hologram/actions/workflows/pages.yml/badge.svg?branch=main)](https://github.com/Hologram-Technologies/Hologram/actions/workflows/pages.yml)
[![shell test](https://github.com/Hologram-Technologies/Hologram/actions/workflows/shell-test.yml/badge.svg?branch=main)](https://github.com/Hologram-Technologies/Hologram/actions/workflows/shell-test.yml)

**Self-verifying neural computer for humans and agents.**

Hologram brings storage, compute, networking and AI agents together in one virtual computer.

It is designed around one model, written in LexLean, a language whose claims can be proved. All code is to be generated from that model, as objects named by a hash of their bytes, their κ, so anyone can check them.

| Part | Today |
| --- | --- |
| **Storage** | Keeps your files in your browser as objects named by κ |
| **Compute** | Runs apps, Node.js and Linux in the tab; the desktop app can run Linux on your computer's own hypervisor (measured only on KVM, Linux's own, so far) |
| **Networking** | Links your tabs and devices over sealed connections |
| **Agents** | Q, the built-in agent, calls only the models you allow and can turn finished work into a skill |
| **Proof** | [Lean](https://lean-lang.org)'s kernel, a small proof checker, checks the proofs of Hologram's rules |

It joins three ideas: a [neural computer](https://metauto.ai/neuralcomputer/), where abilities stay installed; a [model-centric runtime](https://ieeexplore.ieee.org/document/5741250), where software runs from models that can change as it runs; and hyperconverged infrastructure, where storage, compute and networking are one system, as in [Harvester](https://harvesterhci.io/).

## Try it

Nothing to install.

1. Open [gethologram.ai/space.html](https://gethologram.ai/space.html) and choose **New Project**.
2. In the terminal, run `prism-code init` to write a starter app.
3. Run `prism-code check` to prove its one theorem in your tab.

## How it works

1. **Describe.** You or an agent write a model in LexLean.
2. **Prove.** Lean's kernel checks every theorem.
3. **Project.** The app is built from the model.
4. **Run.** The app opens by its κ. Bytes that do not match are refused.

## Status

Early, not yet a product.

- Hologram is not itself a neural network. It calls AI models, and separate rules decide what they may do.
- One model is the goal. Today there are several, and much of Hologram's own code is [still written by hand](GOVERNANCE.md#g1-hologram-is-written-in-lexlean).
- It does not replace server infrastructure such as Harvester.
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
