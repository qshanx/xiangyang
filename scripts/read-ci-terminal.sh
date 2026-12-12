#!/usr/bin/env bash
# Call from the existing coordinator. This only returns a wake-up hint.
set -euo pipefail
repo=qshanx/xiangyang
sha="$(gh api "repos/$repo/commits/main" --jq .sha)"
[[ "$sha" =~ ^[0-9a-f]{40}$ ]] || exit 2
gh api "repos/$repo/actions/workflows/ci-terminal-relay.yml/runs?event=repository_dispatch&status=success&per_page=30" |
  jq -ce --arg sha "$sha" '
    [.workflow_runs[] | select(.event == "repository_dispatch" and .conclusion == "success") |
      (.display_title | capture("^ci-terminal (?<sha>[0-9a-f]{40}) (?<run>[0-9]{8}-[0-9]{6}-[0-9]+) (?<result>failed|unverified|verified)$")) as $terminal |
      select($terminal.sha == $sha) | $terminal + {action_run_id: .id}] |
    group_by([.sha, .run]) | map(max_by(.action_run_id)) | sort_by(.run, .action_run_id)'
