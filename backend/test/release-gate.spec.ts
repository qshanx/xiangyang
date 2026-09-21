import * as assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { test } from 'node:test'

const projectRoot = resolve(__dirname, '../..')
const preReleaseScript = resolve(projectRoot, 'scripts/pre-release-check.sh')
const liveGateWorkflow = resolve(projectRoot, '.github/workflows/release-gate.yml')

test('上线门禁保留本地质量检查但不注册生产验收账号', () => {
  assert.equal(existsSync(preReleaseScript), true, '缺少上线前检查脚本')
  const script = readFileSync(preReleaseScript, 'utf8')

  assert.match(script, /npm test/)
  assert.match(script, /npm run test:rag-quality/)
  assert.match(script, /npm run rag:quality -- --cases/)
  assert.doesNotMatch(script, /run-ai-coach-release-smoke|ephemeral-student|run_live_rag/)
  assert.match(script, /npm run build/)
  assert.match(script, /ocr-service/)
})

test('国内发布只做只读检查，不注册教练验收账号', () => {
  const script = readFileSync(resolve(projectRoot, 'deploy/scripts/deploy-domestic.sh'), 'utf8')
  assert.doesNotMatch(script, /run-ai-coach-release-smoke|auth\/register/)
  assert.match(script, /健康检查未在 30 秒内通过/)
  assert.match(script, /前端静态资源验收失败/)
})

test('国内直发在健康检查后必须确认生产首页引用的前端入口资源可用', () => {
  const domesticRelease = readFileSync(resolve(projectRoot, 'deploy/scripts/deploy-domestic.sh'), 'utf8')
  const healthCheck = domesticRelease.indexOf('健康检查未在 30 秒内通过')
  const staticCheck = domesticRelease.indexOf('前端静态资源验收失败')
  const releaseSucceeded = domesticRelease.indexOf('✅ 国内业务服务发布成功')

  assert.ok(staticCheck > healthCheck, '前端静态资源验收必须在健康检查通过后执行')
  assert.ok(staticCheck < releaseSucceeded, '前端静态资源验收失败时不得宣布发布成功')
  assert.match(domesticRelease, /FRONTEND_ACCEPTANCE_BASE_URL/)
  assert.match(domesticRelease, /前端构建产物缺少入口脚本/)
  assert.match(domesticRelease, /curl --fail --silent --show-error --retry 3 "\$static_base_url\/" \| grep -F "\$asset_path" >\/dev\/null/)
  assert.match(domesticRelease, /curl --fail --silent --show-error --retry 3 "\$static_base_url\$asset_path" >\/dev\/null/)
})

test('生产检查工作流不注册账号且保留健康检查', () => {
  assert.equal(existsSync(liveGateWorkflow), true, '缺少上线 RAG 实测工作流')

  const workflow = readFileSync(liveGateWorkflow, 'utf8')
  assert.match(workflow, /\/api\/health/)
  assert.doesNotMatch(workflow, /run-ai-coach-release-smoke|auth\/register|ephemeral-student/)
  assert.doesNotMatch(workflow, /pre-release-check\.sh --live/)
})

test('上线真实验收只能消费 main 上的精确 SHA', () => {
  const workflow = readFileSync(liveGateWorkflow, 'utf8')

  assert.match(workflow, /workflow_dispatch:\s*\n\s+inputs:\s*\n\s+commit_sha:\s*\n\s+description: [^\n]*40 位 commit SHA[^\n]*\n\s+required: true\s*\n\s+type: string/)
  assert.match(workflow, /permissions:\s*\n\s+contents: read/)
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
})

test('真实验收只能在 validate 通过后进入 production，并追溯已验证 SHA', () => {
  const workflow = readFileSync(liveGateWorkflow, 'utf8')
  const releaseJob = workflow.match(/\n  release-gate:\n([\s\S]*)/)?.[1]

  assert.ok(releaseJob, '缺少真实验收 job')
  assert.match(releaseJob, /needs: validate/)
  assert.match(releaseJob, /environment: production/)
  assert.match(releaseJob, /ref: \$\{\{ needs\.validate\.outputs\.sha \}\}/)
  assert.doesNotMatch(releaseJob, /inputs\.commit_sha/)

  const validateSection = workflow.match(/\n  validate:\n([\s\S]*?)\n  release-gate:/)?.[1]
  assert.ok(validateSection, '缺少 validate job')
  assert.ok(validateSection.indexOf('确认当前工作流来自 main') < validateSection.indexOf('actions/checkout@v7'))
  assert.ok(validateSection.indexOf('确认 SHA 属于 main') >= 0)
})
