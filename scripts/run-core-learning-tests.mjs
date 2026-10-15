import { moduleTests } from './local-ci-modules.mjs'
import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

// Unlike the historical whole-repository runners, this gate has no failure whitelist.
export function runTests(args, { cwd, logDirectory, name = 'tests', timeout = name === 'browser' ? 18 * 60_000 : 720_000 } = {}) {
  const env = { ...process.env }
  delete env.NODE_TEST_CONTEXT // The gate can itself be exercised by node:test.
  const result = spawnSync(process.execPath, args, {
    cwd, env, encoding: 'utf8', timeout, maxBuffer: 32 * 1024 * 1024,
  })
  const output = (result.stdout || '') + (result.stderr || '')
  const count = key => Number(output.match(new RegExp(`^# ${key} (\\d+)$`, 'm'))?.[1] ?? NaN)
  const report = {
    name, status: result.status, signal: result.signal, error: result.error?.message,
    tests: count('tests'), passed: count('pass'), failed: count('fail'),
    skipped: count('skipped'), cancelled: count('cancelled'), todo: count('todo'),
  }
  // Node reports an empty file as a passing file-level test. Require named cases.
  const emptyFile = args.filter(arg => /\.(mjs|ts)$/.test(arg)).some(file =>
    output.includes(`# Subtest: ${file}\n`) || output.includes(`# Subtest: ${resolve(cwd || process.cwd(), file)}\n`))
  const success = result.status === 0 && !result.signal && !result.error && report.tests > 0
    && report.passed === report.tests && report.failed === 0 && report.skipped === 0
    && report.cancelled === 0 && report.todo === 0 && !emptyFile
  report.success = success
  if (logDirectory) {
    mkdirSync(logDirectory, { recursive: true })
    writeFileSync(resolve(logDirectory, `${name}.log`), output)
    writeFileSync(resolve(logDirectory, `${name}.json`), JSON.stringify(report, null, 2) + '\n')
  }
  return { output, report, success }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
  const suites = JSON.parse(readFileSync(resolve(root, 'scripts/core-learning-suites.json'), 'utf8'))
  const name = process.argv[2]
  if (!Object.hasOwn(suites, name)) throw new Error(`Choose a suite: ${Object.keys(suites).join(', ')}`)
  if (process.env.LOCAL_CI_BUSINESS_MODULE === 'student-learning' && name === 'browser') {
    const selected = new Set(moduleTests('frontend-student-learning', root))
    suites[name] = suites[name].filter(file => selected.has(file))
    if (!suites[name].length) throw Error('模块缺少真实浏览器验收')
  }
  const backend = name === 'backend' || name === 'postgres'
  // Browser files each launch Chrome; serialize them to avoid competing for
  // resources within the existing per-test timeouts on a developer machine.
  const concurrency = name === 'browser' || name === 'browser-postgres' ? 1 : 2
  const args = ['--test', '--test-reporter=tap', `--test-concurrency=${concurrency}`, ...(backend ? ['--require', 'ts-node/register'] : ['--experimental-strip-types']), ...suites[name]]
  const result = runTests(args, {
    cwd: resolve(root, backend ? 'backend' : 'frontend'), name,
    logDirectory: process.env.CORE_CI_ARTIFACTS || resolve(root, 'artifacts/core-learning'),
  })
  process.stdout.write(result.output)
  const summary = `Core learning ${name}: ${result.success ? 'PASS' : 'FAIL'} — ${JSON.stringify(result.report)}\n`
  process.stdout.write(summary)
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `\n${summary}\nFiles: ${suites[name].join(', ')}\n`)
  process.exitCode = result.success ? 0 : 1
}
