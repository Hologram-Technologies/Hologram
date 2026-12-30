# Kernel trial: folder store as LexLean-generated Rust

This folder is a trial. It is not wired into the desktop app, the page, or any other running host.

The model is `src/Store.lex.tex`, `src/Command.lex.tex` and `src/Proofs.lex.tex`. LexLean 0.4.7 projects the production roots to `generated/rust-std/`. Those crates are generated. A rebuild from the model must give the same bytes.

The head rule that reuses `Kappa.Storage.pointerKept` and `Kappa.Release.wholeOrLast` is `model/network/hub/app/src/Kappa/KernelHead.lex.tex`. LexLean 0.4.7 refuses the hub project's `lexlean/project/1` schema, so that module was not checked, verified or projected in this trial.

`measure/` is the measurement harness. It is not running product code.
