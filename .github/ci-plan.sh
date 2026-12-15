#!/usr/bin/env bash
# What a run of `shell test` is, decided from the event before any job that costs a runner starts. After
# UOR-Foundation/lexlean's .github/ci-plan.sh, cut to what this repository needs. Writes to $GITHUB_OUTPUT:
#
#   tests=true|false     the shell's Node tests (the `node` and `shell` jobs)
#   browsers=true|false  the three browser jobs and the cold-open measurement
#   docs=true|false      a pull request that changes documents alone: the self-edit browser test is all it runs
#   why=<one line>       said in the job's summary
#   kappa=blake3:<hex>   the κ of this run's inputs (.github/ci-kappa.mjs): the repository's tree and the runner image
#   browsersKappa=...    the κ of what the browser tests read (ci-kappa.mjs --browsers)
#   whole=true|false     every job is asked for, or already passed on its inputs: a pass then keeps the whole mark
#
# - A draft pull request, or one whose base is not `main` (a stacked one: it cannot land on main, and the pull request
#   that carries the stack into main runs everything), runs the Node tests alone. A head pushed again before it is
#   final then costs one job, not five.
# - A ready pull request into `main` that changes documents alone (every path under docs/, or a .md file outside
#   shell/ that is no kernel's CONFORMANCE.md, which a model derives) runs the self-edit browser test alone: it is the
#   one test that reads the whole tree, documents among them (owner, 2026-12-07: "Yes, skip docs"). No other test
#   reads docs/. CHANGED, when set, stands in for the pull request's changed paths, one per line.
# - A ready pull request into `main` that changes the hub project alone runs the Node tests alone (owner, 2026-12-14:
#   "Yes, skip them"). The hub project is the hosts gate's own scope, hub/, dashboard/, payments/ and tools/hub/, with
#   holohub/, holohub.io's hosts beside the hub's model (owner, 2026-12-14: "proceed"), and
#   with it any file under .github/ but this workflow's own three (this script, ci-kappa.mjs, shell-test.yml): no
#   browser test opens a file from there, and such a pull request answers to the hub's own checks (hub-model,
#   hub-hosts, foundation-once). The engine's two folders, engine/ and kernels-trial/, are held the same way (owner,
#   2026-12-14: "Yes, open that PR"): nothing under shell/ reads a file from them, and such a pull request answers
#   to the engine's own workflow (r4-kernel-lift.yml), which runs on every pull request that touches them. One path
#   anywhere else, shell/ or a project the shell builds from, runs everything.
#   A signed release's files, deploy/releases/, are held the same way: no browser test reads them, and the release gate
#   (tools/release-gate.mjs) judges them. The channel's pin, deploy/release-channel.json, is not: it runs everything.
# - Any other ready pull request into `main`, and a request (workflow_dispatch), run everything.
# - The daily run (schedule) is a request nobody has to make: everything, nothing reused.
# - Any run but those two whose κ a run of this workflow already passed whole runs nothing: the inputs are the ones that
#   run tested. The `qualification` job keeps the mark of a whole pass, an artifact named shell-test-pass-<κ hex>, which
#   any later run of the repository finds, on a pull request, on main, after a squash or rebase merge or a re-push.
# - The Node tests have a mark of their own, shell-node-pass-<κ hex>, kept when they pass whatever the browsers say: any
#   run but a request and the daily one leaves them out when it finds it. pages.yml asks the same before it runs them on main.
# - The browsers have one too, shell-browsers-pass-<κ hex>, over only the files a browser test may read (ci-kappa.mjs
#   --browsers: the tree less the folders named above). A pass outlives a change to the hub or the engine: a head brought
#   up to a main that moved there, and main after that merge, do not run the browsers again.
# - A push to `main` that merges a head whose tree it equals (the pull request already held main), where the whole
#   workflow passed on that head, runs nothing: the tree is the one that run tested. Any other push runs everything.
#
# test/ci-plan.test.mjs runs this against planted events. PRIOR_RUNS, PASSED, NODE_PASSED and BROWSERS_PASSED
# (the run that kept the mark, whole, of the Node tests or of the browsers, or empty), when set, stand in for GitHub's answers; KAPPA for the κ.
set -euo pipefail
event=${EVENT:?EVENT names the workflow event}
draft=${DRAFT:-}
base=${BASE:-}
repo=${REPO:-}
out=${GITHUB_OUTPUT:-/dev/stdout}
summary=${GITHUB_STEP_SUMMARY:-/dev/null}
WHOLE=("chromium, online and offline" "chromium, online and offline, x86-64 machine" "firefox, online and offline, part 1/2" "firefox, online and offline, part 2/2" "firefox, online and offline, machines" "firefox, online and offline, x86-64 machine" "webkit, online and offline, part 1/3" "webkit, online and offline, part 2/3" "webkit, online and offline, part 3/3" "node tests, part 1/4" "node tests, part 2/4" "node tests, part 3/4" "node tests, part 4/4" "shell")

kappa=${KAPPA:-$(node "$(dirname "${BASH_SOURCE[0]}")/ci-kappa.mjs")}
browsers_kappa=${BROWSERS_KAPPA:-$(node "$(dirname "${BASH_SOURCE[0]}")/ci-kappa.mjs" --browsers)}

emit() {
  printf 'tests=%s\nbrowsers=%s\nwhy=%s\nkappa=%s\ndocs=%s\nbrowsersKappa=%s\nwhole=%s\n' "$1" "$2" "$3" "$kappa" "${4:-false}" "$browsers_kappa" "${5:-false}" >> "$out"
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
      shell/*|CONFORMANCE.md|*/CONFORMANCE.md) return 1 ;;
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
      .github/ci-plan.sh|.github/ci-kappa.mjs|.github/workflows/shell-test.yml) return 1 ;;
      hub/*|holohub/*|dashboard/*|payments/*|tools/hub/*|engine/*|kernels-trial/*|deploy/releases/*|.github/*) ;;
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
passed_mark() {
  local found
  if [ "$#" = 3 ]; then found=$3
  else
    found=$(gh api "repos/$repo/actions/artifacts?name=$1-${2#blake3:}&per_page=5" \
      --jq "[.artifacts[] | select(.expired == false and .workflow_run.head_repository_id == ${REPO_ID:?REPO_ID names the repository by id})][0].workflow_run.id // empty") || return 1
  fi
  [ -n "$found" ] && printf '%s\n' "$found"
}

if [ "$reuse" = true ] && run=$(passed_mark shell-test-pass "$kappa" ${PASSED+"$PASSED"}); then
  emit false false "These inputs, ${kappa:0:19}…, passed whole in run $run of this workflow: nothing is run again."
  exit 0
fi

# The id of a run of this workflow that passed whole on commit $1 as a pull request or a request, or nothing.
# One line per job of each successful run: "<run id>\t<job name>\t<conclusion>".
prior_run() {
  local commit=$1 jobs id name
  if [ -n "${PRIOR_RUNS+x}" ]; then jobs=$PRIOR_RUNS
  else
    jobs=$(for id in $(gh api "repos/$repo/actions/workflows/shell-test.yml/runs?head_sha=$commit&status=success&per_page=20" \
        --jq '.workflow_runs[] | select(.event == "pull_request" or .event == "workflow_dispatch") | .id'); do
      gh api "repos/$repo/actions/runs/$id/jobs?per_page=100" --jq ".jobs[] | \"$id\t\(.name)\t\(.conclusion)\""
    done) || return 1
  fi
  for id in $(cut -f1 <<< "$jobs" | sort -u); do
    for name in "${WHOLE[@]}"; do
      # A here-string, not a pipe: grep -q leaves at its first match, and under pipefail a writer cut off is a failure.
      grep -qxF "$id"$'\t'"$name"$'\t'success <<< "$jobs" || continue 2
    done
    printf '%s\n' "$id"
    return 0
  done
  return 1
}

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

case "$event" in
  pull_request)
    if [ "$draft" = true ]; then emit "$node" false "A draft pull request: the Node tests alone. Marking it ready runs the browsers.$kept"
    elif [ "$base" != main ]; then emit "$node" false "A pull request into $base, not main: the Node tests alone. The pull request that carries it into main runs the browsers.$kept"
    elif documents_only; then emit false false "A ready pull request into main that changes documents alone: the self-edit browser test alone, which reads the whole tree." true
    elif hub_only; then emit "$node" false "A ready pull request into main that changes the hub project or the engine alone, or a signed release's files: the Node tests alone. Their own checks answer for it.$kept"
    else emit "$node" "$engines" "A ready pull request into main: every job.$kept" false true
    fi ;;
  push)
    parents=($(git rev-list --parents -n 1 HEAD))
    # A merge of two: the commit itself, main as it was, and the head merged in.
    if [ "${#parents[@]}" = 3 ]; then
      second=${parents[2]}
      if [ "$(git rev-parse 'HEAD^{tree}')" = "$(git rev-parse "$second^{tree}")" ] && run=$(prior_run "$second"); then
        emit false false "This merge's tree is the tree of ${second:0:7}, which run $run of this workflow tested whole: nothing is run again."
        exit 0
      fi
    fi
    emit "$node" "$engines" "A push to main: every job.$kept" false true ;;
  *) emit true true "A request or the daily run: every job, nothing reused." false true ;;
esac
