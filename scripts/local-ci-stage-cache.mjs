// Local execution results only. Commit-bound CI proofs remain owned by local-ci.sh.
import { createHash, createHmac, randomBytes } from 'node:crypto'
import { execFileSync, spawn } from 'node:child_process'
import { accessSync, constants, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { release } from 'node:os'
import { delimiter, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { hostIdentity } from './local-ci-proof.mjs'

const unitPhases = new Set(['frontend', 'frontend-student-learning'])
const browserPhases = new Set(['browser', 'student-learning-browser', 'browser-file'])
const browserSelectionEnv = ['LOCAL_CI_TEST_FILES', 'LOCAL_CI_BUSINESS_MODULE', 'LOCAL_CI_MODULE_COMPONENTS', 'LOCAL_CI_REUSE_BROWSER_FILE', 'LOCAL_CI_DESKTOP_ONLY', 'LOCAL_CI_DIAGNOSTIC_FILE_REUSE']
const roots = ['frontend', 'backend/src', 'scripts', 'deploy', '.github', 'docs/acceptance/photo-two-entry']
const excluded = /(^|\/)(?:\.env(?:\.|$)|node_modules(?:\/|$)|dist(?:\/|$)|uploads(?:\/|$)|private-data(?:\/|$)|backups(?:\/|$))|\.(?:pem|key|dump)$/
// Only known generated evidence layouts are outputs. Keep manifest/images
// fixtures, unknown result files and executable acceptance scripts bound.
const generatedEvidence = /^docs\/acceptance\/photo-two-entry\/results\/[^/]+\/(?:(?:final-ci|http-pg-result|review-correction|verification)\.json|raw\/[^/]+\.json|images\/[^/]+\.(?:png|jpe?g|webp))$/
// Frontend tests can opt into private files, persistent Vite state or extra tools.
// Their path alone is not an input identity; never inspect private data to cache it.
const externalInputs = new Set(['TEXTBOOK_PREVIEW_MANIFEST', 'ANIMATION_MANIFEST', 'PHOTO_STUDY_BROWSER_IMAGE', 'TEST_CENTER_BROWSER_FIXTURE', 'VITE_CACHE_DIR', 'FFMPEG_PATH', 'VOICE_GLOW_VIDEO'])
// Codex assigns a new call ID to each terminal invocation; it is not a test input.
// Keep all other environment entries in the fingerprint, including unknown ones.
const transient = new Set(['_', 'SHLVL', 'OLDPWD', 'CODEX_TOOL_CALL_ID', 'LOCAL_CI_SERIALIZED', 'LOCAL_CI_SCOPE', 'LOCAL_CI_COMPONENTS', 'LOCAL_CI_REPORT', 'LOCAL_CI_FORCE_RUN', 'LOCAL_CI_DIAGNOSTIC_FILE_REUSE'])
// These controls are consumed only by backend PostgreSQL tests. Remove them
// from both the frontend child and its identity, never from the caller's env.
const backendOnly = ['PHOTO_COACH_ENTRY_BROWSER', 'WRONGBOOK_ORGANIZER_BROWSER', 'ISSUE1074_EVIDENCE_PATH', 'ISSUE1074_EVIDENCE_COMMIT']
// Host control paths are not external test fixtures. Keep their values bound
// in the environment identity; do not disable caching just for their presence.
const hostControlPaths = new Set(['CHROME_EXECUTABLE_PATH', 'GIT_EXEC_PATH',
  'CODEX_APP_RUNTIME_CLI_PATH', 'CODEX_APP_TOOLS_PIPE_PATH', 'CODEX_MCP_NODE_PATH', 'CODEX_TECTONIC_PATH'])
const configurationGitParameters = "'core.attributesFile=/dev/null'"
const configurationExternal = new Set(['PERL5OPT', 'PERL5LIB', 'PERLLIB', 'BASH_ENV', 'ENV', 'NODE_OPTIONS', 'NODE_PATH', 'NODE_EXTRA_CA_CERTS',
  'NPM_CONFIG_NODE_OPTIONS', 'npm_config_node_options', 'NPM_CONFIG_SCRIPT_SHELL', 'npm_config_script_shell', 'NPM_CONFIG_CAFILE', 'npm_config_cafile',
  'TS_NODE_PROJECT', 'TS_NODE_CWD', 'TS_NODE_COMPILER', 'TS_NODE_COMPILER_OPTIONS',
  'NPM_CONFIG_USERCONFIG', 'npm_config_userconfig', 'NPM_CONFIG_GLOBALCONFIG', 'npm_config_globalconfig',
  'PYTHONPATH', 'PYTHONHOME', 'PYTHONUSERBASE', 'VIRTUAL_ENV', 'OPENSSL_CONF', 'OPENSSL_MODULES',
  'SSL_CERT_FILE', 'SSL_CERT_DIR', 'CURL_CA_BUNDLE', 'REQUESTS_CA_BUNDLE', 'LD_PRELOAD', 'DYLD_INSERT_LIBRARIES'])
const digest = value => createHash('sha256').update(value).digest('hex')
const readJson = file => { try { return JSON.parse(readFileSync(file, 'utf8')) } catch { return null } }

function environmentFingerprint(root, environment) {
  const directory = join(root, '.runtime/local-ci/stage-cache')
  mkdirSync(directory, { recursive: true })
  const file = join(directory, 'environment-hmac-key')
  try { writeFileSync(file, randomBytes(32), { flag: 'wx', mode: 0o600 }) }
  catch (error) { if (error.code !== 'EEXIST') throw error }
  const key = readFileSync(file)
  if (key.length !== 32) throw Error('Invalid diagnostic key')
  // Per-worktree HMAC prevents reports becoming a dictionary of raw/guessable values.
  return { version: 1, keyId: digest(key), entries: Object.fromEntries(environment.map(([name, value]) =>
    [name, createHmac('sha256', key).update(JSON.stringify([name, value])).digest('hex')])) }
}

function environmentChanges(previous, current) {
  const valid = value => value?.version === 1 && value.entries && !Array.isArray(value.entries)
    && typeof value.entries === 'object' && Object.values(value.entries).every(hash => /^[a-f0-9]{64}$/.test(hash))
  if (!valid(previous) || !valid(current) || previous.keyId !== current.keyId) return { available: false, reason: 'missing-history' }
  const before = previous.entries, after = current.entries
  return { available: true,
    added: Object.keys(after).filter(name => !Object.hasOwn(before, name)).sort(),
    removed: Object.keys(before).filter(name => !Object.hasOwn(after, name)).sort(),
    changed: Object.keys(after).filter(name => Object.hasOwn(before, name) && before[name] !== after[name]).sort() }
}

function filesBelow(root, directory) {
  if (!existsSync(join(root, directory))) return []
  return readdirSync(join(root, directory), { withFileTypes: true }).flatMap(entry => {
    const path = `${directory}/${entry.name}`
    return entry.isDirectory() ? filesBelow(root, path) : [path]
  })
}

function snapshot(root, phase, command, env, selectionEnv = env) {
  const browser = browserPhases.has(phase)
  const configuration = phase === 'configuration'
  const single = phase === 'browser-file'
  const expected = configuration ? ['bash', 'scripts/local-ci-config.sh']
    : single ? ['bash', 'scripts/run-core-learning-browser.sh', 'browser-file', command[3]]
    : browser ? ['bash', 'scripts/run-core-learning-browser.sh', 'browser'] : ['npm', '--prefix', 'frontend', 'run', 'test:ci']
  if ((!configuration && !browser && !unitPhases.has(phase)) || JSON.stringify(command) !== JSON.stringify(expected)
    || (single && !/^frontend\/test\/[A-Za-z0-9][A-Za-z0-9._-]*\.mjs$/.test(command[3] || ''))) return { disabled: 'unsupported-command' }
  if (single) { env = { ...env }; for (const name of browserSelectionEnv) delete env[name] }
  // These optional modes use state outside the deterministic frontend fixture.
  if (Object.entries(env).some(([key, value]) => value
    && (externalInputs.has(key) || /(?:_ACCEPTANCE|_REAL_SERVICE)$|DATABASE_URL$|(?:TEST|ACCEPTANCE|BROWSER).*_(?:URL|BASE)$|^CORE_CI_INTEGRATION_URL$/.test(key))
    && !(key === 'DATABASE_URL' && value === 'postgresql://codex@127.0.0.1:1/local_ci_unavailable'))) return { disabled: 'external-input' }
  if (configuration && Object.entries(env).some(([name, value]) => value && value !== '/dev/null'
    && name !== 'DATABASE_URL' // The unavailable CI sentinel is handled above.
    && (configurationExternal.has(name) || /^npm_config_(?:node_options|script_shell|cafile|userconfig|globalconfig)$/i.test(name) || name.startsWith('BASH_FUNC_')
      || /^GIT_CONFIG_(?:GLOBAL|SYSTEM|COUNT|PARAMETERS|KEY_\d+|VALUE_\d+)$/.test(name)
      || /_(?:PATH|FILE|DIR|MANIFEST|URL|BASE)$/.test(name))
    && !(name === 'GIT_CONFIG_PARAMETERS' && value === configurationGitParameters)
    && !(name === 'NPM_CONFIG_GLOBALCONFIG' && value === join(root, '.runtime/local-ci/stage-cache/npm-global-unset') && !existsSync(value))
    && !hostControlPaths.has(name))) return { disabled: 'external-input' }
  // Never open local environment files. Their presence disables reuse instead.
  for (const directory of configuration ? ['.', 'frontend', 'backend', 'ocr-service'] : ['frontend']) {
    if (existsSync(join(root, directory)) && readdirSync(join(root, directory)).some(name => /^\.env(?:\.|$)/.test(name) && !/\.(?:example|sample)$/.test(name))) return { disabled: 'local-env-file' }
  }
  const gitFiles = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', ...(configuration ? [] : roots)], { cwd: root, env: selectionEnv, encoding: 'utf8' }).split('\0').filter(Boolean)
  const files = [...new Set(gitFiles.filter(file => !excluded.test(file) && (configuration || !generatedEvidence.test(file))))].sort()
  // Bind the actual served bundle as well as its source. A build is still required.
  if (browser) {
    if (!existsSync(join(root, 'frontend/dist/index.html'))) return { disabled: 'missing-build-output' }
    files.push(...filesBelow(root, 'frontend/dist').sort())
  }
  const hash = createHash('sha256'), observations = []
  for (const file of files) {
    const path = join(root, file)
    if (!existsSync(path)) { hash.update(JSON.stringify([file, 'missing'])); continue }
    const stat = lstatSync(path)
    if (!stat.isFile() || realpathSync(path) !== path) return { disabled: 'unsupported-file' }
    observations.push([file, stat.ino, stat.mtimeMs, stat.ctimeMs])
    hash.update(JSON.stringify([file, stat.mode & 0o777, stat.size]))
    hash.update(readFileSync(path))
  }
  const installed = join(root, configuration ? 'backend/node_modules/.package-lock.json' : 'frontend/node_modules/.package-lock.json')
  if (!existsSync(installed)) return { disabled: 'missing-install-lock' }
  hash.update(readFileSync(installed))
  const installedStat = lstatSync(installed)
  observations.push(['installed-lock', installedStat.ino, installedStat.mtimeMs, installedStat.ctimeMs])
  if (configuration) {
    for (const directory of ['frontend', 'ocr-service']) {
      const path = join(root, directory, 'node_modules/.package-lock.json')
      hash.update(JSON.stringify([directory, existsSync(path)]))
      if (existsSync(path)) {
        hash.update(readFileSync(path))
        const stat = lstatSync(path)
        observations.push([directory, stat.ino, stat.mtimeMs, stat.ctimeMs])
      }
    }
    // Config checks use host tools as well as Node; an in-place tool upgrade
    // must not inherit a diagnostic result just because PATH stayed the same.
    for (const tool of ['bash', '/bin/bash', 'sh', 'node', process.execPath, 'git', 'npm', 'python3', 'curl', 'tar', 'openssl', 'psql', 'pg_ctl', 'initdb', 'createdb', 'shasum', 'perl',
      'cp', 'chmod', 'awk', 'mv', 'rm', 'mkdir', 'mktemp', 'cat', 'sed', 'grep', 'head', 'tail', 'sort', 'cut', 'tr', 'wc',
      'date', 'sleep', 'ln', 'readlink', 'basename', 'dirname', 'find', 'xargs', 'tee', 'diff', 'cmp', 'env', 'stat', 'touch',
      'hostname', 'ps', 'lsof', 'uname', 'id', 'gzip', 'gunzip', 'unzip', 'install', 'cksum', 'which', 'rmdir', 'rg',
      ...(process.platform === 'darwin' ? ['/usr/sbin/ioreg'] : [])]) {
      const path = (env.PATH || '').split(delimiter).map(directory => resolve(directory, tool)).find(path => {
        try { accessSync(path, constants.X_OK); return lstatSync(realpathSync(path)).isFile() } catch { return false }
      })
      if (!path) return { disabled: 'missing-config-tool' }
      const resolved = realpathSync(path), stat = lstatSync(resolved)
      if (!stat.isFile()) return { disabled: 'unsupported-file' }
      hash.update(JSON.stringify([tool, resolved, stat.mode & 0o777]))
      const bytes = readFileSync(resolved)
      hash.update(bytes)
      observations.push([tool, stat.ino, stat.mtimeMs, stat.ctimeMs])
      // shasum may use an absolute Perl shebang rather than PATH's interpreter.
      const interpreter = bytes.subarray(0, 256).toString().match(/^#!\s*(\/[^\s]+)/)?.[1]
      if (interpreter) {
        const actual = realpathSync(interpreter), interpreterStat = lstatSync(actual)
        if (!interpreterStat.isFile()) return { disabled: 'unsupported-file' }
        hash.update(JSON.stringify([tool, actual, interpreterStat.mode & 0o777]))
        hash.update(readFileSync(actual))
        observations.push([tool + '-interpreter', interpreterStat.ino, interpreterStat.mtimeMs, interpreterStat.ctimeMs])
      }
    }
  }
  const chromePath = env.CHROME_EXECUTABLE_PATH
  if (browser && !chromePath) return { disabled: 'missing-browser' }
  const runtime = [process.version, process.execPath, process.platform, process.arch, hostIdentity(), release(),
    execFileSync('npm', ['--version'], { cwd: root, env, encoding: 'utf8' }).trim(),
    chromePath ? execFileSync(chromePath, ['--version'], { cwd: root, env, encoding: 'utf8' }).trim() : null]
  // Raw environment values never enter reports or records.
  const environment = Object.entries(env).filter(([key]) => !transient.has(key)).sort(([a], [b]) => a.localeCompare(b))
  hash.update(JSON.stringify({ version: 1, root, phase, command, runtime, environment }))
  return { key: hash.digest('hex'), observed: digest(JSON.stringify(observations)), environmentKey: digest(JSON.stringify(environment)), environmentFingerprint: environmentFingerprint(root, environment) }
}

function successfulLog(output, browser) {
  const numbers = key => [...output.matchAll(new RegExp(`^# ${key} (\\d+)\\r?$`, 'gm'))].map(match => Number(match[1]))
  const tests = numbers('tests'), failures = numbers('fail'), cancellations = numbers('cancelled'), passed = numbers('pass'), skipped = numbers('skipped'), todo = numbers('todo')
  return tests.length > 0 && tests.every(count => count > 0) && failures.length === tests.length
    && failures.every(count => count === 0) && cancellations.length === tests.length
    && cancellations.every(count => count === 0) && !/^not ok /m.test(output)
    && passed.length === tests.length && skipped.length === tests.length && todo.length === tests.length
    && tests.every((count, index) => passed[index] + skipped[index] === count && todo[index] === 0)
    && (!browser || skipped.every(count => count === 0))
}

export async function runStage(phase, command, { cwd = process.cwd(), env = process.env, stdout = process.stdout, stderr = process.stderr } = {}) {
  if (!/^[a-z][a-z0-9-]*$/.test(phase) || !command.length) throw Error('Use phase -- command [arguments]')
  if (unitPhases.has(phase) || browserPhases.has(phase)) {
    env = { ...env }
    for (const name of [...backendOnly, 'LOCAL_CI_REUSE_BROWSER_FILE']) delete env[name]
  }
  // Source selection must retain caller ignore rules; never hash globally ignored private files.
  const selectionEnv = env
  if (phase === 'configuration') {
    // Configuration commands must not inherit mutable default host Git/npm config.
    // Explicit caller overrides still disable caching in snapshot().
    env = { ...env, PYTHONNOUSERSITE: '1', GIT_ATTR_NOSYSTEM: '1',
      GIT_CONFIG_PARAMETERS: env.GIT_CONFIG_PARAMETERS || (env.GIT_CONFIG_COUNT ? undefined : configurationGitParameters),
      GIT_CONFIG_GLOBAL: env.GIT_CONFIG_GLOBAL || '/dev/null',
      GIT_CONFIG_SYSTEM: env.GIT_CONFIG_SYSTEM || '/dev/null', GIT_CONFIG_NOSYSTEM: '1',
      NPM_CONFIG_USERCONFIG: env.NPM_CONFIG_USERCONFIG || '/dev/null',
      // npm rejects loading the same file as both user and global config.
      // Reserve an absent local path; snapshot rejects it if a file appears.
      NPM_CONFIG_GLOBALCONFIG: env.NPM_CONFIG_GLOBALCONFIG || join(realpathSync(cwd), '.runtime/local-ci/stage-cache/npm-global-unset') }
  }
  const root = realpathSync(cwd), directory = join(root, '.runtime/local-ci/stage-cache')
  const recordPath = join(directory, `${phase}.json`), logPath = join(directory, `${phase}.log`)
  const invalidate = () => { rmSync(recordPath, { force: true }); rmSync(logPath, { force: true }) }
  const capture = () => { try { return snapshot(root, phase, command, env, selectionEnv) } catch { return { disabled: 'fingerprint-error' } } }
  const started = Date.now(), before = capture(), key = before?.key
  const unchanged = () => { const afterEnv = env.LOCAL_CI_REUSE_BROWSER_FILE; if (afterEnv) delete env.LOCAL_CI_REUSE_BROWSER_FILE; const after = capture(); if (afterEnv) env.LOCAL_CI_REUSE_BROWSER_FILE = afterEnv; return after?.key === key && after?.observed === before?.observed }
  let diagnostic = {}
  const report = details => {
    if (!env.LOCAL_CI_REPORT) return
    const target = resolve(root, env.LOCAL_CI_REPORT)
    if (!target.startsWith(join(root, '.runtime/local-ci') + '/')) return
    mkdirSync(target, { recursive: true })
    writeFileSync(join(target, `${phase}-execution.json`), JSON.stringify({ phase, elapsedMs: Date.now() - started, environmentFingerprint: before.environmentFingerprint, ...diagnostic, ...details }, null, 2) + '\n')
  }
  const forced = env.LOCAL_CI_FORCE_RUN === '1'
  const previous = forced ? null : readJson(recordPath)
  let cacheDecision = before.disabled || (forced ? 'forced-execution' : existsSync(recordPath) ? 'invalid-record' : 'no-record')
  if (!before.disabled && previous) {
    if (previous.version !== 1 || previous.state !== 'success' || previous.exitCode !== 0 || previous.phase !== phase || previous.root !== root) cacheDecision = 'invalid-record'
    else if (previous.key !== key) cacheDecision = previous.environmentKey && previous.environmentKey !== before.environmentKey ? 'environment-changed' : 'inputs-changed'
    else cacheDecision = existsSync(logPath) ? 'invalid-log' : 'missing-log'
  }
  if (key && previous?.version === 1 && previous.key === key && previous.state === 'success'
    && previous.exitCode === 0 && previous.phase === phase && previous.root === root && existsSync(logPath)) {
    const output = readFileSync(logPath, 'utf8')
    if (digest(output) === previous.logHash && successfulLog(output, browserPhases.has(phase))) {
      if (unchanged()) {
        stdout.write(`REUSE ${phase}（原始阶段日志：${previous.sourceLog || logPath}；执行时间：${previous.completedAt}）\n`)
        stdout.write(output)
        report({ result: 'reused', cacheDecision: 'hit', sourceLog: previous.sourceLog || logPath, originalCompletedAt: previous.completedAt, originalElapsedMs: previous.elapsedMs })
        return 0
      }
      cacheDecision = 'inputs-unstable'
    }
  }
  if (cacheDecision === 'environment-changed') diagnostic = {
    environmentChanges: environmentChanges(previous.environmentFingerprint, before.environmentFingerprint),
    environmentSourceLog: previous.sourceLog, environmentCompletedAt: previous.completedAt,
  }
  stdout.write(`CACHE MISS ${phase} (${cacheDecision})\n`)
  // Removing the old record before spawning also handles an uncatchable SIGKILL.
  invalidate()
  let reusedFile = null, reusedOutput = ''
  if ((!forced || env.LOCAL_CI_DIAGNOSTIC_FILE_REUSE === '1') && key && (phase === 'student-learning-browser' || phase === 'browser')) {
    try {
      const fileRecord = readJson(join(directory, 'browser-file.json'))
      const file = fileRecord?.browserFile
      const fileCommand = ['bash', 'scripts/run-core-learning-browser.sh', 'browser-file', file]
      const fileSnapshot = snapshot(root, 'browser-file', fileCommand, env, selectionEnv)
      const selected = JSON.parse(execFileSync(process.execPath, ['scripts/run-core-learning-tests.mjs', 'browser', '--list'], { cwd: root, env, encoding: 'utf8' }))
      const fileLog = join(directory, 'browser-file.log'), prior = readFileSync(fileLog, 'utf8')
      if (Array.isArray(selected) && selected.length > 1 && typeof file === 'string' && selected.includes(file.replace(/^frontend\//, ''))
        && fileRecord.version === 1 && fileRecord.phase === 'browser-file' && fileRecord.root === root
        && fileRecord.state === 'success' && fileRecord.exitCode === 0 && fileSnapshot.key
        && fileRecord.key === fileSnapshot.key && digest(prior) === fileRecord.logHash && successfulLog(prior, true)) {
        reusedFile = file.replace(/^frontend\//, '')
        reusedOutput = prior
        let evidenceLog = fileLog
        if (env.LOCAL_CI_REPORT) {
          const reportDir = resolve(root, env.LOCAL_CI_REPORT)
          if (reportDir.startsWith(join(root, '.runtime/local-ci') + '/')) {
            mkdirSync(reportDir, { recursive:true })
            evidenceLog = join(reportDir, 'browser-file-reused.log')
            writeFileSync(evidenceLog, prior, { mode:0o600 })
          }
        }
        stdout.write(`REUSE browser-file ${file}（结果日志：${evidenceLog}）\n`)
        stdout.write(prior)
        env.LOCAL_CI_REUSE_BROWSER_FILE = reusedFile
        diagnostic.reusedBrowserFile = { file, sourceLog: evidenceLog, logHash: digest(prior), completedAt: fileRecord.completedAt }
      }
    } catch { /* Missing, incompatible or damaged evidence requires normal execution. */ }
  }
  let cancelled = false, child, output = reusedOutput, overflow = false
  const signalHandlers = new Map(['SIGINT', 'SIGTERM'].map(signal => [signal, () => {
    cancelled = true
    invalidate()
    child?.kill(signal)
  }]))
  for (const [signal, handler] of signalHandlers) process.on(signal, handler)
  let status
  try {
    child = spawn(command[0], command.slice(1), { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] })
    const collect = (chunk, target) => {
      target.write(chunk)
      if (!overflow) {
        output += chunk.toString()
        if (Buffer.byteLength(output) > 32 * 1024 * 1024) { overflow = true; output = '' }
      }
    }
    child.stdout.on('data', chunk => collect(chunk, stdout))
    child.stderr.on('data', chunk => collect(chunk, stderr))
    status = await new Promise(resolveResult => {
      child.once('error', error => { stderr.write(`阶段无法启动：${error.code || 'spawn failed'}\n`); resolveResult(1) })
      child.once('close', (code, signal) => resolveResult(code ?? (signal === 'SIGINT' ? 130 : 143)))
    })
    if (cancelled && status === 0) status = 143
    const stable = key && unchanged()
    const rejectedInput = status === 0 && key && !stable
    if (rejectedInput) {
      stderr.write('阶段执行期间输入发生变化，拒绝将不稳定结果计为通过。\n')
      status = 1
    }
    if (status === 0 && !cancelled && !overflow && stable && successfulLog(output, browserPhases.has(phase))) {
      mkdirSync(directory, { recursive: true })
      writeFileSync(logPath, output)
      const sourceLog = phase === 'browser-file' ? logPath : env.LOCAL_CI_REPORT ? resolve(root, env.LOCAL_CI_REPORT, `${phase}.log`) : logPath
      const record = { version: 1, root, phase, ...(phase === 'browser-file' ? { browserFile: command[3] } : {}), key, environmentKey: before.environmentKey, environmentFingerprint: before.environmentFingerprint, state: 'success', exitCode: 0, logHash: digest(output), sourceLog, completedAt: new Date().toISOString(), elapsedMs: Date.now() - started }
      const temporary = `${recordPath}.${process.pid}.tmp`
      writeFileSync(temporary, JSON.stringify(record))
      renameSync(temporary, recordPath)
    }
    const cached = existsSync(recordPath)
    const cacheWriteReason = before.disabled || (rejectedInput ? 'inputs-unstable' : status !== 0 ? 'stage-failed' : overflow ? 'log-overflow' : cached ? 'stored' : 'incomplete-log')
    report({ result: status === 0 ? 'executed' : 'failed', cacheDecision, exitCode: status, cached, cacheWriteReason })
    return status
  } finally {
    for (const [signal, handler] of signalHandlers) process.removeListener(signal, handler)
    if (cancelled || status !== 0) invalidate()
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[3] !== '--') throw Error('Use phase -- command [arguments]')
  process.exitCode = await runStage(process.argv[2], process.argv.slice(4))
}
