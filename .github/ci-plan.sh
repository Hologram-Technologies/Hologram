#!/usr/bin/env bash
# What a run of shell-test.yml is, decided from the event alone before any job that costs a runner starts
# (after UOR-Foundation/lexlean's .github/ci-plan.sh):
#
#   pull request, draft                      the shell job only: a development signal, not mergeable on it
#   pull request whose base is not main      the shell job only: a stacked pull request cannot land on main,
#                                            and the one that carries the stack into main runs everything
#   pull request into main, ready            everything
#   push to main                             everything, unless the push is a merge whose tree is the tree of
#                                            its second parent and this workflow passed on that parent: then
#                                            nothing, and the summary names the run that verified the tree
#   workflow_dispatch                        everything
#
# Why: a pull request is pushed to several times before its head is final, and merging a head that already
# contains main lands that head's tree unchanged. Each such run cost about 110 runner-minutes for a tree whose
# verdict was known, or would not be read.
#
# Inputs from the environment: EVENT, DRAFT, BASE, REPO, SHA, WORKFLOW. Writes `shell` and `full` (true or
# false) to GITHUB_OUTPUT.
set -euo pipefail
out=${GITHUB_OUTPUT:-/dev/stdout}
summary=${GITHUB_STEP_SUMMARY:-/dev/null}
emit() { printf 'shell=%s\nfull=%s\n' "$1" "$2" >> "$out"; printf '%s\n' "$3" >> "$summary"; echo "$3"; }

case "${EVENT:?}" in
  pull_request)
    if [ "${DRAFT:-false}" = true ]; then emit true false "Draft pull request: the shell job only."; exit 0; fi
    if [ "${BASE:-main}" != main ]; then emit true false "Pull request into ${BASE}, not main: the shell job only."; exit 0; fi
    emit true true "Pull request into main: every job." ;;
  push)
    second=$(git rev-parse -q --verify "${SHA:?}^2" || true)
    if [ -n "$second" ] && [ "$(git rev-parse "${SHA}^{tree}")" = "$(git rev-parse "${second}^{tree}")" ]; then
      # A run that passed with every job run: a draft's run passes with the browsers skipped, and verifies less.
      run=
      for id in $(gh api "repos/${REPO:?}/actions/workflows/${WORKFLOW:?}/runs?head_sha=${second}&status=success&per_page=5" \
        --jq '.workflow_runs[].id' 2>/dev/null || true); do
        skipped=$(gh api "repos/${REPO}/actions/runs/${id}/jobs" --jq '[.jobs[] | select(.conclusion != "success")] | length' 2>/dev/null || echo 1)
        if [ "$skipped" = 0 ]; then run="https://github.com/${REPO}/actions/runs/${id}"; break; fi
      done
      if [ -n "$run" ]; then
        emit false false "This merge lands the tree of ${second}, which this workflow verified: ${run}. Nothing runs again."; exit 0
      fi
    fi
    emit true true "Push to main: every job." ;;
  *) emit true true "${EVENT}: every job." ;;
esac
