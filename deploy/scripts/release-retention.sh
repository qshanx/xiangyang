#!/usr/bin/env bash

# Shared storage guard for domestic releases. It only manages the two release
# artefact roots; application data, PostgreSQL data and uploads are excluded.

release_retention_positive_integer() {
  local value="$1"
  [[ "$value" =~ ^[1-9][0-9]*$ ]]
}

release_retention_validate() {
  release_retention_positive_integer "$RELEASE_RETENTION_COUNT" || {
    echo "RELEASE_RETENTION_COUNT 必须是正整数" >&2
    return 1
  }
  release_retention_positive_integer "$BACKUP_RETENTION_DAYS" || {
    echo "BACKUP_RETENTION_DAYS 必须是正整数" >&2
    return 1
  }
  release_retention_positive_integer "$RELEASE_MIN_FREE_GB" || {
    echo "RELEASE_MIN_FREE_GB 必须是正整数" >&2
    return 1
  }
}

release_retention_prune_releases() {
  local release_path="$1"
  local -a releases=()
  local release

  [[ -d "$release_path" ]] || return 0
  while IFS= read -r -d '' release; do
    releases+=("$release")
  done < <(find "$release_path" -mindepth 1 -maxdepth 1 -type d -printf '%T@ %p\0' | sort -znr | cut -z -d ' ' -f 2-)

  for release in "${releases[@]:$RELEASE_RETENTION_COUNT}"; do
    echo "清理过期发布构建: $release"
    rm -rf -- "$release" || return 1
  done
}

release_retention_prune_backups() {
  local backup_path="$1"
  local backup

  [[ -d "$backup_path" ]] || return 0
  while IFS= read -r -d '' backup; do
    # Database snapshots are managed independently; never remove one via release cleanup.
    if [[ -f "$backup/database.dump" ]]; then
      echo "保留独立管理的数据库恢复点: $backup"
      continue
    fi
    echo "清理超过 ${BACKUP_RETENTION_DAYS} 天的发布备份: $backup"
    rm -rf -- "$backup" || return 1
  done < <(find "$backup_path" -mindepth 1 -maxdepth 1 -type d -mtime "+$((BACKUP_RETENTION_DAYS - 1))" -print0)
}

release_retention_prune() {
  local release_path="$1"
  local backup_path="$2"

  release_retention_validate
  release_retention_prune_releases "$release_path"
  release_retention_prune_backups "$backup_path"
}

release_retention_assert_free_space() {
  local deploy_path="$1"
  local available_kb
  local required_kb=$((RELEASE_MIN_FREE_GB * 1024 * 1024))

  available_kb="$(df -Pk "$deploy_path" | awk 'NR == 2 { print $4 }')"
  if [[ ! "$available_kb" =~ ^[0-9]+$ ]]; then
    echo "无法读取发布磁盘可用空间: $deploy_path" >&2
    return 1
  fi
  if (( available_kb < required_kb )); then
    echo "磁盘可用空间不足：需要至少 ${RELEASE_MIN_FREE_GB}G，当前约 $((available_kb / 1024 / 1024))G。发布未开始。" >&2
    return 1
  fi
}

release_retention_prepare_storage() {
  local release_path="$1"
  local backup_path="$2"
  local deploy_path="$3"

  release_retention_prune "$release_path" "$backup_path"
  release_retention_assert_free_space "$deploy_path"
}
