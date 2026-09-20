#!/usr/bin/env bash
# Read-only audit for the platform controls that code cannot enforce by itself.
set -uo pipefail

repo="${1:-$(gh repo view --json nameWithOwner --jq .nameWithOwner)}"
failures=0
temporary="$(mktemp -d)"
trap 'rm -rf "$temporary"' EXIT

check_api() {
  local label="$1" endpoint="$2" output="$3"
  if gh api "$endpoint" > "$output" 2> "$output.error"; then
    echo "PASS API 可读：$label"
    return 0
  fi
  echo "BLOCKED API 不可读：$label"
  sed 's/^/  /' "$output.error"
  failures=$((failures + 1))
  return 1
}

protection="$temporary/protection.json"
if check_api "main 分支保护" "repos/$repo/branches/main/protection" "$protection"; then
  if node - "$protection" <<'NODE'
const { readFileSync } = require('node:fs')
try {
  const value = JSON.parse(readFileSync(process.argv[2], 'utf8'))
  if (!value.required_pull_request_reviews) throw Error('main 未要求 PR 审核')
  if (value.enforce_admins?.enabled !== true) throw Error('main 允许管理员绕过')
  if (value.allow_force_pushes?.enabled === true) throw Error('main 允许强制推送')
  if (value.allow_deletions?.enabled === true) throw Error('main 允许删除')
} catch (error) {
  console.error(`  ${error.message}`)
  process.exit(1)
}
NODE
  then
    echo "PASS main 要求 PR 审核、覆盖管理员且禁止强推和删除"
  else
    echo "FAIL main 分支保护不完整"
    failures=$((failures + 1))
  fi
fi

rulesets="$temporary/rulesets.json"
if check_api "仓库规则集" "repos/$repo/rulesets" "$rulesets"; then
  release_ruleset=0
  while IFS= read -r ruleset_id; do
    detail="$temporary/ruleset-$ruleset_id.json"
    if ! gh api "repos/$repo/rulesets/$ruleset_id" > "$detail" 2> "$detail.error"; then
      echo "BLOCKED API 不可读：规则集 $ruleset_id"
      sed 's/^/  /' "$detail.error"
      failures=$((failures + 1))
      continue
    fi
    if node - "$detail" <<'NODE'
const { readFileSync } = require('node:fs')
const ruleset = JSON.parse(readFileSync(process.argv[2], 'utf8'))
const include = ruleset.conditions?.ref_name?.include || []
const types = new Set((ruleset.rules || []).map(rule => rule.type))
process.exit(ruleset.target === 'tag' && ruleset.enforcement === 'active' &&
  include.some(pattern => pattern.includes('release-')) &&
  types.has('deletion') && types.has('non_fast_forward') ? 0 : 1)
NODE
    then
      release_ruleset=1
    fi
  done < <(node -e 'const fs=require("node:fs");for(const r of JSON.parse(fs.readFileSync(process.argv[1],"utf8")))console.log(r.id)' "$rulesets")
  if (( release_ruleset == 1 )); then
    echo "PASS release-* 标签禁止删除和改写"
  else
    echo "  缺少覆盖 release-* 且禁止删除和改写的 active 标签规则集"
    echo "FAIL release 标签规则不完整"
    failures=$((failures + 1))
  fi
fi

environments="$temporary/environments.json"
if check_api "部署环境" "repos/$repo/environments" "$environments"; then
  if node - "$environments" <<'NODE'
const { readFileSync } = require('node:fs')
try {
  const environments = JSON.parse(readFileSync(process.argv[2], 'utf8')).environments || []
  const production = environments.find(environment => environment.name === 'production')
  if (!production) throw Error('缺少 production 环境')
  const rules = production.protection_rules || []
  const branchPolicy = production.deployment_branch_policy
  if (!rules.length) throw Error('production 没有审批/等待保护规则')
  if (!branchPolicy) throw Error('production 没有限制部署分支或标签')
  if (production.can_admins_bypass !== false) throw Error('production 仍允许管理员绕过')
} catch (error) {
  console.error(`  ${error.message}`)
  process.exit(1)
}
NODE
  then
    echo "PASS production 环境已配置审批、来源限制和禁止管理员绕过"
  else
    echo "FAIL production 环境保护不完整"
    failures=$((failures + 1))
  fi
fi

actions="$temporary/actions.json"
if check_api "Actions 权限" "repos/$repo/actions/permissions" "$actions"; then
  node - "$actions" <<'NODE'
const { readFileSync } = require('node:fs')
const value = JSON.parse(readFileSync(process.argv[2], 'utf8'))
console.log(`INFO Actions allowed_actions=${value.allowed_actions}; sha_pinning_required=${value.sha_pinning_required}`)
NODE
fi

if (( failures > 0 )); then
  echo "发布保护审计失败：$failures 项不可验证或不满足要求。" >&2
  exit 1
fi
echo "发布保护审计通过。"
