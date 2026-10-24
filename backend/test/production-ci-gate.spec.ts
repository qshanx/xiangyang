import * as assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { test } from 'node:test'

const projectRoot = resolve(__dirname, '../..')
const read = (path: string) => readFileSync(resolve(projectRoot, path), 'utf8')

test('CI 只在本地执行，不恢复已删除的云端测试工作流', () => {
  for (const path of ['.github/workflows/ci.yml', '.github/workflows/core-learning-ci.yml']) {
    assert.equal(existsSync(resolve(projectRoot, path)), false, `禁止恢复云端 CI: ${path}`)
  }
  const local = read('scripts/local-ci.sh')
  assert.match(local, /repository-safety-check\.sh/)
  assert.match(local, /test-with-isolated-postgres\.sh --ci/)
  assert.match(local, /frontend run test:ci/)
  assert.match(local, /local-ci-build\.mjs frontend/)
  assert.match(local, /local-ci-build\.mjs backend/)
  assert.match(local, /run-core-learning-ci\.sh --prepared/)
})

test('生产发布必须要求目标 SHA 具有可信签名的本地 CI 证明', () => {
  const gatePath = resolve(projectRoot, 'scripts/require-successful-ci.sh')
  const gate = read('scripts/require-successful-ci.sh')
  const publish = read('scripts/publish-local-ci.sh')

  assert.equal(existsSync(gatePath), true, '缺少可信 CI 门禁脚本')
  assert.equal(existsSync(resolve(projectRoot, 'scripts/local-ci-attestation.mjs')), true, '缺少签名证明验证器')
  assert.equal(existsSync(resolve(projectRoot, '.github/local-ci-trusted-signers.json')), true, '缺少可信签发人配置')
  assert.match(gate, /git\/commits\/\$deploy_sha/)
  assert.match(gate, /commits\/\$deploy_sha\/statuses\?per_page=100/)
  assert.match(gate, /local-ci-attestation\.mjs verify/)
  assert.match(gate, /--sha "\$deploy_sha" --tree "\$tree"/)
  assert.match(publish, /local-ci\.sh --verify/)
  assert.match(publish, /local-ci-attestation\.mjs issue/)
  assert.match(publish, /-f target_url="\$target_url"/)

  for (const workflowPath of [
    '.github/workflows/deploy-production.yml',
    '.github/workflows/deploy-domestic-production.yml',
    '.github/workflows/deploy-domestic-frontend.yml',
    '.github/workflows/deploy-domestic-ai-gateway.yml',
  ]) {
    const workflow = read(workflowPath)
    assert.match(workflow, /statuses: read/)
    assert.match(workflow, /GH_TOKEN: \$\{\{ github\.token \}\}/)
    assert.match(workflow, /bash scripts\/require-successful-ci\.sh/)
  }
})
