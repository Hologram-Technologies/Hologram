#!/usr/bin/env bash
# What a run of `shell test` is, decided from the event before any job that costs a runner starts. After
# UOR-Foundation/lexlean's .github/ci-plan.sh, cut to what this repository needs. Writes to $GITHUB_OUTPUT:
#
#   tests=true|false     the shell's Node tests (the `node` and `shell` jobs)
#   browsers=true|false  Chromium's jobs and the cold-open measurement
#   others=true|false    Firefox's and WebKit's jobs: the daily run and a request alone
#   docs=true|false      a pull request that changes documents alone: the self-edit browser test is all it runs
#   why=<one line>       said in the job's summary
#   kappa=blake3:<hex>   the κ of this run's inputs (.github/ci-kappa.mjs): the repository's tree and the runner image
#   browsersKappa=...    the κ of what the browser tests read (browsers-tree.sh)
#   whole=true|false     every job a push to main asks for is asked for, or already passed on its inputs: a pass then keeps
#                        the whole mark
#
# - A draft pull request, or one whose base is not `main` (a stacked one: it cannot land on main, and the pull request
#   that carries the stack into main runs everything), runs the Node tests alone. A head pushed again before it is
#   final then costs one job, not five.
# - A ready pull request into `main` that changes documents alone (every path under docs/, or a .md file outside
#   shell/ that is no kernel's CONFORMANCE.md, which a model derives) runs the self-edit browser test alone: it is the
#   one test that reads the whole tree, documents among them (owner, 2026-12-07: "Yes, skip docs"). No other test
#   reads docs/. CHANGED, when set, stands in for the pull request's changed paths, one per line.
# - A ready pull request into `main` that changes the hub project alone runs the Node tests alone (owner, 2026-12-14:
#   "Yes, skip them"). The hub project is the hosts gate's own scope, hub/, services/dashboard/, services/payments/ and tools/hub/, with
#   holohub/, holohub.io's hosts beside the hub's model (owner, 2026-12-14: "proceed"), and
#   with it any file under .github/ but this workflow's own four (this script, ci-kappa.mjs, browsers-tree.sh, shell-test.yml): no
#   browser test opens a file from there, and such a pull request answers to the hub's own checks (hub-model,
#   hub-hosts, foundation-once). The engine's two folders, engine/ and kernels-trial/, are held the same way (owner,
#   2026-12-14: "Yes, open that PR"): nothing under shell/ reads a file from them, and such a pull request answers
#   to the engine's own workflow (r4-kernel-lift.yml), which runs on every ready pull request that touches them. One path
#   anywhere else, shell/ or a project the shell builds from, runs everything.
#   A signed release's files, deploy/releases/, are held the same way: no browser test reads them, and the release gate
#   (tools/release-gate.mjs) judges them. The channel's pin, deploy/release-channel.json, is not: it runs everything.
# - A draft that changes documents alone runs nothing: its Node tests read none of them, and marking it ready runs the
#   self-edit browser test (owner, 2026-12-27).
# - Any other ready pull request into `main` runs the Node tests and Chromium (owner, 2026-12-27: no need to test
#   everything for every pull request).
# - A request (workflow_dispatch) runs everything, Firefox and WebKit with it, nothing reused. One is made on the commit a
#   release is cut from, since no mark below says a word about Firefox or WebKit.
# - The daily run (schedule) is a request nobody has to make: everything, nothing reused.
# - Any run but those two whose κ a run of this workflow already passed whole runs nothing: the inputs are the ones that
#   run tested. The `qualification` job keeps the mark of a whole pass, an artifact named shell-test-pass-<κ hex>, which
#   any later run of the repository finds, on a pull request, on main, after a squash or rebase merge or a re-push.
# - The Node tests have a mark of their own, shell-node-pass-<κ hex>, kept when they pass whatever the browsers say: any
#   run but a request and the daily one leaves them out when it finds it. pages.yml asks the same before it runs them on main.
# - Chromium has one too, shell-browsers-pass-<κ hex>, over only the files a browser test may read (browsers-tree.sh:
#   the tree less the folders named above). A pass outlives a change to the hub or the engine: a head brought
#   up to a main that moved there, and main after that merge, do not run the browsers again.
# - A push to `main` is held to the same marks and nothing else. A merge whose tree is the one its pull request's run
#   tested has that run's κ, and runs nothing. Only a pass at the first try keeps a mark (shell-test.yml, qualification),
#   so a merge after a re-run is tested again on main.
#
# test/ci-plan.test.mjs runs this against planted events. PASSED, NODE_PASSED and BROWSERS_PASSED
# (the run that kept the mark, whole, of the Node tests or of the browsers, or empty), when set, stand in for GitHub's answers; KAPPA for the κ.
set -euo pipefail
event=${EVENT:?EVENT names the workflow event}
draft=${DRAFT:-}
base=${BASE:-}
repo=${REPO:-}
out=${GITHUB_OUTPUT:-/dev/stdout}
summary=${GITHUB_STEP_SUMMARY:-/dev/null}
kappa=${KAPPA:-$(node "$(dirname "${BASH_SOURCE[0]}")/ci-kappa.mjs")}
here=$(dirname "${BASH_SOURCE[0]}")
browsers_kappa=${BROWSERS_KAPPA:-$(node "$here/ci-kappa.mjs" "$(bash "$here/browsers-tree.sh")")}

emit() {
  printf 'tests=%s\nbrowsers=%s\nwhy=%s\nkappa=%s\ndocs=%s\nbrowsersKappa=%s\nwhole=%s\nothers=%s\n' "$1" "$2" "$3" "$kappa" "${4:-false}" "$browsers_kappa" "${5:-false}" "${6:-false}" >> "$out"
  printf '%s\n' "$3" >> "$summary"
}

# Whether every path a pull request changes is a document no test but self-edit reads. The pull request's commit is
# the merge of its head into its base, so its first parent is the base.
documents_only() {
  local changed path
  if [ -n "${CHANGED+x}" ]; then changed=$CHANGED
  else changed=$(git diff --name-only HEAD^1 HEAD) || return 1
  fi
  [ -n "$changed" ] || return 1
  while IFS= read -r path; do
    [ -n "$path" ] || continue
    case "$path" in
      docs/*) ;;
      hosts/web/*|CONFORMANCE.md|*/CONFORMANCE.md) return 1 ;;
      *.md) ;;
      *) return 1 ;;
    esac
  done <<< "$changed"
}

# Whether every path a pull request changes is the hub project's, the engine's, a signed release's, or a file under .github/ that this
# workflow does not run from.
hub_only() {
  local changed path
  if [ -n "${CHANGED+x}" ]; then changed=$CHANGED
  else changed=$(git diff --name-only HEAD^1 HEAD) || return 1
  fi
  [ -n "$changed" ] || return 1
  while IFS= read -r path; do
    [ -n "$path" ] || continue
    case "$path" in
      .github/ci-plan.sh|.github/ci-kappa.mjs|.github/browsers-tree.sh|.github/workflows/shell-test.yml) return 1 ;;
      model/network/hub/*|services/holohub/*|services/dashboard/*|services/payments/*|tools/hub/*|model/compute/engine/*|model/compute/machine/*|tools/engine-harness/*|deploy/releases/*|.github/*) ;;
      *) return 1 ;;
    esac
  done <<< "$changed"
}

# A request and the daily run reuse nothing: they are how a fault that comes and goes is still met.
reuse=true
case "$event" in workflow_dispatch|schedule) reuse=false ;; esac

# The run that kept the mark $1 on the inputs of κ $2 (an unexpired $1-<κ hex>: shell-test-pass, shell-node-pass or
# shell-browsers-pass), or nothing; $3 stands in for GitHub's answer when it is given. Only a
# run of this repository's own code counts: a fork's pull request runs its own workflow and could upload any mark.
# A mark holds the record its name is the κ of (ci-kappa.mjs --record): it counts only when that record hashes to the
# name. A mark of the older form, which holds only its name, does not count; one whose record does not hash to its name
# is refused, and the plan fails (refused_marks).
refused="${RUNNER_TEMP:-${TMPDIR:-/tmp}}/kappa-refused-$$"
passed_mark() {
  local found id kept
  # The stand-in ($3, from PASSED, NODE_PASSED or BROWSERS_PASSED) is test/ci-plan.test.mjs's alone: the two workflows
  # that run this script, shell-test.yml (plan) and pages.yml (release), set none of the three, so no workflow run
  # reaches this path, and every run's found mark goes through the check below.
  if [ "$#" = 3 ]; then found=$3
  else
    read -r found id < <(gh api "repos/$repo/actions/artifacts?name=$1-${2#blake3:}&per_page=5" \
      --jq "[.artifacts[] | select(.expired == false and .workflow_run.head_repository_id == ${REPO_ID:?REPO_ID names the repository by id})][0] // empty | \"\\(.workflow_run.id) \\(.id)\"") || return 1
    [ -n "$found" ] || return 1
    kept=$(mktemp -d)
    gh api "repos/$repo/actions/artifacts/$id/zip" > "$kept/mark.zip" && unzip -q -o "$kept/mark.zip" -d "$kept" || return 1
    [ -f "$kept/record" ] || return 1
    if [ "$(node "$here/ci-kappa.mjs" --of "$kept/record")" != "$2" ]; then
      echo "::error::mark $1-${2#blake3:} of run $found holds a record that is not its κ" >&2
      touch "$refused"
      return 1
    fi
    echo "$1: mark of run $found holds its record: BLAKE3 equals its name" >&2
  fi
  [ -n "$found" ] && printf '%s\n' "$found"
}
# A refused mark fails the plan: what a pass mark says must never be taken when its record says otherwise.
refused_marks() { [ ! -e "$refused" ] || exit 1; }

found_whole=false
if [ "$reuse" = true ] && run=$(passed_mark shell-test-pass "$kappa" ${PASSED+"$PASSED"}); then found_whole=true; fi
refused_marks
if [ "$found_whole" = true ]; then
  emit false false "These inputs, ${kappa:0:19}…, passed whole in run $run of this workflow: nothing is run again."
  exit 0
fi

# Whether the Node tests are to run: not on inputs they already passed, on any event but a request.
node=true
kept=""
if [ "$reuse" = true ] && run=$(passed_mark shell-node-pass "$kappa" ${NODE_PASSED+"$NODE_PASSED"}); then
  node=false
  kept=" The Node tests passed on these inputs in run $run, kept as $kappa: reused, not run again."
fi
# Whether the browsers are, the same way, over what they read.
engines=true
if [ "$reuse" = true ] && run=$(passed_mark shell-browsers-pass "$browsers_kappa" ${BROWSERS_PASSED+"$BROWSERS_PASSED"}); then
  engines=false
  kept="$kept The browsers passed on every file they read in run $run, kept as $browsers_kappa: reused, not run again."
fi
refused_marks

case "$event" in
  pull_request)
    if [ "$draft" = true ] && [ "$base" = main ] && documents_only; then emit false false "A draft pull request that changes documents alone: nothing. Marking it ready runs the self-edit browser test."
    elif [ "$draft" = true ]; then emit "$node" false "A draft pull request: the Node tests alone. Marking it ready runs the browsers.$kept"
    elif [ "$base" != main ]; then emit "$node" false "A pull request into $base, not main: the Node tests alone. The pull request that carries it into main runs the browsers.$kept"
    elif documents_only; then emit false false "A ready pull request into main that changes documents alone: the self-edit browser test alone, which reads the whole tree." true
    elif hub_only; then emit "$node" false "A ready pull request into main that changes the hub project or the engine alone, or a signed release's files: the Node tests alone. Their own checks answer for it.$kept"
    else emit "$node" "$engines" "A ready pull request into main: the Node tests and Chromium. Firefox and WebKit run daily and on a request.$kept" false true
    fi ;;
  push)
    emit "$node" "$engines" "A push to main: the Node tests and Chromium. Firefox and WebKit run daily and on a request.$kept" false true ;;
  *) emit true true "A request or the daily run: every job in every browser, nothing reused." false true true ;;
esac
