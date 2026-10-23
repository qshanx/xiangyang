import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { spawnSync } from 'node:child_process'

const fixtureEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
  !key.startsWith('GIT_') && !key.startsWith('LOCAL_CI_') && key !== 'NODE_TEST_CONTEXT'))
const suites = JSON.parse(readFileSync(new URL('../local-ci-frontend-suites.json', import.meta.url), 'utf8'))
const core = JSON.parse(readFileSync(new URL('../core-learning-suites.json', import.meta.url), 'utf8'))
const groups = ['frontend-photo-study', 'frontend-question-card', 'frontend-wrong-coach', 'frontend-wrongbook']
const tap = 'TAP version 13\nok 1 - synthetic check\n1..1\n# tests 1\n# pass 1\n# fail 0\n# cancelled 0\n# skipped 0\n# todo 0\n'

// Keep planning, coverage, orchestration, installation and reuse real. Only the
// expensive commands are replaced; these fixtures never contact an application.
function fixture(t, components, { commitChange = true } = {}) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'xiangyang-ci-focused-')))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const put = (path, content) => {
    mkdirSync(dirname(join(root, path)), { recursive: true })
    writeFileSync(join(root, path), content, { mode: 0o755 })
  }
  const run = (command, args) => spawnSync(command, args, {
    cwd: root, encoding: 'utf8', timeout: 30000,
    env: { ...fixtureEnv, PATH: `${join(root, 'bin')}:${fixtureEnv.PATH}`,
      GIT_CONFIG_GLOBAL: '/dev/null', TMPDIR: root },
  })
  const git = (...args) => {
    const result = run('git', ['-c', 'core.hooksPath=/dev/null', ...args])
    assert.equal(result.status, 0, result.stdout + result.stderr)
    return result.stdout.trim()
  }
  for (const name of ['local-ci.sh', 'local-ci-plan.mjs', 'local-ci-coverage.mjs', 'local-ci-modules.mjs',
    'local-ci-proof.mjs', 'local-ci-stage-cache.mjs', 'local-ci-serial.mjs', 'local-ci-install.mjs',
    'local-ci-frontend-suites.json', 'core-learning-suites.json']) {
    put(`scripts/${name}`, readFileSync(new URL(`../${name}`, import.meta.url)))
  }
  put('scripts/local-ci-env.sh', 'if [[ -f .runtime/fail-env ]]; then echo "synthetic prerequisite failure" >&2; exit 1; fi\nexport PATH="$PWD/bin:$PATH"\nexport CHROME_EXECUTABLE_PATH="$PWD/bin/chrome"\n')
  put('scripts/repository-safety-check.sh', 'exit 0\n')
  put('scripts/run-core-learning-browser.sh', 'node scripts/fixture-browser.cjs\n')
  put('scripts/fixture-browser.cjs', `
const { appendFileSync, existsSync } = require('node:fs')
appendFileSync('.runtime/events.jsonl', JSON.stringify({ phase: 'browser',
  components: JSON.parse(process.env.LOCAL_CI_MODULE_COMPONENTS || '[]'),
  files: JSON.parse(process.env.LOCAL_CI_TEST_FILES || '[]') }) + '\\n')
if (existsSync('.runtime/fail-browser')) {
  console.log('not ok 1 - deliberate browser failure')
  process.exit(7)
}
process.stdout.write(${JSON.stringify(tap)})
`)
  put('bin/gh', '#!/bin/sh\nexit 1\n')
  put('bin/chrome', '#!/bin/sh\necho "Synthetic Chrome 1"\n')
  put('bin/npm', `#!/usr/bin/env node
const { appendFileSync, mkdirSync, readFileSync, writeFileSync } = require('node:fs')
const args = process.argv.slice(2)
if (args[0] === '--version') { console.log('10.9.0-fixture'); process.exit(0) }
const phase = args.includes('ci') ? 'install' : args.includes('build') ? 'build' : args.includes('test:ci') ? 'unit' : null
if (!phase) throw Error('Unexpected npm command: ' + args.join(' '))
appendFileSync('.runtime/events.jsonl', JSON.stringify({ phase,
  components: JSON.parse(process.env.LOCAL_CI_MODULE_COMPONENTS || '[]'),
  files: JSON.parse(process.env.LOCAL_CI_TEST_FILES || '[]') }) + '\\n')
if (phase === 'install') {
  mkdirSync('frontend/node_modules', { recursive: true })
  writeFileSync('frontend/node_modules/.package-lock.json', readFileSync('frontend/package-lock.json'))
} else if (phase === 'build') {
  mkdirSync('frontend/dist', { recursive: true })
  writeFileSync('frontend/dist/index.html', '<main>stable synthetic bundle</main>')
} else process.stdout.write(${JSON.stringify(tap)})
`)
  put('frontend/package.json', '{"name":"ci-fixture","version":"1.0.0"}\n')
  put('frontend/package-lock.json', '{"name":"ci-fixture","lockfileVersion":3}\n')
  put('.gitignore', '.runtime/\nfrontend/node_modules/\nfrontend/dist/\nxiangyang-ci-*.lock/\n')
  const testFiles = new Set([...core.frontend, ...core.browser,
    ...suites.protectedBrowser.map(file => `test/${file}`),
    ...suites.parentOnlyBrowser.map(file => `test/${file}`),
    ...Object.values(suites.components).flatMap(suite => [...suite.tests, ...suite.browser].map(file => `test/${file}`))])
  for (const file of testFiles) put(`frontend/${file}`, '// Synthetic fixture; the selected command is stubbed.\n')
  for (const component of groups) put(suites.components[component].sources[0], '<template>before</template>\n')
  git('init', '-q', '-b', 'main')
  git('config', 'user.email', 'ci-test@example.invalid')
  git('config', 'user.name', 'CI fixture')
  git('add', '.')
  git('commit', '-qm', 'fixture baseline')
  git('update-ref', 'refs/remotes/origin/main', 'HEAD')
  git('checkout', '-qb', 'fixture-task')
  for (const component of components) put(suites.components[component].sources[0], '<template>after</template>\n')
  if (commitChange) { git('add', '.'); git('commit', '-qm', 'focused change') }
  const events = () => existsSync(join(root, '.runtime/events.jsonl'))
    ? readFileSync(join(root, '.runtime/events.jsonl'), 'utf8').trim().split('\n').map(line => JSON.parse(line)) : []
  const gate = (...args) => run('bash', ['scripts/local-ci.sh', ...args])
  const assertPass = result => assert.equal(result.status, 0, result.stdout + result.stderr)
  const plan = () => {
    const result = gate('--plan')
    assertPass(result)
    return JSON.parse(result.stdout)
  }
  const selectedFiles = component => {
    const result = run(process.execPath, ['scripts/local-ci-modules.mjs', component])
    assertPass(result)
    return JSON.parse(result.stdout)
  }
  const success = () => existsSync(join(root, '.runtime/local-ci/success'))
  return { root, put, run, git, gate, events, assertPass, plan, selectedFiles, success }
}

test('focused groups use one union run and manual selection cannot omit a required group', t => {
  const f = fixture(t, groups)
  assert.deepEqual(f.plan().components, groups)
  const missing = f.gate('--partial', 'frontend-wrongbook', '--reason', 'synthetic missing group')
  assert.equal(missing.status, 2, missing.stdout + missing.stderr)
  assert.match(missing.stderr, /未覆盖必需范围/)
  assert.deepEqual(f.events(), [])
  assert.equal(f.success(), false)

  const result = f.gate()
  f.assertPass(result)
  assert.deepEqual(f.events().map(event => event.phase), ['install', 'unit', 'build', 'browser'])
  assert.equal((result.stdout.match(/▶ install-frontend/g) || []).length, 1)
  const expectedFiles = [...new Set(groups.flatMap(f.selectedFiles))].sort()
  for (const event of f.events().filter(event => ['unit', 'browser'].includes(event.phase))) {
    assert.deepEqual(event.components, groups)
    assert.deepEqual(event.files, expectedFiles)
  }
  assert.equal(f.success(), true)
  f.assertPass(f.gate('--verify'))
  const coverage = JSON.parse(readFileSync(join(f.root, '.runtime/local-ci/coverage.json'), 'utf8'))
  assert.deepEqual(coverage.components, groups)
})

test('unchanged dirty-to-committed stages reuse evidence while diagnostics force execution', t => {
  const f = fixture(t, ['frontend-wrongbook'], { commitChange: false })
  f.assertPass(f.gate())
  assert.equal(f.success(), false, 'a dirty run may cache execution but cannot certify HEAD')
  f.git('add', '.')
  f.git('commit', '-qm', 'commit the already checked bytes')
  const finalized = f.gate()
  f.assertPass(finalized)
  assert.deepEqual(f.events().map(event => event.phase), ['install', 'unit', 'build', 'browser', 'build'])
  assert.equal(f.success(), true)
  const report = finalized.stdout.match(/计划：([^\n]+)\/plan\.json/)
  assert.ok(report, finalized.stdout)
  for (const phase of ['frontend-student-learning', 'student-learning-browser']) {
    const execution = JSON.parse(readFileSync(join(f.root, report[1], `${phase}-execution.json`), 'utf8'))
    assert.equal(execution.result, 'reused')
  }
  f.assertPass(f.gate())
  assert.equal(f.events().length, 5, 'the successful clean commit must reuse its certificate')

  // An ignored failure marker leaves cache inputs identical, so only the
  // diagnostic force flag can expose this deliberately changed stub behavior.
  f.put('.runtime/fail-browser', 'fail\n')
  const forced = f.gate('--check', 'frontend-wrongbook')
  assert.equal(forced.status, 1, forced.stdout + forced.stderr)
  assert.match(forced.stdout, /FAIL student-learning-browser/)
  assert.deepEqual(f.events().slice(5).map(event => event.phase), ['unit', 'build', 'browser'])
  assert.equal(existsSync(join(f.root, '.runtime/local-ci/stage-cache/student-learning-browser.json')), false)
  assert.equal(f.success(), false, 'a failed diagnostic must revoke the previous successful certificate')
  const proofFile = join(f.root, '.git/local-ci-proofs', `${f.git('rev-parse', 'HEAD')}.json`)
  assert.equal(JSON.parse(readFileSync(proofFile, 'utf8')).state, 'revoked')
  assert.notEqual(f.gate('--verify').status, 0)
  const browserRuns = f.events().filter(event => event.phase === 'browser').length
  const retry = f.gate()
  assert.equal(retry.status, 1, retry.stdout + retry.stderr)
  assert.match(retry.stdout, /FAIL student-learning-browser/)
  assert.equal(f.events().filter(event => event.phase === 'browser').length, browserRuns + 1,
    'the default retry must execute the failed browser stage instead of reviving old success')
  assert.equal(f.success(), false)
  assert.equal(JSON.parse(readFileSync(proofFile, 'utf8')).state, 'revoked')
})

test('a browser failure blocks the default gate and a later dirty pass still cannot certify', t => {
  const f = fixture(t, ['frontend-photo-study'])
  f.put('.runtime/fail-browser', 'fail\n')
  const failed = f.gate()
  assert.equal(failed.status, 1, failed.stdout + failed.stderr)
  assert.match(failed.stdout, /FAIL student-learning-browser/)
  assert.match(failed.stdout, /CI 失败/)
  assert.equal(f.success(), false, 'failure inside an || true call site must reach the final gate result')
  assert.equal(existsSync(join(f.root, '.runtime/local-ci/lock')), false)

  rmSync(join(f.root, '.runtime/fail-browser'))
  f.put(suites.components['frontend-photo-study'].sources[0], '<template>dirty correction</template>\n')
  const corrected = f.gate()
  f.assertPass(corrected)
  assert.equal(f.events().filter(event => event.phase === 'browser').length, 2)
  assert.equal(f.success(), false)
  assert.notEqual(f.gate('--verify').status, 0)
})

test('shared revocation invalidates another worktree stamp and cached stages at the same SHA', t => {
  const components = ['frontend-photo-study', 'frontend-wrongbook']
  const f = fixture(t, components)
  f.assertPass(f.gate())
  const other = realpathSync(mkdtempSync(join(tmpdir(), 'xiangyang-ci-focused-peer-')))
  t.after(() => rmSync(other, { recursive: true, force: true }))
  f.git('worktree', 'add', '--detach', other, 'HEAD')
  const gate = (...args) => spawnSync('bash', ['scripts/local-ci.sh', ...args], {
    cwd: other, encoding: 'utf8', timeout: 30000,
    env: { ...fixtureEnv, PATH: `${join(other, 'bin')}:${fixtureEnv.PATH}`,
      GIT_CONFIG_GLOBAL: '/dev/null', TMPDIR: other },
  })
  const events = () => readFileSync(join(other, '.runtime/events.jsonl'), 'utf8')
    .trim().split('\n').map(line => JSON.parse(line))
  const success = () => existsSync(join(other, '.runtime/local-ci/success'))
  const proofFile = join(f.root, '.git/local-ci-proofs', `${f.git('rev-parse', 'HEAD')}.json`)
  const proof = () => JSON.parse(readFileSync(proofFile, 'utf8'))

  // Both worktrees first acquire their own real stage evidence and local stamp.
  f.assertPass(gate('--partial', components.join(','), '--reason', 'same-SHA worktree fixture'))
  assert.deepEqual(events().map(event => event.phase), ['install', 'unit', 'build', 'browser'])
  assert.equal(f.success(), true)
  assert.equal(success(), true)
  f.assertPass(gate('--verify'))
  f.put('.runtime/fail-browser', 'fail\n')
  assert.equal(f.git('status', '--porcelain'), '')
  const diagnosed = f.gate('--check', 'frontend-wrongbook')
  assert.equal(diagnosed.status, 1, diagnosed.stdout + diagnosed.stderr)
  assert.equal(proof().state, 'revoked')

  // The peer still has its old success and stage cache, but neither may override
  // the shared failure. An ignored marker exposes any accidental cache reuse.
  writeFileSync(join(other, '.runtime/fail-browser'), 'fail\n')
  assert.notEqual(gate('--verify').status, 0)
  const failed = gate()
  assert.equal(failed.status, 1, failed.stdout + failed.stderr)
  assert.match(failed.stdout, /FAIL student-learning-browser/)
  assert.deepEqual(events().slice(4).map(event => event.phase), ['unit', 'build', 'browser'])
  assert.deepEqual(events().at(-1).components, components)
  assert.equal(success(), false)
  assert.equal(proof().state, 'revoked')

  rmSync(join(other, '.runtime/fail-browser'))
  f.assertPass(gate())
  assert.deepEqual(events().slice(7).map(event => event.phase), ['unit', 'build', 'browser'])
  assert.equal(success(), true)
  assert.equal(proof().state, 'success')
  assert.deepEqual(proof().components, components, 'revalidation must retain both required groups')
  f.assertPass(gate('--verify'))
})

test('a clean diagnostic prerequisite failure revokes old success before stage execution', t => {
  const f = fixture(t, ['frontend-wrongbook'])
  f.assertPass(f.gate())
  const proofFile = join(f.root, '.git/local-ci-proofs', `${f.git('rev-parse', 'HEAD')}.json`)
  const proof = () => JSON.parse(readFileSync(proofFile, 'utf8'))
  assert.equal(f.success(), true)
  assert.equal(proof().state, 'success')
  f.put('.runtime/fail-env', 'fail\n')
  assert.equal(f.git('status', '--porcelain'), '')
  const failed = f.gate('--check', 'frontend-wrongbook')
  assert.equal(failed.status, 1, failed.stdout + failed.stderr)
  assert.match(failed.stderr, /synthetic prerequisite failure/)
  assert.equal(f.events().length, 4, 'prerequisite failure must occur before any new stage execution')
  assert.equal(f.success(), false)
  assert.equal(proof().state, 'revoked')
  assert.notEqual(f.gate('--verify').status, 0)

  rmSync(join(f.root, '.runtime/fail-env'))
  f.assertPass(f.gate())
  assert.deepEqual(f.events().slice(4).map(event => event.phase), ['unit', 'build', 'browser'])
  assert.equal(f.success(), true)
  assert.equal(proof().state, 'success')
  assert.deepEqual(proof().components, ['frontend-wrongbook'])
  f.assertPass(f.gate('--verify'))
})
