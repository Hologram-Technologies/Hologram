# The ARM64 machine, as a LexLean model

This folder holds the model of an ARM64 computer: its instructions, memory, address translation, interrupt controller, timer and serial console. The model decides what each instruction does, using whole numbers only.

- `app/src/`: the model, its theorems and its stated examples, in LexLean.
- `model/ids.toml`: every claim, with the theorems that prove it. `CONFORMANCE.md` is generated from it.
- `features/suites/`: one scenario for each claim.

## Check it yourself

From a clone of this repository, with Node.js 22 or later:

```sh
node tools/place.mjs
cd model/compute/arm64
npx prism-code@0.11.15 build
```

The first command puts the shared modules and the word list where the model reads them. The last has Lean's kernel check every theorem and replays every stated example. A first run took 16 minutes and 3.6 GB of memory on one PC.

## What is not proved

- The Rust exported from this model, any program compiled from it, and any page that runs that program. Lean checks the model only.
- That the model agrees with Arm's manual in every case. Many claims are proved on listed examples, not for every value; each claim says which.
- Anything about speed.

## Licence

[Apache-2.0](../../../LICENSE), as [LICENSING.md](../../../LICENSING.md) says. `AGENTS.md`, `VERIFICATION.md`, `template-contract.json` and `template.lock` come unchanged from [UOR-Foundation/template](https://github.com/UOR-Foundation/template), under MIT or Apache-2.0.
