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
  const checks = value.required_status_checks
  const contexts = [...(checks?.contexts || []), ...(checks?.checks || []).map(check => check.context)]
  if (checks?.strict !== true || !contexts.includes('local-ci')) throw Error('main 必须要求最新基线上的 local-ci 检查')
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
    echo "PASS main 要求最新基线上的 local-ci、PR 审核、覆盖管理员且禁止强推和删除"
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
const exclude = ruleset.conditions?.ref_name?.exclude || []
const types = new Set((ruleset.rules || []).map(rule => rule.type))
process.exit(ruleset.target === 'tag' && ruleset.enforcement === 'active' &&
  include.some(pattern => pattern === 'refs/tags/release-*' || pattern === '~ALL') &&
  exclude.length === 0 && (ruleset.bypass_actors || []).length === 0 &&
  types.has('deletion') && types.has('non_fast_forward') ? 0 : 1)
NODE
    then
      release_ruleset=1
    fi
  done < <(node -e 'const fs=require("node:fs");for(const r of JSON.parse(fs.readFileSync(process.argv[1],"utf8")))console.log(r.id)' "$rulesets")
  if (( release_ruleset == 1 )); then
    echo "PASS release-* 标签禁止删除和改写，且没有排除项或绕过者"
  else
    echo "  缺少覆盖 release-* 且禁止删除和改写的 active 标签规则集"
    echo "FAIL release 标签规则不完整"
    failures=$((failures + 1))
  fi
fi

environments="$temporary/environments.json"
if check_api "部署环境" "repos/$repo/environments" "$environments"; then
  production="$temporary/production.json"
  policies="$temporary/production-policies.json"
  if node - "$environments" <<'NODE'
const { readFileSync } = require('node:fs')
const environments = JSON.parse(readFileSync(process.argv[2], 'utf8')).environments || []
process.exit(environments.some(environment => environment.name === 'production') ? 0 : 1)
NODE
  then
    if check_api "production 环境详情" "repos/$repo/environments/production" "$production" &&
       check_api "production 部署来源" "repos/$repo/environments/production/deployment-branch-policies?per_page=100" "$policies"; then
      if node - "$production" "$policies" <<'NODE'
const { readFileSync } = require('node:fs')
try {
  const production = JSON.parse(readFileSync(process.argv[2], 'utf8'))
  const policies = JSON.parse(readFileSync(process.argv[3], 'utf8')).branch_policies || []
  const reviewers = (production.protection_rules || [])
    .filter(rule => rule.type === 'required_reviewers')
    .flatMap(rule => rule.reviewers || [])
  if (!reviewers.some(entry => ['User', 'Team'].includes(entry?.type) && Number.isSafeInteger(entry?.reviewer?.id) && entry.reviewer.id > 0)) {
    throw Error('production 缺少有效 required reviewers')
  }
  if (production.can_admins_bypass !== false) throw Error('production 仍允许管理员绕过')
  const policy = production.deployment_branch_policy
  if (policy?.protected_branches !== false || policy?.custom_branch_policies !== true) {
    throw Error('production 未使用明确的自定义标签来源策略')
  }
  if (!policies.length || policies.some(item => item?.type !== 'tag' || item?.name !== 'release-*')) {
    throw Error('production 部署来源必须且只能是 release-* 标签')
  }
} catch (error) {
  console.error(`  ${error.message}`)
  process.exit(1)
}
NODE
      then
        echo "PASS production 已配置 required reviewers、release-* 标签来源和禁止管理员绕过"
      else
        echo "FAIL production 环境保护不完整"
        failures=$((failures + 1))
      fi
    fi
  else
    echo "  缺少 production 环境"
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
