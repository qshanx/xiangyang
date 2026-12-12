import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, copyFileSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir, release } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'

const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_') && !['LOCAL_CI_SCOPE', 'LOCAL_CI_COMPONENTS', 'LOCAL_CI_RELEASE_BASE'].includes(key)))
test('a database migration without a verified baseline plans backend partial CI', () => {
  const temp = mkdtempSync(join(tmpdir(), 'ci-migration-plan-'))
  const root = join(temp, 'repo'), bin = join(temp, 'bin')
  const run = (command, args) => spawnSync(command, args, {
    cwd: root, encoding: 'utf8', env: { ...env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_ATTR_NOSYSTEM: '1', XDG_CONFIG_HOME: '/dev/null', PATH: `${bin}:${env.PATH}` },
  })
  const git = (...args) => { const result = run('git', ['-c', 'core.hooksPath=/dev/null', ...args]); assert.equal(result.status, 0, result.stderr); return result.stdout.trim() }
  try {
    for (const path of [root, bin, join(root, 'scripts'), join(root, 'backend/prisma/migrations/reconcile')]) mkdirSync(path, { recursive: true })
    writeFileSync(join(bin, 'gh'), '#!/bin/sh\nexit 1\n', { mode: 0o755 })
    for (const name of ['local-ci-plan.mjs', 'local-ci-proof.mjs', 'local-ci-modules.mjs', 'local-ci-frontend-suites.json']) copyFileSync(new URL(`../${name}`, import.meta.url), join(root, 'scripts', name))
    git('init', '-q'); git('config', 'user.name', 'Fixture'); git('config', 'user.email', 'fixture@example.invalid')
    git('add', '.'); git('commit', '-qm', 'baseline')
    git('update-ref', 'refs/remotes/origin/main', git('rev-parse', 'HEAD'))
    writeFileSync(join(root, 'backend/prisma/migrations/reconcile/migration.sql'), 'SELECT 1;\n')
    git('add', '.'); git('commit', '-qm', 'rag state migration')
    const result = run(process.execPath, ['scripts/local-ci-plan.mjs'])
    assert.equal(result.status, 0, result.stderr)
    const plan = JSON.parse(result.stdout)
    assert.equal(plan.scope, 'partial')
    assert.deepEqual(plan.components, ['backend'])
    assert.equal(plan.blocked, undefined)
    assert.equal(plan.baselineVerified, false)
  } finally { rmSync(temp, { recursive: true, force: true }) }
})

test('reuse full local evidence across worktrees and equal trees without remote status', () => {
  const temp = mkdtempSync(join(tmpdir(), 'ci-proof-test-'))
  const root = join(temp, 'repo'), sibling = join(temp, 'tested'), bin = join(temp, 'bin')
  const metadata = join(temp, 'machine.json'), preload = join(temp, 'machine.cjs')
  const machine = (hostname, uuid = '11111111-1111-4111-8111-111111111111') =>
    writeFileSync(metadata, JSON.stringify({ hostname, uuid }))
  machine('synthetic-before')
  writeFileSync(preload, `const fs=require('node:fs'),os=require('node:os'),cp=require('node:child_process');
const read=fs.readFileSync,exec=cp.execFileSync,meta=()=>JSON.parse(read(${JSON.stringify(metadata)},'utf8'));
os.hostname=()=>meta().hostname;
cp.execFileSync=(cmd,...args)=>cmd==='/usr/sbin/ioreg'?'"IOPlatformUUID" = "'+meta().uuid+'"':exec(cmd,...args);
fs.readFileSync=(p,...args)=>p==='/etc/machine-id'?meta().uuid.replaceAll('-',''):read(p,...args);
require('node:module').syncBuiltinESMExports();
`)
  for (const path of [root, bin, join(root, 'scripts'), join(root, 'frontend/src'), join(root, 'backend/src/auth')]) mkdirSync(path, { recursive: true })
  writeFileSync(join(bin, 'gh'), '#!/bin/sh\nexit 1\n', { mode: 0o755 })
  const run = (command, args, cwd = root, extraEnv = {}) => {
    const result = spawnSync(command, command === process.execPath ? ['--require', preload, ...args] : args, { cwd, encoding: 'utf8', env: { ...env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_ATTR_NOSYSTEM: '1', XDG_CONFIG_HOME: '/dev/null', PATH: `${bin}:${env.PATH}`, ...extraEnv } })
    assert.equal(result.status, 0, result.stdout + result.stderr)
    return result.stdout.trim()
  }
  const git = (...args) => run('git', ['-c', 'core.hooksPath=/dev/null', ...args])
  const plan = () => JSON.parse(run(process.execPath, ['scripts/local-ci-plan.mjs']))
  try {
    for (const name of ['local-ci-plan.mjs', 'local-ci-proof.mjs', 'local-ci-modules.mjs', 'local-ci-frontend-suites.json']) copyFileSync(new URL(`../${name}`, import.meta.url), join(root, 'scripts', name))
    writeFileSync(join(root, '.gitignore'), '.runtime/\n')
    writeFileSync(join(root, 'frontend/src/page.vue'), 'old\n')
    writeFileSync(join(root, 'backend/src/auth/auth.ts'), 'old\n')
    git('init', '-q'); git('config', 'user.name', 'Fixture'); git('config', 'user.email', 'fixture@example.invalid')
    git('add', '.'); git('commit', '-qm', 'verified code')
    const baseline = git('rev-parse', 'HEAD')
    let initial = plan()
    assert.equal(initial.scope, 'full', 'absence of proof identifies the complete gate')
    assert.equal(initial.blocked, true, 'a complete gate requires an explicit request')
    git('update-ref', 'refs/remotes/origin/main', baseline)
    git('commit', '--allow-empty', '-qm', 'no remote evidence')
    writeFileSync(join(root, 'frontend/src/page.vue'), 'local edit\n')
    const blocked = plan()
    assert.equal(blocked.scope, 'partial')
    assert.deepEqual(blocked.components, ['frontend'])
    assert.equal(blocked.baselineVerified, false)
    assert.equal(blocked.blocked, undefined, 'known component changes use the standing partial-CI authorization')
    run(process.execPath, ['scripts/local-ci-proof.mjs', 'revoke'], root, { LOCAL_CI_SCOPE: 'partial', LOCAL_CI_COMPONENTS: 'frontend' })
    const partialProofPath = join(root, '.git/local-ci-proofs', `${git('rev-parse', 'HEAD')}.json`)
    const partialProof = JSON.parse(readFileSync(partialProofPath, 'utf8'))
    assert.deepEqual(partialProof.components, ['frontend'], 'failed partial runs record their actual components')
    let result = plan()
    assert.equal(result.scope, 'partial')
    assert.deepEqual(result.components, ['frontend'], 'partial is a coverage mode, never an executable component')
    writeFileSync(join(root, 'unmapped.txt'), 'unknown change\n')
    result = plan()
    assert.equal(result.scope, 'full')
    assert.equal(result.blocked, true, 'a failed partial check cannot downgrade an unknown-file full gate')
    rmSync(join(root, 'unmapped.txt'))
    writeFileSync(partialProofPath, JSON.stringify({ ...partialProof, components: ['frontend', 'partial'] }))
    result = plan()
    assert.equal(result.scope, 'partial')
    assert.deepEqual(result.components, ['frontend'], 'malformed receipt cannot become a verified baseline')
    const legacyPartialProof = { ...partialProof }
    delete legacyPartialProof.components
    writeFileSync(partialProofPath, JSON.stringify(legacyPartialProof))
    result = plan()
    assert.equal(result.scope, 'partial')
    assert.deepEqual(result.components, ['frontend'], 'legacy receipt cannot become a verified baseline')
    rmSync(partialProofPath)
    git('restore', 'frontend/src/page.vue')
    git('worktree', 'add', '--detach', sibling, baseline)
    mkdirSync(join(sibling, '.runtime/local-ci'), { recursive: true })
    writeFileSync(join(sibling, '.runtime/local-ci/success'), `${baseline} ${process.version}\n`)
    writeFileSync(join(sibling, '.runtime/local-ci/scope'), 'full\n')
    run(process.execPath, ['scripts/local-ci-proof.mjs', 'revoke'], sibling, { LOCAL_CI_SCOPE: 'full' })
    const baselinePath = join(root, '.git/local-ci-proofs', `${baseline}.json`)
    const context = JSON.parse(readFileSync(baselinePath)).environment
    rmSync(baselinePath) // Remove only this fixture's setup tombstone before importing its stamp.
    const coveragePath = join(sibling, '.runtime/local-ci/coverage.json')
    const coverage = { sha: baseline, tree: git('rev-parse', `${baseline}^{tree}`), node: process.version,
      scope: 'full', components: ['full'], base: null, environment: context }
    writeFileSync(coveragePath, JSON.stringify(coverage))
    git('commit', '--allow-empty', '-qm', 'rebased identical code')
    result = plan()
    assert.equal(result.scope, 'docs')
    assert.equal(result.base, baseline)
    assert.equal(result.source, 'local')
    const accepted = JSON.parse(readFileSync(baselinePath))
    const available = () => JSON.parse(run(process.execPath, ['--input-type=module', '-e',
      'import {localProofs} from "./scripts/local-ci-proof.mjs"; console.log(JSON.stringify(localProofs().map(p=>p.sha)))']))
    assert.ok(available().includes(baseline), 'the exact positive receipt is selected before changing its format')
    for (const legacy of [context.replace(/^v[23]\|/, 'v2|'),
      [process.version, process.platform, process.arch, 'synthetic-before', release()].join('|')]) {
      writeFileSync(baselinePath, JSON.stringify({ ...accepted, environment: legacy }))
      writeFileSync(coveragePath, JSON.stringify({ ...coverage, environment: legacy }))
      assert.equal(available().includes(baseline), false, 'the selected legacy receipt is rejected by its actual consumer')
      assert.notEqual(plan().source, 'local')
      assert.equal(JSON.parse(readFileSync(baselinePath)).environment, legacy)
      writeFileSync(baselinePath, JSON.stringify(accepted))
      writeFileSync(coveragePath, JSON.stringify(coverage))
      assert.ok(available().includes(baseline))
    }
    console.log('CI_EVIDENCE ' + JSON.stringify({ name: 'selected-legacy-proof-rejected',
      positiveReceiptSelected: true, legacyV2Rejected: true, hostnameFormatRejected: true }))
    git('worktree', 'remove', '--force', sibling)
    machine('synthetic-after')
    writeFileSync(join(root, 'frontend/src/page.vue'), 'new\n')
    result = plan()
    assert.equal(result.scope, 'frontend', 'removing a tested worktree must not erase its evidence')
    assert.deepEqual(result.files, ['frontend/src/page.vue'])
    machine('synthetic-after', '22222222-2222-4222-8222-222222222222')
    assert.equal(plan().baselineVerified, false, 'a different machine cannot inherit the local baseline')
    machine('synthetic-after')
    assert.equal(plan().scope, 'frontend', 'renaming the same machine keeps the verified baseline')
    console.log('CI_EVIDENCE ' + JSON.stringify({ name: 'proof-stable-machine-identity',
      renamedBaselinePreserved: true, otherMachineRejected: true }))
    run(process.execPath, ['scripts/local-ci-proof.mjs', 'revoke'])
    result = plan()
    assert.equal(result.scope, 'frontend', 'a cancelled full run cannot trigger another full run')
    assert.deepEqual(result.components, ['frontend'])
    git('add', '.'); git('commit', '-qm', 'frontend fix')
    assert.equal(plan().scope, 'frontend', 'a new targeted fix uses the last successful baseline')
    writeFileSync(join(root, 'backend/src/auth/auth.ts'), 'changed shared authentication\n')
    result = plan()
    assert.equal(result.scope, 'partial', 'shared authentication selects affected components')
    assert.deepEqual(result.components, ['backend', 'frontend'])
    assert.equal(result.blocked, undefined)
    writeFileSync(join(root, 'unmapped.txt'), 'unknown alongside critical change\n')
    result = plan()
    assert.equal(result.blocked, true, 'a critical change does not authorize unknown changes')
    assert.deepEqual(result.unknownFiles, ['unmapped.txt'])
    rmSync(join(root, 'unmapped.txt'))
    git('restore', 'backend/src/auth/auth.ts')
    writeFileSync(join(root, 'unmapped.txt'), 'unknown\n')
    result = plan()
    assert.equal(result.scope, 'full', 'untracked unknown code must not disappear from the plan')
    assert.equal(result.blocked, true, 'unknown code cannot auto-start the full gate')
    rmSync(join(root, 'unmapped.txt'))
    // Main advances in another component without a fresh receipt. Only our page changes.
    git('restore', 'frontend/src/page.vue')
    writeFileSync(join(root, 'backend/src/auth/auth.ts'), 'upstream change\n')
    git('add', '.'); git('commit', '-qm', 'upstream core change')
    git('update-ref', 'refs/remotes/origin/main', git('rev-parse', 'HEAD'))
    writeFileSync(join(root, 'frontend/src/page.vue'), 'our follow-up\n')
    git('add', '.'); git('commit', '-qm', 'isolated frontend follow-up')
    result = plan()
    assert.equal(result.scope, 'partial', 'an old unrelated core difference must not force full CI for this task')
    assert.deepEqual(result.components, ['frontend'])
    assert.equal(result.baselineVerified, false)
    // A successful unrelated frontend tree must not add frontend to a config-only task.
    git('update-ref', 'refs/remotes/origin/main', git('rev-parse', 'HEAD'))
    writeFileSync(join(root, 'frontend/src/page.vue'), 'verified elsewhere\n')
    git('add', '.'); git('commit', '-qm', 'unrelated verified frontend tree')
    mkdirSync(join(root, '.runtime/local-ci'), {recursive:true})
    writeFileSync(join(root, '.runtime/local-ci/success'), `${git('rev-parse', 'HEAD')} ${process.version}\n`)
    writeFileSync(join(root, '.runtime/local-ci/scope'), 'frontend\n')
    git('restore', '--source=origin/main', 'frontend/src/page.vue')
    writeFileSync(join(root, 'scripts/local-ci-env.sh'), '# configuration change\n')
    git('add', '.'); git('commit', '-qm', 'config-only task')
    result = plan()
    assert.equal(result.scope, 'partial')
    assert.deepEqual(result.components, ['config'])
    const proofPath = join(root, '.git/local-ci-proofs', `${baseline}.json`)
    const proof = JSON.parse(readFileSync(proofPath, 'utf8'))
    writeFileSync(proofPath, JSON.stringify({ ...proof, environment: 'other runtime' }))
    assert.equal(plan().baselineVerified, false)
    writeFileSync(proofPath, JSON.stringify({ ...proof, tree: '0'.repeat(40) }))
    assert.equal(plan().baselineVerified, false)
    writeFileSync(proofPath, JSON.stringify({ ...proof, state: 'revoked' }))
    assert.equal(plan().baselineVerified, false, 'invalid receipts never become trusted baselines')
    const current = git('rev-parse', 'HEAD'), currentPath = join(root, '.git/local-ci-proofs', `${current}.json`)
    writeFileSync(join(root, '.runtime/local-ci/success'), `${current} ${process.version}\n`)
    writeFileSync(join(root, '.runtime/local-ci/scope'), 'full\n')
    run(process.execPath, ['scripts/local-ci-proof.mjs', 'revoke'], root, { LOCAL_CI_SCOPE: 'full' })
    const currentContext = JSON.parse(readFileSync(currentPath)).environment
    writeFileSync(join(root, '.runtime/local-ci/coverage.json'), JSON.stringify({ sha: current,
      tree: git('rev-parse', 'HEAD^{tree}'), node: process.version, scope: 'full',
      components: ['full'], base: null, environment: currentContext }))
    run(process.execPath, ['scripts/local-ci-proof.mjs', 'record'])
    const saved = readFileSync(currentPath, 'utf8')
    assert.equal(JSON.parse(saved).state, 'success')
    machine('synthetic-after', 'unavailable')
    const unavailable = spawnSync(process.execPath, ['--require', preload, 'scripts/local-ci-proof.mjs', 'record'], {
      cwd: root, encoding: 'utf8', env: { ...env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_ATTR_NOSYSTEM: '1', XDG_CONFIG_HOME: '/dev/null' },
    })
    assert.notEqual(unavailable.status, 0)
    assert.equal(readFileSync(currentPath, 'utf8'), saved, 'missing identity cannot replace a passing receipt')
    assert.doesNotMatch(unavailable.stderr, /11111111|22222222/)
    console.log('CI_EVIDENCE ' + JSON.stringify({ name: 'proof-missing-machine-identity',
      recordRejected: true, previousReceiptUnchanged: true }))
  } finally { rmSync(temp, { recursive: true, force: true }) }
})

test('task branch uses its local main ancestor without rechecking older migrations', () => {
  const temp = mkdtempSync(join(tmpdir(), 'ci-task-base-'))
  const root = join(temp, 'repo'), bin = join(temp, 'bin')
  const run = (command, args) => spawnSync(command, args, {
    cwd: root, encoding: 'utf8', env: { ...env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_ATTR_NOSYSTEM: '1', XDG_CONFIG_HOME: '/dev/null', PATH: `${bin}:${env.PATH}` },
  })
  const git = (...args) => { const result = run('git', ['-c', 'core.hooksPath=/dev/null', ...args]); assert.equal(result.status, 0, result.stderr); return result.stdout.trim() }
  try {
    for (const path of [root, bin, join(root, 'scripts'), join(root, 'backend/prisma/migrations/older')]) mkdirSync(path, { recursive: true })
    writeFileSync(join(bin, 'gh'), '#!/bin/sh\nexit 1\n', { mode: 0o755 })
    for (const name of ['local-ci-plan.mjs', 'local-ci-proof.mjs', 'local-ci-modules.mjs', 'local-ci-frontend-suites.json']) copyFileSync(new URL(`../${name}`, import.meta.url), join(root, 'scripts', name))
    git('init', '-q'); git('config', 'user.name', 'Fixture'); git('config', 'user.email', 'fixture@example.invalid')
    git('add', '.'); git('commit', '-qm', 'remote baseline'); git('branch', '-M', 'main')
    git('update-ref', 'refs/remotes/origin/main', git('rev-parse', 'HEAD'))
    writeFileSync(join(root, 'backend/prisma/migrations/older/migration.sql'), 'SELECT 1;\n')
    git('add', '.'); git('commit', '-qm', 'older local migration')
    git('checkout', '-qb', 'task')
    writeFileSync(join(root, 'scripts/local-ci-env.sh'), '# config change\n')
    git('add', '.'); git('commit', '-qm', 'task config change')
    const result = run(process.execPath, ['scripts/local-ci-plan.mjs'])
    assert.equal(result.status, 0, result.stderr)
    const plan = JSON.parse(result.stdout)
    assert.equal(plan.scope, 'partial')
    assert.deepEqual(plan.components, ['config'])
    assert.equal(plan.baselineVerified, false)
  } finally { rmSync(temp, { recursive: true, force: true }) }
})
