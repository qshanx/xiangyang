import assert from 'node:assert/strict'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import { buildWorkflowPlan, validateConfig, verify } from '../textbook-deployment-verify.mjs'
import { assessBenchmarkReport, REQUIRED_SCENARIOS } from '../textbook-deployment-benchmark.mjs'
const require = createRequire(import.meta.url)
const { createQualityApiClient } = require('../../backend/scripts/run-textbook-rag-quality.js')
const { evaluateQualityCase } = require('../../backend/scripts/lib/textbook-rag-quality.js')

const sha = value => createHash('sha256').update(value).digest('hex')
const base = { baseUrl: 'https://example.test', knowledgeBaseId: 56, documentId: 392, courseId: 58,
  expectedPointCount: 18, sourcePath: '/missing.pdf', sourceSha256: sha('pdf'), manifestPath: '/missing.json',
  manifestSha256: sha('manifest'), backupPath: '/missing.dump', expectedVersionRef: 'document-version:392:1',
  expectedCodeSha: 'a'.repeat(40), deploymentRunUrl: 'https://github.com/qshanx/xiangyang/actions/runs/1' }
const suite = { schemaVersion: 2, name: '完全模拟，不对应任何真实教材', sourceSha256: base.sourceSha256,
  documentVersionRef: base.expectedVersionRef,
  cases: REQUIRED_SCENARIOS.map(scenario => ({ id: `synthetic-${scenario}`, scenario, subject: '模拟学科', knowledgeBaseId: 56,
    documentId: 392, prompt: '模拟问题', rawQuery: '模拟检索', expected: {
      answerMustContain: ['模拟答案'], rawMustKeepPhrases: scenario === 'unanswerable' ? [] : ['模拟原文'], minimumScore: 85,
      ...(scenario === 'unanswerable' ? { allowEmptyRawResults: true, source: { mustBeEmpty: true } } : { source: { required: true, documentId: 392 } }),
    } })) }

const identity = { documentId: base.documentId, documentVersionRef: base.expectedVersionRef, sourceSha256: base.sourceSha256 }
const passingReport = () => ({ results: suite.cases.map(item => ({ id: item.id, status: 'PASS', evidence: {
  rawSources: item.scenario === 'unanswerable' ? [] : [{ ...identity }],
  sources: item.scenario === 'unanswerable' ? [] : [{ ...identity }],
  sourceAccess: item.scenario === 'unanswerable' ? [] : [{ ...identity, passed: true }],
} })) })

for (const kind of ['rawSources', 'sources', 'sourceAccess']) {
  for (const [label, change] of [
    ['旧版本', { documentVersionRef: 'document-version:392:99' }],
    ['错误原件哈希', { sourceSha256: sha('old pdf') }],
    ['缺版本证据', { documentVersionRef: undefined }],
    ['缺原件哈希证据', { sourceSha256: undefined }],
  ]) {
    test(`同 documentId 的 ${kind} ${label} 即使自身 PASS 也不能放行`, () => {
      const report = passingReport()
      Object.assign(report.results[0].evidence[kind][0], change)
      assert.equal(assessBenchmarkReport(suite, report, base).status, 'FAIL')
    })
  }
}

test('引用新 PDF 但实际打开旧 PDF，不能以可访问代替内容一致', () => {
  const report = passingReport()
  report.results[0].evidence.sourceAccess[0].sourceSha256 = sha('another accessible pdf')
  assert.equal(assessBenchmarkReport(suite, report, base).status, 'FAIL')
})

test('每条引用都需要对应访问证据，不能只检查其中一个链接', () => {
  const report = passingReport()
  report.results[0].evidence.sources.push({ ...identity })
  assert.equal(assessBenchmarkReport(suite, report, base).status, 'FAIL')
})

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
  assert.equal(assessBenchmarkReport(suite, passingReport(), base).status, 'PASS')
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

test('quality runner 保留原始检索和引用实际版本/哈希，不用预期值补齐', () => {
  const result = evaluateQualityCase(suite.cases[0], {
    rawResponse: { results: [{ ...identity, chunks: [{ chunkIndex: 0, content: '模拟原文' }] }] },
    answer: '模拟答案', sources: [{ ...identity, fileHash: identity.sourceSha256 }], sourceAccess: [{ ...identity, passed: true }],
  })
  assert.deepEqual(result.evidence.rawSources, [identity])
  assert.equal(result.evidence.sources[0].documentVersionRef, identity.documentVersionRef)
  assert.equal(result.evidence.sources[0].sourceSha256, identity.sourceSha256)
  const missing = evaluateQualityCase(suite.cases[0], {
    rawResponse: { results: [{ chunks: [{ chunkIndex: 0, content: '模拟原文' }] }] },
    answer: '模拟答案', sources: [{ documentId: 392, documentVersionId: 1, fileHash: base.sourceSha256 }], sourceAccess: [{ passed: true }],
  })
  assert.equal(missing.evidence.rawSources[0].documentVersionRef, null)
  assert.equal(missing.evidence.sources[0].documentVersionRef, null)
})

test('source access 记录实际访问 hash/ref，旧版本链接或缺版本响应不能被引用补齐', async () => {
  const client = createQualityApiClient({ baseUrl: base.baseUrl, accessToken: 'synthetic', fetchImpl: async input => {
    if (String(input).includes('/access-url?')) return new Response(JSON.stringify({ url: '/api/student/source-files/392?ticket=synthetic' }))
    return new Response('x', { status: 206, headers: { 'content-type': 'application/pdf', etag: `"sha256-${base.sourceSha256}"` } })
  } })
  const result = await client.validateSourceAccess({ ...identity, documentVersionId: 1, fileHash: base.sourceSha256, documentName: 'synthetic.pdf' })
  assert.equal(result.sourceSha256, base.sourceSha256)
  assert.equal(result.documentVersionRef, null)
  assert.equal(result.documentId, 392)
})

async function fixtureConfig() {
  const dir = await mkdtemp(join(tmpdir(), 'textbook-code-evidence-'))
  const manifest = JSON.stringify({ source: { sha256: base.sourceSha256 } })
  const config = { ...base, expectedPointCount: 1, sourcePath: join(dir, 'synthetic.pdf'), manifestPath: join(dir, 'manifest.json'), backupPath: join(dir, 'backup.dump'), manifestSha256: sha(manifest) }
  await Promise.all([writeFile(config.sourcePath, 'pdf'), writeFile(config.manifestPath, manifest), writeFile(config.backupPath, 'synthetic backup')])
  return config
}

function syntheticFetch({ teacherPdf = 'pdf', teacherVersionRef = base.expectedVersionRef } = {}) {
  const json = data => new Response(JSON.stringify({ data }), { headers: { 'content-type': 'application/json' } })
  let messageCount = 0
  return async input => {
    const url = new URL(input)
    if (url.pathname === '/api/health') return new Response('ok')
    if (url.pathname === '/api/courses-admin/textbook-reviews') return json({ items: [{ courseId: 58, defaultKnowledgeBaseId: 56, chapters: [{ knowledgePoints: [{ id: 1 }] }] }], hasMore: false })
    if (url.pathname === '/api/courses-admin/textbook-reviews/points/1') return json({ courseId: 58, bodyState: 'present', description: '模拟正文', source: { ...identity } })
    if (url.pathname.endsWith('/points/1/source-file')) return new Response(teacherPdf, { headers: { 'content-type': 'application/pdf', ...(teacherVersionRef ? { 'x-document-version-ref': teacherVersionRef } : {}) } })
    if (url.pathname === '/api/student-v2/sessions') return json({ id: 1 })
    if (url.pathname.endsWith('/knowledge-base')) return json({ knowledgeBaseId: 56 })
    if (url.pathname.endsWith('/query')) return json({ results: [{ ...identity, chunks: [{ chunkIndex: 0, content: '模拟原文' }] }] })
    if (url.pathname.endsWith('/messages')) {
      // Distinguish the final refusal case from the five fact cases by ordinal.
      messageCount += 1
      return json({ assistantMessage: { content: '模拟答案', sources: messageCount % 6 === 0 ? [] : [{ ...identity, fileHash: base.sourceSha256, documentName: 'synthetic.pdf' }] } })
    }
    if (url.pathname.endsWith('/access-url')) return json({ url: '/api/student/source-files/392?ticket=synthetic', documentVersionRef: base.expectedVersionRef })
    if (url.pathname === '/api/student/source-files/392') return new Response('x', { status: 206, headers: { 'content-type': 'application/pdf', etag: `"sha256-${base.sourceSha256}"` } })
    throw new Error(`Unexpected synthetic request: ${url.pathname}`)
  }
}

test('输入 SHA 与 run URL 不能冒充已运行版本；完整 API 模拟通过仍明确 NOT_VERIFIED', async () => {
  const config = await fixtureConfig()
  const report = await verify({ ...config, observedCodeSha: base.expectedCodeSha }, suite, { adminToken: 'synthetic admin', studentToken: 'synthetic student', fetchImpl: syntheticFetch() })
  assert.equal(report.expectedCodeSha, base.expectedCodeSha)
  assert.equal(report.observedCodeSha, null)
  assert.equal(report.checks.deploymentCode.status, 'NOT_VERIFIED')
  assert.equal(report.checks.studentRag.status, 'PASS')
  assert.equal(report.status, 'API_CHECKS_PASSED_CODE_NOT_VERIFIED_BROWSER_PENDING')
  assert.equal(report.browserVerification, 'NOT_VERIFIED')
  assert.equal(report.humanReview, 'NOT_VERIFIED')
})

for (const [label, options] of [
  ['实际哈希不符', { teacherPdf: 'old pdf' }],
  ['实际版本不符', { teacherVersionRef: 'document-version:392:99' }],
  ['实际版本缺失', { teacherVersionRef: null }],
]) test(`教师 PDF ${label} 即使正文 detail 正确也失败关闭`, async () => {
  const report = await verify(await fixtureConfig(), suite, { adminToken: 'synthetic admin', studentToken: 'synthetic student', fetchImpl: syntheticFetch(options) })
  assert.equal(report.checks.teacherReview.status, 'FAIL')
  assert.equal(report.checks.studentRag, undefined)
  assert.equal(report.status, 'FAIL')
})
