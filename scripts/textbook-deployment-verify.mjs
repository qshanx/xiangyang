#!/usr/bin/env node

import { createHash } from 'node:crypto'
import { readFile, stat, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { assessBenchmarkReport, validateBenchmarkSuite, REQUIRED_SCENARIOS } from './textbook-deployment-benchmark.mjs'

const require = createRequire(import.meta.url)
const { createQualityApiClient, sanitizeReport } = require('../backend/scripts/run-textbook-rag-quality.js')
const { runQualitySuite } = require('../backend/scripts/lib/textbook-rag-quality.js')

const positive = value => Number.isSafeInteger(value) && value > 0
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const unwrap = value => value && typeof value === 'object' && 'data' in value ? value.data : value

export function validateConfig(config, suite) {
  if (!config || typeof config !== 'object' || !/^https:\/\//.test(config.baseUrl || '')) throw new Error('baseUrl 必须为 HTTPS')
  for (const key of ['knowledgeBaseId', 'documentId', 'courseId', 'expectedPointCount']) {
    if (!positive(config[key])) throw new Error(`${key} 必须为正整数`)
  }
  for (const key of ['sourcePath', 'sourceSha256', 'manifestPath', 'manifestSha256', 'backupPath', 'expectedVersionRef', 'expectedCodeSha', 'deploymentRunUrl']) {
    if (typeof config[key] !== 'string' || !config[key].trim()) throw new Error(`缺少 ${key}`)
  }
  if (!/^[a-f0-9]{64}$/.test(config.sourceSha256) || !/^[a-f0-9]{64}$/.test(config.manifestSha256)) throw new Error('原件或清单 SHA-256 不合法')
  if (!/^[a-f0-9]{40}$/.test(config.expectedCodeSha)) throw new Error('expectedCodeSha 必须为精确 40 位提交')
  if (!new RegExp(`^document-version:${config.documentId}:[1-9]\\d*$`).test(config.expectedVersionRef)) throw new Error('expectedVersionRef 必须属于目标文档及精确 generation')
  validateBenchmarkSuite(suite, config)
}

export function buildWorkflowPlan(config, suite) {
  validateConfig(config, suite)
  return {
    mode: 'PLAN_ONLY', benchmarkSha256: hash(JSON.stringify(suite)), target: { knowledgeBaseId: config.knowledgeBaseId, documentId: config.documentId, courseId: config.courseId,
      expectedVersionRef: config.expectedVersionRef, sourceSha256: config.sourceSha256, manifestSha256: config.manifestSha256, expectedCodeSha: config.expectedCodeSha },
    stages: [
      { id: 'code_release', executor: 'existing-deploy-production-workflow', evidence: ['signed-local-ci', 'deploymentRunUrl', 'backupPath'] },
      { id: 'versioned_import', executor: 'existing-verified-textbook-import-cli', evidence: ['same-document-root', 'expectedVersionRef'] },
      { id: 'postdeploy_api', executor: 'textbook-deployment-verify --execute', evidence: ['serverFiles', 'deploymentCode', 'health', 'teacherReview'] },
      { id: 'benchmark', executor: 'textbook-deployment-verify --execute', scenarios: REQUIRED_SCENARIOS },
      { id: 'browser_and_human_review', executor: 'independent-review', evidence: ['browser-record', 'human-decision'] },
    ],
    liveCalls: 0,
  }
}

async function authorized(baseUrl, path, token, fetchImpl) {
  const response = await fetchImpl(new URL(path, baseUrl), {
    headers: { authorization: `Bearer ${token}` }, redirect: 'manual',
  })
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`)
  return unwrap(await response.json())
}

async function checkFiles(config) {
  const [source, manifest, backup] = await Promise.all([
    readFile(config.sourcePath), readFile(config.manifestPath), stat(config.backupPath),
  ])
  if (!backup.isFile() || backup.size === 0) throw new Error('生产备份不存在或为空')
  if (hash(source) !== config.sourceSha256) throw new Error('服务器 PDF SHA-256 不匹配')
  if (hash(manifest) !== config.manifestSha256) throw new Error('服务器 manifest SHA-256 不匹配')
  const value = JSON.parse(manifest.toString('utf8'))
  if (value.source?.sha256 !== config.sourceSha256) throw new Error('manifest 指向另一份 PDF')
  return { sourceSha256: config.sourceSha256, manifestSha256: config.manifestSha256, backupPath: config.backupPath }
}

async function checkReview(config, adminToken, fetchImpl) {
  let course
  for (let page = 1; page <= 50; page += 1) {
    const listing = await authorized(config.baseUrl, `/api/courses-admin/textbook-reviews?page=${page}&pageSize=20`, adminToken, fetchImpl)
    course = listing.items?.find(item => item.courseId === config.courseId)
    if (course) break
    if (!listing.hasMore) break
  }
  if (!course || course.defaultKnowledgeBaseId && course.defaultKnowledgeBaseId !== config.knowledgeBaseId) throw new Error('教师复核列表中找不到目标课程')
  const ids = []
  const visit = nodes => { for (const node of nodes || []) { ids.push(...(node.knowledgePoints || []).map(item => item.id)); visit(node.children) } }
  visit(course.chapters)
  if (ids.length !== config.expectedPointCount || new Set(ids).size !== ids.length) throw new Error(`复核知识点数不符：${ids.length}`)
  const failures = []
  const sources = []
  for (const id of ids) {
    try {
      const point = await authorized(config.baseUrl, `/api/courses-admin/textbook-reviews/points/${id}`, adminToken, fetchImpl)
      if (point.courseId !== config.courseId || point.bodyState !== 'present' || !point.description?.trim()) throw new Error('正文缺失或课程不符')
      if (point.source?.documentId !== config.documentId || point.source.documentVersionRef !== config.expectedVersionRef) throw new Error('原书来源或版本不符')
      const pdf = await fetchImpl(new URL(`/api/courses-admin/textbook-reviews/points/${id}/source-file?expectedVersionRef=${encodeURIComponent(config.expectedVersionRef)}`, config.baseUrl), {
        headers: { authorization: `Bearer ${adminToken}` }, redirect: 'manual',
      })
      if (pdf.status !== 200 || !/application\/pdf/i.test(pdf.headers.get('content-type') || '')) { await pdf.body?.cancel(); throw new Error(`完整原 PDF 不可打开：HTTP ${pdf.status}`) }
      const documentVersionRef = pdf.headers.get('x-document-version-ref')
      if (documentVersionRef !== config.expectedVersionRef) { await pdf.body?.cancel(); throw new Error('原 PDF 实际版本不符或缺失') }
      const sourceSha256 = hash(Buffer.from(await pdf.arrayBuffer()))
      if (sourceSha256 !== config.sourceSha256) throw new Error('原 PDF 实际 SHA-256 不匹配')
      sources.push({ pointId: id, documentId: point.source.documentId, documentVersionRef, sourceSha256 })
    } catch (error) { failures.push({ pointId: id, reason: String(error.message || error) }) }
  }
  if (failures.length) throw new Error(`教师复核链路失败 ${failures.length}/${ids.length}：${JSON.stringify(failures.slice(0, 5))}`)
  return { courseId: config.courseId, documentId: config.documentId, sources, pointsChecked: ids.length, humanReview: 'NOT_ASSERTED' }
}

export async function verify(config, suite, { adminToken, studentToken, fetchImpl = globalThis.fetch } = {}) {
  validateConfig(config, suite)
  if (!adminToken || !studentToken) throw new Error('缺少验收用管理员或学生 Token 环境变量')
  const report = { schemaVersion: 2, expectedCodeSha: config.expectedCodeSha, observedCodeSha: null, deploymentRunUrl: config.deploymentRunUrl,
    benchmarkSha256: hash(JSON.stringify(suite)), generatedAt: new Date().toISOString(), checks: {}, status: 'FAIL',
    browserVerification: 'NOT_VERIFIED', humanReview: 'NOT_VERIFIED' }
  report.checks.deploymentCode = { status: 'NOT_VERIFIED', reason: '当前没有可核验运行提交的版本 API 或可信部署回执读侧；配置 SHA 和 run URL 仅为预期，不是运行证据' }
  const stage = async (name, run) => {
    try { report.checks[name] = { status: 'PASS', evidence: await run() } }
    catch (error) { report.checks[name] = { status: 'FAIL', reason: String(error.message || error) } }
  }
  await stage('serverFiles', () => checkFiles(config))
  if (report.checks.serverFiles.status !== 'PASS') return report
  await stage('health', async () => {
    const response = await fetchImpl(new URL('/api/health', config.baseUrl), { redirect: 'manual' })
    if (!response.ok) throw new Error(`健康检查 HTTP ${response.status}`)
    await response.body?.cancel()
    return { httpStatus: response.status }
  })
  if (report.checks.health.status !== 'PASS') return report
  await stage('teacherReview', () => checkReview(config, adminToken, fetchImpl))
  if (report.checks.teacherReview.status !== 'PASS') return report
  try {
    const quality = await runQualitySuite({ suite, client: createQualityApiClient({ baseUrl: config.baseUrl, accessToken: studentToken, fetchImpl }) })
    const assessment = assessBenchmarkReport(suite, quality, config)
    report.checks.studentRag = { status: assessment.status, assessment, evidence: quality }
  } catch (error) {
    report.checks.studentRag = { status: 'FAIL', reason: String(error.message || error) }
  }
  const apiChecks = Object.entries(report.checks).filter(([name]) => name !== 'deploymentCode')
  report.status = apiChecks.every(([, item]) => item.status === 'PASS')
    ? 'API_CHECKS_PASSED_CODE_NOT_VERIFIED_BROWSER_PENDING' : 'FAIL'
  return report
}

async function main() {
  const args = process.argv.slice(2)
  const option = name => { const at = args.indexOf(`--${name}`); return at < 0 ? undefined : args[at + 1] }
  if (!option('config') || !option('cases')) throw new Error('用法：--config 批次.json --cases Benchmark用例.json [--execute --report 报告.json]')
  const config = JSON.parse(await readFile(resolve(option('config')), 'utf8'))
  const suite = JSON.parse(await readFile(resolve(option('cases')), 'utf8'))
  if (!args.includes('--execute')) {
    process.stdout.write(`${JSON.stringify(buildWorkflowPlan(config, suite), null, 2)}\n`)
    return
  }
  if (!option('report')) throw new Error('真实执行必须指定 --report')
  const report = await verify(config, suite, { adminToken: process.env.XIANGYANG_ACCEPTANCE_ADMIN_TOKEN, studentToken: process.env.XIANGYANG_ACCEPTANCE_TOKEN })
  const safe = sanitizeReport(report)
  await writeFile(resolve(option('report')), `${JSON.stringify(safe, null, 2)}\n`, { mode: 0o600 })
  process.stdout.write(`${JSON.stringify({ status: safe.status, checks: Object.fromEntries(Object.entries(safe.checks).map(([key, value]) => [key, value.status])) })}\n`)
  if (Object.values(safe.checks).some(check => check.status !== 'PASS')) process.exitCode = 1
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => { process.stderr.write(`${error.message || error}\n`); process.exitCode = 1 })
}
