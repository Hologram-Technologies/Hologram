<p align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="model/foundation/brand/generated/Hologram_Banner_White.svg">
  <img alt="Hologram" src="model/foundation/brand/generated/Hologram_Banner_Black.svg" width="655">
</picture>
</p>

<div align="center">

<h2>Next-gen open virtual infrastructure for self-verifying intelligence.</h2>

</div>

<p align="center">
  <a href="https://gethologram.ai/space.html">Try it</a> &nbsp;•&nbsp;
  <a href="docs/README.md">Docs</a> &nbsp;•&nbsp;
  <a href="https://github.com/Hologram-Technologies/Hologram/issues/new/choose">Report a problem</a>
</p>

<p align="center">
  <a href="https://github.com/Hologram-Technologies/Hologram/actions/workflows/shell-test.yml?query=branch%3Amain"><img src="https://github.com/Hologram-Technologies/Hologram/actions/workflows/shell-test.yml/badge.svg?branch=main" alt="The browser code's tests on main" /></a>
  &nbsp;
  <a href="model/foundation/sandbox/CONFORMANCE.md"><img src="https://img.shields.io/badge/Rules%20proved-Lean%204-302b28?style=flat&labelColor=e93b01" alt="Rules proved with Lean 4: each model's claims marked build" /></a>
  &nbsp;
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-Apache--2.0-302b28?style=flat&labelColor=151312&logo=apache&logoColor=white" alt="License: Apache-2.0" /></a>
  &nbsp;
  <a href="https://x.com/hologramfuture"><img src="https://img.shields.io/badge/Follow-000000?style=flat&logo=x&logoColor=white" alt="Follow Hologram on X" /></a>
</p>

<p align="center"><img src="model/foundation/brand/generated/Hologram_Readme_Demo.svg" alt="Creating a Hologram app and proving it with prism-code" width="760"></p>

**Hologram** is a computer that opens in a browser tab: apps, files, a terminal, Linux, and Q, an AI agent. There is nothing to install.

The line at the top is the aim: open infrastructure you run on your own devices, where every app and file is named by its κ, the BLAKE3 hash of its bytes, and anyone can check the rules marked as proved. Change one byte and the name no longer fits.

Hologram is early, not yet a product.

Its rules are written as models in LexLean, a language whose claims a computer can check. Lean, a proof checker, proves the claims marked as proved.

## Try it

1. Open [gethologram.ai/space.html](https://gethologram.ai/space.html) and choose **New Project**.
2. In the terminal, type `prism-code init`. It writes a starter app. `prism-code` is the tool that builds and checks Hologram apps.

Linux opens on a page of its own, the [System Console](https://gethologram.ai/console.html).

To check an app on your own computer, with Node.js 22 or later:

```sh
curl -O https://gethologram.ai/starter/app.holo
npx prism-code@latest verify app.holo
```

In Windows PowerShell, write `curl.exe` instead of `curl`.

`verify` proves the app's claims again from the model it carries. It cannot say that this is the file you meant to get: for that, compare its κ with one from someone you trust.

## How it is checked

| Part | What it does | Checked |
| --- | --- | --- |
| Opening an app | Decides whether a file may run under its name | [Rules proved](model/foundation/sandbox/CONFORMANCE.md) |
| Commands and WebAssembly programs | Decides which commands may run, and which files and network access a WebAssembly program is given | [Rules proved](model/compute/workspace/CONFORMANCE.md) |
| Node.js | Decides which packages and modules may load | [Rules proved](model/compute/runtime/CONFORMANCE.md) |
| Agents | Decides what Q and other agents may do | [Rules proved](model/foundation/agent/CONFORMANCE.md) |
| Links between devices | Decides who may connect and what they may see | [Rules proved](model/network/networking/CONFORMANCE.md) |
| Browser code | Carries out those decisions where it is connected to them | [Tested](hosts/web/README.md) |
| Desktop app | The same, in its own window | [Tested](hosts/desktop/README.md) |

"Proved" covers a rule as it is written. The browser code around the rules is tested, not proved. Some proved rules are not connected to the browser code yet. Each page linked as "Rules proved" gives the exact statements and marks what is still open. It does not say whether the browser code uses a rule yet.

On the Agents page, how Q reads your words and many features are marked open: tested or measured, not proved.

Much of Hologram's own code is still written by hand, and some of it still makes decisions of its own. A check counts it on every change; [the rule](GOVERNANCE.md#g1-hologram-is-written-in-lexlean) is that the count may only fall. Q is still being changed to use only what you allow.

You still have to trust your browser and device, that hand-written code, `prism-code`, Lean's proof checker, and whoever gave you the κ. See the [known limits](hosts/web/README.md#known-limits).

## Find your way

`model/` holds the rules, `hosts/` the code that carries them out, `services/` the websites and servers, `deploy/` releases and hosting, `tools/` the generators and checks, `docs/` the [documents](docs/README.md).

## Contribute

Bug reports and pull requests are welcome. Start with [Contributing](.github/CONTRIBUTING.md). [Governance](GOVERNANCE.md) names the owner and holds the rules.

Past projects are kept in [Hologram Labs](https://github.com/hologram-labs).

## Security

Found a security fault? Report it privately, never in an issue: [Security](SECURITY.md).

## Licence

[Apache-2.0](LICENSE). Some parts by others keep their own licences, listed in [Licensing](LICENSING.md). Hologram is built on [LexLean](https://github.com/UOR-Foundation/lexlean) and [PrismPM](https://github.com/UOR-Foundation/prismpm) from the [UOR Foundation](https://uor.foundation).
