const { readdirSync } = require('node:fs')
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

const result = spawnSync(process.execPath, [
  '--test',
  '--require',
  'ts-node/register',
  ...testFiles,
], { stdio: 'inherit' })

if (result.error) throw result.error
process.exitCode = result.status ?? 1
