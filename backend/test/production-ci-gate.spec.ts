import * as assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { test } from 'node:test'

const projectRoot = resolve(__dirname, '../..')
const read = (path: string) => readFileSync(resolve(projectRoot, path), 'utf8')

test('手动 CI 保留安全检查、后端与前端的复核能力', () => {
  const workflowPath = resolve(projectRoot, '.github/workflows/ci.yml')
  const workflow = read('.github/workflows/ci.yml')

  assert.equal(existsSync(workflowPath), true, '缺少主分支 CI 工作流')
  assert.match(workflow, /name: CI/)
  assert.match(workflow, /workflow_dispatch/)
  assert.doesNotMatch(workflow, /push:/)
  assert.doesNotMatch(workflow, /pull_request/)
  assert.match(workflow, /repository-safety-check\.sh/)
  assert.match(workflow, /working-directory: backend/)
  assert.match(workflow, /working-directory: frontend/)
  assert.match(workflow, /npm run test:ci/)
  assert.match(workflow, /npm run build/)
})

test('生产发布必须要求目标 SHA 具有成功的 CI 记录', () => {
  const gatePath = resolve(projectRoot, 'scripts/require-successful-ci.sh')
  const gate = read('scripts/require-successful-ci.sh')

  assert.equal(existsSync(gatePath), true, '缺少 CI 成功门禁脚本')
  assert.match(gate, /commits\/\$deploy_sha\/status/)
  assert.match(gate, /\.context == "local-ci"/)
  assert.match(gate, /"\$state" != success/)
  assert.match(gate, /拒绝发布/)

  for (const workflowPath of [
    '.github/workflows/deploy-production.yml',
    '.github/workflows/deploy-domestic-production.yml',
    '.github/workflows/deploy-domestic-frontend.yml',
  ]) {
    const workflow = read(workflowPath)
    assert.match(workflow, /statuses: read/)
    assert.match(workflow, /GH_TOKEN: \$\{\{ github\.token \}\}/)
    assert.match(workflow, /bash scripts\/require-successful-ci\.sh/)
  }
})
