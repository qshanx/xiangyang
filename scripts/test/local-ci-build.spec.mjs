import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync, utimesSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { cachedBuild } from '../local-ci-build.mjs'

function fixture(component = 'backend') {
  const root = mkdtempSync(join(tmpdir(), 'xiangyang-build-'))
  const directory = join(root, component)
  const put = (path, text) => { mkdirSync(join(directory, path, '..'), { recursive: true }); writeFileSync(join(directory, path), text) }
  put('src/main.ts', 'original')
  put('package.json', '{}'); put('package-lock.json', '{}'); put('tsconfig.json', '{}')
  const entry = component === 'backend' ? 'main.js' : 'index.html'
  let builds = 0
  const compile = () => { builds++; put(`dist/${entry}`, readFileSync(join(directory, 'src/main.ts'), 'utf8')) }
  const run = (extra = {}) => cachedBuild({ root, component, environment: {}, toolchain: 'fixture-node/npm', log() {}, build: compile, ...extra })
  return { root, directory, entry, put, compile, run, builds: () => builds, clean: () => rmSync(root, { recursive: true, force: true }) }
}

test('reuses unchanged build and restores verified output when dist is lost or modified', () => {
  const f = fixture()
  try {
    assert.equal(f.run().cached, false)
    assert.equal(f.run().cached, true)
    f.put('dist/main.js', 'corrupted')
    assert.equal(f.run().cached, true)
    assert.equal(readFileSync(join(f.directory, 'dist/main.js'), 'utf8'), 'original')
    rmSync(join(f.directory, 'dist'), { recursive: true })
    assert.equal(f.run().cached, true)
    assert.equal(f.builds(), 1)
  } finally { f.clean() }
})

test('source additions, deletions, lock, schema, compiler settings and toolchain invalidate the build', () => {
  const f = fixture()
  try {
    f.run()
    for (const file of ['src/new.ts', 'src/main.ts', 'package-lock.json', 'prisma/schema.prisma', 'tsconfig.json', 'nest-cli.json']) {
      f.put(file, 'changed')
      assert.equal(f.run().cached, false, file)
      assert.equal(f.run().cached, true, file)
    }
    rmSync(join(f.directory, 'src/new.ts'))
    assert.equal(f.run().cached, false)
    assert.equal(f.run({ toolchain: 'new-node/npm' }).cached, false)
    f.put('README.md', 'documentation only')
    assert.equal(f.run({ toolchain: 'new-node/npm' }).cached, true)
  } finally { f.clean() }
})

test('frontend public assets, Vite config, build environment and env-file metadata invalidate', () => {
  const f = fixture('frontend')
  try {
    f.run()
    for (const file of ['public/logo.svg', 'vite.config.ts', 'index.html', '.env.local']) {
      f.put(file, file)
      assert.equal(f.run().cached, false, file)
    }
    const contract = join(f.root, 'backend/src/learning-core/learning-report/public/v1/learning-report.interface.ts')
    mkdirSync(join(contract, '..'), { recursive: true })
    writeFileSync(contract, 'export interface Report { id: number }')
    assert.equal(f.run().cached, false, 'external frontend public contract')
    assert.equal(f.run().cached, true)
    writeFileSync(contract, 'export interface Report { id: string }')
    assert.equal(f.run().cached, false, 'external contract edits invalidate cached type checks')
    const agentContract = join(f.root, 'backend/src/learning-core/public/v1/coach-agent-ui.ts')
    mkdirSync(join(agentContract, '..'), { recursive: true })
    writeFileSync(agentContract, 'export const kinds = ["choice"]')
    assert.equal(f.run().cached, false, 'new external Agent contract invalidates cached output')
    assert.equal(f.run().cached, true)
    writeFileSync(agentContract, 'export const kinds = ["choice", "flow"]')
    assert.equal(f.run().cached, false, 'Agent runtime contract edits invalidate cached output')
    rmSync(agentContract)
    assert.equal(f.run().cached, false, 'removing the Agent contract invalidates cached output')
    const diagram = join(f.root, 'backend/src/learning-core/coach-agent/diagram/geometryDiagram.ts')
    mkdirSync(join(diagram, '..'), { recursive: true })
    writeFileSync(diagram, 'first shared diagram implementation')
    assert.equal(f.run().cached, false, 'shared diagram is a frontend build input')
    assert.equal(f.run().cached, true)
    writeFileSync(diagram, 'updated shared diagram implementation')
    assert.equal(f.run().cached, false, 'shared diagram changes invalidate frontend output')
    const photoContract = join(f.root, 'backend/src/student/photo-study/photo-agent-contract.ts')
    mkdirSync(join(photoContract, '..'), { recursive: true })
    writeFileSync(photoContract, 'export const verdicts = ["pending"]')
    assert.equal(f.run().cached, false, 'new photo contract invalidates cached output')
    assert.equal(f.run().cached, true)
    writeFileSync(photoContract, 'export const verdicts = ["pending", "wrong"]')
    assert.equal(f.run().cached, false, 'photo runtime contract edits invalidate cached output')
    rmSync(photoContract)
    assert.equal(f.run().cached, false, 'removing the photo contract invalidates cached output')
    const photoOptions = join(f.root, 'backend/src/student/photo-study/photo-choice-options.ts')
    writeFileSync(photoOptions, 'export const options = ["A"]')
    assert.equal(f.run().cached, false, 'shared photo options invalidate frontend output')
    assert.equal(f.run().cached, true)
    writeFileSync(photoOptions, 'export const options = ["A", "B"]')
    assert.equal(f.run().cached, false, 'editing photo options invalidates frontend output')
    utimesSync(join(f.directory, '.env.local'), 100, 100)
    assert.equal(f.run().cached, false)
    assert.equal(f.run({ environment: { VITE_AI_LEARNING_ROUND_SURFACE: 'true' } }).cached, false)
    const manifest = readFileSync(join(f.root, '.runtime/build-cache/frontend/manifest.json'), 'utf8')
    assert.doesNotMatch(manifest, /VITE_|\.env|true/)
  } finally { f.clean() }
})

test('first frontend build can emit the Vite declaration without changing its source inputs', () => {
  const f = fixture('frontend')
  try {
    f.put('vite.config.ts', 'export default {}')
    assert.equal(f.run({ build: () => { f.compile(); f.put('vite.config.d.ts', 'declare const config: {}; export default config') } }).cached, false)
    assert.equal(f.run().cached, true)
    f.put('env.d.ts', 'interface ImportMetaEnv { VITE_FEATURE: string }')
    assert.equal(f.run().cached, false, 'source declarations still invalidate the cache')
    f.put('vite.config.ts', 'export default { base: "/new/" }')
    assert.equal(f.run().cached, false, 'the original config still invalidates the cache')
  } finally { f.clean() }
})

test('failed or incomplete builds never publish a success stamp', () => {
  const f = fixture()
  try {
    f.run(); f.put('src/main.ts', 'new version')
    assert.throws(() => f.run({ build: () => { throw Error('compiler failed') } }), /compiler failed/)
    assert.equal(existsSync(join(f.root, '.runtime/build-cache/backend/manifest.json')), false)
    rmSync(join(f.directory, 'dist'), { recursive: true })
    assert.throws(() => f.run({ build() {} }), /未生成/)
    assert.equal(f.run().cached, false)
  } finally { f.clean() }
})

test('input changes during compilation and concurrent cache writes fail closed', () => {
  const f = fixture()
  try {
    assert.throws(() => f.run({ build: () => { f.compile(); f.put('src/main.ts', 'changed during build') } }), /期间输入发生变化/)
    assert.equal(existsSync(join(f.root, '.runtime/build-cache/backend/manifest.json')), false)
    assert.equal(f.run({ build: () => {
      assert.throws(() => f.run(), /构建锁/)
      f.compile()
    } }).cached, false)
    assert.equal(f.run().cached, true)
  } finally { f.clean() }
})

test('damaged cached products rebuild and the cache retains only the latest successful output', () => {
  const f = fixture()
  try {
    f.run()
    writeFileSync(join(f.root, '.runtime/build-cache/backend/dist/main.js'), 'damaged cache')
    assert.equal(f.run().cached, false)
    f.put('src/main.ts', 'replacement')
    f.run()
    assert.equal(readFileSync(join(f.root, '.runtime/build-cache/backend/dist/main.js'), 'utf8'), 'replacement')
    assert.equal(f.builds(), 3)
  } finally { f.clean() }
})

test('both release paths use the same frontend cache without changing release gates', () => {
  for (const file of ['deploy-domestic.sh', 'deploy-domestic-frontend.sh']) {
    const script = readFileSync(new URL(`../../deploy/scripts/${file}`, import.meta.url), 'utf8')
    assert.match(script, /local-ci-build\.mjs" frontend "\$PROJECT_DIR\/\.runtime\/release-build-cache" --install/)
    assert.match(script, /VITE_AI_LEARNING_ROUND_SURFACE=/)
    assert.match(script, /release_retention_prepare_storage/)
    assert.match(script, /trap rollback/)
    assert.match(script, /static_base_url/)
  }
  const domestic = readFileSync(new URL('../../deploy/scripts/deploy-domestic.sh', import.meta.url), 'utf8')
  assert.match(domestic, /local-ci-build\.mjs" backend "\$PROJECT_DIR\/\.runtime\/release-build-cache"/)
  assert.match(domestic, /npm ci/)
  assert.match(domestic, /npx prisma generate/)
  assert.match(domestic, /npx prisma migrate deploy/)
})

test('release CLI restores across release directories and skips npm installation on a cache hit', () => {
  const first = fixture('frontend')
  const next = fixture('frontend')
  try {
    mkdirSync(join(first.root, 'bin'))
    const log = join(first.root, 'npm-calls')
    writeFileSync(join(first.root, 'bin/npm'), `#!/bin/sh
if [ "$1" = --version ]; then echo fixture-npm; exit 0; fi
echo "$1" >> "$BUILD_TEST_LOG"
if [ "$1" = ci ]; then exit 0; fi
mkdir -p dist
cp src/main.ts dist/index.html
`, { mode: 0o755 })
    const args = [fileURLToPath(new URL('../local-ci-build.mjs', import.meta.url)), 'frontend', join(first.root, 'cache'), '--install']
    const env = { ...process.env, PATH: `${first.root}/bin:${process.env.PATH}`, BUILD_TEST_LOG: log }
    const run = root => spawnSync(process.execPath, args, { cwd: root, env, encoding: 'utf8' })
    const cold = run(first.root)
    assert.equal(cold.status, 0, cold.stderr)
    const warm = run(next.root)
    assert.equal(warm.status, 0, warm.stderr)
    assert.match(warm.stdout, /复用 frontend/)
    assert.equal(readFileSync(join(next.directory, 'dist/index.html'), 'utf8'), 'original')
    assert.equal(readFileSync(log, 'utf8'), 'ci\nrun\n', 'cache hit never installs or compiles in the second release directory')
    next.put('src/main.ts', 'new release')
    assert.equal(run(next.root).status, 0)
    assert.equal(readFileSync(log, 'utf8'), 'ci\nrun\nci\nrun\n')
  } finally { first.clean(); next.clean() }
})
