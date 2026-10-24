#!/usr/bin/env bash
# Sends either an existing local bundle or a GitHub attachment over restricted SSH.
set -euo pipefail
target="${1:-}"; sha="${2:-}"; artifact_digest="${3:-}"
[[ ( "$#" == 3 || "$#" == 4 ) && ( "$target" == domestic || "$target" == domestic-frontend ) && "$sha" =~ ^[0-9a-f]{40}$ && "$artifact_digest" =~ ^[0-9a-f]{64}$ ]] || { echo '非法构建包发布参数' >&2; exit 2; }
ssh_args=(-o BatchMode=yes -o StrictHostKeyChecking=yes -o ConnectTimeout=10)
if [[ -n "${SSH_IDENTITY_FILE:-}" ]]; then ssh_args+=(-o IdentitiesOnly=yes -i "$SSH_IDENTITY_FILE"); fi
if [[ -n "${SSH_ALIAS:-}" ]]; then
  [[ "$SSH_ALIAS" =~ ^[A-Za-z0-9][A-Za-z0-9._-]*$ ]] || { echo '非法 SSH 配置名' >&2; exit 2; }
  ssh_args+=("$SSH_ALIAS")
else
  [[ "${HOST:-}" =~ ^[A-Za-z0-9][A-Za-z0-9.-]*$ && "${PORT:-}" =~ ^[0-9]+$ && "${USER:-}" =~ ^[a-z_][a-z0-9_-]*$ ]] || { echo '非法 SSH 目标' >&2; exit 2; }
  ssh_args+=(-p "$PORT" "$USER@$HOST")
fi
protocol="$(ssh "${ssh_args[@]}" "sudo -n /usr/local/sbin/xiangyang-release $target artifact-protocol")"
[[ "$protocol" == xiangyang-artifact-v1 ]] || { echo '服务器固定入口尚未升级为产物协议 v1，拒绝退回服务器编译。' >&2; exit 1; }
bundle="${4:-}"
if [[ "$#" == 3 ]]; then
  temporary="$(mktemp -d)"
  trap 'rm -rf "$temporary"' EXIT
  asset="$target-$artifact_digest.xyb.gz"
  gh release download "build-$sha" --repo qshanx/xiangyang --pattern "$asset" --dir "$temporary"
  bundle="$temporary/$asset"
fi
actual="$(shasum -a 256 "$bundle" | awk '{print $1}')"
[[ "$actual" == "$artifact_digest" ]] || { echo '构建包摘要不匹配，拒绝上传。' >&2; exit 1; }
ssh "${ssh_args[@]}" "sudo -n /usr/local/sbin/xiangyang-release $target $sha --artifact $artifact_digest" < "$bundle"
