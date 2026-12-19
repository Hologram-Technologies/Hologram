# Holo apps: what is needed, and whose decision each is

2026-12-08, holo-apps session. A proposal for the owner to carry. Nothing here is a decision, and nothing here has
been sent to a maintainer. "Owner" is the repository owner; "maintainer" is the LexLean maintainer or hologram-compute's.

## Open decisions for the owner

1. **Build it or not, and where.** The join (address, model, lanes) belongs in the Hologram shell beside
   `github.mjs`. This session wrote only notes and a prototype outside every repository.
2. **An origin per app.** The page lane is safe only if each app has its own origin. Either the wildcard static
   domain already open as D2 in WEBCONTAINERS-PARITY.md, or a custom scheme in the desktop app. The prototype's one
   shared origin must not ship.
3. **The first-run question.** My recommendation: a page app with no hosts starts unasked; anything with a host or
   a machine asks once per app address. Yours to set.
4. **Toolchain and image downloads by the product.** The machine lane fetches a base image (Alpine, 305 MB today)
   and, per kind, a toolchain. Which images Hologram names by default, and from which hosts, is yours. Nothing was
   fetched for this study.
5. **Sharing built pieces between people.** Off by default in the design (licences, and a built result cannot be
   checked by hashing). Whether to allow it for permissive licences with a signature is yours.
6. **A sign-in to GitHub** to lift 60 calls an hour and read private repositories: a token typed by the person and
   kept on the device. Yours.
7. **The browser-only person.** With the tab machine retired, a browser tab gets the page and Node lanes only; the
   machine lane needs the desktop app. Accept that, or keep a tab machine.
8. **Whether Holo Forge and the `holospace.lock.json` records in hologram-apps move to BLAKE3** and this record
   shape, or stay a separate older format.
9. **Whether the example may be shown.** It runs an unmodified copy of 2048 (MIT) from GitHub.

## From LexLean (maintainer's decisions; proposal only)

| Need | Why here | Today without it |
|---|---|---|
| A module shared between projects | the rules (`kind`, `lane`, `planOf`, the claims) are one text that every app's model must carry | the rules text is pasted into every app model; its address is compared by hand |
| A tagged release with a matching prism-code whose kernel path reads the snapshot format LexLean writes | the 7 claims were judged on a relabelled snapshot | "judged in this tab", with the gap stated |
| A certificate for ts-std code | the plan and policy that run are ts-std projections | "projected, no certificate" |
| Text values with any characters, and a stated escape rule | repository paths, commands and titles are arbitrary text | the model writer refuses anything outside a safe set of characters |
| An address type, or a checked text form | a BLAKE3 label is plain text in the model; nothing checks its form. Text equality exists (`prim equal`, by the LexLean coordinator; not used here yet) | the form is checked in fixed code |
| Induction in the tab's prover | "every plan this rule can make names only listed hosts" is a claim over all lists | claimed per app as a closed term, and checked again on the device by the `sound` root |
| A canonical form and address for a projected value | the plan's address is the start key; it must be the same on every device | the key would be made by hand-written canonical JSON |
| Named fields that reach the projected value | `App` has 10 positional fields, `Step` 8 constructors read by position in the runner. Records have named fields (LexLean coordinator); whether the projected value carries the names was not tried | positions kept in step by hand in `model.mjs` |
| Lists longer than a few thousand items in projected code | a file list in the model would overflow | the model holds one manifest address instead (this is also the better design) |
| Nat to text on ts-std | status sentences with numbers from the model. `UInt64` or `Int` with `format_decimal` works (LexLean coordinator) | numbers formatted in fixed code |
| A root's effects worked out, or named in the refusal all at once | the `sound` root was refused twice, once per missing effect (`recursion`, then `overflow`) | found by trial |

Not hit: rule tables over 12 rules (`kind` nests 10 tests and was judged), induction (claims here are closed terms
or linear arithmetic).

## From hologram-compute (its maintainers; proposal only)

| Need | Why |
|---|---|
| A general "keep a result under the address of its inputs and operation" call in the store | the start key; today that memo lives only inside the tensor executor |
| A path from `holospaces` image assembly (OCI layers, Dockerfile) into hologram-hv | Dockerfile and compose kinds; today assembly feeds the emulator and hv imports a ready disk |
| A second disk or an overlay per app over a shared base image | one base image, many apps, each sleeping under its own address |
| Egress words for a named host and port beyond 80 and 443 | databases and git over SSH; today refused |
| Lazy wake on Windows | a wake there reads every page first (theirs: 196 MB to 1.65 GB) |
| A lock across processes on the pack store | two apps sleeping at once (the Kubernetes track's finding) |
| The guest clock set at wake | builds and TLS inside the guest after a long sleep |
| hologram-hv in a release | the app can only ship a tagged engine |

## From the Hologram runtime and shell (owner, with the Hologram coordinator)

| Need | Why |
|---|---|
| `importGitHub` to rebuild folder tree ids up to the root tree | binds every byte to one id; 3 to 31 ms measured |
| The app record (`hologram/app/1`) and manifest (`hologram/tree/1`) accepted by the shell's opener | today the shell opens Prism holos only |
| The shell's service worker answering an app's files from the store by manifest | the page lane on the product's own store, not Cache Storage |
| The plan's `run` steps wired to `@holospace/api` (Node lane) and to `machine_run`, `machine_forward` (machine lane) | the two lanes not built here |
| The model's `hosts` as the one source for the frame's policy header and the machine's `allow` | one list, two enforcers |
| The engine's silent cap at 3,072 MiB made a stated answer | the model's `granted` must equal what the machine really gets |
| A `place` node kind for an app surface in the home page's tree (CONTRACT.md kind 13) and a card row | the card and window as a streamed view |

## Not needed

No server, relay or proxy of Hologram's. No new compiler target. No change to the LexLean language to ship the
page lane as built: it runs on build 8cc842abbc as it is, with the limits above stated on screen.

## Added after the Hologram coordinator's answer (2026-12-08; its reading of the shared map, not the owner's approval)

Nobody else is joining `importGitHub` to a run flow (on main it is used by `hosts/web/project.mjs` and `hosts/web/api.mjs`
only; no open PR touches it). Nearest work to stay clear of: Internet OS (PR 159, 174) and the Download session's
home page (draft PRs 211, 212). Nothing starts before app 0.3.1 and the hold on merges for PR 182.

Owners the coordinator proposes; none has accepted:

| Item | Proposed owner |
|---|---|
| `importGitHub` rebuilding tree ids; app and tree records in the opener; service worker answering from the store; Node lane wiring | Hologram core session |
| Machine lane (`machine_run`, `machine_forward`), the 3,072 MiB cap as a stated answer, guest clock at wake, lazy wake on Windows | Linux desktop session |
| The model's hosts as one source | Tauri (frame policy) and Linux desktop (machine allow-list); the rule goes in an existing kernel, not a new one |
| A `place` node for an app surface | the HTML5 session's CONTRACT.md with the Download session; "place" is proposed there, not agreed |
| A lock across processes on the pack store | already done as the Kubernetes track's finding: hologram-compute PR 216 refuses a second writer |
| An origin per app (decision 2) | no track owns it. D2 is an open owner action (`hosts/web/preview/zones.mjs` `DEFAULT_ZONES` is empty). A custom scheme would be the Tauri session's, and by its parity rule the plain tab must then have a form of it or refuse it by name |

Cautions that change this design's wording:

- **Records.** One store and one address rule. The app writes `{profile, sha256, kappa}` for a record and compares
  by SHA-256 today. The prototype's records carry `profile` (`hologram/app/1`, `hologram/tree/1`) and a BLAKE3
  address only; in the product they follow the app's rule. A git id is SHA-1 and stays a foreign kind beside a
  piece, never called a κ address.
- **Nothing judged on an untagged LexLean ships.** The 7 verdicts here rest on a relabelled snapshot (lexlean issue
  715), so they stay in notes.
- **Decision 7.** No emulator code is deleted until the owner says a replacement runs. A tab that cannot run the
  machine lane must refuse it by name; the prototype's page already says where it stops.
- **Decision 4.** A base image Hologram names by default carries the GPL source duty for the kernel in it; the
  owner has not answered that yet.
- **Decision 6.** A token is typed by the person only, never by a session.
- **This machine.** Memory is short; a heavy job follows the shared map's section 44.

LexLean needs: all but two repeat ones already in `hologram-needs-of-lexlean.md`. The two new ones were added
there under this session's name: text values with any characters under a stated escape rule; an address type.

## Added by the machine lane attempt (2026-12-08; proposal only)

For the owner: the run was done after your word, at 3.0 to 3.7 GB free and capped at 1 GB (RESULTS.md).

For hologram-hv (its maintainers):

| Need | Why |
|---|---|
| `hv run` able to write files into `/workspace` before the command (or a `put` command) | an app's tree goes in by address, not inside a shell argument |
| A port forward without a screen | a server app in the guest reached from the host |
| The agent's protocol version in the snapshot, and a refusal on mismatch | an old snapshot answers every command with exit 0 and nothing |
| The guest clock set at wake | already listed; seen here (two days behind) |
| `hv run --sleep` refused by a build that cannot do it | the 6 December build ran the command and kept nothing, with exit 0 |

## Added with the recipes in the model (2026-12-08; proposal only)

For the owner:

- **The hourly limit was hit for real** while trying a third repository: 60 calls an hour per network address,
  shared by every session and every Hologram tab behind that address. A first start costs 2. Decision 6 (a token the
  person types) is what lifts it to 5,000. Without it, "any repository, it just works" fails after about 30 first
  starts an hour, or sooner on a shared address.
- **The recipe tables are now the place where operations choices live** (hosts, commands per kind). Who may change
  them, and how a change is reviewed, is yours; today they are one text in this notes folder.

For LexLean (added to nothing upstream; for the coordinator's list):

| Need | Why |
|---|---|
| A root's effects follow what it calls | adding `count` inside `planOf` made the `plan` root ineligible until `recursion` and `overflow` were added by hand |
| The formatter's trailing-space rule fixed on write, or all lines named in one refusal | a generated table was refused line by line |
| A table (kind to text) as a first-class form | four tables are nested if-chains of 6 to 8 tests |

## Added by the Node lane (2026-12-08; proposal only)

For the owner:

- **Who joins `plan.mjs` to the IDE page.** It is about 10 lines in `hosts/web/project.mjs`, which is the Hologram core
  session's file. I have not edited it and have not asked that session to.
- **GitHub without the API in the desktop app.** A desktop app is not held to a page's cross-origin rules, so it
  could read a repository over git's own transport, which has no 60-an-hour limit and gives the commit object
  itself (closing the one binding this prototype takes on GitHub's word). A tab cannot. Whether the desktop app
  takes that second route is yours; by the parity rule the tab would keep the API route and say so.

For the Hologram shell (its session):

| Need | Why |
|---|---|
| `install: { fetch }` documented as the egress point, or the `egress` kernel wired to it | today the gate is a fetch I pass; the shell's own `egress` for the registry is listed as not done |
| `persist` taking a store key that is an address (a tree name is 63 characters at most, an address is 71) | the start key is cut to 48 hex characters to fit |
| A public "restore only if kept" answer from `boot` | the runner must know whether the tree came back before it skips the install |

## Added by the speed work (2026-12-08; proposal only)

For LexLean (for the coordinator's list; nothing sent):

| Need | Why |
|---|---|
| Roots with parameters as a documented, supported use | the whole speed-up rests on projecting `kind`, `lane`, `hostsOf`, `planOf`, `listed`, `count`, `granted` once and calling them with facts; it works on build 8cc842abbc, but I found no statement that it is meant to |
| Root package names taken from mixed-case definition names | `hostsOf` was refused as a crate name until the package name was lower-cased by hand |
| A statement that a root applied to arguments equals the closed term's projection | here it is checked by running both for 11 kinds, which is a test, not a claim anyone judged |

For the owner: a resolution kept by address means the second app gets the first app's package versions. Whether
that is on by default, and how a person sees it, is yours.

## Added by the real repository run (2026-12-08; proposal only)

For the Hologram shell (its session; found, not fixed):

| Need | Why |
|---|---|
| `stream`'s `Stream` (and the classes under it) callable without `new`, as Node's are | `send`, under `express.static`, does `Stream.call(this)`; every static file of a real Express app answered 500 |
| A starter in the shell's suite that serves static files through Express | the five server starters pass and none met this |

For the owner: the desktop app taking git's own transport is now shown to work in Node (`git-read.mjs`, 96 lines,
no dependency beyond Node's zlib and SHA-1). In the Tauri app the two requests would go through the app's own
fetch; that part is not built.
