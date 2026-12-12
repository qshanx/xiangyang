import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

test('coverage binds the real Git diff, components and tested tree', () => {
  const root = mkdtempSync(join(tmpdir(), 'ci-coverage-'))
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_') && !['LOCAL_CI_DESKTOP_ONLY', 'LOCAL_CI_TREE_REUSE_CONTEXT', 'LOCAL_CI_RELEASE_BASE'].includes(key)))
  env.GIT_CONFIG_GLOBAL = '/dev/null'
  env.GIT_CONFIG_SYSTEM = '/dev/null'
  env.GIT_CONFIG_NOSYSTEM = '1'
  env.GIT_ATTR_NOSYSTEM = '1'
  env.XDG_CONFIG_HOME = '/dev/null'
  const run = (cmd, args, input, extraEnv = {}) => spawnSync(cmd, args, { cwd: root, env: { ...env, ...extraEnv }, input, encoding: 'utf8' })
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
    writeFileSync(join(root, '.runtime/local-ci/scope'), 'partial\n')
    writeFileSync(join(root, '.runtime/local-ci/success'), `${git('rev-parse', 'HEAD')} ${process.version}\n`)
    const receipt = fileURLToPath(new URL('../local-ci-proof.mjs', import.meta.url))
    assert.equal(run(process.execPath, [receipt, 'record']).status, 0)
    const focusedShared = JSON.parse(readFileSync(join(root, '.git/local-ci-proofs', `${git('rev-parse', 'HEAD')}.json`), 'utf8'))
    assert.deepEqual(focusedShared.browserFiles, focused.browserFiles, 'shared proof retains the exact browser files')
    rmSync(coverageFile); rmSync(join(root, '.runtime/local-ci/scope')); rmSync(join(root, '.runtime/local-ci/success'))
    assert.equal(check('restore').status, 2, 'browser-file proof cannot cover unrelated source changes')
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
    assert.equal(run(process.execPath, [receipt, 'record']).status, 0)
    assert.equal(check('verify').status, 0)
    // Losing the originating worktree must not discard an unchanged shared proof.
    rmSync(coverageFile); rmSync(join(root, '.runtime/local-ci/scope')); rmSync(join(root, '.runtime/local-ci/success'))
    assert.equal(check('restore').status, 0, 'matching shared proof restores the local stamp')
    assert.equal(check('verify').status, 0, 'restored stamp remains verifiable')
    const verifyReleaseBase = releaseBase => run(process.execPath, [helper, 'verify'], undefined, { LOCAL_CI_RELEASE_BASE: releaseBase })
    const matchingBase = verifyReleaseBase(base)
    assert.equal(matchingBase.status, 0, matchingBase.stderr)
    const differentBase = verifyReleaseBase(git('rev-parse', 'HEAD'))
    assert.equal(differentBase.status, 2)
    assert.match(differentBase.stderr, /CI 证明未覆盖当前发布批次基线/)
    writeFileSync(join(root, 'unexpected.txt'), 'dirty')
    assert.equal(check('restore').status, 2, 'dirty worktrees cannot restore proofs')
    rmSync(join(root, 'unexpected.txt'))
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
    const desktopPlan = { ...JSON.parse(selected.stdout), desktopOnly: true }
    writeFileSync(join(root, '.runtime/local-ci/plan.json'), JSON.stringify(desktopPlan))
    const desktopEnv = { LOCAL_CI_DESKTOP_ONLY: '1', LOCAL_CI_TREE_REUSE_CONTEXT: 'a'.repeat(64) }
    assert.equal(check('record', '.runtime/local-ci/plan.json').status, 2, 'desktop mode requires an explicit declaration')
    const desktopRecord = () => run(process.execPath, [helper, 'record', '.runtime/local-ci/plan.json'], undefined, desktopEnv)
    assert.equal(desktopRecord().status, 2, 'the desktop database-browser check must actually finish')
    writeFileSync(join(root, '.runtime/local-ci/core-learning-desktop-postgres.log'), 'DESKTOP_ONLY_MOBILE_NOT_RUN\n')
    writeFileSync(join(root, '.runtime/local-ci/summary.txt'), 'PASS core-learning-desktop-postgres (1s)\n')
    assert.equal(desktopRecord().status, 0)
    const desktopCoverage = JSON.parse(readFileSync(coverageFile, 'utf8'))
    assert.deepEqual(desktopCoverage.checks, ['desktop-only', 'mobile-not-run'])
    assert.equal(desktopCoverage.reuseContext, undefined, 'desktop-only checks cannot become generic tree-reuse evidence')
    assert.equal(run(process.execPath, [receipt, 'record']).status, 1, 'a desktop stamp is not accepted without a declaration')
    assert.equal(run(process.execPath, [receipt, 'record'], undefined, desktopEnv).status, 0)
    assert.equal(check('verify').status, 2, 'desktop evidence cannot verify an undeclared mode')
    assert.equal(run(process.execPath, [helper, 'verify'], undefined, desktopEnv).status, 0)
    rmSync(coverageFile); rmSync(join(root, '.runtime/local-ci/scope')); rmSync(join(root, '.runtime/local-ci/success'))
    assert.equal(check('restore').status, 2, 'desktop proof cannot be restored as ordinary coverage')
    assert.equal(run(process.execPath, [helper, 'restore'], undefined, desktopEnv).status, 0)
    assert.equal(run(process.execPath, [helper, 'verify'], undefined, desktopEnv).status, 0)
    const proofModule = new URL('../local-ci-proof.mjs', import.meta.url).href
    const list = extra => run(process.execPath, ['--input-type=module', '-e', `import {localProofs} from ${JSON.stringify(proofModule)}; console.log(JSON.stringify(localProofs().map(p => p.sha)))`], undefined, extra)
    const ordinaryList = list({}), desktopList = list(desktopEnv)
    assert.equal(ordinaryList.status, 0, ordinaryList.stderr); assert.equal(desktopList.status, 0, desktopList.stderr)
    assert.equal(JSON.parse(ordinaryList.stdout).includes(git('rev-parse', 'HEAD')), false, 'automatic planning cannot reuse desktop evidence in ordinary mode')
    assert.equal(JSON.parse(desktopList.stdout).includes(git('rev-parse', 'HEAD')), true, 'desktop planning can identify the explicitly marked receipt')
    writeFileSync(coverageFile, JSON.stringify({ ...desktopCoverage, checks: [] }))
    assert.equal(run(process.execPath, [helper, 'verify'], undefined, desktopEnv).status, 2, 'local coverage cannot strip the shared desktop marker')
    writeFileSync(coverageFile, JSON.stringify({ ...desktopCoverage, checks: ['desktop-only'] }))
    assert.equal(run(process.execPath, [helper, 'verify'], undefined, desktopEnv).status, 2, 'partial mobile exclusion markers cannot verify')
    writeFileSync(join(root, '.runtime/local-ci/plan.json'), JSON.stringify({ ...desktopPlan, scope: 'full', components: ['full'], base: null }))
    assert.equal(desktopRecord().status, 2, 'desktop-only execution cannot be recorded as full')
    rmSync(coverageFile)
    assert.equal(check('verify').status, 2, 'legacy SHA-only evidence cannot certify coverage')
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('coverage fixture isolates an inherited desktop declaration', { skip: process.env.COVERAGE_FIXTURE_REENTRY === '1' }, () => {
  const result = spawnSync(process.execPath, ['--test', fileURLToPath(import.meta.url)], {
    env: { ...process.env, LOCAL_CI_DESKTOP_ONLY: '1', COVERAGE_FIXTURE_REENTRY: '1' }, encoding: 'utf8', timeout: 60_000,
  })
  assert.equal(result.status, 0, result.stdout + result.stderr)
})

test('focused configuration proof is bound to its actual changed group and passing log', () => {
  const root = mkdtempSync(join(tmpdir(), 'ci-config-group-'))
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_') && !key.startsWith('LOCAL_CI_')))
  Object.assign(env, { GIT_CONFIG_GLOBAL:'/dev/null', GIT_CONFIG_SYSTEM:'/dev/null', GIT_CONFIG_NOSYSTEM:'1', GIT_ATTR_NOSYSTEM:'1', XDG_CONFIG_HOME:'/dev/null' })
  const run = (cmd, args) => spawnSync(cmd, args, { cwd:root, env, encoding:'utf8' })
  const git = (...args) => { const r=run('git', ['-c', 'core.hooksPath=/dev/null', ...args]); assert.equal(r.status,0,r.stderr); return r.stdout.trim() }
  const helper = fileURLToPath(new URL('../local-ci-coverage.mjs', import.meta.url))
  const receipt = fileURLToPath(new URL('../local-ci-proof.mjs', import.meta.url))
  try {
    mkdirSync(join(root, 'scripts'), { recursive:true }); mkdirSync(join(root, '.runtime/local-ci'), { recursive:true })
    writeFileSync(join(root, '.gitignore'), '.runtime/\n')
    writeFileSync(join(root, 'scripts/pr-agent-review.mjs'), 'before\n')
    git('init','-q'); git('config','user.name','Test'); git('config','user.email','test@example.invalid'); git('add','.'); git('commit','-qm','base')
    const base=git('rev-parse','HEAD')
    writeFileSync(join(root, 'scripts/pr-agent-review.mjs'), 'after\n'); git('add','.'); git('commit','-qm','change')
    const plan={scope:'partial',components:['config'],base,configGroup:'review'}
    const planFile=join(root,'.runtime/local-ci/plan.json'), coverage=join(root,'.runtime/local-ci/coverage.json')
    writeFileSync(planFile,JSON.stringify(plan)); writeFileSync(join(root,'.runtime/local-ci/summary.txt'),'PASS config-review (1s)\n')
    assert.equal(run(process.execPath,[helper,'record',planFile]).status,2,'missing group log cannot certify')
    writeFileSync(join(root,'.runtime/local-ci/config-review.log'),'passed\n')
    assert.equal(run(process.execPath,[helper,'record',planFile]).status,0)
    const proof=JSON.parse(readFileSync(coverage,'utf8')); assert.deepEqual(proof.checks,['config-group:review'])
    writeFileSync(join(root,'.runtime/local-ci/scope'),'partial\n'); writeFileSync(join(root,'.runtime/local-ci/success'),`${git('rev-parse','HEAD')} ${process.version}\n`)
    assert.equal(run(process.execPath,[receipt,'record']).status,0); assert.equal(run(process.execPath,[helper,'verify']).status,0)
    writeFileSync(coverage,JSON.stringify({...proof,checks:[]}))
    assert.equal(run(process.execPath,[helper,'verify']).status,2,'cannot strip the signed group marker')
    writeFileSync(coverage,JSON.stringify({...proof,checks:['config-group:staging']}))
    assert.equal(run(process.execPath,[helper,'verify']).status,2,'cannot claim another group')
  } finally { rmSync(root,{recursive:true,force:true}) }
})
