# Contributing

Bug reports, corrections and pull requests are welcome. The same rules hold for people and agents.

**Found a bug?** [Open an issue](https://github.com/Hologram-Technologies/Hologram/issues/new/choose).

**Found a security fault?** Report it privately: [Security](../SECURITY.md).

## Find the right file

Much of Hologram is generated, so change the source and not the result.

A project is a folder under `model/` with its model in LexLean, a language whose claims a computer can check, its list of claims, its examples, and a generated `CONFORMANCE.md`. `prism-code` is the tool that builds and checks it.

| To change | Edit | Not |
| --- | --- | --- |
| What Hologram allows, refuses or answers | The project's model in `app/src`, its claim in `model/ids.toml`, its example in `features/suites` | The code that carries it out |
| A `CONFORMANCE.md` | The same model, then build | The page |
| The main README, Security or this page | `model/foundation/brand/app/src/Readme.lex.tex`, then print the page as shown below | The page |
| The `Home`, `Skill` or `SurfaceKit` folder of a project | The same folder in `model/network/hub/app/src` | The copy that `tools/place.mjs` puts in the project |
| Another document | The document | |
| Hand-written code | Do not add any. New behaviour starts in the LexLean model; running code is generated from it. What is here may only fall ([rule G1](../GOVERNANCE.md#g1-hologram-is-written-in-lexlean)) | |

[AGENTS.md](../AGENTS.md) has the full rules.

## Check your change

You need git and Node.js 22 or later. Check with `npx prism-code@0.11.15`, the version named as `prismCode` in [toolchain-pin.mjs](../hosts/web/toolchain-pin.mjs), so that you check with the same tool as the site. The README uses `npx prism-code@latest` so a person verifying a downloaded app gets the current public release; this repository pins one version so every check is the same. On Windows, use Git Bash.

For a model, from the repository's top folder:

```sh
node tools/place.mjs              # puts shared files in place; run it again before each check or build
cd model/foundation/brand         # the project you changed
npx prism-code@0.11.15 check      # Lean proves every theorem
npx prism-code@0.11.15 build      # writes CONFORMANCE.md and the app, replays the examples
```

To print the main README, still in `model/foundation/brand`:

```sh
npx prism-code@0.11.15 eval readme --json > page.json
node -p 'JSON.parse(require("fs").readFileSync("page.json", "utf8")).summary.answers[0].response.slice(0, -1)' > ../../../README.md
rm page.json
```

For the other two pages, ask for `security` or `contributing`, and write to `SECURITY.md` or `.github/CONTRIBUTING.md`.

For the browser code, from the repository's top folder:

```sh
cd hosts/web
npm run collect                   # fetches the test apps
npm test
```

Then break your change on purpose and see the check refuse it. A check that cannot fail shows nothing.

## Open a pull request

1. Make a branch: `git checkout -b describe-the-change`.
2. Commit: `git add` the files you changed, then `git commit`.
3. Open the pull request as a draft. The browser tests and the full model build wait until it is ready.
4. Say what changed, what you checked, and what you did not.
5. Mark it ready when it is finished. GitHub starts the checks your files need; on your first pull request they wait until a maintainer starts them. Fix any that fail because of your change.

[Governance](../GOVERNANCE.md) names the owner. We do not promise a review time.

## Licence

What you contribute is offered under the licence of the part you change: [Apache-2.0](../LICENSE), unless [Licensing](../LICENSING.md) names another for that part.
