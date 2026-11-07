import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

test('coverage binds the real Git diff, components and tested tree', () => {
  const root = mkdtempSync(join(tmpdir(), 'ci-coverage-'))
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')))
  env.GIT_CONFIG_GLOBAL = '/dev/null'
  env.GIT_CONFIG_SYSTEM = '/dev/null'
  env.GIT_CONFIG_NOSYSTEM = '1'
  env.GIT_ATTR_NOSYSTEM = '1'
  env.XDG_CONFIG_HOME = '/dev/null'
  const run = (cmd, args, input) => spawnSync(cmd, args, { cwd: root, env, input, encoding: 'utf8' })
  const git = (...args) => { const r = run('git', ['-c', 'core.hooksPath=/dev/null', ...args]); assert.equal(r.status, 0, r.stderr); return r.stdout.trim() }
  const helper = fileURLToPath(new URL('../local-ci-coverage.mjs', import.meta.url))
  const check = (...args) => run(process.execPath, [helper, ...args])
  const coverageFile = join(root, '.runtime/local-ci/coverage.json')
  try {
    for (const path of ['frontend/src', 'backend/src/student', '.runtime/local-ci']) mkdirSync(join(root, path), { recursive: true })
    writeFileSync(join(root, '.gitignore'), '.runtime/\n')
    git('init', '-q'); git('config', 'user.name', 'Test'); git('config', 'user.email', 'test@example.invalid')
    git('add', '.'); git('commit', '-qm', 'baseline')
    const base = git('rev-parse', 'HEAD')
    writeFileSync(join(root, 'frontend/src/page.vue'), 'page\n')
    writeFileSync(join(root, 'backend/src/student/student.service.ts'), 'service\n')
    git('add', '.'); git('commit', '-qm', 'frontend and backend')
    const planner = new URL('../local-ci-plan.mjs', import.meta.url).href
    const required = run(process.execPath, ['--input-type=module', '-e', `import {changes} from ${JSON.stringify(planner)}; console.log(JSON.stringify(changes(${JSON.stringify(base)}, 'fixture')))`])
    assert.equal(required.status, 0, required.stderr)
    assert.deepEqual(JSON.parse(required.stdout).components, ['backend', 'frontend'])
    const select = (components, input = required.stdout) => run(process.execPath, [helper, 'select', components, 'review regression'], input)
    assert.equal(select('frontend').status, 2)
    assert.equal(select('backend,frontend', '{"scope":"full","components":["full"]}').status, 2)
    assert.equal(select('backend,frontend', '{"scope":"frontend","components":["frontend"],"blocked":true}').status, 2)
    const focused = { scope:'partial', components:['frontend-browser-files'], base, browserFiles:['frontend/test/example.browser.spec.mjs'] }
    writeFileSync(join(root, '.runtime/local-ci/plan.json'), JSON.stringify(focused))
    assert.equal(check('record', '.runtime/local-ci/plan.json').status, 2, 'missing focused-file execution log cannot be recorded')
    writeFileSync(join(root, '.runtime/local-ci/browser-file-0.log'), 'real focused test output')
    assert.equal(check('record', '.runtime/local-ci/plan.json').status, 0)
    assert.deepEqual(JSON.parse(readFileSync(coverageFile, 'utf8')).checks, ['frontend-browser-files'])
    const selected = select('frontend,backend')
    assert.equal(selected.status, 0, selected.stderr)
    writeFileSync(join(root, '.runtime/local-ci/plan.json'), selected.stdout)
    assert.equal(check('record', '.runtime/local-ci/plan.json').status, 0)
    writeFileSync(join(root, '.runtime/local-ci/plan.json'), JSON.stringify({ ...JSON.parse(selected.stdout), releaseFlow: true }))
    writeFileSync(join(root, '.runtime/local-ci/release-flow.log'), 'targeted tests passed')
    assert.equal(check('record', '.runtime/local-ci/plan.json').status, 0)
    assert.deepEqual(JSON.parse(readFileSync(coverageFile, 'utf8')).checks, ['release-flow'])
    rmSync(join(root, '.runtime/local-ci/release-flow.log'))
    writeFileSync(join(root, '.runtime/local-ci/plan.json'), selected.stdout)
    assert.equal(check('record', '.runtime/local-ci/plan.json').status, 0)
    writeFileSync(join(root, '.runtime/local-ci/scope'), 'partial\n')
    writeFileSync(join(root, '.runtime/local-ci/success'), `${git('rev-parse', 'HEAD')} ${process.version}\n`)
    const receipt = fileURLToPath(new URL('../local-ci-proof.mjs', import.meta.url))
    assert.equal(run(process.execPath, [receipt, 'record']).status, 0)
    assert.equal(check('verify').status, 0)
    const proof = JSON.parse(readFileSync(coverageFile, 'utf8'))
    for (const environment of ['legacy-or-other-machine', undefined]) {
      writeFileSync(coverageFile, JSON.stringify({ ...proof, environment }))
      assert.equal(check('verify').status, 2, 'a valid shared receipt cannot hide missing or foreign coverage context')
    }
    writeFileSync(coverageFile, JSON.stringify(proof))
    assert.equal(check('verify').status, 0)
    writeFileSync(coverageFile, JSON.stringify({ ...proof, components: ['frontend'] }))
    assert.equal(check('verify').status, 2, 'matching SHA cannot hide missing backend coverage')
    writeFileSync(coverageFile, JSON.stringify({ ...proof, tree: '0'.repeat(40) }))
    assert.equal(check('verify').status, 2, 'tested tree is checked')
    rmSync(coverageFile)
    assert.equal(check('verify').status, 2, 'legacy SHA-only evidence cannot certify coverage')
  } finally { rmSync(root, { recursive: true, force: true }) }
})
