import assert from 'node:assert/strict'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { test } from 'node:test'
import { buildWorkflowPlan, validateConfig, verify } from '../textbook-deployment-verify.mjs'
import { assessBenchmarkReport, REQUIRED_SCENARIOS } from '../textbook-deployment-benchmark.mjs'

const sha = value => createHash('sha256').update(value).digest('hex')
const base = { baseUrl: 'https://example.test', knowledgeBaseId: 56, documentId: 392, courseId: 58,
  expectedPointCount: 18, sourcePath: '/missing.pdf', sourceSha256: sha('pdf'), manifestPath: '/missing.json',
  manifestSha256: sha('manifest'), backupPath: '/missing.dump', expectedVersionRef: 'document-version:392:1',
  codeSha: 'a'.repeat(40), deploymentRunUrl: 'https://github.com/qshanx/xiangyang/actions/runs/1' }
const suite = { schemaVersion: 2, name: '完全模拟，不对应任何真实教材', sourceSha256: base.sourceSha256,
  documentVersionRef: base.expectedVersionRef,
  cases: REQUIRED_SCENARIOS.map(scenario => ({ id: `synthetic-${scenario}`, scenario, subject: '模拟学科', knowledgeBaseId: 56,
    documentId: 392, prompt: '模拟问题', rawQuery: '模拟检索', expected: {
      answerMustContain: ['模拟答案'], rawMustKeepPhrases: scenario === 'unanswerable' ? [] : ['模拟原文'], minimumScore: 85,
      ...(scenario === 'unanswerable' ? { allowEmptyRawResults: true, source: { mustBeEmpty: true } } : { source: { required: true, documentId: 392 } }),
    } })) }

test('计划模式列出完整部署与验收阶段，不访问文件或网络', () => {
  const plan = buildWorkflowPlan(base, suite)
  assert.equal(plan.mode, 'PLAN_ONLY')
  assert.equal(plan.liveCalls, 0)
  assert.deepEqual(plan.stages.map(stage => stage.id), ['code_release', 'versioned_import', 'postdeploy_api', 'benchmark', 'browser_and_human_review'])
})

test('CLI 默认仅输出计划，模拟配置的服务器文件不存在也不会尝试读取', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'textbook-plan-'))
  const config = join(dir, 'batch.json')
  const cases = join(dir, 'cases.json')
  await Promise.all([writeFile(config, JSON.stringify(base)), writeFile(cases, JSON.stringify(suite))])
  const output = execFileSync(process.execPath, ['scripts/textbook-deployment-verify.mjs', '--config', config, '--cases', cases], {
    encoding: 'utf8', env: { PATH: process.env.PATH },
  })
  assert.equal(JSON.parse(output).mode, 'PLAN_ONLY')
})

test('缺场景、错原书或用例引用其他文档时拒绝 Benchmark', () => {
  assert.throws(() => validateConfig(base, { ...suite, cases: suite.cases.slice(0, -1) }), /缺少场景/)
  assert.throws(() => validateConfig(base, { ...suite, sourceSha256: sha('another') }), /指纹/)
  assert.throws(() => validateConfig(base, { ...suite, cases: [{ ...suite.cases[0], documentId: 391 }, ...suite.cases.slice(1)] }), /身份或问题/)
})

test('即使用例自身报告 PASS，混入其他教材来源也不能放行', () => {
  const report = { results: suite.cases.map(item => ({ id: item.id, status: 'PASS', evidence: {
    sources: item.scenario === 'unanswerable' ? [] : [{ documentId: item.scenario === 'cross_book' ? 391 : 392 }],
    sourceAccess: item.scenario === 'unanswerable' ? [] : [{ passed: true }],
  } })) }
  const assessment = assessBenchmarkReport(suite, report, base)
  assert.equal(assessment.status, 'FAIL')
  assert.match(assessment.failures.join(' '), /cross_book.*其他教材/)
})

test('仅完整的模拟场景与同一本书来源全部通过时判定 PASS', () => {
  const report = { results: suite.cases.map(item => ({ id: item.id, status: 'PASS', evidence: {
    sources: item.scenario === 'unanswerable' ? [] : [{ documentId: 392 }],
    sourceAccess: item.scenario === 'unanswerable' ? [] : [{ passed: true }],
  } })) }
  assert.equal(assessBenchmarkReport(suite, report, base).status, 'PASS')
})

test('服务器原件哈希不一致时停止在文件阶段，不访问生产 API', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'textbook-deploy-'))
  const sourcePath = join(dir, 'book.pdf')
  const manifestPath = join(dir, 'manifest.json')
  const backupPath = join(dir, 'database.dump')
  const manifest = JSON.stringify({ source: { sha256: sha('pdf') } })
  await Promise.all([writeFile(sourcePath, 'wrong pdf'), writeFile(manifestPath, manifest), writeFile(backupPath, 'backup')])
  const config = { ...base, sourcePath, manifestPath, backupPath, manifestSha256: sha(manifest) }
  const result = await verify(config, suite, { adminToken: 'admin', studentToken: 'student', fetchImpl: () => { throw new Error('不能访问网络') } })
  assert.equal(result.status, 'FAIL')
  assert.match(result.checks.serverFiles.reason, /SHA-256 不匹配/)
  assert.equal(result.checks.health, undefined)
})
