# Hologram

[![pages](https://github.com/Hologram-Technologies/Hologram/actions/workflows/pages.yml/badge.svg?branch=main)](https://github.com/Hologram-Technologies/Hologram/actions/workflows/pages.yml)
[![shell test](https://github.com/Hologram-Technologies/Hologram/actions/workflows/shell-test.yml/badge.svg?branch=main)](https://github.com/Hologram-Technologies/Hologram/actions/workflows/shell-test.yml)

**A self-verifying neural computer.**

Hologram aims to be hyperconverged infrastructure in one model. Hyperconverged means compute, storage and networking run as one system. The aim is a sovereign hybrid cloud, where your own keys decide what runs on your devices and in the cloud you choose, under rules anyone can check.

It rests on one idea: **describe the whole system in one model, prove its rules, and generate everything else.** Each piece is named by a hash of its bytes, so anyone can check it.

| | The aim | What works today |
| --- | --- | --- |
| **Compute** | Virtual machines and apps, on your devices or a hybrid cloud | Apps, Node.js and Linux, running in a browser tab |
| **Storage** | Volumes, images and backups, named by their content | Your files, kept in your browser |
| **Networking** | Encrypted networks between your devices and the cloud | Encrypted links between your tabs and devices |
| **Agents**, programs that act for you | Q, which acts only with your rights | Q calls only the AI models you allow |

## Try it

Nothing to install.

1. Open [gethologram.ai/space.html](https://gethologram.ai/space.html) and choose **New Project**.
2. In the terminal, run `prism-code init` to write a starter app.
3. Run `prism-code check` to prove its one theorem in your tab.

## How it works

1. **Describe.** You or an agent write a model in LexLean, a language whose claims can be proved.
2. **Prove.** [Lean](https://lean-lang.org)'s kernel, a small proof checker, checks every theorem.
3. **Generate.** The app is built from the model and named by its hash.
4. **Run.** The app opens by that name. If its bytes do not match, it is refused.

## Status

Early, not yet a product.

- **The aim is not built yet.** Today Hologram runs in a browser tab; the table's middle column is where it is going.
- **One model is the goal.** Today there are several, and much of Hologram's own code is [still written by hand](GOVERNANCE.md#g1-hologram-is-written-in-lexlean).
- **The rules are proved.** That the browser code follows them is tested, not proved.
- **"Verified"** means an app's bytes are intact and pass its own examples, not that its program is proved to follow its model.
- **Hologram is not itself a neural network.** It calls AI models, and separate rules decide what they may do.

See all [known limits](hosts/web/README.md#known-limits).

## Check and build

Requires Node.js 22 or later. Hologram's own model is in `model/foundation/sandbox`:

```sh
cd model/foundation/sandbox
npx prism-code@0.11.14 check   # prove every theorem
npx prism-code@0.11.14 build   # check, write the app, replay its examples
```

Test the browser code, from the repository's top folder:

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
- [What is proved](model/foundation/sandbox/CONFORMANCE.md)
- [The browser code](hosts/web/README.md)
- [Contributing](.github/CONTRIBUTING.md), and the [rules for every change](AGENTS.md)
- [Governance](GOVERNANCE.md): the review process is NOT_ESTABLISHED

Some code and older documents use the former name, Holospace.

## Security

The private reporting channel is NOT_ESTABLISHED. Do not put vulnerability details in an issue. See [SECURITY.md](SECURITY.md).

## Licence

Open source under [AGPL-3.0](LICENSE). To keep your changes closed, ask the UOR Foundation for a commercial licence. [LICENSING.md](LICENSING.md) says what each covers; vendored parts keep their own licences.
