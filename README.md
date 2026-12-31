<p align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="model/foundation/brand/generated/Hologram_Banner_White.svg">
  <img alt="Hologram" src="model/foundation/brand/generated/Hologram_Banner_Black.svg" width="1012">
</picture>
</p>

<div align="center">

<h2>What if you could check your computer, instead of trusting it?</h2>

</div>

<p align="center">
  <a href="https://gethologram.ai/space.html">Try it</a> &nbsp;•&nbsp;
  <a href="https://github.com/Hologram-Technologies/Hologram/releases/tag/desktop-preview-v0.4.0-preview.2">Windows preview</a> &nbsp;•&nbsp;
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

<p align="center"><img src="model/foundation/brand/film/Hologram_Start.webp" alt="Hologram starting: the dotted H lights up on a dark screen, the login shows Your Sovereign Intelligence, Access is pressed, and the desktop builds around the same picture and says Good morning, Ada." width="1012"><br>A design preview: the Windows preview does not look like this yet. Picture: Pawel Czerwinski, Unsplash.</p>

Everything in Hologram is meant to be named by a fingerprint of its contents, shown as κ. Change one byte, and the name no longer matches. The main rules for what an app may do are written so that a computer can prove them.

**Hologram** is your own computer that you can check instead of trust, with apps, files, a terminal, Linux and Q, an AI agent. Its apps, files and terminal open in a browser tab, with nothing to install. The app for Windows starts real, unmodified Linux on your own processor. It is early, not yet a finished product.

## What works today

**In a browser tab**

1. Open [gethologram.ai/space.html](https://gethologram.ai/space.html) and choose **New Project**.
2. In the terminal, type `prism-code init`. It makes a starter app. `prism-code` is the tool that builds and checks Hologram apps.

Linux opens on a page of its own, the [System Console](https://gethologram.ai/console.html).

**On Windows, as an early preview**

The [preview for Windows](https://github.com/Hologram-Technologies/Hologram/releases/tag/desktop-preview-v0.4.0-preview.2) starts Alpine Linux on your own processor. It is not signed yet, so Windows will warn you, and it has limits. Read its page before you install it.

**Check an app on your own computer**, with Node.js 22 or later:

```sh
curl -O https://gethologram.ai/starter/app.holo
npx prism-code@latest verify app.holo
```

In Windows PowerShell, write `curl.exe` instead of `curl`.

`verify` reads the rules carried in the file and proves them again on your computer. It cannot tell you that this is the file you meant to get. For that, compare its κ with one from someone you trust.

## Run or change it from this repo

You need git and Node.js 22 or later.

```sh
git clone https://github.com/Hologram-Technologies/Hologram.git
cd Hologram
cd hosts/web
npm run collect
npm test
```

Open the pages from this clone with [Run it](hosts/web/README.md#run-it). Change Hologram with [Contributing](.github/CONTRIBUTING.md).

## What is planned

Not there yet:

- Signing in with one Prism ID, and a Linux for each person.
- A new window that you can change by saying what should be different, with widgets and undo.
- Passing a task, a game or a workspace to a person or an agent, with what they may do and until when.
- Linux drawing on the graphics card.
- A signed release for Windows, then Mac, Linux and ARM.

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

"Proved" means that a computer has checked the rule exactly as it is written. The rules are written in LexLean, a language made for this, and checked by Lean, a program that checks proofs. The browser code around the rules is tested, not proved, and some proved rules are not connected to it yet. Each "Rules proved" page gives the exact statements and marks what is still open. It does not say whether the browser code uses a rule yet.

For agents, much is still open: how Q reads your words and many of its features are tested or measured, not proved. Q is still being changed to use only what you allow.

Much of Hologram's own code is still written by hand, and some of it still makes decisions of its own. A check counts it on every change, and [the rule](GOVERNANCE.md#g1-hologram-is-written-in-lexlean) is that the count may only fall.

So you still have to trust your browser and device, that hand-written code, `prism-code`, Lean, and whoever gave you the κ. See the [known limits](hosts/web/README.md#known-limits).

## Find your way

`model/` holds the rules, `hosts/` the code that carries them out, `services/` the websites and servers, `deploy/` releases and hosting, `tools/` the generators and checks, and `docs/` the [documents](docs/README.md).

Earlier projects are kept in [Hologram Labs](https://github.com/hologram-labs).

## Contribute

Bug reports and pull requests are welcome. Start with [Contributing](.github/CONTRIBUTING.md). [Governance](GOVERNANCE.md) names the owner and holds the rules.

Found a security problem? Report it privately, never in an issue: [Security](SECURITY.md).

## Licence

[Apache-2.0](LICENSE). Some parts by others keep their own licences, listed in [Licensing](LICENSING.md). Hologram is built on [LexLean](https://github.com/UOR-Foundation/lexlean) and [PrismPM](https://github.com/UOR-Foundation/prismpm) from the [UOR Foundation](https://uor.foundation).
