#!/usr/bin/env node
import { createHash } from 'node:crypto'
import { readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs'
import { dirname, isAbsolute, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

export const CHECKS = {
  'local-tests': 'local',
  'local-build': 'local',
  'release-receipt': 'deployment',
  'online-version': 'api',
  'online-api': 'api',
  'course-visible': 'browser',
  'course-open': 'browser',
  'lesson-open': 'browser',
  'rag-answer': 'browser',
  'source-open': 'browser',
}
export const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const validText = value => typeof value === 'string' && value.trim().length > 0 && !value.includes('REPLACE_WITH')
const timestamp = value => typeof value === 'string' && Number.isFinite(Date.parse(value))

export function evaluateDelivery(contractBytes, run, root, now = Date.now()) {
  const contract = JSON.parse(contractBytes)
  const issues = []
  const target = contract.target ?? {}
  if (contract.schemaVersion !== 1 || !validText(contract.task)
    || !/^[a-f0-9]{40}$/.test(target.releaseSha ?? '')
    || !/^[a-f0-9]{64}$/.test(target.sourceSha256 ?? '')
    || !['role', 'bookId', 'courseName', 'entryPath'].every(key => validText(target[key]))
    || !/^https?:\/\//.test(target.baseUrl ?? '') || target.baseUrl.includes('.invalid')
    || !Object.keys(CHECKS).filter(key => CHECKS[key] === 'browser').every(key => validText(contract.expectations?.[key]))) {
    throw new Error('INVALID_CONTRACT: 请先填写教材、环境、版本和页面预期')
  }
  if (run.schemaVersion !== 1 || !validText(run.runId)
    || run.contractSha256 !== hash(contractBytes)
    || JSON.stringify(run.target) !== JSON.stringify(target)
    || !timestamp(run.startedAt) || Date.parse(run.startedAt) > now) {
    throw new Error('RUN_IDENTITY_MISMATCH: 合同、目标版本或运行时间不匹配')
  }
  if (!Array.isArray(run.checks)) throw new Error('INVALID_CHECKS')
  const ids = run.checks.map(check => check.id)
  if (new Set(ids).size !== ids.length || ids.some(id => !Object.hasOwn(CHECKS, id))) throw new Error('DUPLICATE_OR_UNKNOWN_CHECK')
  const passed = new Set()
  const evidenceRoot = realpathSync(root)
  for (const [id, method] of Object.entries(CHECKS)) {
    const check = run.checks.find(item => item.id === id)
    if (!check || check.status !== 'PASS') {
      issues.push({ id, reason: check?.status === 'FAIL' ? 'FAIL' : check?.status === 'BLOCKED' ? 'BLOCKED' : 'NOT_TESTED' })
      continue
    }
    try {
      if (check.method !== method || !validText(check.summary) || !timestamp(check.observedAt)
        || Date.parse(check.observedAt) < Date.parse(run.startedAt) || Date.parse(check.observedAt) > now
        || !Array.isArray(check.artifacts) || check.artifacts.length === 0) throw new Error('INVALID_EVIDENCE_METADATA')
      if (['api', 'browser'].includes(method) && (!timestamp(run.deployedAt)
        || Date.parse(check.observedAt) < Date.parse(run.deployedAt))) throw new Error('NOT_POST_DEPLOY_EVIDENCE')
      if (method === 'deployment' && (!timestamp(run.deployedAt)
        || Date.parse(run.deployedAt) < Date.parse(run.startedAt)
        || Date.parse(check.observedAt) < Date.parse(run.deployedAt))) throw new Error('INVALID_DEPLOYMENT_TIME')
      if (method === 'browser' && (!validText(check.url) || new URL(check.url).origin !== new URL(target.baseUrl).origin
        || check.role !== target.role
        || !check.artifacts.some(a => a.kind === 'screenshot')
        || !check.artifacts.some(a => a.kind === 'trace'))) throw new Error('BROWSER_PATH_EVIDENCE_MISSING')
      for (const artifact of check.artifacts) {
        if (!validText(artifact.path) || isAbsolute(artifact.path)) throw new Error('INVALID_ARTIFACT_PATH')
        const full = realpathSync(resolve(evidenceRoot, artifact.path))
        const rel = relative(evidenceRoot, full)
        if (rel.startsWith('..') || isAbsolute(rel) || !statSync(full).isFile() || statSync(full).size === 0) throw new Error('INVALID_ARTIFACT_FILE')
        if (hash(readFileSync(full)) !== artifact.sha256) throw new Error('ARTIFACT_HASH_MISMATCH')
      }
      passed.add(id)
    } catch (error) { issues.push({ id, reason: error.message }) }
  }
  const status = passed.size === Object.keys(CHECKS).length ? 'ONLINE_ACCEPTED'
    : issues.some(item => item.reason === 'FAIL') ? 'FAILED'
      : passed.has('release-receipt') ? 'DEPLOYED_PENDING_ACCEPTANCE'
        : passed.has('local-tests') && passed.has('local-build') ? 'LOCAL_VERIFIED' : 'INCOMPLETE'
  return { schemaVersion: 1, runId: run.runId, contractSha256: hash(contractBytes), target, status,
    passed: passed.size, required: Object.keys(CHECKS).length, issues, textbookQuality: 'NOT_EVALUATED' }
}

export function main(args) {
  const [contractPath, runPath, outputPath] = args
  if (!contractPath || !runPath || !outputPath) throw new Error('用法: node check-delivery.mjs contract.json run.json summary.json（输出文件必须不存在）')
  const result = evaluateDelivery(readFileSync(contractPath), JSON.parse(readFileSync(runPath, 'utf8')), dirname(resolve(runPath)))
  writeFileSync(outputPath, `${JSON.stringify(result, null, 2)}\n`, { flag: 'wx', mode: 0o600 })
  process.stdout.write(`${result.status}: ${result.passed}/${result.required}\n`)
  return result.status === 'ONLINE_ACCEPTED' ? 0 : 1
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try { process.exitCode = main(process.argv.slice(2)) } catch (error) { console.error(error.message); process.exitCode = 2 }
}
