import { moduleBrowserTests, moduleComponents, normalizeComponents } from './local-ci-modules.mjs'
import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export function selectBrowserFile(file, allowed) {
  if (typeof file !== 'string' || !/^frontend\/test\/[a-zA-Z0-9][a-zA-Z0-9._-]*\.mjs$/.test(file)) throw Error('无效的浏览器测试文件')
  const selected = file.slice('frontend/'.length)
  if (!allowed.has(selected)) throw Error('浏览器测试文件未登记')
  return selected
}

export function withoutReusedBrowserFile(files, cached) {
  if (!Array.isArray(files) || !files.includes(cached)) throw Error('复用的浏览器文件不在本次选组')
  return files.filter(file => file !== cached)
}

// Unlike the historical whole-repository runners, this gate has no failure whitelist.
export function runTests(args, { cwd, logDirectory, name = 'tests', timeout = name === 'browser' ? 30 * 60_000 : 720_000 } = {}) {
  const env = { ...process.env }
  delete env.NODE_TEST_CONTEXT // The gate can itself be exercised by node:test.
  if (name === 'browser') for (const key of ['LOCAL_CI_TEST_FILES', 'LOCAL_CI_BUSINESS_MODULE', 'LOCAL_CI_MODULE_COMPONENTS', 'LOCAL_CI_REUSE_BROWSER_FILE', 'LOCAL_CI_SCOPE', 'LOCAL_CI_COMPONENTS', 'LOCAL_CI_REPORT', 'LOCAL_CI_FORCE_RUN', 'LOCAL_CI_SERIALIZED', 'LOCAL_CI_DESKTOP_ONLY', 'LOCAL_CI_DIAGNOSTIC_FILE_REUSE']) delete env[key]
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
  // Mobile suites are maintained separately from the default desktop gate.
  for (const suite of ['frontend', 'browser', 'browser-postgres']) {
    if (Array.isArray(suites[suite])) suites[suite] = suites[suite].filter(file => !/^test\/mobile[-.]/i.test(file))
  }
  if (!Object.hasOwn(suites, name)) throw new Error(`Choose a suite: ${Object.keys(suites).join(', ')}`)
  const validateBrowserFile = name === 'browser' && process.argv[3] === '--validate-browser-file'
  const singleBrowserFile = name === 'browser' && (process.argv[3] === '--browser-file' || validateBrowserFile)
  if (singleBrowserFile) {
    const file = process.argv[4]
    if (process.argv.length !== 5) throw Error('无效的浏览器测试文件')
    const allowed = new Set([...suites.browser, ...moduleBrowserTests('frontend-student-learning', root)])
    suites.browser = [selectBrowserFile(file, allowed)]
    if (validateBrowserFile) process.exit(0)
  }
  if (name === 'browser' && process.argv[3] === '--desktop-smoke') {
    suites.browser = ['test/desktop-photo-study.browser.integration.spec.mjs', 'test/desktop-wrongbook.browser.integration.spec.mjs', 'test/wrongbook-subject-archive.browser.integration.spec.mjs']
  }
  if (name === 'browser' && process.argv[3] !== '--desktop-smoke' && !singleBrowserFile && (process.env.LOCAL_CI_MODULE_COMPONENTS || process.env.LOCAL_CI_BUSINESS_MODULE === 'student-learning')) {
    const components = process.env.LOCAL_CI_MODULE_COMPONENTS ? JSON.parse(process.env.LOCAL_CI_MODULE_COMPONENTS) : ['frontend-student-learning']
    if (!Array.isArray(components) || !components.length || components.some(c => !moduleComponents.includes(c) || !c.startsWith('frontend-'))) throw Error('无效的前端模块范围')
    suites[name] = [...new Set(normalizeComponents(components).flatMap(c => moduleBrowserTests(c, root)))].sort()
    if (!suites[name].length) throw Error('模块缺少真实浏览器验收')
  } else if (name === 'browser' && process.argv[3] !== '--desktop-smoke' && !singleBrowserFile) {
    // A parent component must also execute newly discovered learning browsers
    // that would run in a focused child, even before the core list is updated.
    suites[name] = [...new Set([...suites[name], ...moduleBrowserTests('frontend-student-learning', root)])].sort()
  }
  if (name === 'browser' && process.argv[3] === '--list') { console.log(JSON.stringify(suites.browser)); process.exit(0) }
  const selectedBrowserFiles = name === 'browser' ? [...suites.browser] : null
  const reusedBrowserFile = name === 'browser' && !singleBrowserFile ? process.env.LOCAL_CI_REUSE_BROWSER_FILE : null
  if (reusedBrowserFile) {
    suites.browser = withoutReusedBrowserFile(suites.browser, reusedBrowserFile)
    if (!suites.browser.length) {
      const logs = resolve(process.env.CORE_CI_ARTIFACTS || resolve(root, 'artifacts/core-learning'))
      mkdirSync(logs, { recursive:true })
      writeFileSync(resolve(logs, 'browser-files.json'), JSON.stringify(selectedBrowserFiles, null, 2) + '\n')
      writeFileSync(resolve(logs, 'browser-executed-files.json'), '[]\n')
      console.log(`浏览器选组由有效单文件结果覆盖：${reusedBrowserFile}`)
      process.exit(0)
    }
  }
  const backend = name === 'backend' || name === 'postgres'
  // Controlled HTTP browsers have isolated processes and fixtures; cap them at
  // two workers. Database browsers retain exclusive access to their fixture.
  const concurrency = name === 'browser-postgres' ? 1 : 2
  const args = ['--test', '--test-reporter=tap', `--test-concurrency=${concurrency}`, ...(backend ? ['--require', 'ts-node/register'] : ['--experimental-strip-types']), ...suites[name]]
  const result = runTests(args, {
    cwd: resolve(root, backend ? 'backend' : 'frontend'), name,
    logDirectory: process.env.CORE_CI_ARTIFACTS || resolve(root, 'artifacts/core-learning'),
  })
  const logs = resolve(process.env.CORE_CI_ARTIFACTS || resolve(root, 'artifacts/core-learning'))
  writeFileSync(resolve(logs, `${name}-files.json`), JSON.stringify(selectedBrowserFiles || suites[name], null, 2) + '\n')
  if (reusedBrowserFile) writeFileSync(resolve(logs, 'browser-executed-files.json'), JSON.stringify(suites[name], null, 2) + '\n')
  process.stdout.write(result.output)
  const summary = `Core learning ${name}: ${result.success ? 'PASS' : 'FAIL'} — ${JSON.stringify(result.report)}\n`
  process.stdout.write(summary)
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `\n${summary}\nFiles: ${suites[name].join(', ')}\n`)
  process.exitCode = result.success ? 0 : 1
}
