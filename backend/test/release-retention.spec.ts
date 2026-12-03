import * as assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { test } from 'node:test'

const projectRoot = resolve(__dirname, '../..')

const read = (path: string) => readFileSync(resolve(projectRoot, path), 'utf8')

test('国内发布在构建前回收受管控的历史目录并预检磁盘空间', () => {
  const retention = read('deploy/scripts/release-retention.sh')
  const domesticRelease = read('deploy/scripts/deploy-domestic.sh')
  const frontendRelease = read('deploy/scripts/deploy-domestic-frontend.sh')

  assert.match(retention, /RELEASE_RETENTION_COUNT/)
  assert.match(retention, /BACKUP_RETENTION_DAYS/)
  assert.match(retention, /RELEASE_MIN_FREE_GB/)
  assert.match(retention, /find "\$release_path" -mindepth 1 -maxdepth 1 -type d/)
  assert.match(retention, /find "\$backup_path" -mindepth 1 -maxdepth 1 -type d/)
  assert.match(retention, /df -Pk "\$deploy_path"/)

  for (const script of [domesticRelease, frontendRelease]) {
    const prepare = script.indexOf('release_retention_prepare_storage')
    const createRelease = script.indexOf('mkdir -p "$release_dir"')
    assert.ok(prepare >= 0, '发布脚本必须有空间预检')
    assert.ok(createRelease > prepare, '必须在创建构建目录前完成空间预检')
    assert.match(script, /release_retention_prune "\$RELEASE_PATH" "\$BACKUP_PATH"/)
  }
})
