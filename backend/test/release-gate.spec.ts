import * as assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { test } from 'node:test'

const projectRoot = resolve(__dirname, '../..')
const preReleaseScript = resolve(projectRoot, 'scripts/pre-release-check.sh')
const liveGateWorkflow = resolve(projectRoot, '.github/workflows/release-gate.yml')

test('兼容入口转交本地 CI，线上模式只执行无 curl 配置的 HTTPS 健康检查', () => {
  assert.equal(existsSync(preReleaseScript), true, '缺少上线前检查脚本')
  const script = readFileSync(preReleaseScript, 'utf8')
  assert.doesNotMatch(script, /run-ai-coach-release-smoke|auth\/register|ephemeral-student|run_live_rag/)

  const fixture = mkdtempSync(resolve(tmpdir(), 'release-gate-'))
  try {
    copyFileSync(preReleaseScript, resolve(fixture, 'pre-release-check.sh'))
    writeFileSync(resolve(fixture, 'local-ci.sh'), 'printf "%s\n" "$@"\nexit 23\n')
    writeFileSync(resolve(fixture, 'curl'), '#!/bin/sh\nprintf "%s\n" "$@"\n', { mode: 0o755 })

    const run = (args: string[], url?: string) => spawnSync('bash', ['pre-release-check.sh', ...args], {
      cwd: fixture,
      encoding: 'utf8',
      env: { PATH: `${fixture}:/usr/bin:/bin`, ...(url ? { XIANGYANG_ACCEPTANCE_BASE_URL: url } : {}) },
    })

    const ci = run(['--ci', '--check', 'config'])
    assert.equal(ci.status, 23, ci.stderr)
    assert.equal(ci.stdout, '--check\nconfig\n')

    const live = run(['--live'], 'https://acceptance.invalid')
    assert.equal(live.status, 0, live.stderr)
    assert.deepEqual(live.stdout.trimEnd().split('\n'), [
      '--disable', '--fail', '--silent', '--show-error', 'https://acceptance.invalid/api/health',
    ])

    const insecure = run(['--live'], 'http://acceptance.invalid')
    assert.equal(insecure.status, 2)
    assert.equal(insecure.stdout, '')
    assert.match(insecure.stderr, /HTTPS 基础地址/)
  } finally {
    rmSync(fixture, { recursive: true, force: true })
  }
})

test('本地 CI 保留原有代码、RAG、构建和 OCR 质量检查', () => {
  const localCi = readFileSync(resolve(projectRoot, 'scripts/local-ci.sh'), 'utf8')
  assert.match(localCi, /step backend .*bash backend\/scripts\/test-with-isolated-postgres\.sh --ci/)
  assert.match(localCi, /npm --prefix backend run test:rag-quality/)
  assert.match(localCi, /npm run rag:quality -- --cases/)
  assert.match(localCi, /step backend-build node scripts\/local-ci-build\.mjs backend/)
  assert.match(localCi, /npm --prefix frontend run test:ci/)
  assert.match(localCi, /step frontend-build node scripts\/local-ci-build\.mjs frontend/)
  assert.match(localCi, /npm --prefix ocr-service test/)
})

test('国内发布验收不注册教练验收账号', () => {
  const script = readFileSync(resolve(projectRoot, 'deploy/scripts/deploy-domestic.sh'), 'utf8')
  assert.doesNotMatch(script, /run-ai-coach-release-smoke|auth\/register/)
})

test('国内直发在宣布成功前必须回读正式后端版本并核对前端入口资源', () => {
  const domesticRelease = readFileSync(resolve(projectRoot, 'deploy/scripts/deploy-domestic.sh'), 'utf8')
  const verify = domesticRelease.match(/^verify_running_app\(\) \{\n([\s\S]*?)^\}/m)?.[1]
  assert.ok(verify, '缺少正式站版本验收入口')
  assert.match(verify, /check-backend "\$DEPLOY_SHA"/)
  assert.match(verify, /check-public-backend "\$DEPLOY_SHA" "\$static_base_url"\s*\n\s*node "\$release_version" check-frontend "\$release_dir\/frontend\/dist" "\$static_base_url"/)
  assert.match(domesticRelease, /FRONTEND_ACCEPTANCE_BASE_URL/)

  const restart = domesticRelease.lastIndexOf('pm2 restart "$BACKEND_PM2_NAME" --update-env')
  const verification = domesticRelease.lastIndexOf('\nverify_running_app\n')
  const success = domesticRelease.indexOf('✅ 国内业务服务发布成功')
  assert.ok(restart >= 0 && verification > restart && success > verification, '正式服务重启后必须通过版本回读才能宣布成功')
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
