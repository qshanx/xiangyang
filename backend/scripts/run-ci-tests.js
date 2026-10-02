const { readdirSync, readFileSync } = require('node:fs')
const { resolve } = require('node:path')
const { spawn } = require('node:child_process')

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
const selectedFiles = process.env.LOCAL_CI_TEST_FILES ? JSON.parse(process.env.LOCAL_CI_TEST_FILES) : null
if (selectedFiles && (!Array.isArray(selectedFiles) || !selectedFiles.length || selectedFiles.some(file => !/^test\/[^/]+\.spec\.ts$/.test(file)))) throw Error('无效或空模块测试集合')
const testFiles = (selectedFiles ? selectedFiles.map(file => file.replace(/^test\//, '')) : readdirSync(testDir))
  .filter(file => file.endsWith('.spec.ts') && !dataAcceptanceTests.has(file))
  .sort()
  .map(file => resolve(testDir, file))

// This loopback guard/cache contract is intentionally named *.smoke.ts so it
// is not picked up by npm test's glob; CI must still run it.
if (!selectedFiles) testFiles.push(resolve(testDir, 'parent-task-summary-http.smoke.ts'))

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

const runTests = () => new Promise((resolveRun, rejectRun) => {
  const child = spawn(process.execPath, [
    '--test',
    '--test-reporter=tap',
    // Each worker loads a TypeScript compiler and the application graph.
    // Bound memory pressure instead of scaling workers to the host CPU count.
    '--test-concurrency=2',
    '--test-timeout=120000',
    '--require',
    'ts-node/register',
    ...testFiles,
  ], { stdio: ['ignore', 'pipe', 'pipe'] })
  const observedFailures = new Set()
  // Each pipe owns its decoder and partial line. A stderr fragment must never
  // become a prefix of a stdout TAP result (or split a UTF-8 test name).
  const capture = (stream, destination) => {
    let incompleteLine = ''
    const recordLine = line => {
      const match = line.match(/^not ok \d+ - (.+)$/)
      if (match) observedFailures.add(match[1].replace(/^.*\/backend\//, ''))
    }
    stream.setEncoding('utf8')
    stream.on('data', chunk => {
      const lines = `${incompleteLine}${chunk}`.split(/\r?\n/)
      incompleteLine = lines.pop()
      for (const line of lines) recordLine(line)
      destination.write(chunk)
    })
    stream.once('end', () => {
      if (incompleteLine) recordLine(incompleteLine.replace(/\r$/, ''))
    })
  }
  capture(child.stdout, process.stdout)
  capture(child.stderr, process.stderr)
  child.once('error', rejectRun)
  child.once('close', (status, signal) => {
    resolveRun({ status, signal, observedFailures })
  })
})

runTests().then(result => {
  if (result.signal || result.status === null) {
    process.stderr.write(`CI test process terminated: ${result.signal || 'unknown status'}\n`)
    process.exitCode = 1
    return
  }

  const unexpectedFailures = [...result.observedFailures]
    .filter(name => !knownFailures.has(name))
    .sort()
  const resolvedKnownFailures = [...knownFailures]
    .filter(name => !result.observedFailures.has(name))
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
  } else if (result.status !== 0 && (result.status !== 1 || result.observedFailures.size === 0)) {
    // Empty/unrecognised output and infrastructure exit codes are not proof
    // that every failure belongs to the historical baseline.
    process.stderr.write(`\nCI 测试进程异常退出（${result.status}），没有可豁免的完整失败依据。\n`)
    process.exitCode = 1
  } else if (result.status !== 0) {
    process.stdout.write(
      `\nCI 基线通过：${result.observedFailures.size} 项均为 origin/main 已知历史失败。` +
      (resolvedKnownFailures.length
        ? ` 当前较基线减少 ${resolvedKnownFailures.length} 项。\n`
        : '\n'),
    )
  }
}).catch(error => {
  process.stderr.write(`${error.stack || error.message}\n`)
  process.exitCode = 1
})
