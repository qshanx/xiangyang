import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, copyFileSync, writeFileSync, readFileSync, readdirSync, existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'

const urls = {
  backend: 'http://127.0.0.1:3011/api/health',
  frontend: 'http://127.0.0.1:5181/',
  ocr: 'http://127.0.0.1:3091/health',
}
const gatewayUrl = 'http://127.0.0.1:33107/health'
const gatewayDetection = 'process.exit(process.env.AI_GATEWAY_URL === "http://127.0.0.1:33107" ? 0 : 1)'
const leaseGatewayDetection = 'process.exit(process.env.AI_GATEWAY_URL === "http://127.0.0.1:33107" ? 0 : 2)'
const fakeGatewayEnv = 'AI_GATEWAY_URL=http://127.0.0.1:33107\n'

test('staging overrides inherited photo layout endpoints with its isolated OCR port', () => {
  const source = readFileSync(new URL('../local-staging.sh', import.meta.url), 'utf8')
  const setter = source.match(/^set_env\(\) \{[^\n]+$/m)?.[0]
  const assignment = source.match(/^  set_env PHOTO_LAYOUT_SERVICE_URL[^\n]+$/m)?.[0]
  assert.ok(setter && assignment)
  const dir = mkdtempSync(join(tmpdir(), 'staging-ocr-env-'))
  try {
    const file = join(dir, 'synthetic.env')
    writeFileSync(file, 'PHOTO_LAYOUT_SERVICE_URL=http://127.0.0.1:3093/ocr\nKEEP=synthetic\n')
    const result = spawnSync('bash', ['-c', `${setter}\nenv_file="$1"\nocr_port=3198\n${assignment}`, 'fixture', file], {encoding:'utf8'})
    assert.equal(result.status, 0, result.stderr)
    assert.equal(readFileSync(file, 'utf8'), 'PHOTO_LAYOUT_SERVICE_URL=http://127.0.0.1:3198/ocr\nKEEP=synthetic\n')
  } finally { rmSync(dir, {recursive:true, force:true}) }
})
// Exported functions override the hook's Homebrew PATH as well as the system PATH.
// A fixture can therefore never contact a real database, service or deployment tool.
const stubs = `
curl() {
  printf 'curl' >> "$STUB_LOG"; printf '\\t%s' "$@" >> "$STUB_LOG"; printf '\\n' >> "$STUB_LOG"
  [[ "$FAIL_URL" != '*' && "\${!#}" != "$FAIL_URL" ]]
}
psql() {
  printf 'psql' >> "$STUB_LOG"; printf '\\t%s' "$@" >> "$STUB_LOG"; printf '\\tPGCONNECT_TIMEOUT=%s\\n' "$PGCONNECT_TIMEOUT" >> "$STUB_LOG"
  [[ "$FAIL_DB" != 1 ]]
}
node() {
  if [[ "$1" == "$STUB_ROOT/scripts/local-staging-lease.mjs" && "$2" == status ]]; then
    printf 'lease' >> "$STUB_LOG"; printf '\\t%s' "$@" >> "$STUB_LOG"; printf '\\n' >> "$STUB_LOG"
    [[ "$FAIL_LEASE" != 1 ]]
  elif [[ "$STUB_MANAGED_GATEWAY" == 1 && "$#" == 3 && "$1" == "--env-file=$STUB_ROOT/.local-staging/backend.env" && "$2" == -e && "$3" == '${leaseGatewayDetection}' ]]; then
    printf 'lease-gateway' >> "$STUB_LOG"; printf '\\t%s' "$@" >> "$STUB_LOG"; printf '\\n' >> "$STUB_LOG"
    return 0
  elif [[ "$#" == 4 && "$1" == "$STUB_ROOT/scripts/local-staging-provenance.mjs" && "$2" == status && "$3" == "$STUB_ROOT" && "$4" == "$STUB_ROOT/.local-staging/runtime" ]]; then
    printf 'node' >> "$STUB_LOG"; printf '\\t%s' "$@" >> "$STUB_LOG"; printf '\\n' >> "$STUB_LOG"
    [[ "$FAIL_PROVENANCE" != 1 ]]
  elif [[ "$STUB_MANAGED_GATEWAY" == 1 && "$#" == 3 && "$1" == "--env-file=$STUB_ROOT/.local-staging/backend.env" && "$2" == -e && "$3" == '${gatewayDetection}' ]]; then
    printf 'node' >> "$STUB_LOG"; printf '\\t%s' "$@" >> "$STUB_LOG"; printf '\\n' >> "$STUB_LOG"
    return 0
  else
    printf 'forbidden:node\\n' >> "$STUB_LOG"; return 99
  fi
}
export -f curl psql node
${['launchctl', 'initdb', 'pg_ctl', 'pg_isready', 'createdb', 'dropdb', 'pg_restore', 'npm', 'docker', 'expect', 'security', 'ssh', 'scp', 'cp', 'mkdir', 'chmod'].map(command => `${command}() { printf 'forbidden:${command}\\n' >> "$STUB_LOG"; return 99; }; export -f ${command}`).join('\n')}
exec bash "$@"
`

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'staging-status-'))
  mkdirSync(join(root, 'scripts'))
  for (const name of ['local-staging.sh', 'local-pi-report.sh', 'health-check.sh']) copyFileSync(new URL(`../${name}`, import.meta.url), join(root, 'scripts', name))
  const log = join(root, 'commands')
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => key !== 'BASH_ENV' && key !== 'ENV' && key !== 'PI_REPORT_ONLY' && !key.startsWith('LOCAL_STAGING_') && !key.startsWith('BASH_FUNC_')))
  return {
    root,
    run: (script = 'local-staging.sh', extra = {}) => spawnSync('bash', ['-c', stubs, 'fixture', join(root, 'scripts', script), 'status'], {
      cwd: root, env: { ...env, STUB_LOG: log, STUB_ROOT: root, FAIL_URL: '', FAIL_DB: '', FAIL_PROVENANCE: '', FAIL_LEASE: '', STUB_MANAGED_GATEWAY: '', ...extra }, encoding: 'utf8', timeout: 5000,
    }),
    calls: () => existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n').map(line => line.split('\t')).filter(call => !call[0].startsWith('lease')) : [],
    leaseCalls: () => existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n').map(line => line.split('\t')).filter(call => call[0] === 'lease') : [],
    remove: () => rmSync(root, { recursive: true, force: true }),
  }
}

function assertReadOnlyChecks(f, managedGateway = false) {
  const calls = f.calls()
  const leases = f.leaseCalls()
  assert.equal(leases.length, 1, 'lease status checked exactly once')
  assert.equal(leases[0][2], 'status')
  assert.equal(leases[0][6], `55433,3011,5181,3091${managedGateway ? ',33107' : ''}`)
  assert.equal(calls.length, managedGateway ? 7 : 5, 'all checks run exactly once; deployment commands never run')
  assert.deepEqual(calls[0], ['node', join(f.root, 'scripts/local-staging-provenance.mjs'), 'status', f.root, join(f.root, '.local-staging/runtime')])
  assert.deepEqual(calls[1], ['psql', 'postgresql://xiangyang_staging@127.0.0.1:55433/xiangyang_staging', '-X', '-Atqc', 'SELECT 1', 'PGCONNECT_TIMEOUT=3'])
  assert.deepEqual(calls.slice(2, 5), Object.values(urls).map(url => ['curl', '--connect-timeout', '2', '--max-time', '5', '-fsS', url]))
  if (managedGateway) {
    assert.deepEqual(calls[5], ['node', `--env-file=${join(f.root, '.local-staging/backend.env')}`, '-e', gatewayDetection])
    assert.deepEqual(calls[6], ['curl', '--connect-timeout', '2', '--max-time', '5', '-fsS', gatewayUrl])
    assert.deepEqual(readdirSync(join(f.root, '.local-staging')), ['backend.env'], 'status does not add runtime or database files to the fixture directory')
    assert.equal(readFileSync(join(f.root, '.local-staging/backend.env'), 'utf8'), fakeGatewayEnv, 'the synthetic gateway configuration is unchanged')
  } else {
    assert.equal(existsSync(join(f.root, '.local-staging')), false, 'status never initializes runtime or database files')
  }
  assert.equal(existsSync(join(f.root, 'backend/.env')), false, 'status needs no daily backend configuration')
}

test('staging status succeeds only when the isolated database and all HTTP endpoints are ready', () => {
  const f = fixture()
  try {
    const result = f.run()
    assert.equal(result.status, 0, result.stderr)
    assert.match(result.stdout, /PostgreSQL: ready/)
    assert.match(result.stdout, /gateway: independent/)
    for (const service of Object.keys(urls)) assert.match(result.stdout, new RegExp(`${service}: ready`))
    assertReadOnlyChecks(f)
  } finally { f.remove() }
})

for (const [service, url] of Object.entries(urls)) {
  test(`staging status reports every service and fails when ${service} is unavailable`, () => {
    const f = fixture()
    try {
      const result = f.run('local-staging.sh', { FAIL_URL: url })
      assert.equal(result.status, 1, result.stderr)
      assert.match(result.stdout, /PostgreSQL: ready/)
      for (const name of Object.keys(urls)) assert.match(result.stdout, new RegExp(`${name}: ${name === service ? 'stopped' : 'ready'}`))
      assertReadOnlyChecks(f)
    } finally { f.remove() }
  })
}

test('staging status checks the named database and still reports HTTP status when its query fails', () => {
  const f = fixture()
  try {
    const result = f.run('local-staging.sh', { FAIL_DB: '1' })
    assert.equal(result.status, 1, result.stderr)
    assert.match(result.stdout, /PostgreSQL: stopped/)
    for (const service of Object.keys(urls)) assert.match(result.stdout, new RegExp(`${service}: ready`))
    assertReadOnlyChecks(f)
  } finally { f.remove() }
})

test('staging status fails after reporting every component when the whole environment is stopped', () => {
  const f = fixture()
  try {
    const result = f.run('local-staging.sh', { FAIL_DB: '1', FAIL_URL: '*' })
    assert.equal(result.status, 1, result.stderr)
    assert.match(result.stdout, /PostgreSQL: stopped/)
    for (const service of Object.keys(urls)) assert.match(result.stdout, new RegExp(`${service}: stopped`))
    assertReadOnlyChecks(f)
  } finally { f.remove() }
})

test('staging status preserves provenance failure and still reports every component', () => {
  const f = fixture()
  try {
    const result = f.run('local-staging.sh', { FAIL_PROVENANCE: '1' })
    assert.equal(result.status, 1, result.stderr)
    assert.match(result.stdout, /PostgreSQL: ready/)
    for (const service of Object.keys(urls)) assert.match(result.stdout, new RegExp(`${service}: ready`))
    assert.match(result.stdout, /gateway: independent/)
    assertReadOnlyChecks(f)
  } finally { f.remove() }
})

test('staging status preserves lease failure and still reports every component', () => {
  const f = fixture()
  try {
    const result = f.run('local-staging.sh', { FAIL_LEASE: '1' })
    assert.equal(result.status, 1, result.stderr)
    for (const service of ['PostgreSQL', 'backend', 'frontend', 'ocr']) assert.match(result.stdout, new RegExp(`${service}: ready`))
    assertReadOnlyChecks(f)
  } finally { f.remove() }
})

test('staging status retains isolated instance port overrides', () => {
  const f = fixture()
  try {
    const result = f.run('local-staging.sh', {
      LOCAL_STAGING_INSTANCE: 'acceptance', LOCAL_STAGING_PG_PORT: '55439',
      LOCAL_STAGING_BACKEND_PORT: '3019', LOCAL_STAGING_FRONTEND_PORT: '5189', LOCAL_STAGING_OCR_PORT: '3099',
    })
    assert.equal(result.status, 0, result.stderr)
    const calls = f.calls()
    assert.equal(calls.length, 5)
    assert.equal(calls[1][1], 'postgresql://xiangyang_staging@127.0.0.1:55439/xiangyang_staging')
    assert.deepEqual(calls.slice(2).map(call => call.at(-1)), ['http://127.0.0.1:3019/api/health', 'http://127.0.0.1:5189/', 'http://127.0.0.1:3099/health'])
    assert.equal(existsSync(join(f.root, '.local-staging')), false)
  } finally { f.remove() }
})

for (const available of [true, false]) {
  test(`staging status aggregates managed gateway ${available ? 'ready' : 'unavailable'} state without deployment`, () => {
    const f = fixture()
    try {
      mkdirSync(join(f.root, '.local-staging'))
      writeFileSync(join(f.root, '.local-staging/backend.env'), fakeGatewayEnv)
      const result = f.run('local-staging.sh', { STUB_MANAGED_GATEWAY: '1', FAIL_URL: available ? '' : gatewayUrl })
      assert.equal(result.status, available ? 0 : 1, result.stderr)
      assert.match(result.stdout, /PostgreSQL: ready/)
      for (const service of Object.keys(urls)) assert.match(result.stdout, new RegExp(`${service}: ready`))
      assert.match(result.stdout, new RegExp(`gateway: ${available ? 'ready' : 'stopped'}`))
      assert.doesNotMatch(result.stdout, /gateway: independent/)
      assertReadOnlyChecks(f, true)
    } finally { f.remove() }
  })
}

test('Pi-only status preserves its existing uninitialized semantics without running normal staging checks', () => {
  const f = fixture()
  try {
    const result = f.run('local-staging.sh', { PI_REPORT_ONLY: '1' })
    assert.equal(result.status, 0, result.stderr)
    assert.equal(result.stdout, 'Pi local service not initialized\n')
    assert.deepEqual(f.calls(), [])
    assert.equal(existsSync(join(f.root, '.local-staging')), false)
  } finally { f.remove() }
})

test('health-check preserves Pi-only dispatch and delegated failures', () => {
  const f = fixture()
  try {
    writeFileSync(join(f.root, 'scripts/local-pi-report.sh'), 'printf "pi-forwarded:%s\\n" "$*"\nexit 23\n')
    const result = f.run('health-check.sh', { PI_REPORT_ONLY: '1' })
    assert.equal(result.status, 23, result.stderr)
    assert.equal(result.stdout, 'pi-forwarded:status\n')
    assert.deepEqual(f.calls(), [])
  } finally { f.remove() }
})

test('health-check compatibility entry runs the same read-only isolated status checks', () => {
  const f = fixture()
  try {
    const result = f.run('health-check.sh')
    assert.equal(result.status, 0, result.stderr)
    assertReadOnlyChecks(f)
  } finally { f.remove() }
})

test('health-check forwards only status and preserves the staging hook exit code', () => {
  const f = fixture()
  try {
    writeFileSync(join(f.root, 'scripts/local-staging.sh'), 'printf "forwarded:%s\\n" "$*"\nexit 23\n')
    const result = spawnSync('bash', [join(f.root, 'scripts/health-check.sh'), 'sync'], { cwd: f.root, encoding: 'utf8' })
    assert.equal(result.status, 23)
    assert.equal(result.stdout, 'forwarded:status\n')
  } finally { f.remove() }
})

test('health compatibility entries delegate checks instead of retaining independent environment or API logic', () => {
  const forbidden = /\b(curl|psql|pg_isready|prisma|node|npm|tsc|vue-tsc|pause|netstat)\b|dotenv|\.env|\bSELECT\s+1\b|\/auth\/|Authorization|accessToken|password|\b(5173|3001|3090)\b/i
  for (const name of ['health-check.sh', 'health-check.bat']) {
    const source = readFileSync(new URL(`../${name}`, import.meta.url), 'utf8')
    assert.doesNotMatch(source, forbidden, `${name} must keep environment, login and build checks in their own authorized entrypoints`)
    const commands = source.match(/^\s*(?:exec\s+)?bash\b[^\r\n]+$/gm) || []
    assert.equal(commands.length, 1, `${name} delegates exactly once`)
    assert.match(commands[0], /local-staging\.sh"?\s+status\s*$/)
  }
})

test('Windows health compatibility quotes its project path and preserves the delegated exit code before popd', () => {
  const lines = readFileSync(new URL('../health-check.bat', import.meta.url), 'utf8').split(/\r?\n/).map(line => line.trim()).filter(Boolean)
  assert.ok(lines.includes('pushd "%~dp0.."'), 'project directory remains quoted for paths with spaces')
  assert.ok(lines.includes('if errorlevel 1 exit /b 1'), 'failed directory entry must not run in another project')
  const delegate = lines.indexOf('bash scripts/local-staging.sh status')
  assert.ok(delegate > lines.indexOf('if errorlevel 1 exit /b 1'))
  const capture = /^set "([A-Za-z_][A-Za-z_0-9]*)=%ERRORLEVEL%"$/i.exec(lines[delegate + 1])
  assert.ok(capture, 'capture the hook status immediately before another command changes ERRORLEVEL')
  assert.equal(lines[delegate + 2], 'popd')
  assert.equal(lines[delegate + 3], `exit /b %${capture[1]}%`)
  assert.equal(lines.length, delegate + 4, 'the wrapper exits immediately after restoring the directory')
})

test('staging builds before stopping the running service and fails early for empty dependency directories', () => {
  const root = mkdtempSync(join(tmpdir(), 'staging-build-'))
  const log = join(root, 'commands')
  const installModule = (component, name, dependencies = {}) => {
    const directory = join(root, component, 'node_modules', name)
    mkdirSync(directory, { recursive: true })
    writeFileSync(join(directory, 'package.json'), JSON.stringify({ name, version: '1.0.0', dependencies }))
    writeFileSync(join(directory, 'index.js'), 'module.exports = {}')
  }
  const lockTree = (component, names) => {
    const packages = Object.fromEntries(names.map(name => {
      const file = join(root, component, 'node_modules', name, 'package.json')
      return [`node_modules/${name}`, existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { version: '1.0.0' }]
    }))
    writeFileSync(join(root, component, 'node_modules/.package-lock.json'), JSON.stringify({ lockfileVersion: 3, packages }))
  }
  try {
    mkdirSync(join(root, 'scripts'))
    copyFileSync(new URL('../local-staging.sh', import.meta.url), join(root, 'scripts/local-staging.sh'))
    writeFileSync(join(root, 'scripts/local-staging-lease.mjs'), 'import {spawnSync} from "node:child_process";if(process.argv[2]==="run"){const args=process.argv.slice(process.argv.indexOf("--")+1);const r=spawnSync("bash",["scripts/local-staging.sh",...args],{stdio:"inherit",env:{...process.env,LOCAL_STAGING_LEASE_TOKEN:"fixture"}});process.exit(r.status??1)}\n')
    writeFileSync(join(root, 'scripts/local-staging-provenance.mjs'), '')
    writeFileSync(join(root, 'scripts/local-ci.sh'), 'printf "build:%s\\n" "$*" >> "$STUB_LOG"\nexit 31\n')
    for (const component of ['backend', 'frontend', 'ocr-service']) {
      mkdirSync(join(root, component, 'node_modules'), { recursive: true })
      writeFileSync(join(root, component, 'package.json'), JSON.stringify({ name: `fixture-${component}`, version: '1.0.0', dependencies: {} }))
    }
    const shell = `
      initdb() { return 0; }; pg_ctl() { return 0; }; pg_isready() { return 0; }; createdb() { return 0; }; psql() { return 0; }
      launchctl() { echo stopped >> "$STUB_LOG"; return 0; }
      export -f initdb pg_ctl pg_isready createdb psql launchctl
      exec bash "$1" start
    `
    const run = () => spawnSync('bash', ['-c', shell, 'fixture', join(root, 'scripts/local-staging.sh')], { cwd: root, env: { ...process.env, PATH: `${dirname(process.execPath)}:${process.env.PATH}`, STUB_LOG: log }, encoding: 'utf8' })
    const missing = run()
    assert.notEqual(missing.status, 0)
    assert.match(missing.stderr, /依赖未安装完整/)
    assert.equal(existsSync(log), false, 'empty dependency directories must fail before build or stop')
    for (const component of ['backend', 'frontend', 'ocr-service']) lockTree(component, [])
    const missingVite = run()
    assert.notEqual(missingVite.status, 0)
    assert.match(missingVite.stderr, /frontend 启动依赖缺失或损坏/)
    assert.equal(existsSync(log), false, 'a lockfile alone must not allow stopping the old service')
    mkdirSync(join(root, 'frontend/node_modules/vite/bin'), { recursive: true })
    writeFileSync(join(root, 'frontend/node_modules/vite/bin/vite.js'), 'console.log("fixture vite")')
    const frontendDependencies = Object.keys(JSON.parse(readFileSync(new URL('../../frontend/package.json', import.meta.url), 'utf8')).dependencies)
    writeFileSync(join(root, 'frontend/package.json'), JSON.stringify({ name: 'fixture-frontend', version: '1.0.0', type: 'module', dependencies: Object.fromEntries([...frontendDependencies, 'vite', 'sass', '@vitejs/plugin-vue'].map(name => [name, '1.0.0'])) }))
    writeFileSync(join(root, 'frontend/node_modules/vite/package.json'), JSON.stringify({ name: 'vite', version: '1.0.0', type: 'module', exports: './index.mjs' }))
    writeFileSync(join(root, 'frontend/node_modules/vite/index.mjs'), "import {pathToFileURL} from 'node:url'; export async function resolveConfig(options) { await import(pathToFileURL(process.cwd() + '/vite.config.mjs')); return options } export async function optimizeDeps(config) { return { optimized: Object.fromEntries(config.optimizeDeps.include.map(name => [name, {}])) } }")
    writeFileSync(join(root, 'frontend/vite.config.mjs'), "import vue from '@vitejs/plugin-vue'; export default {plugins:[vue]}")
    for (const name of [...frontendDependencies, 'sass', '@element-plus/icons-vue'].filter(name => name !== 'element-plus')) installModule('frontend', name)
    installModule('frontend', 'element-plus', { '@element-plus/icons-vue': '1.0.0' })
    lockTree('frontend', [...new Set([...frontendDependencies, 'vite', 'sass', '@vitejs/plugin-vue', '@element-plus/icons-vue'])])
    const missingVitePlugin = run()
    assert.notEqual(missingVitePlugin.status, 0)
    assert.match(missingVitePlugin.stderr, /frontend 启动依赖缺失或损坏/)
    assert.equal(existsSync(log), false, 'Vite version success must not hide a missing startup configuration plugin')
    installModule('frontend', '@vitejs/plugin-vue')
    rmSync(join(root, 'frontend/node_modules/@element-plus/icons-vue'), { recursive: true })
    const missingTransitive = run()
    assert.notEqual(missingTransitive.status, 0)
    assert.match(missingTransitive.stderr, /frontend 启动依赖缺失或损坏/)
    assert.equal(existsSync(log), false, 'a missing transitive app dependency must fail before build or stop')
    installModule('frontend', '@element-plus/icons-vue')
    writeFileSync(join(root, 'ocr-service/package.json'), JSON.stringify({ name: 'fixture-ocr', version: '1.0.0', dependencies: Object.fromEntries(['express', 'multer', 'tesseract.js', '@napi-rs/canvas', 'pdfjs-dist'].map(name => [name, '1.0.0'])) }))
    lockTree('ocr-service', ['express', 'multer', 'tesseract.js', '@napi-rs/canvas', 'pdfjs-dist'])
    const missingOcr = run()
    assert.notEqual(missingOcr.status, 0)
    assert.match(missingOcr.stderr, /ocr-service 启动依赖缺失或损坏/)
    assert.equal(existsSync(log), false)
    for (const name of ['express', 'multer', 'tesseract.js', '@napi-rs/canvas', 'pdfjs-dist']) installModule('ocr-service', name)
    mkdirSync(join(root, 'ocr-service/node_modules/pdfjs-dist/legacy/build'), { recursive: true })
    writeFileSync(join(root, 'ocr-service/node_modules/pdfjs-dist/legacy/build/pdf.mjs'), 'export {}')
    writeFileSync(join(root, 'backend/package.json'), JSON.stringify({ name: 'fixture-backend', version: '1.0.0', dependencies: { '@nestjs/core': '1.0.0', '@prisma/client': '1.0.0', '@modelcontextprotocol/sdk': '1.0.0' } }))
    lockTree('backend', ['@nestjs/core', '@prisma/client', '@modelcontextprotocol/sdk'])
    // A successful cached builder must not let incomplete runtime dependencies reach stop.
    writeFileSync(join(root, 'scripts/local-ci.sh'), 'echo cache-hit >> "$STUB_LOG"\nexit 0\n')
    const missingBackend = run()
    assert.notEqual(missingBackend.status, 0)
    assert.match(missingBackend.stderr, /backend 启动依赖缺失或损坏/)
    assert.equal(existsSync(log), false, 'missing backend dependencies must fail even when the builder would hit its cache')
    for (const name of ['@nestjs/core', '@prisma/client']) installModule('backend', name)
    // Derive the contract from real runtime imports, excluding TypeScript-only imports.
    const backendLoad = createRequire(new URL('../../backend/package.json', import.meta.url))
    const ts = backendLoad('typescript')
    const sdkImports = new Set()
    for (const file of ['main.ts', 'mcp/mcp-business-data.service.ts']) {
      const source = readFileSync(new URL(`../../backend/src/${file}`, import.meta.url), 'utf8')
      const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true)
      for (const statement of ast.statements) {
        if (ts.isImportDeclaration(statement) && !statement.importClause?.isTypeOnly
          && statement.moduleSpecifier.text.startsWith('@modelcontextprotocol/sdk/')) sdkImports.add(statement.moduleSpecifier.text)
      }
    }
    assert.ok(sdkImports.size > 0)
    for (const name of sdkImports) assert.doesNotThrow(() => backendLoad(name), `locked SDK must provide ${name}`)
    installModule('backend', '@modelcontextprotocol/sdk')
    const sdkRoot = join(root, 'backend/node_modules/@modelcontextprotocol/sdk')
    writeFileSync(join(sdkRoot, 'package.json'), JSON.stringify({ name: '@modelcontextprotocol/sdk', version: '1.0.0', exports: { './*': './*' } }))
    for (const name of [...sdkImports, '@modelcontextprotocol/sdk/client/index.js']) {
      const file = join(root, 'backend/node_modules', name)
      mkdirSync(dirname(file), { recursive: true })
      writeFileSync(file, 'module.exports = {}')
    }
    // Package metadata alone remains valid while the page's actual module entry is missing.
    rmSync(join(root, 'frontend/node_modules/@element-plus/icons-vue/index.js'))
    const metadataTree = spawnSync('npm', ['ls', '--all', '--offline'], { cwd: join(root, 'frontend'), encoding: 'utf8' })
    assert.equal(metadataTree.status, 0, metadataTree.stdout + metadataTree.stderr)
    const missingIconEntry = run()
    assert.notEqual(missingIconEntry.status, 0)
    assert.match(missingIconEntry.stderr, /frontend 启动依赖缺失或损坏/)
    assert.equal(existsSync(log), false, 'a missing page dependency entry must fail before a cached build or stop')
    installModule('frontend', '@element-plus/icons-vue')
    for (const name of sdkImports) {
      const file = join(root, 'backend/node_modules', name)
      rmSync(file)
      const metadata = spawnSync('npm', ['ls', '--all', '--offline'], { cwd: join(root, 'backend'), encoding: 'utf8' })
      assert.equal(metadata.status, 0, metadata.stdout + metadata.stderr)
      const missingSdk = run()
      assert.notEqual(missingSdk.status, 0)
      assert.match(missingSdk.stderr, /backend 启动依赖缺失或损坏/, name)
      assert.equal(existsSync(log), false, `${name} must fail before a cached build or stop`)
      writeFileSync(file, 'module.exports = {}')
    }
    writeFileSync(join(root, 'scripts/local-ci.sh'), 'printf "build:%s\\n" "$*" >> "$STUB_LOG"\nexit 31\n')
    const failed = run()
    assert.equal(failed.status, 31, failed.stdout + failed.stderr)
    assert.equal(readFileSync(join(root, '.local-staging/node-path'), 'utf8').trim(), join(dirname(process.execPath), 'node'), 'staging must preserve the caller Node used by local-ci')
    assert.equal(readFileSync(log, 'utf8'), 'build:--build backend --prepared\n', 'compile failure must never call launchctl or copy real configuration')
    assert.equal(existsSync(join(root, '.local-staging/backend.env')), false)
  } finally { rmSync(root, { recursive: true, force: true }) }
})
