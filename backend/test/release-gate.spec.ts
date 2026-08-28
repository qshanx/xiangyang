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

test('上线 RAG 真实验收只能消费 main 上通过 CI 的精确 SHA', () => {
  const workflow = readFileSync(liveGateWorkflow, 'utf8')

  assert.match(workflow, /workflow_dispatch:\s*\n\s+inputs:\s*\n\s+commit_sha:\s*\n\s+description: [^\n]*40 位 commit SHA[^\n]*\n\s+required: true\s*\n\s+type: string/)
  assert.match(workflow, /permissions:\s*\n\s+contents: read\s*\n\s+actions: read/)
  assert.match(workflow, /validate:\s*\n[\s\S]*?outputs:\s*\n\s+sha: \$\{\{ steps\.ref\.outputs\.sha \}\}/)
  const validateSection = workflow.match(/\n  validate:\n([\s\S]*?)\n  release-gate:/)?.[1]
  assert.ok(validateSection, '缺少 validate job')
  assert.doesNotMatch(validateSection, /environment:/)
  assert.match(workflow, /GITHUB_REF_TYPE" = "branch"/)
  assert.match(workflow, /GITHUB_REF" = "refs\/heads\/main"/)
  assert.doesNotMatch(workflow, /\n\s*if: github\.ref/)
  assert.match(workflow, /ref: \$\{\{ inputs\.commit_sha \}\}\s*\n\s+fetch-depth: 0/)
  assert.match(workflow, /\[\[ "\$REQUESTED_SHA" =~ \^\[0-9a-f\]\{40\}\$ \]\]/)
  assert.match(workflow, /git merge-base --is-ancestor "\$REQUESTED_SHA" origin\/main/)
  assert.match(workflow, /actions\/runs\?head_sha=\$REQUESTED_SHA&status=completed/)
  assert.match(workflow, /\.name == "CI" and \.path == "\.github\/workflows\/ci\.yml" and \.head_branch == "main" and \.head_sha == env\.REQUESTED_SHA and \.conclusion == "success"/)
})

test('真实验收只能在 validate 通过后进入 production，并追溯已验证 SHA', () => {
  const workflow = readFileSync(liveGateWorkflow, 'utf8')
  const releaseJob = workflow.match(/\n  release-gate:\n([\s\S]*)/)?.[1]

  assert.ok(releaseJob, '缺少真实验收 job')
  assert.match(releaseJob, /needs: validate/)
  assert.match(releaseJob, /environment: production/)
  assert.match(releaseJob, /ref: \$\{\{ needs\.validate\.outputs\.sha \}\}/)
  assert.match(releaseJob, /name: rag-release-gate-report-\$\{\{ needs\.validate\.outputs\.sha \}\}/)
  assert.doesNotMatch(releaseJob, /inputs\.commit_sha/)

  const validateSection = workflow.match(/\n  validate:\n([\s\S]*?)\n  release-gate:/)?.[1]
  assert.ok(validateSection, '缺少 validate job')
  assert.ok(validateSection.indexOf('确认当前工作流来自 main') < validateSection.indexOf('actions/checkout@v7'))
  assert.ok(validateSection.indexOf('确认该 SHA 的 CI 已通过') < workflow.indexOf('actions/setup-node@v7'))
})
