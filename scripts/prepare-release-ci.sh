#!/usr/bin/env bash
# Prepare the signed CI handoff for one release batch. The deploy commands consume it.
set -euo pipefail
cd "$(dirname "$0")/.."
base="${1:-}"; sha="${2:-}"
if [[ "$#" == 2 && "$base" == --production && "$sha" =~ ^[a-f0-9]{40}$ ]]; then
  production_host="$(sed -n 's/^HEALTH_HOST=//p' deploy/targets/domestic-production.env)"
  base="$(node deploy/scripts/release-version.cjs baseline "https://$production_host" "$sha")"
fi
if [[ "$#" != 2 || ! "$base" =~ ^[a-f0-9]{40}$ || ! "$sha" =~ ^[a-f0-9]{40}$ || "$base" == "$sha" ]]; then
  echo '用法 bash scripts/prepare-release-ci.sh <--production 或上次生产发布SHA> <待发布main的SHA>' >&2
  exit 2
fi

if [[ "${LOCAL_CI_SERIALIZED:-}" != "$PPID" ]]; then
  LOCAL_CI_SCOPE=release-prepare LOCAL_CI_COMPONENTS=release-prepare \
    exec node scripts/local-ci-serial.mjs bash scripts/prepare-release-ci.sh "$base" "$sha"
fi

repo=qshanx/xiangyang
require_main() {
  [[ "$(git rev-parse HEAD)" == "$sha" && -z "$(git status --porcelain --untracked-files=normal)" ]] || {
    echo '请在绑定本批 SHA 的干净工作区执行。' >&2
    return 1
  }
  local remote_sha
  remote_sha="$(gh api "repos/$repo/commits/main" --jq .sha)" || return
  [[ "$remote_sha" == "$sha" ]] || {
    echo "main 已变化，重新核对本批 SHA 后执行。当前 main 为 $remote_sha。" >&2
    return 1
  }
}
require_main
tree="$(git rev-parse "$sha^{tree}")"
base_tree="$(git rev-parse "$base^{tree}")"
export LOCAL_CI_RELEASE_BASE="$base"
unset LOCAL_CI_DESKTOP_ONLY LOCAL_CI_RELEASE_RECHECK

umask 077
receipt_dir="$(node -p 'require("node:path").join(require("node:os").tmpdir(), "xiangyang-release-ci-" + process.getuid())')"
mkdir -p "$receipt_dir"
receipt="$receipt_dir/$base-$sha.json"
scratch="$(mktemp -d "$receipt_dir/check.XXXXXX")"
finish() {
  local status=$? summary
  if [[ -s "$scratch/terminal-report" ]]; then
    IFS= read -r summary < "$scratch/terminal-report" || true
    if ! bash scripts/publish-ci-terminal.sh "$sha" "$summary" "$status"; then
      printf 'CI 终态回执投递失败，保留原结果；可凭本轮报告重试：%s（退出码 %s）\n' "$summary" "$status" >&2
    fi
  fi
  rm -rf "$scratch"
  return "$status"
}
trap finish EXIT
statuses() {
  gh api "repos/$repo/commits/$1/statuses?per_page=100" \
    --jq '[.[] | select(.context == "local-ci") | {context,state,target_url,created_at}][0:1]' > "$2"
}

statuses "$base" "$scratch/base.json"
# A prior deployment can be older than the attestation TTL. Check that the
# current recorded baseline success carried a valid signature when published.
node --input-type=module - "$repo" "$base" "$base_tree" "$scratch/base.json" <<'JS'
import { readFileSync } from 'node:fs'
import { loadSignerRegistry, verifyStatuses } from './scripts/local-ci-attestation.mjs'
const [repository, sha, tree, file] = process.argv.slice(2)
const statuses = JSON.parse(readFileSync(file, 'utf8'))
const now = Math.floor(Date.parse(statuses[0]?.created_at) / 1000)
if (!Number.isSafeInteger(now)) throw Error('上次生产发布缺少可核对的本地 CI 签名记录。')
verifyStatuses({ statuses, repository, sha, tree, now,
  registry: loadSignerRegistry(process.env.LOCAL_CI_TRUSTED_SIGNERS_FILE || '.github/local-ci-trusted-signers.json') })
JS

verify_status() {
  node scripts/local-ci-attestation.mjs verify --repository "$repo" --sha "$sha" \
    --tree "$tree" --statuses "$scratch/target.json"
}
statuses "$sha" "$scratch/target.json"
if cmp -s "$receipt" "$scratch/target.json" && verify_status; then
  require_main
  echo "已复用本批发布 CI 证明 $sha"
  exit 0
fi
if node -e 'const [latest]=JSON.parse(require("node:fs").readFileSync(process.argv[1]));process.exit(latest && latest.state!=="success" ? 0 : 1)' "$scratch/target.json"; then
  export LOCAL_CI_RELEASE_RECHECK=1
fi

LOCAL_CI_TERMINAL_POINTER="$scratch/terminal-report" bash scripts/local-ci.sh
require_main
published="$(bash scripts/publish-local-ci.sh "$sha")"
statuses "$sha" "$scratch/target.json"
node -e '
  const latest = JSON.parse(require("node:fs").readFileSync(process.argv[1]))[0]
  if (!latest?.target_url || latest.target_url !== JSON.parse(process.argv[2]).target_url) {
    throw Error("远端最新 CI 状态已变化，请重新核对本批证明。")
  }
' "$scratch/target.json" "$published"
verify_status
require_main
mv "$scratch/target.json" "$receipt"
echo "发布批次已准备 $base 到 $sha"
