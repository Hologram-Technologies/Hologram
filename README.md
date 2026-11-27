# Holospace kernel

The Holospace kernel is a Prism app. It decides every Holospace question in a proved LexLean model, one request and one answer each. Browser hosts such as [holospace-shell](https://github.com/Hologram-Technologies/holospace-shell) and Prism Foundry run it, and hold no rules of their own.

| Route | Kernel | Decides |
| --- | --- | --- |
| `verdict` | HK-01 `HolospaceLaunchVerdict` | whether an app is verified: seal, members, provenance, vectors, signature |
| `admission` | HK-02 `HolospaceAdmission` | whether bytes are taken under the name they were asked for |
| `isolation` | HK-03 `HolospaceIsolation` | whether one holospace may touch another's state |
| `gate` | HK-04 `HolospaceCapabilityGate` | whether a request is allowed, denied or asked, by grant |
| `lifecycle` | HK-05 `HolospaceLifecycle` | start, suspend, resume and terminate |
| (identity) | HK-06 `HolospaceIdentity` | a holospace's identity bytes, from architecture and definition digest |
| `build` | HK-07 `HolospaceBuildLoop` | whether a build replaces the running app, is kept, or must migrate |
| `workspace` | HK-08 `HolospaceWorkspace` | whether a file operation is ok, a conflict, or refused |
| `ide` | HK-09 `HolospaceIdeBoundary` | what Prism IDE may get from the holospace it was opened on |
| `imports` | HK-10 `HolospaceProgramImports` | which of a program's declared imports it is linked to |
| `process` | HK-11 `HolospaceProcess` | whether a process starts, and what is delivered, ended or ignored |
| `command` | HK-12 `HolospaceCommand` | whether a command line runs a builtin, a program from the table, or nothing |
| `route` | HK-13 `HolospaceRouting` | which build answers a request to a holospace's server |

`CONFORMANCE.md` lists every claim with the theorems that prove it. It is generated from `model/ids.toml`.

## Check, build and verify

The project is template contract 2. Node.js 22 or later and `prism-code` are all it needs. LexLean and Lean's kernel run in the same process as WebAssembly, with no container, server or host toolchain.

```
npx prism-code@0.11.5 check --json    # the model checks, every theorem is proved, the contract holds
npx prism-code@0.11.5 build --json    # check, then write app/.prism/build/holospace-kernel.holo and replay its vectors
npx prism-code@0.11.5 verify --json   # prove again, require the holo to be the build of the model, replay every vector
```

The `pages` workflow runs `build` and `verify` on every push and pull request. On `main`, it publishes the holo at https://hologram-technologies.github.io/holospace/app.holo with signed build provenance.

## Where things are

- `app/src/` holds the model: one module per kernel, its proofs beside it, and `Holospace.lex.tex`, which routes a request by its first word and carries the acceptance vectors.
- `model/ids.toml` is the claim register.
- `features/suites/holospace.feature` holds one scenario per claim.
- `docs/` explains the design, starting with `docs/KERNELS.md`.
- `AGENTS.md` sets the rules every change follows.

## Licence

MIT or Apache-2.0, at your option.
