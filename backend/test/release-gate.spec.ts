import * as assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { test } from 'node:test'

const projectRoot = resolve(__dirname, '../..')
const preReleaseScript = resolve(projectRoot, 'scripts/pre-release-check.sh')
const ciWorkflow = resolve(projectRoot, '.github/workflows/ci.yml')
const liveGateWorkflow = resolve(projectRoot, '.github/workflows/release-gate.yml')

test('上线门禁覆盖知识库可选回归、RAG 质量、构建和 OCR 测试', () => {
  assert.equal(existsSync(preReleaseScript), true, '缺少上线前检查脚本')
  const script = readFileSync(preReleaseScript, 'utf8')

  assert.match(script, /npm test/)
  assert.match(script, /npm run test:rag-quality/)
  assert.match(script, /npm run rag:quality -- --cases/)
  assert.match(script, /npm run build/)
  assert.match(script, /ocr-service/)
})

test('CI 提交门禁和上线实测门禁都必须调用同一份检查脚本', () => {
  assert.equal(existsSync(ciWorkflow), true, '缺少提交 CI 工作流')
  assert.equal(existsSync(liveGateWorkflow), true, '缺少上线 RAG 实测工作流')

  assert.match(readFileSync(ciWorkflow, 'utf8'), /scripts\/pre-release-check\.sh --ci/)
  assert.match(readFileSync(liveGateWorkflow, 'utf8'), /scripts\/pre-release-check\.sh --live/)
})
