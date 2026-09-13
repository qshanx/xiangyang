const { readdirSync, readFileSync } = require('node:fs')
const { resolve } = require('node:path')
const { spawnSync } = require('node:child_process')

// 这些验收依赖本地教材派生的 MinerU/历史对话证据。
// 原文、对话和大体积报告不进 Git，由发布后真实 RAG 门禁执行。
const dataAcceptanceTests = new Set([
  'all-book-ui-traceability-plan.spec.ts',
  'batch-activation-approval.spec.ts',
  'cloud-textbook-api-acceptance.spec.ts',
  'golden-chinese-outline.spec.ts',
  'golden-math-outline.spec.ts',
  'golden-outline-mirrors.spec.ts',
  'golden-outline-physics-chemistry.spec.ts',
  'golden-outline-prototype.spec.ts',
  'textbook-acceptance-plan.spec.ts',
  'textbook-historical-regressions.spec.ts',
])

const testDir = resolve(__dirname, '../test')
const baselinePath = resolve(__dirname, 'ci-known-failure-baseline.txt')
const testFiles = readdirSync(testDir)
  .filter(file => file.endsWith('.spec.ts') && !dataAcceptanceTests.has(file))
  .sort()
  .map(file => resolve(testDir, file))

// This loopback guard/cache contract is intentionally named *.smoke.ts so it
// is not picked up by npm test's glob; CI must still run it.
testFiles.push(resolve(testDir, 'parent-task-summary-http.smoke.ts'))

process.stdout.write(
  `CI 代码回归: ${testFiles.length} 个文件；` +
  `教材数据验收: ${dataAcceptanceTests.size} 个文件转交发布后门禁\n`,
)

const knownFailures = new Set(
  readFileSync(baselinePath, 'utf8')
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(line => line && !line.startsWith('#')),
)

const result = spawnSync(process.execPath, [
  '--test',
  '--require',
  'ts-node/register',
  ...testFiles,
], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 })

if (result.error) throw result.error
if (result.signal || result.status === null) {
  process.stderr.write(`CI test process terminated: ${result.signal || 'unknown status'}\n`)
  process.exit(1)
}

process.stdout.write(result.stdout || '')
process.stderr.write(result.stderr || '')

const observedFailures = new Set(
  [...`${result.stdout || ''}\n${result.stderr || ''}`.matchAll(/^not ok \d+ - (.+)$/gm)]
    .map(match => match[1].replace(/^.*\/backend\//, '')),
)
const unexpectedFailures = [...observedFailures]
  .filter(name => !knownFailures.has(name))
  .sort()
const resolvedKnownFailures = [...knownFailures]
  .filter(name => !observedFailures.has(name))
  .sort()

if (process.env.LOCAL_CI_STRICT === '1' && result.status !== 0) {
  process.stderr.write('\n本地 CI 严格模式：任何失败均阻断推送，不使用历史失败豁免。\n')
  process.exitCode = 1
} else if (unexpectedFailures.length > 0) {
  process.stderr.write(
    `\nCI 被新增失败阻断（${unexpectedFailures.length} 项）：\n` +
    unexpectedFailures.map(name => `- ${name}`).join('\n') +
    '\n',
  )
  process.exitCode = 1
} else if (result.status && result.status !== 0) {
  process.stdout.write(
    `\nCI 基线通过：${observedFailures.size} 项均为 origin/main 已知历史失败。` +
    (resolvedKnownFailures.length
      ? ` 当前较基线减少 ${resolvedKnownFailures.length} 项。\n`
      : '\n'),
  )
  process.exitCode = 0
} else {
  process.exitCode = 0
}
