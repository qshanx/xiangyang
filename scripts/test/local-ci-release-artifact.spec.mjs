import test from 'node:test'
import assert from 'node:assert/strict'
import { generateKeyPairSync, sign } from 'node:crypto'
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync, existsSync, symlinkSync, chmodSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync, gunzipSync } from 'node:zlib'
import { Readable } from 'node:stream'
import { execFileSync, spawnSync } from 'node:child_process'
import { packBundle, decodeBundle, extractBundle, receiveBundle, digest, limits } from '../release-artifact.mjs'
import { runInNewContext } from 'node:vm'
import * as nodePath from 'node:path'
import { issueAttestation } from '../local-ci-attestation.mjs'

const project = resolve(fileURLToPath(new URL('../..', import.meta.url)))
const put = (root, path, text) => { mkdirSync(join(root, path, '..'), { recursive: true }); writeFileSync(join(root, path), text) }
const { privateKey, publicKey } = generateKeyPairSync('ed25519')
const key = privateKey.export({ type: 'pkcs8', format: 'pem' })
const now = Math.floor(Date.now() / 1000)
const registry = { version: 1, signers: [{ id: 'fixture', publicKey: publicKey.export({ type: 'spki', format: 'pem' }), repositories: ['qshanx/xiangyang'], scopes: ['config'], runners: ['fixture-runner'], releaseTargets: ['domestic', 'domestic-frontend'], notBefore: '2020-01-01T00:00:00Z', notAfter: '2099-01-01T00:00:00Z' }] }
function ciStatuses({ sha, tree }) {
  const proof = issueAttestation({ repository: 'qshanx/xiangyang', sha, tree, scope: 'config', keyId: 'fixture', runner: 'fixture-runner', issuedAt: now, expiresAt: now + 7 * 86400, privateKey: key, registry })
  return [{ context: 'local-ci', state: 'success', target_url: proof.targetUrl }]
}
function fixture(target = 'domestic') {
  const root = mkdtempSync(join(tmpdir(), 'xiangyang-artifact-'))
  put(root, 'backend/dist/main.js', 'console.log("fixture")')
  put(root, 'frontend/dist/index.html', '<script src="/assets/app.js"></script>')
  put(root, 'frontend/dist/assets/app.js', 'window.fixture = true')
  put(root, 'frontend/dist/assets/old.js', 'old asset')
  const expected = { repository: 'qshanx/xiangyang', sha: 'a'.repeat(40), tree: 'b'.repeat(40), target, registry, now }
  const pack = (options = {}) => packBundle({ root, ...expected, ...options, keyId: 'fixture', runner: 'fixture-runner', privateKey: key, statuses: ciStatuses(expected) })
  const mutate = (callback, resign = false) => {
    const bundle = JSON.parse(gunzipSync(pack()))
    callback(bundle)
    if (resign) bundle.signature = sign(null, Buffer.from('xiangyang-release-artifact/v1\0' + JSON.stringify(bundle.manifest)), privateKey).toString('base64url')
    return gzipSync(JSON.stringify(bundle))
  }
  return { root, expected, pack, mutate, clean: () => rmSync(root, { recursive: true, force: true }) }
}

test('both release targets round-trip dist only, with portable file permissions', () => {
  for (const target of ['domestic', 'domestic-frontend']) {
    const f = fixture(target)
    try {
      put(f.root, 'backend/.env', 'fixture-only-not-a-real-secret')
      put(f.root, 'backend/node_modules/engine.node', 'native')
      const out = join(f.root, 'release')
      mkdirSync(join(out, 'backend'), { recursive: true }); mkdirSync(join(out, 'frontend'))
      const bytes = f.pack()
      const received = extractBundle(bytes, out, f.expected)
      assert.equal(readFileSync(join(out, 'frontend/dist/index.html'), 'utf8'), '<script src="/assets/app.js"></script>')
      assert.equal(existsSync(join(out, 'backend/dist/main.js')), target === 'domestic')
      assert.equal(received.files.some(file => /\.env|node_modules/.test(file.path)), false)
      assert.throws(() => extractBundle(bytes, out, f.expected), /空的发布目录/)
    } finally { f.clean() }
  }
})

test('only a signed domestic artifact can carry the no-data-write mode', () => {
  const f = fixture()
  const frontend = fixture('domestic-frontend')
  try {
    assert.equal(decodeBundle(frontend.pack({ frontendStyleOnly: true }), frontend.expected).manifest.frontendStyleOnly, true)
    assert.throws(() => f.pack({ frontendStyleOnly: true }), /不支持的发布目标或模式/)
    assert.equal(decodeBundle(f.pack({ appOnly: true }), f.expected).manifest.appOnly, true)
    assert.equal(decodeBundle(f.pack(), f.expected).manifest.appOnly, undefined)
    assert.throws(() => decodeBundle(f.mutate(bundle => { bundle.manifest.appOnly = true }), f.expected), /签名无效/)
    assert.throws(() => frontend.pack({ appOnly: true }), /不支持的发布目标或模式/)
  } finally { f.clean(); frontend.clean() }
})

test('signed app-only release runs only health and app operations, fails closed on drift, and rolls back app files', () => {
  const f = fixture()
  const { root } = f
  try {
    const git = (...args) => execFileSync('git', ['-c', 'core.hooksPath=/dev/null', ...args], { cwd: root, encoding: 'utf8', stdio: 'pipe' }).trim()
    const scriptFile = 'deploy/scripts/deploy-domestic.sh'
    const source = readFileSync(join(project, scriptFile), 'utf8')
    put(root, scriptFile, source.replace('if [[ "$PROJECT_DIR" != /data/xiangyang-source ]]; then', 'if [[ "$PROJECT_DIR" != "$FIXTURE_ROOT" ]]; then'))
    for (const file of ['scripts/release-artifact.mjs', 'scripts/local-ci-attestation.mjs', 'deploy/scripts/release-version.cjs']) put(root, file, readFileSync(join(project, file)))
    put(root, '.github/local-ci-trusted-signers.json', JSON.stringify(registry))
    put(root, '.gitignore', '**/dist/\nbundle.gz\nreleases/\nbackups/\nlive/\nbin/\ncommands\n')
    put(root, 'frontend/package.json', '{"name":"fixture-frontend"}')
    put(root, 'deploy/targets/domestic-production.env', `DEPLOY_PATH="$FIXTURE_ROOT/live"
RELEASE_PATH="$FIXTURE_ROOT/releases"
BACKUP_PATH="$FIXTURE_ROOT/backups"
PUBLIC_FRONTEND_DIR="$FIXTURE_ROOT/live/public"
BACKEND_PM2_NAME=fixture-backend
HEALTH_HOST=fixture.invalid
HEALTH_URL=http://127.0.0.1/api/health
`)
    put(root, 'deploy/scripts/release-retention.sh', 'release_retention_assert_free_space() { :; }; release_retention_prepare_storage() { echo legacy-retention >> "$TEST_COMMANDS"; return 9; }\n')
    for (const [file, body] of Object.entries({
      'package.json': '{"name":"fixture"}', 'package-lock.json': '{}', 'prisma/schema.prisma': 'schema', 'prisma/migrations/fixture/migration.sql': '-- fixture',
    })) for (const prefix of ['backend', 'live/backend']) put(root, `${prefix}/${file}`, body)
    for (const [file, body] of Object.entries({
      'backend/.env': 'fixture-only', 'backend/node_modules/@prisma/client/index.js': 'existing-client', 'backend/dist/main.js': 'old-backend',
      'frontend/dist/index.html': 'old-frontend', 'public/dist/index.html': 'old-public', 'public/dist/assets/retained.js': 'old-asset',
    })) put(root, `live/${file}`, body)
    git('init', '-q'); git('add', '.'); git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-qm', 'fixture')
    f.expected.sha = git('rev-parse', 'HEAD'); f.expected.tree = git('rev-parse', 'HEAD^{tree}')
    const bundle = join(root, 'bundle.gz')
    writeFileSync(bundle, f.pack({ appOnly: true }))
    const bin = join(root, 'bin'), commands = join(root, 'commands')
    const mocks = {
      node: `case "$1" in */scripts/release-artifact.mjs|*/deploy/scripts/release-version.cjs) exec ${JSON.stringify(process.execPath)} "$@";; esac
echo "unexpected-node $*" >> "$TEST_COMMANDS"; exit 9`,
      date: 'echo "$TEST_STAMP"',
      npm: 'echo "unexpected-npm $*" >> "$TEST_COMMANDS"; exit 9',
      npx: 'echo "unexpected-npx $*" >> "$TEST_COMMANDS"; exit 9',
      docker: 'echo "unexpected-docker $*" >> "$TEST_COMMANDS"; exit 9',
      pg_isready: 'echo pg_isready >> "$TEST_COMMANDS"; exit "$TEST_DB_EXIT"',
      pm2: 'echo "pm2 $*" >> "$TEST_COMMANDS"',
      curl: `case "${'${*: -1}'}" in
  https://fixture.invalid/assets/app.js)
    [[ "$TEST_ASSET_EXIT" == 0 ]] || { printf '<html>SPA fallback</html>'; exit 0; }
    cat "$FIXTURE_ROOT/live/public/dist/assets/app.js";;
  https://fixture.invalid/api/health|http://127.0.0.1/api/health)
    printf '{"data":{"status":"operational","releaseSha":"%s"}}' "$TEST_BACKEND_SHA";;
  https://fixture.invalid/*)
    path="${'\${*: -1}'}"; path="${'\${path#https://fixture.invalid/}'}"
    cat "$FIXTURE_ROOT/live/public/dist/${'${path:-index.html}'}";;
  *) echo "unexpected-curl $*" >> "$TEST_COMMANDS"; exit 9;;
esac`,
    }
    for (const [name, body] of Object.entries(mocks)) {
      const file = `bin/${name}`
      put(root, file, `#!/bin/bash\n${body}\n`)
      chmodSync(join(root, file), 0o755)
    }
    const run = (stamp, db = 0, asset = 0) => {
      writeFileSync(commands, '')
      return spawnSync('bash', [join(root, scriptFile), f.expected.sha], { encoding: 'utf8', env: { ...process.env, PATH: `${bin}:${process.env.PATH}`,
        FIXTURE_ROOT: root, XIANGYANG_RELEASE_ARTIFACT_FILE: bundle, VITE_AI_LEARNING_ROUND_SURFACE: 'false',
        TEST_STAMP: stamp, TEST_BACKEND_SHA: f.expected.sha, TEST_DB_EXIT: String(db), TEST_ASSET_EXIT: String(asset), TEST_COMMANDS: commands,
      } })
    }
    const read = file => readFileSync(join(root, file), 'utf8')
    put(root, 'live/backend/prisma/schema.prisma', 'runtime drift')
    const drift = run('drift')
    assert.notEqual(drift.status, 0)
    assert.match(drift.stderr, /拒绝回退到常规发布/)
    assert.equal(read('commands'), '')
    put(root, 'live/backend/prisma/schema.prisma', 'schema')
    const offline = run('offline', 1)
    assert.notEqual(offline.status, 0)
    assert.match(offline.stderr, /未开始切换应用/)
    assert.equal(read('commands'), 'pg_isready\n')
    const unhealthy = run('rollback', 0, 1)
    assert.notEqual(unhealthy.status, 0, unhealthy.stdout)
    assert.match(unhealthy.stderr, /正式前端入口资源内容不匹配/)
    assert.equal(read('commands'), 'pg_isready\npm2 restart fixture-backend\npm2 restart fixture-backend\n')
    for (const [file, body] of Object.entries({ 'backend/dist/main.js': 'old-backend', 'frontend/dist/index.html': 'old-frontend', 'public/dist/index.html': 'old-public' })) assert.equal(read('live/' + file), body)
    const success = run('success')
    assert.equal(success.status, 0, success.stdout + success.stderr)
    assert.match(success.stdout, /仅替换应用成功/)
    assert.equal(read('commands'), 'pg_isready\npm2 restart fixture-backend\n')
    assert.equal(read('live/backend/dist/main.js'), 'console.log("fixture")')
    assert.match(read('live/public/dist/index.html'), /assets\/app.js/)
    assert.equal(read('live/public/dist/assets/retained.js'), 'old-asset')
    assert.equal(read('live/backend/node_modules/@prisma/client/index.js'), 'existing-client')
    assert.equal(read('live/backend/.env'), 'fixture-only')
    assert.equal(JSON.parse(read('live/backend/dist/release-version.json')).sha, f.expected.sha)
    assert.equal(JSON.parse(read('live/public/dist/release-version.json')).sha, f.expected.sha)
  } finally { f.clean() }
})

test('current-sized static media above 64 MiB can be packed and verified within bounded limits', () => {
  const f = fixture('domestic-frontend')
  try {
    put(f.root, 'frontend/dist/learning-media/fixture.mp4', Buffer.alloc(67 * 1024 * 1024, 7))
    const received = decodeBundle(f.pack(), f.expected)
    assert.equal(received.files.find(file => file.path.endsWith('fixture.mp4')).bytes.length, 67 * 1024 * 1024)
    assert.equal(limits.compressed, 128 * 1024 * 1024)
    assert.equal(limits.expanded, 256 * 1024 * 1024)
  } finally { f.clean() }
})

test('version, target, build flags, signature, signer permissions and expiry fail closed', () => {
  const f = fixture()
  try {
    const bytes = f.pack()
    for (const change of [{ sha: 'c'.repeat(40) }, { tree: 'c'.repeat(40) }, { repository: 'other/repo' }, { target: 'domestic-frontend' }, { surface: 'true' }, { now: now + 8 * 86400 }]) {
      assert.throws(() => decodeBundle(bytes, { ...f.expected, ...change }))
    }
    for (const change of [{ releaseTargets: [] }, { runners: [] }, { notAfter: '2021-01-01T00:00:00Z' }]) {
      assert.throws(() => decodeBundle(bytes, { ...f.expected, registry: { signers: [{ ...registry.signers[0], ...change }] } }), /签发人/)
    }
    assert.throws(() => decodeBundle(f.mutate(bundle => { bundle.manifest.runner = 'other' }), f.expected))
    assert.throws(() => decodeBundle(f.mutate(bundle => { bundle.manifest.platform = 'tampered' }), f.expected), /签名/)
    assert.throws(() => decodeBundle(f.mutate(bundle => { bundle.signature = 'x'.repeat(86) }), f.expected), /签名/)
  } finally { f.clean() }
})

test('server requires a signed CI success for the same SHA/tree, and packing rejects the newest revoked status', () => {
  const f = fixture()
  try {
    for (const status of [undefined, { context: 'local-ci', state: 'failure' }, { context: 'local-ci', state: 'success', target_url: 'https://untrusted.invalid' }, ciStatuses({ ...f.expected, sha: 'c'.repeat(40) })[0]]) {
      assert.throws(() => decodeBundle(f.mutate(bundle => { bundle.manifest.ciStatus = status }, true), f.expected), /local-ci/)
    }
    assert.throws(() => packBundle({ root: f.root, ...f.expected, keyId: 'fixture', runner: 'fixture-runner', privateKey: key, statuses: [{ context: 'local-ci', state: 'failure' }, ...ciStatuses(f.expected)] }), /最新 local-ci 状态为 failure/)
  } finally { f.clean() }
})

test('signed traversal, hidden files, native modules, collisions and missing entry are rejected before writes', () => {
  const f = fixture()
  try {
    const output = join(f.root, 'output')
    mkdirSync(join(output, 'backend'), { recursive: true }); mkdirSync(join(output, 'frontend'))
    for (const path of ['../outside', '/etc/passwd', 'frontend/dist/../escape.js', 'frontend/dist/.env', 'frontend/dist/engine.node', 'frontend/dist/uploads/student.txt', 'frontend/dist/a\\b', 'frontend/dist/assets/app.js', 'frontend/dist/assets']) {
      const bytes = f.mutate(bundle => { bundle.manifest.files[0].path = path }, true)
      assert.throws(() => extractBundle(bytes, output, f.expected), undefined, path)
      assert.equal(existsSync(join(output, 'backend/dist')), false)
    }
    assert.throws(() => decodeBundle(f.mutate(bundle => { bundle.contents[0] = Buffer.from('changed').toString('base64') }), f.expected), /完整性/)
    assert.throws(() => decodeBundle(f.mutate(bundle => { bundle.contents.push('') }), f.expected), /清单/)
    assert.throws(() => decodeBundle(f.mutate(bundle => { bundle.manifest.files[0].path = 'backend/dist/other.js' }, true), f.expected), /缺少/)
  } finally { f.clean() }
})

test('packing rejects symlinks and native modules; extraction rejects symlink destinations', () => {
  const f = fixture()
  try {
    symlinkSync('/tmp', join(f.root, 'frontend/dist/link'))
    assert.throws(f.pack, /链接/)
    rmSync(join(f.root, 'frontend/dist/link'))
    put(f.root, 'backend/dist/engine.node', 'native')
    assert.throws(f.pack, /非法路径/)
    rmSync(join(f.root, 'backend/dist/engine.node'))
    const output = join(f.root, 'output')
    mkdirSync(output)
    symlinkSync(join(f.root, 'backend'), join(output, 'backend'))
    mkdirSync(join(output, 'frontend'))
    assert.throws(() => extractBundle(f.pack(), output, f.expected), /空的发布目录/)
  } finally { f.clean() }
})

test('stdin upload verifies checksum, rejects truncation, disconnect and size limits without publishing a file', async () => {
  const f = fixture()
  const maximum = limits.compressed
  try {
    const bytes = f.pack(), output = join(f.root, 'received.gz')
    await receiveBundle(Readable.from([bytes.subarray(0, 10), bytes.subarray(10)]), digest(bytes), output)
    assert.deepEqual(readFileSync(output), bytes)
    rmSync(output)
    await assert.rejects(receiveBundle(Readable.from([bytes.subarray(1)]), digest(bytes), output), /摘要/)
    await assert.rejects(receiveBundle(Readable.from((async function* () { yield bytes.subarray(0, 10); throw Error('disconnect') })()), digest(bytes), output), /disconnect/)
    limits.compressed = 20
    await assert.rejects(receiveBundle(Readable.from([bytes]), digest(bytes), output), /大小限制/)
    assert.equal(existsSync(output), false)
  } finally { limits.compressed = maximum; f.clean() }
})

test('gzip expansion is bounded', () => {
  const f = fixture(), maximum = limits.expanded
  try {
    const bytes = f.pack()
    limits.expanded = 50
    assert.throws(() => decodeBundle(bytes, f.expected))
  } finally { limits.expanded = maximum; f.clean() }
})

test('fixed server entry advertises protocol and rejects malformed extra arguments before any server work', () => {
  const script = join(project, 'deploy/server-bootstrap/domestic-release.sh')
  assert.equal(execFileSync('bash', [script, 'domestic', 'artifact-protocol'], { encoding: 'utf8' }).trim(), 'xiangyang-artifact-v1')
  for (const args of [['domestic', 'a'.repeat(40), '--artifact', '../../file'], ['domestic', 'a'.repeat(40), 'ignored'], ['domestic-backup-stream', 'extra']]) {
    assert.equal(spawnSync('bash', [script, ...args], { encoding: 'utf8' }).status, 2)
  }
})

test('GitHub transport downloads exact attachment, streams it over SSH, and rejects old receivers or corrupt downloads', () => {
  const f = fixture('domestic-frontend')
  try {
    const bytes = f.pack(), hash = digest(bytes), bin = join(f.root, 'bin')
    put(f.root, 'bundle.gz', bytes)
    put(f.root, 'bin/ssh', '#!/bin/bash\nif [[ "$*" == *artifact-protocol* ]]; then echo "${PROTOCOL:-xiangyang-artifact-v1}"; else cat > "$TEST_ROOT/uploaded.gz"; printf "%s" "$*" > "$TEST_ROOT/command"; fi\n')
    put(f.root, 'bin/gh', '#!/bin/bash\nwhile [[ "$#" -gt 0 ]]; do case "$1" in --pattern) asset="$2"; shift;; --dir) directory="$2"; shift;; esac; shift; done\ncp "$TEST_ROOT/bundle.gz" "$directory/$asset"\n')
    for (const name of ['ssh', 'gh']) chmodSync(join(bin, name), 0o755)
    const env = { ...process.env, PATH: `${bin}:${process.env.PATH}`, TEST_ROOT: f.root, HOST: 'fixture.example', PORT: '22', USER: 'xiangyang-deploy', SSH_IDENTITY_FILE: '/fixture/key' }
    const run = extra => spawnSync('bash', [join(project, 'deploy/scripts/send-domestic-artifact.sh'), 'domestic-frontend', f.expected.sha, hash], { env: { ...env, ...extra }, encoding: 'utf8' })
    assert.equal(run().status, 0)
    assert.deepEqual(readFileSync(join(f.root, 'uploaded.gz')), bytes)
    assert.match(readFileSync(join(f.root, 'command'), 'utf8'), new RegExp(`domestic-frontend ${f.expected.sha} --artifact ${hash}`))
    rmSync(join(f.root, 'uploaded.gz'))
    assert.notEqual(run({ PROTOCOL: 'old' }).status, 0)
    assert.equal(existsSync(join(f.root, 'uploaded.gz')), false)
    put(f.root, 'bundle.gz', 'corrupt')
    assert.notEqual(run().status, 0)
    assert.equal(existsSync(join(f.root, 'uploaded.gz')), false)
  } finally { f.clean() }
})

test('frontend deploy consumes signed output without npm, preserves old assets and rolls back failed HTTP acceptance', () => {
  const f = fixture('domestic-frontend')
  try {
    const git = (...args) => execFileSync('git', args, { cwd: f.root, stdio: 'pipe', encoding: 'utf8' }).trim()
    put(f.root, '.gitignore', '**/dist/\n.runtime/\n')
    put(f.root, 'frontend/package.json', '{}')
    put(f.root, 'backend/src/learning-core/learning-report/public/v1/learning-report.interface.ts', 'export interface Report {}')
    put(f.root, 'backend/src/learning-core/public/v1/coach-agent-ui.ts', 'export const protocolVersion = 1')
    put(f.root, 'backend/src/learning-core/coach-agent/diagram/geometryDiagram.ts', 'export const fixture = true')
    put(f.root, 'backend/src/student/photo-study/photo-agent-contract.ts', readFileSync(join(project, 'backend/src/student/photo-study/photo-agent-contract.ts')))
    put(f.root, 'backend/src/student/photo-study/photo-choice-options.ts', readFileSync(join(project, 'backend/src/student/photo-study/photo-choice-options.ts')))
    for (const file of ['scripts/release-artifact.mjs', 'scripts/local-ci-attestation.mjs', 'deploy/scripts/release-version.cjs']) put(f.root, file, readFileSync(join(project, file)))
    put(f.root, '.github/local-ci-trusted-signers.json', JSON.stringify(registry))
    put(f.root, 'deploy/scripts/deploy-domestic-frontend.sh', readFileSync(join(project, 'deploy/scripts/deploy-domestic-frontend.sh'), 'utf8').replace('/data/xiangyang-source', f.root))
    put(f.root, 'deploy/scripts/release-retention.sh', 'release_retention_prepare_storage() { :; }\nrelease_retention_prune() { :; }\n')
    put(f.root, 'deploy/targets/domestic-production.env', `RELEASE_PATH='${f.root}/releases'\nBACKUP_PATH='${f.root}/backups'\nDEPLOY_PATH='${f.root}/live'\nHEALTH_HOST=fixture.example\n`)
    git('init', '-q'); git('add', '.'); git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-qm', 'fixture')
    f.expected.sha = git('rev-parse', 'HEAD'); f.expected.tree = git('rev-parse', 'HEAD^{tree}')
    put(f.root, 'live/frontend/dist/index.html', 'previous page')
    put(f.root, 'live/frontend/dist/assets/previous.js', 'previous immutable asset')
    put(f.root, 'bin/npm', '#!/bin/bash\necho unexpected-npm >&2\nexit 99\n')
    put(f.root, 'bin/curl', `#!/bin/bash
url="${'\${*: -1}'}"
path="${'\${url#https://fixture.example/}'}"
if [[ "${'\${FAIL_HTTP:-0}'}" == 1 && "$path" == assets/* ]]; then
  printf '<html>SPA fallback</html>'
else
  cat "${f.root}/live/frontend/dist/${'\${path:-index.html}'}"
fi
`)
    put(f.root, 'bin/date', '#!/bin/bash\necho "$TEST_STAMP"\n')
    for (const name of ['npm', 'curl', 'date']) chmodSync(join(f.root, 'bin', name), 0o755)
    const artifact = join(f.root, 'bundle.gz')
    writeFileSync(artifact, f.pack())
    const run = extra => spawnSync('bash', [join(f.root, 'deploy/scripts/deploy-domestic-frontend.sh'), f.expected.sha], {
      encoding: 'utf8', env: { ...process.env, PATH: `${f.root}/bin:${process.env.PATH}`, XIANGYANG_RELEASE_ARTIFACT_FILE: artifact, VITE_AI_LEARNING_ROUND_SURFACE: 'false', TEST_STAMP: 'first', ...extra },
    })
    const success = run()
    assert.equal(success.status, 0, success.stdout + success.stderr)
    assert.match(success.stdout, /服务器跳过编译/, success.stderr)
    assert.equal(existsSync(join(f.root, 'releases', f.expected.sha, 'frontend-first/frontend/package.json')), false, '签名包发布不归档源码')
    assert.equal(readFileSync(join(f.root, 'live/frontend/dist/assets/previous.js'), 'utf8'), 'previous immutable asset')
    const previous = readFileSync(join(f.root, 'live/frontend/dist/index.html'), 'utf8')
    const previousReceipt = readFileSync(join(f.root, 'live/frontend/dist/release-version.json'), 'utf8')
    assert.equal(JSON.parse(previousReceipt).sha, f.expected.sha)
    assert.match(previousReceipt, new RegExp(digest(Buffer.from(previous))))
    put(f.root, 'frontend/dist/index.html', '<script src="/assets/app.js"></script>new version')
    writeFileSync(artifact, f.pack())
    const failure = run({ FAIL_HTTP: '1', TEST_STAMP: 'second' })
    assert.notEqual(failure.status, 0)
    assert.match(failure.stderr, /正式前端入口资源内容不匹配/)
    assert.match(failure.stderr, /恢复静态文件/)
    assert.equal(readFileSync(join(f.root, 'live/frontend/dist/release-version.json'), 'utf8'), previousReceipt)
    assert.equal(readFileSync(join(f.root, 'live/frontend/dist/index.html'), 'utf8'), previous)
    writeFileSync(artifact, 'corrupt')
    assert.notEqual(run({ TEST_STAMP: 'third' }).status, 0)
    assert.equal(readFileSync(join(f.root, 'live/frontend/dist/index.html'), 'utf8'), previous)
  } finally { f.clean() }
})

test('full release directory satisfies the unchanged OCR identity contract', () => {
  const script = readFileSync(join(project, 'deploy/scripts/deploy-domestic.sh'), 'utf8')
  const sha = 'a'.repeat(40)
  const assignment = script.match(/^release_dir=.*$/m)[0]
  const release = execFileSync('bash', ['-euc', assignment + '\nprintf "%s" "$release_dir"'], {
    encoding: 'utf8', env: { ...process.env, RELEASE_PATH: '/data/xiangyang-releases', DEPLOY_SHA: sha, timestamp: 'fixture' },
  })
  const dockerCalls = []
  const ocr = readFileSync(join(project, 'deploy/scripts/deploy-ocr.cjs'), 'utf8')
  runInNewContext(ocr, {
    __dirname: `${release}/deploy/scripts`,
    process: { argv: ['node', 'deploy-ocr.cjs', 'start', release, '/data/xiangyang-backups/fixture'], env: { OCR_RELEASE_ENTRY: 'domestic' } },
    console: { log() {}, error() {} },
    require(name) {
      if (name === 'node:path') return nodePath
      if (name === 'node:fs') return { existsSync: () => false, readFileSync: () => '' }
      if (name === 'node:child_process') return { execFileSync(command, args) { dockerCalls.push([command, ...args]); throw Error('stop before synthetic Docker mutation') } }
      throw Error(`Unexpected module ${name}`)
    },
  })
  assert.equal(dockerCalls.length, 1, 'OCR must accept the caller directory before its first Docker operation')
  assert.ok(dockerCalls[0].includes(`xiangyang/ocr:${sha}`), 'OCR image identity remains the source SHA')

})

test('repeating a full artifact release replaces only generated dist in the owned SHA archive', () => {
  const f = fixture()
  try {
    const git = (...args) => execFileSync('git', ['-c', 'core.hooksPath=/dev/null', ...args], { cwd: f.root, encoding: 'utf8', stdio: 'pipe' }).trim()
    for (const file of ['scripts/release-artifact.mjs', 'scripts/local-ci-attestation.mjs', 'deploy/scripts/release-version.cjs']) put(f.root, file, readFileSync(join(project, file)))
    put(f.root, '.github/local-ci-trusted-signers.json', JSON.stringify(registry))
    put(f.root, '.gitignore', '**/dist/\nbundle.gz\nreleases/\nbackups/\nlive/\n')
    for (const component of ['backend', 'frontend']) put(f.root, `${component}/package.json`, '{}')
    git('init', '-q'); git('add', '.'); git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-qm', 'fixture')
    f.expected.sha = git('rev-parse', 'HEAD'); f.expected.tree = git('rev-parse', 'HEAD^{tree}')
    const bundle = join(f.root, 'bundle.gz')
    writeFileSync(bundle, f.pack())
    const script = readFileSync(join(project, 'deploy/scripts/deploy-domestic.sh'), 'utf8')
    const preparation = script.slice(script.indexOf('mkdir -p "$release_dir"'), script.indexOf('phase_mark "归档及产物校验"'))
    assert.ok(preparation.length > 100)
    const relative = `releases/${f.expected.sha}`
    put(f.root, 'live/backend/dist/main.js', 'running version')
    for (let attempt = 0; attempt < 2; attempt++) {
      put(f.root, `${relative}/backend/dist/stale.js`, 'previous generated file')
      put(f.root, `${relative}/frontend/dist/stale.js`, 'previous generated file')
      const result = spawnSync('bash', ['-euc', preparation], { encoding: 'utf8', env: { ...process.env, PROJECT_DIR: f.root, DEPLOY_SHA: f.expected.sha, release_dir: join(f.root, relative), backup_dir: join(f.root, 'backups', String(attempt)), XIANGYANG_RELEASE_ARTIFACT_FILE: bundle, VITE_AI_LEARNING_ROUND_SURFACE: 'false' } })
      assert.equal(result.status, 0, result.stdout + result.stderr)
      assert.equal(readFileSync(join(f.root, relative, 'backend/dist/main.js'), 'utf8'), 'console.log("fixture")')
      for (const component of ['backend', 'frontend']) assert.equal(existsSync(join(f.root, relative, component, 'dist/stale.js')), false)
      assert.equal(readFileSync(join(f.root, 'live/backend/dist/main.js'), 'utf8'), 'running version')
    }
  } finally { f.clean() }
})

test('full release build section skips both compilers with an artifact but keeps Linux dependencies and Prisma', () => {
  const f = fixture()
  try {
    const script = readFileSync(join(project, 'deploy/scripts/deploy-domestic.sh'), 'utf8')
    const section = script.slice(script.indexOf('(\n  cd "$release_dir/backend"'), script.indexOf('\nif [[ -z "\${XIANGYANG_RELEASE_ARTIFACT_FILE:-}" ]]; then stamp_release; fi'))
    assert.ok(section.length > 100)
    for (const name of ['npm', 'npx', 'node']) {
      const rejectCache = name === 'node' ? `case "$*" in *release-deps-cache.cjs*restore*) [ "$CACHE_HIT" = 1 ] && exit 0 || exit 1;; esac\n` : ''
      put(f.root, `bin/${name}`, `#!/bin/bash\nprintf '%s\\n' '${name}'" $*" >> "$TEST_COMMANDS"\n${rejectCache}`)
      chmodSync(join(f.root, 'bin', name), 0o755)
    }
    const commands = join(f.root, 'commands')
    const run = (artifact, cacheHit = false) => {
      writeFileSync(commands, '')
      return spawnSync('bash', ['-euc', 'phase_mark() { :; }\n' + section], { encoding: 'utf8', env: { ...process.env, PATH: `${f.root}/bin:${process.env.PATH}`, TEST_COMMANDS: commands, CACHE_HIT: cacheHit ? '1' : '0', release_dir: f.root, PROJECT_DIR: f.root, DEPLOY_PATH: f.root, backend_dir: f.root, backup_dir: f.root, AI_LEARNING_ROUND_ENABLED: 'false', XIANGYANG_RELEASE_ARTIFACT_FILE: artifact } })
    }
    const result = run('/verified/bundle.gz')
    assert.equal(result.status, 0, result.stderr)
    assert.match(readFileSync(commands, 'utf8'), /npm ci --prefer-offline --no-audit --no-fund/)
    assert.match(readFileSync(commands, 'utf8'), /npx prisma generate/)
    assert.doesNotMatch(readFileSync(commands, 'utf8'), /local-ci-build|run build/)
    assert.equal(run('/verified/bundle.gz', true).status, 0)
    assert.doesNotMatch(readFileSync(commands, 'utf8'), /npm ci/)
    assert.match(readFileSync(commands, 'utf8'), /npx prisma generate/)
    assert.equal(run('').status, 0)
    const fallback = readFileSync(commands, 'utf8')
    assert.match(fallback, /local-ci-build\.mjs backend/)
    assert.match(fallback, /local-ci-build\.mjs frontend/)
  } finally { f.clean() }
})

test('local entry prepares, deploys directly without GitHub writes, and supports an explicit GitHub relay', () => {
  const f = fixture('domestic-frontend')
  try {
    const git = (...args) => execFileSync('git', args, { cwd: f.root, encoding: 'utf8', stdio: 'pipe' }).trim()
    for (const file of ['scripts/local-release.sh', 'scripts/release-artifact.mjs', 'scripts/local-ci-attestation.mjs', 'deploy/scripts/release-version.cjs', 'deploy/scripts/send-domestic-artifact.sh']) put(f.root, file, readFileSync(join(project, file)))
    put(f.root, '.github/local-ci-trusted-signers.json', JSON.stringify(registry))
    put(f.root, '.gitignore', '.runtime/\n**/dist/\n**/.env\nfixture-private.pem\nbin/\ncommands\n')
    put(f.root, 'frontend/package.json', '{}')
    put(f.root, 'deploy/targets/domestic-production.env', 'VITE_AI_LEARNING_ROUND_SURFACE=true\n')
    put(f.root, 'backend/src/learning-core/learning-report/public/v1/learning-report.interface.ts', 'export interface Report {}')
    put(f.root, 'backend/src/learning-core/public/v1/coach-agent-ui.ts', 'export const protocolVersion = 1')
    put(f.root, 'scripts/local-ci.sh', `#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
if [[ "$1" == --verify ]]; then
  [[ -z "$(git status --porcelain --untracked-files=normal)" ]]
else
  [[ "$1" == --build && -z "\${VITE_NOT_ALLOWED:-}" && ! -e frontend/.env ]]
  [[ "\${LOCAL_CI_BUILD_CACHE_ROOT:-}" == "${f.root}/.runtime/build-cache" ]]
  mkdir -p "$2/dist/assets"
  echo '<script src="/assets/app.js"></script>' > "$2/dist/index.html"
  printf 'surface=%s' "$VITE_AI_LEARNING_ROUND_SURFACE" > "$2/dist/assets/app.js"
fi
`)
    git('init', '-q'); git('add', '.'); git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-qm', 'fixture')
    f.expected.sha = git('rev-parse', 'HEAD'); f.expected.tree = git('rev-parse', 'HEAD^{tree}')
    put(f.root, 'fixture-private.pem', key)
    put(f.root, 'frontend/.env', 'fixture-ignored-env')
    put(f.root, '.runtime/fixture-statuses.json', JSON.stringify(ciStatuses(f.expected)))
    put(f.root, 'bin/gh', `#!/bin/bash
set -eu
if [[ "$1" == api ]]; then
  case "$2" in
    *statuses*) cat '${f.root}/.runtime/fixture-statuses.json';;
    *releases/tags/*) printf '%s' "\${EXISTING_DIGEST:-}";;
    *) echo '${f.expected.sha}';;
  esac
  exit
fi
printf '%s\\n' "$*" >> '${f.root}/commands'
if [[ "$1 $2" == 'release view' ]]; then exit 1; fi
`)
    put(f.root, 'bin/ssh', `#!/bin/bash
if [[ "$*" == *artifact-protocol* ]]; then echo xiangyang-artifact-v1; else
  [[ "\${FAIL_SSH:-0}" == 0 ]] || exit 255
  cat > '${f.root}/.runtime/uploaded.gz'
fi
`)
    chmodSync(join(f.root, 'bin/ssh'), 0o755)
    chmodSync(join(f.root, 'bin/gh'), 0o755)
    const env = { ...process.env, PATH: `${f.root}/bin:${process.env.PATH}`, DOMESTIC_SSH_HOST: 'fixture.example', DOMESTIC_SSH_PORT: '22', DOMESTIC_SSH_USER: 'xiangyang-deploy', DOMESTIC_SSH_IDENTITY_FILE: '/fixture/key', LOCAL_CI_SIGNING_KEY_FILE: join(f.root, 'fixture-private.pem'), LOCAL_CI_SIGNER_ID: 'fixture', LOCAL_CI_RUNNER_ID: 'fixture-runner', VITE_AI_LEARNING_ROUND_SURFACE: 'false', VITE_NOT_ALLOWED: 'must-not-enter-build' }
    const run = (args, target = 'domestic-frontend') => spawnSync('bash', [join(f.root, 'scripts/local-release.sh'), target, f.expected.sha, ...args], { env, encoding: 'utf8' })
    delete env.VITE_AI_LEARNING_ROUND_SURFACE
    const prepared = run(['--prepare'])
    assert.equal(prepared.status, 0, prepared.stdout + prepared.stderr)
    const preparedPath = prepared.stdout.match(/已生成本地构建包：(.+)/)[1]
    const preparedBundle = decodeBundle(readFileSync(preparedPath), { ...f.expected, surface: 'true' })
    assert.equal(preparedBundle.files.find(file => file.path.endsWith('assets/app.js')).bytes.toString(), 'surface=true')
    assert.equal(existsSync(join(f.root, 'commands')), false)
    const preparedBytes = readFileSync(preparedPath)
    const hash = digest(preparedBytes)
    const promotionArgs = ['--deploy-prepared', hash]
    const source = join(f.root, '.runtime/local-release/source')
    rmSync(source, { recursive: true })
    assert.match(run(promotionArgs, 'auto').stderr, /自动发布必须使用带签名样式分流标记/)
    assert.equal(existsSync(join(f.root, '.runtime/uploaded.gz')), false)
    const promoted = run(promotionArgs)
    assert.equal(promoted.status, 0, promoted.stdout + promoted.stderr)
    assert.equal(existsSync(source), false, 'promotion never re-checks out or builds')
    assert.deepEqual(readFileSync(join(f.root, '.runtime/uploaded.gz')), preparedBytes)
    rmSync(join(f.root, '.runtime/uploaded.gz'))
    writeFileSync(preparedPath, 'tampered')
    assert.match(run(promotionArgs).stderr, /构建包摘要不匹配/)
    assert.equal(existsSync(join(f.root, '.runtime/uploaded.gz')), false)
    writeFileSync(preparedPath, preparedBytes)
    const initialRelay = run([...promotionArgs, '--via-github'])
    assert.equal(initialRelay.status, 0, initialRelay.stdout + initialRelay.stderr)
    const attachmentCommands = readFileSync(join(f.root, 'commands'), 'utf8')
    assert.ok(attachmentCommands.includes(preparedPath))
    assert.ok(attachmentCommands.includes('artifact_digest=' + hash))
    env.EXISTING_DIGEST = 'sha256:' + hash
    writeFileSync(join(f.root, 'commands'), '')
    const repeatedRelay = run([...promotionArgs, '--via-github'])
    assert.equal(repeatedRelay.status, 0, repeatedRelay.stdout + repeatedRelay.stderr)
    assert.doesNotMatch(readFileSync(join(f.root, 'commands'), 'utf8'), /release upload/)
    delete env.EXISTING_DIGEST
    rmSync(join(f.root, 'commands'))
    env.VITE_AI_LEARNING_ROUND_SURFACE = 'false'
    const direct = run([])
    assert.equal(direct.status, 0, direct.stdout + direct.stderr)
    assert.match(direct.stdout, /本机直传并部署成功/)
    assert.equal(existsSync(join(f.root, 'commands')), false)
    decodeBundle(readFileSync(join(f.root, '.runtime/uploaded.gz')), f.expected)
    env.FAIL_SSH = '1'
    const failed = run([])
    assert.notEqual(failed.status, 0)
    assert.doesNotMatch(failed.stdout, /本机直传并部署成功/)
    delete env.FAIL_SSH
    const published = run(['--via-github'])
    assert.equal(published.status, 0, published.stdout + published.stderr)
    const commands = readFileSync(join(f.root, 'commands'), 'utf8')
    assert.match(commands, new RegExp(`release create build-${f.expected.sha} .*--target ${f.expected.sha} --prerelease`))
    assert.match(commands, new RegExp(`workflow run deploy-domestic-frontend.yml .*--ref main -f commit_sha=${f.expected.sha} -f artifact_digest=[a-f0-9]{64}`))
    assert.equal(existsSync(join(f.root, '.runtime/local-release/source/frontend/.env')), false)
    put(f.root, '.runtime/fixture-statuses.json', JSON.stringify([{ context: 'local-ci', state: 'failure' }]))
    rmSync(join(f.root, '.runtime/uploaded.gz'))
    assert.notEqual(run([]).status, 0)
    assert.equal(existsSync(join(f.root, '.runtime/uploaded.gz')), false)
    put(f.root, 'unexpected-source.txt', 'uncommitted')
    const before = readFileSync(join(f.root, 'commands'), 'utf8')
    assert.notEqual(run([]).status, 0)
    assert.equal(readFileSync(join(f.root, 'commands'), 'utf8'), before)
  } finally { f.clean() }
})

test('retiring Pi stops only its old containers after release and preserves volumes', () => {
  const root = mkdtempSync(join(tmpdir(), 'pi-retirement-'))
  try {
    const runtime = join(root, 'runtime'), bin = join(root, 'bin'), calls = join(root, 'calls')
    mkdirSync(runtime); mkdirSync(bin)
    writeFileSync(join(runtime, 'image-id'), 'sha256:fixture\n')
    writeFileSync(join(runtime, 'compose.yml'), 'fixture\n')
    writeFileSync(join(bin, 'docker'), '#!/bin/sh\nprintf "%s\\n" "$*" >> "$CALLS"\nexit "${DOCKER_FAIL:-0}"\n', { mode: 0o755 })
    const script = readFileSync(join(project, 'deploy/scripts/deploy-domestic.sh'), 'utf8')
    const begin = script.indexOf('# Retire the former Pi containers')
    const end = script.indexOf('if ! release_retention_prune', begin)
    assert.ok(begin > script.indexOf('trap - ERR EXIT', script.indexOf('health_ok=0')) && end > begin)
    const fragment = script.slice(begin, end).replace('pi_runtime=/data/xiangyang-pi-report', `pi_runtime=${JSON.stringify(runtime)}`)
    const env = { ...process.env, PATH: `${bin}:${process.env.PATH}`, CALLS: calls }
    const stopped = spawnSync('bash', ['-euc', fragment], { env, encoding: 'utf8' })
    assert.equal(stopped.status, 0, stopped.stderr)
    assert.equal(readFileSync(calls, 'utf8').trim(), `compose -f ${runtime}/compose.yml stop service launcher`)
    assert.equal(existsSync(join(runtime, 'image-id')), true)
    const failed = spawnSync('bash', ['-euc', fragment], { env: { ...env, DOCKER_FAIL: '1' }, encoding: 'utf8' })
    assert.equal(failed.status, 0, 'retirement failure does not misreport the already healthy app as rolled back')
    assert.match(failed.stderr, /旧 Pi 容器停止失败/)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('release retention preserves database snapshots while pruning old app backups', () => {
  const root = mkdtempSync(join(tmpdir(), 'release-retention-db-'))
  try {
    const saved = join(root, 'saved'), ordinary = join(root, 'ordinary'), bin = join(root, 'bin'), calls = join(root, 'calls')
    mkdirSync(saved); mkdirSync(ordinary); mkdirSync(bin)
    writeFileSync(join(saved, 'database.dump'), 'fixture')
    writeFileSync(join(bin, 'find'), '#!/bin/sh\nprintf "%s\\0" "$SAVED" "$ORDINARY"\n', { mode: 0o755 })
    writeFileSync(join(bin, 'rm'), '#!/bin/sh\nprintf "%s\\n" "$*" >> "$CALLS"\n', { mode: 0o755 })
    const env = { ...process.env, PATH: `${bin}:${process.env.PATH}`, SAVED: saved, ORDINARY: ordinary, CALLS: calls, BACKUP_RETENTION_DAYS: '7' }
    const result = spawnSync('bash', ['-c', 'source "$1"; release_retention_prune_backups "$2"', 'test', join(project, 'deploy/scripts/release-retention.sh'), root], { env, encoding: 'utf8' })
    assert.equal(result.status, 0, result.stderr)
    assert.match(result.stdout, /保留独立管理的数据库恢复点/)
    assert.equal(readFileSync(calls, 'utf8').trim(), `-rf -- ${ordinary}`)
    assert.equal(existsSync(join(saved, 'database.dump')), true)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('same-device app rollback trees are moved at switch and restore after partial failure', () => {
  const root = mkdtempSync(join(tmpdir(), 'app-swap-retention-'))
  try {
    const source = readFileSync(join(project, 'deploy/scripts/deploy-domestic.sh'), 'utf8')
    const helpers = source.slice(source.indexOf('backup_path() {'), source.indexOf('# Preserve immutable hashed'))
    const backup = source.slice(source.indexOf('# Same-filesystem renames'), source.indexOf('phase_mark "应用文件备份"'))
    const swap = source.slice(source.indexOf('\nswitched=1\n') + 1, source.indexOf('\nAI_LEARNING_ROUND_ENABLED=', source.indexOf('\nswitched=1\n')))
    assert.ok(helpers && backup && swap && swap.includes('move_previous_app'))
    for (const failure of [false, true]) {
      const caseRoot = join(root, failure ? 'failure' : 'success'), backend = join(caseRoot, 'backend'), frontend = join(caseRoot, 'frontend'), publicDir = join(caseRoot, 'public'), snapshot = join(caseRoot, 'backups'), release = join(caseRoot, 'release')
      for (const dir of [backend, frontend, publicDir, snapshot, join(release, 'backend')]) mkdirSync(dir, { recursive: true })
      for (const [parent, name] of [[backend,'dist'],[backend,'node_modules'],[backend,'prisma'],[frontend,'dist'],[publicDir,'dist']]) {
        mkdirSync(join(parent, name)); writeFileSync(join(parent, name, 'version'), 'old')
        mkdirSync(join(parent, `${name}.next`)); writeFileSync(join(parent, `${name}.next`, 'version'), 'new')
      }
      for (const name of ['package.json','package-lock.json']) { writeFileSync(join(backend,name),'old'); writeFileSync(join(release,'backend',name),'new') }
      const prelude = `${helpers}\nbackend_dir="$1"; frontend_dir="$2"; public_frontend_dir="$3"; backup_dir="$4"; release_dir="$5"\n${backup}\n`
      const injected = failure ? `\nmv() { if [[ "$1" == -- && "$2" == "$backend_dir/prisma" ]]; then return 17; fi; command mv "$@"; }\ntrap 'trap - ERR; restore_path "$backup_dir/backend-dist" "$backend_dir/dist"; restore_path "$backup_dir/backend-node_modules" "$backend_dir/node_modules"; restore_path "$backup_dir/backend-prisma" "$backend_dir/prisma"; restore_path "$backup_dir/frontend-dist" "$frontend_dir/dist"; restore_path "$backup_dir/public-frontend-dist" "$public_frontend_dir/dist"' ERR\n` : ''
      const result = spawnSync('bash', ['-eEc', prelude + injected + swap, 'fixture', backend, frontend, publicDir, snapshot, release], { encoding: 'utf8' })
      assert.equal(result.status, failure ? 17 : 0, result.stderr)
      for (const [parent, name] of [[backend,'dist'],[backend,'node_modules'],[backend,'prisma'],[frontend,'dist'],[publicDir,'dist']]) {
        assert.equal(readFileSync(join(parent, name, 'version'),'utf8'), failure ? 'old' : 'new')
      }
      if (!failure) assert.equal(readFileSync(join(snapshot,'backend-node_modules/version'),'utf8'), 'old')
    }
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('routine release does not generate a database dump and exceptional cutover retains its backup guard', () => {
  const source = readFileSync(join(project, 'deploy/scripts/deploy-domestic.sh'), 'utf8')
  assert.doesNotMatch(source, /npx ts-node scripts\/backup-postgres\.ts/)
  assert.match(source, /apply-rag-cutover\.cjs"\s*\\\n\s*"\$release_dir\/backend" "\$backup_dir\/database\.dump"/)
  assert.match(source, /cleanup-release-test-accounts\.cjs[^\n]*\\\n\s*"\$backup_dir\/database\.dump"/)
})

// Same-filesystem staging must not copy the large dependency tree; the fallback
// must still work when release and application paths are on different devices.
test('dependency staging moves on one filesystem and copies across filesystems', () => {
  const f = fixture()
  try {
    const script = readFileSync(join(project, 'deploy/scripts/deploy-domestic.sh'), 'utf8')
    const start = script.indexOf('if [[ "$(stat -c %d "$release_dir/backend")"')
    const end = script.indexOf('\nfi', start) + 3
    assert.ok(start > 0 && end > start)
    const section = script.slice(start, end)
    for (const same of [true, false]) {
      const release = join(f.root, 'release'), backend = join(f.root, 'app')
      rmSync(release, { recursive:true, force:true }); rmSync(backend, { recursive:true, force:true })
      mkdirSync(join(release, 'backend', 'node_modules'), { recursive:true }); mkdirSync(backend, { recursive:true })
      writeFileSync(join(release, 'backend', 'node_modules', 'fixture'), 'dependency')
      const stat = same ? 'stat() { echo 1; }' : 'stat() { [[ "$3" == *release* ]] && echo 1 || echo 2; }'
      const result = spawnSync('bash', ['-euc', `${stat}\n${section}`], { encoding:'utf8', env:{ ...process.env, release_dir:release, backend_dir:backend } })
      assert.equal(result.status, 0, result.stderr)
      assert.equal(readFileSync(join(backend, 'node_modules.next', 'fixture'), 'utf8'), 'dependency')
      assert.equal(existsSync(join(release, 'backend', 'node_modules')), !same)
    }
  } finally { f.clean() }
})

test('production routing reads both running SHAs and only permits styles since both versions', () => {
  const f = fixture('domestic-frontend')
  try {
    const git = (...args) => execFileSync('git', args, { cwd: f.root, stdio: 'pipe', encoding: 'utf8' }).trim()
    function commit() {
      git('add', '.')
      git('-c', 'core.hooksPath=/dev/null', '-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-qm', 'fixture')
      return git('rev-parse', 'HEAD')
    }
    put(f.root, '.gitignore', 'frontend/dist/\nbackend/dist/\n.runtime/\n')
    put(f.root, 'frontend/src/theme.scss', 'body { color: red; }')
    git('init', '-q')
    const base = commit()
    put(f.root, 'frontend/src/theme.scss', 'body { color: blue; }')
    const styles = commit()
    put(f.root, 'backend/src/health.ts', 'changed backend')
    const mixed = commit()
    const relativeVersion = 'deploy/scripts/release-version.cjs'
    put(f.root, relativeVersion, readFileSync(join(project, relativeVersion)))
    const version = join(f.root, relativeVersion)
    const env = { ...process.env, PATH: `${f.root}/.runtime/bin:${process.env.PATH}`, LIVE_DIST: join(f.root, 'frontend/dist'), BACKEND_SHA: base }
    const run = (command, first, second, extra) => spawnSync(process.execPath, [version, command, first, second], {
      cwd: f.root, env: { ...env, ...extra }, encoding: 'utf8',
    })
    put(f.root, '.runtime/bin/curl', `#!/bin/bash
path="\${*: -1}"; path="\${path#https://fixture.example/}"
if [[ "$path" == api/health ]]; then
  printf '{"data":{"status":"operational","releaseSha":"%s"}}' "$BACKEND_SHA"
else
  cat "$LIVE_DIST/\${path:-index.html}"
fi
`)
    chmodSync(join(f.root, '.runtime/bin/curl'), 0o755)
    assert.equal(run('stamp-frontend', env.LIVE_DIST, base).status, 0)
    const origin = 'https://fixture.example'
    assert.deepEqual(JSON.parse(run('read', origin, '').stdout), { frontendSha: base, backendSha: base })
    assert.equal(run('mode', origin, styles).stdout.trim(), 'domestic-frontend')
    assert.equal(run('mode', origin, mixed).stdout.trim(), 'domestic')
    assert.match(run('require-style-only', origin, mixed).stderr, /当前生产基线不允许/)
    assert.equal(run('stamp-frontend', env.LIVE_DIST, mixed).status, 0)
    assert.equal(run('baseline', origin, mixed).stdout.trim(), base, 'a newer frontend does not hide unapplied backend changes')
    assert.match(run('require-style-only', origin, mixed).stderr, /当前生产基线不允许/)
    assert.equal(run('mode', origin, mixed, { BACKEND_SHA: '' }).stdout.trim(), 'domestic')
    put(f.root, 'frontend/dist/assets/app.js', '<html>wrong bytes</html>')
    assert.match(run('mode', origin, mixed).stderr, /前端入口资源内容不匹配/)
  } finally { f.clean() }
})
