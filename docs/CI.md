# How the checks run, and what a run costs

Written 2026-12-03, after a day on which five sessions pushed to about twenty pull requests and the runners fell an hour and more behind: about a hundred runs waited, half of them for commits that were no longer the head of their branch. The changes below are taken from how UOR-Foundation/lexlean runs its gate (`.github/workflows/ci.yml` and `.github/ci-plan.sh` there), cut to this repository.

## The rules

1. **A newer head takes the place of the older one's run.** `shell test` had no concurrency rule, so every push kept its run. Both workflows now group runs by ref and, on a pull request, cancel the run of the head before it. On `main` nothing running is cut short.
2. **What a run is, is decided before it costs a runner.** `shell test` begins with a `plan` job (`.github/ci-plan.sh`):
   - a draft pull request, or one whose base is not `main`, runs the Node tests alone. A stacked pull request cannot land on `main`; the one that carries the stack into `main` runs everything. Marking a draft ready runs everything.
   - a ready pull request into `main`, and a request, run every job.
   - a push to `main` that merges a head whose tree it equals (the pull request already held `main`), where the whole workflow passed on that head, runs nothing: the tree is the one that run tested, and the plan names the run. Any other push runs every job.
3. **The cheap job first.** The three browser jobs and the cold-open measurement start once the Node tests pass. A change those refuse costs one runner, not five.
4. **Each workflow proves what only it can.** On a pull request `pages` (four kernels built and verified, about 45 minutes) runs only when a kernel's model or registers, the tools that write them, the pinned kernels or toolchain, or the workflow itself changed. A pull request that changes only the shell or documents does not build four unchanged kernels again; its Node tests are `shell test`'s. On `main` every push still builds and publishes. A change to the shell's documents alone runs nothing.
5. **Every job has a time limit**, so a hung runner is given back.
6. **Actions are named by commit**, with the release beside it, as `pages` already did. Some workflows still name actions by version.

`hosts/web/test/ci-plan.test.mjs` holds rule 2 against planted events in a repository made for the test: a merge whose tree differs, a head whose earlier run skipped or failed a browser, and a head with no run are each run whole.

## Kernels built once per κ

A kernel's verified build is kept in the Actions cache under the κ of its inputs (`tools/derive.mjs --kappa`, by `scopedKappa` in `.github/ci-kappa.mjs`): git's content address of its folder as it will be built (its router rendered), its generator and the modules that one imports, and prism-code, Node.js and zlib. `pages` keeps each kernel from `main` only, after every gate passed and only when the build left its sources as they were; `derive` and `pages` on a pull request fetch it (`.github/actions/kernel-kappa`), and a kernel whose κ matches is pinned from that build, not built and proved again. The log names the run that built it. `main` still builds and verifies every kernel, so each holo it publishes and signs was proved in that run. Each kept build is about 2 MB.

`hosts/web/test/kernel-kappa.test.mjs` holds the κ and the reuse in a repository made for the test. Planted on 2026-12-10: a κ without the generator's imports (`generatorOf` returning the generator alone) failed "a kernel's κ changes with its sources, its generator and what that imports" at "a module the generator imports moves it"; a reuse without the label check (`passOf` returning the record whatever the holo's bytes) failed "a kept build is reused only for its own κ" at "a holo that is not the bytes of its label". Both pass again with the code restored (`node --test hosts/web/test/kernel-kappa.test.mjs`).

## What this does not do

- **It does not make a run faster.** A whole run is still five jobs of up to 45 minutes.
- **A merge that conflicts is still a new head.** When a merge to `main` conflicts another pull request, that one is merged with `main` again and runs again. Landing pull requests in one pass, and keeping lists that every pull request appends to (the test lists in `hosts/web/package.json`) one entry to a line, would cut that; neither is done here.
- **No merge queue.** GitHub's would test each pull request on top of the ones before it, once. It needs a branch rule the owner sets.
- **One check is required.** On `main` it is `qualification`, from `shell test`. The rest are not required by a rule.

## For whoever pushes

- Open a pull request as a draft until it is meant to land: each push then costs one job.
- Base a stacked pull request on the branch below it, not on `main`: it then costs one job, and the bottom of the stack carries the whole run.
- Do not merge `main` into a branch only to keep it current. Merge when it conflicts or when it is about to land.
